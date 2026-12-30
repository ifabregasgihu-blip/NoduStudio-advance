const FORMAT = 'nodustudio-integrity-v1';
const KEY_FORMAT = 'nodustudio-encrypted-signing-key-v1';
const MANIFEST_PATH = 'META-INF/nodustudio/manifest.json';
const MAX_FILES = 500;
const MAX_BYTES = 8 * 1024 * 1024;
const PBKDF2_ITERATIONS = 310_000;
const encoder = new TextEncoder();

function cryptoApi() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error('Este navegador no dispone de criptografía segura para firmar paquetes.');
  }
  return globalThis.crypto;
}

function json(value) {
  return JSON.stringify(value);
}

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value, maxLength = 100_000) {
  if (typeof value !== 'string' || value.length > maxLength || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('El archivo de firma tiene un formato no válido.');
  }
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

function safePath(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 255 &&
    !value.startsWith('/') && !value.includes('\\') && !/[\u0000-\u001f\u007f]/.test(value) &&
    !/^[a-zA-Z]:/.test(value) && value.split('/').every(part => part && part !== '.' && part !== '..');
}

function digestHex(bytes) {
  return cryptoApi().subtle.digest('SHA-256', bytes).then(digest =>
    [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
  );
}

function publicBytes(jwk) {
  return encoder.encode(json({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y }));
}

async function fingerprint(jwk) {
  return digestHex(publicBytes(jwk));
}

function validateFiles(files) {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) {
    throw new Error('El paquete debe tener entre 1 y 500 archivos.');
  }
  const seen = new Set();
  let total = 0;
  for (const file of files) {
    if (!file || !safePath(file.path) || file.path.toLowerCase() === MANIFEST_PATH.toLowerCase() ||
      !(typeof file.text === 'string' || file.bytes instanceof Uint8Array)) {
      throw new Error('El paquete contiene una ruta reservada o no válida.');
    }
    const key = file.path.toLowerCase();
    if (seen.has(key)) throw new Error('El paquete contiene rutas duplicadas.');
    seen.add(key);
    const bytes = file.bytes instanceof Uint8Array ? file.bytes : encoder.encode(file.text);
    total += bytes.byteLength;
    if (total > MAX_BYTES) throw new Error('El paquete supera el límite de 8 MB.');
  }
  return total;
}

function validateRelease(release) {
  if (release == null) return null;
  const { version, channel, environment } = release;
  if (typeof version !== 'string' || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/.test(version) ||
    !['stable', 'beta', 'preview'].includes(channel) ||
    !['production', 'staging', 'preview'].includes(environment) ||
    (channel === 'preview' && environment === 'production')) {
    throw new Error('La versión, canal o entorno de publicación no cumple la política.');
  }
  return { version, channel, environment };
}

export async function createManifest(files, name = 'NoduStudio package', release = null) {
  validateFiles(files);
  const entries = [];
  for (const file of files) {
    const bytes = file.bytes instanceof Uint8Array ? file.bytes : encoder.encode(file.text);
    entries.push({ path: file.path, size: bytes.byteLength, sha256: await digestHex(bytes) });
  }
  entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const manifest = {
    format: FORMAT,
    name: String(name || '').trim().slice(0, 100) || 'NoduStudio package',
    algorithm: 'SHA-256',
    files: entries
  };
  const releaseInfo = validateRelease(release);
  if (releaseInfo) manifest.release = releaseInfo;
  return manifest;
}

export async function createSigningKey() {
  const pair = await cryptoApi().subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']
  );
  const publicKey = await cryptoApi().subtle.exportKey('jwk', pair.publicKey);
  return { privateKey: pair.privateKey, publicKey, fingerprint: await fingerprint(publicKey) };
}

export async function encryptSigningKey(privateKey, passphrase) {
  if (typeof passphrase !== 'string' || passphrase.length < 12 || passphrase.length > 1024) {
    throw new Error('Usa una contraseña de entre 12 y 1024 caracteres para proteger la clave.');
  }
  const api = cryptoApi();
  const salt = api.getRandomValues(new Uint8Array(16));
  const iv = api.getRandomValues(new Uint8Array(12));
  const material = await api.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await api.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
  );
  const pkcs8 = new Uint8Array(await api.subtle.exportKey('pkcs8', privateKey));
  const ciphertext = await api.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, pkcs8);
  const privateJwk = await api.subtle.exportKey('jwk', privateKey);
  return {
    format: KEY_FORMAT,
    algorithm: 'ECDSA-P256-SHA256',
    publicKey: { kty: privateJwk.kty, crv: privateJwk.crv, x: privateJwk.x, y: privateJwk.y },
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    iterations: PBKDF2_ITERATIONS,
    ciphertext: bytesToBase64(new Uint8Array(ciphertext))
  };
}

export async function unlockSigningKey(envelope, passphrase) {
  if (!envelope || envelope.format !== KEY_FORMAT || envelope.algorithm !== 'ECDSA-P256-SHA256' ||
    envelope.iterations !== PBKDF2_ITERATIONS || !envelope.publicKey ||
    envelope.publicKey.kty !== 'EC' || envelope.publicKey.crv !== 'P-256' ||
    typeof passphrase !== 'string' || passphrase.length > 1024) {
    throw new Error('El archivo de clave no tiene un formato compatible.');
  }
  const api = cryptoApi();
  const salt = base64ToBytes(envelope.salt, 100);
  const iv = base64ToBytes(envelope.iv, 100);
  const ciphertext = base64ToBytes(envelope.ciphertext, 10_000);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 32 || ciphertext.length > 1024) {
    throw new Error('El archivo de clave está incompleto o excede el tamaño permitido.');
  }
  try {
    const material = await api.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const aesKey = await api.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
    );
    const pkcs8 = await api.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertext);
    const privateKey = await api.subtle.importKey('pkcs8', pkcs8, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const publicKey = await api.subtle.importKey('jwk', envelope.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
    const test = encoder.encode('NoduStudio signing-key pair check');
    const signature = await api.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, test);
    if (!await api.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, signature, test)) {
      throw new Error('La clave privada no coincide con la clave pública.');
    }
    return { privateKey, publicKeyJwk: envelope.publicKey, fingerprint: await fingerprint(envelope.publicKey) };
  } catch (error) {
    if (error?.message === 'La clave privada no coincide con la clave pública.') throw error;
    throw new Error('No se pudo desbloquear la clave. Comprueba la contraseña y el archivo.');
  }
}

function canonicalManifest(manifest) {
  const canonical = {
    format: manifest.format,
    name: manifest.name,
    algorithm: manifest.algorithm,
    files: manifest.files.map(({ path, size, sha256 }) => ({ path, size, sha256 }))
      .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
  };
  if (manifest.release) canonical.release = validateRelease(manifest.release);
  return json(canonical);
}

function exactKeys(value, expected) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).sort().join('|') === [...expected].sort().join('|');
}

function validPublicJwk(value) {
  return exactKeys(value, ['kty', 'crv', 'x', 'y']) && value.kty === 'EC' &&
    value.crv === 'P-256' && typeof value.x === 'string' && typeof value.y === 'string';
}

function randomId() {
  const api = cryptoApi();
  if (typeof api.randomUUID === 'function') return api.randomUUID();
  return [...api.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function signManifest(manifest, key) {
  if (!key?.privateKey || !key?.publicKeyJwk || manifest?.format !== FORMAT ||
    !Array.isArray(manifest.files) || manifest.files.length > MAX_FILES) {
    throw new Error('No se puede firmar un manifiesto no válido o una clave bloqueada.');
  }
  if (typeof manifest.name !== 'string' || manifest.name.length > 100 || manifest.algorithm !== 'SHA-256' ||
    !exactKeys(manifest, manifest.release ? ['format', 'name', 'algorithm', 'files', 'release'] : ['format', 'name', 'algorithm', 'files']) ||
    !manifest.files.every(file => file && exactKeys(file, ['path', 'size', 'sha256']) && safePath(file.path) &&
      file.path.toLowerCase() !== MANIFEST_PATH.toLowerCase() &&
      Number.isSafeInteger(file.size) && file.size >= 0 && /^[a-f0-9]{64}$/.test(file.sha256))) {
    throw new Error('No se puede firmar un manifiesto no válido o una clave bloqueada.');
  }
  const manifestPaths = manifest.files.map(file => file.path.toLowerCase());
  if (new Set(manifestPaths).size !== manifestPaths.length ||
    manifest.files.reduce((sum, file) => sum + file.size, 0) > MAX_BYTES || !validPublicJwk(key.publicKeyJwk)) {
    throw new Error('No se puede firmar un manifiesto no válido o una clave bloqueada.');
  }
  if (manifest.release) validateRelease(manifest.release);
  const publicKey = key.publicKeyJwk;
  const signature = await cryptoApi().subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key.privateKey,
    encoder.encode(`NODUSTUDIO-MANIFEST-v1\n${canonicalManifest(manifest)}`)
  );
  return {
    format: FORMAT,
    manifest,
    signer: { algorithm: 'ECDSA-P256-SHA256', publicKey, fingerprint: await fingerprint(publicKey) },
    signature: bytesToBase64(new Uint8Array(signature))
  };
}

export async function verifyManifest(envelope, files) {
  try {
    if (!envelope || envelope.format !== FORMAT || envelope.manifest?.format !== FORMAT ||
      envelope.manifest.algorithm !== 'SHA-256' || !Array.isArray(envelope.manifest.files) ||
      envelope.manifest.files.length < 1 || envelope.manifest.files.length > MAX_FILES ||
      typeof envelope.manifest.name !== 'string' || envelope.manifest.name.length > 100 ||
      !exactKeys(envelope.manifest, envelope.manifest.release
        ? ['format', 'name', 'algorithm', 'files', 'release']
        : ['format', 'name', 'algorithm', 'files']) ||
      !exactKeys(envelope, ['format', 'manifest', 'signer', 'signature']) ||
      !exactKeys(envelope.signer, ['algorithm', 'publicKey', 'fingerprint']) ||
      envelope.signer.algorithm !== 'ECDSA-P256-SHA256' || !validPublicJwk(envelope.signer.publicKey) ||
      !/^[a-f0-9]{64}$/.test(envelope.signer.fingerprint)) {
      return { valid: false, reason: 'El manifiesto firmado tiene un formato no compatible.' };
    }
    if (envelope.manifest.release) validateRelease(envelope.manifest.release);
    validateFiles(files);
    const actualByPath = new Map(files.map(file => [file.path.toLowerCase(), file]));
    const expectedPaths = new Set();
    for (const item of envelope.manifest.files) {
      if (!item || !safePath(item.path) || item.path.toLowerCase() === MANIFEST_PATH.toLowerCase() ||
        !Number.isSafeInteger(item.size) || item.size < 0 || !/^[a-f0-9]{64}$/.test(item.sha256) ||
        expectedPaths.has(item.path.toLowerCase())) {
        return { valid: false, reason: 'El manifiesto contiene entradas no válidas o repetidas.' };
      }
      expectedPaths.add(item.path.toLowerCase());
      const actual = actualByPath.get(item.path.toLowerCase());
      if (!actual) return { valid: false, reason: `Falta el archivo ${item.path}.` };
      const bytes = actual.bytes instanceof Uint8Array ? actual.bytes : encoder.encode(actual.text);
      if (bytes.length !== item.size || await digestHex(bytes) !== item.sha256) {
        return { valid: false, reason: `El archivo ${item.path} cambió desde que se firmó.` };
      }
    }
    if (expectedPaths.size !== actualByPath.size) return { valid: false, reason: 'El paquete contiene archivos adicionales que no están en el manifiesto.' };
    const api = cryptoApi();
    const publicKey = await api.subtle.importKey('jwk', envelope.signer.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const signature = base64ToBytes(envelope.signature, 200);
    const valid = await api.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' }, publicKey, signature,
      encoder.encode(`NODUSTUDIO-MANIFEST-v1\n${canonicalManifest(envelope.manifest)}`)
    );
    const actualFingerprint = await fingerprint(envelope.signer.publicKey);
    if (actualFingerprint !== envelope.signer.fingerprint) return { valid: false, reason: 'La huella de la clave pública no coincide.' };
    return { valid, reason: valid ? '' : 'La firma digital no es válida.', fingerprint: actualFingerprint, name: envelope.manifest.name };
  } catch (error) {
    return { valid: false, reason: error?.message || 'No se pudo verificar el paquete.' };
  }
}

export async function signerTrust(envelope, trustedSigners = []) {
  try {
    const jwk = envelope?.signer?.publicKey;
    if (envelope?.signer?.algorithm !== 'ECDSA-P256-SHA256' || !validPublicJwk(jwk)) {
      return { status: 'invalid', fingerprint: '', label: '' };
    }
    const actual = await fingerprint(jwk);
    if (actual !== envelope.signer.fingerprint) return { status: 'invalid', fingerprint: actual, label: '' };
    const record = Array.isArray(trustedSigners)
      ? trustedSigners.find(item => item?.fingerprint === actual)
      : null;
    if (!record) return { status: 'unknown', fingerprint: actual, label: '' };
    return {
      status: record.status === 'revoked' ? 'revoked' : 'trusted',
      fingerprint: actual,
      label: String(record.label || '')
    };
  } catch {
    return { status: 'invalid', fingerprint: '', label: '' };
  }
}

function validateLicensePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Los datos de licencia no son válidos.');
  if (typeof payload.product !== 'string' || typeof payload.holder !== 'string' ||
    !Array.isArray(payload.permissions) || payload.permissions.some(value => typeof value !== 'string') ||
    !(payload.expiresAt == null || typeof payload.expiresAt === 'string')) {
    throw new Error('Los datos de licencia no son válidos.');
  }
  const product = String(payload.product || '').trim();
  const holder = String(payload.holder || '').trim();
  const permissions = Array.isArray(payload.permissions) ? [...new Set(payload.permissions.map(value => String(value).trim()).filter(Boolean))] : [];
  const expiresAt = payload.expiresAt == null || payload.expiresAt === '' ? null : String(payload.expiresAt);
  const parsedExpiry = expiresAt ? new Date(`${expiresAt}T00:00:00Z`) : null;
  if (!product || product.length > 100 || !holder || holder.length > 200 ||
    permissions.length > 20 || permissions.some(value => value.length > 80) ||
    (expiresAt && (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt) ||
      !Number.isFinite(parsedExpiry.getTime()) || parsedExpiry.toISOString().slice(0, 10) !== expiresAt))) {
    throw new Error('Indica un producto, titular, permisos válidos y una fecha de expiración YYYY-MM-DD opcional.');
  }
  return { format: 'nodustudio-license-v1', product, holder, permissions, expiresAt };
}

function canonicalLicense(license) {
  return json({
    format: license.format,
    product: license.product,
    holder: license.holder,
    permissions: license.permissions,
    expiresAt: license.expiresAt,
    issuedAt: license.issuedAt,
    licenseId: license.licenseId
  });
}

export async function signLicense(payload, key) {
  if (!key?.privateKey || !key?.publicKeyJwk) throw new Error('Desbloquea una clave de firma antes de crear una licencia.');
  const license = {
    ...validateLicensePayload(payload),
    issuedAt: new Date().toISOString(),
    licenseId: randomId()
  };
  const signature = await cryptoApi().subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key.privateKey,
    encoder.encode(`NODUSTUDIO-LICENSE-v1\n${canonicalLicense(license)}`)
  );
  return {
    format: 'nodustudio-signed-license-v1',
    license,
    signer: { algorithm: 'ECDSA-P256-SHA256', publicKey: key.publicKeyJwk, fingerprint: await fingerprint(key.publicKeyJwk) },
    signature: bytesToBase64(new Uint8Array(signature))
  };
}

export async function verifyLicense(envelope, { now = new Date() } = {}) {
  try {
    if (!envelope || envelope.format !== 'nodustudio-signed-license-v1' ||
      !exactKeys(envelope, ['format', 'license', 'signer', 'signature']) ||
      !exactKeys(envelope.signer, ['algorithm', 'publicKey', 'fingerprint']) ||
      envelope.signer.algorithm !== 'ECDSA-P256-SHA256' || !validPublicJwk(envelope.signer.publicKey) ||
      !/^[a-f0-9]{64}$/.test(envelope.signer.fingerprint)) {
      return { valid: false, reason: 'El archivo no contiene una licencia firmada compatible.' };
    }
    const license = validateLicensePayload(envelope.license);
    const body = envelope.license;
    if (!exactKeys(body, ['format', 'product', 'holder', 'permissions', 'expiresAt', 'issuedAt', 'licenseId'])) {
      return { valid: false, reason: 'La licencia contiene campos no firmados.' };
    }
    if (typeof body.issuedAt !== 'string' || !Number.isFinite(Date.parse(body.issuedAt)) ||
      typeof body.licenseId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.licenseId)) {
      return { valid: false, reason: 'La licencia no tiene fecha o identificador válidos.' };
    }
    if (license.expiresAt && Date.parse(`${license.expiresAt}T23:59:59.999Z`) < now.getTime()) {
      return { valid: false, reason: 'La licencia firmada ha expirado.' };
    }
    const publicJwk = envelope.signer.publicKey;
    const api = cryptoApi();
    const publicKey = await api.subtle.importKey('jwk', publicJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const signature = base64ToBytes(envelope.signature, 200);
    const valid = await api.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' }, publicKey, signature,
      encoder.encode(`NODUSTUDIO-LICENSE-v1\n${canonicalLicense(body)}`)
    );
    const actualFingerprint = await fingerprint(publicJwk);
    if (actualFingerprint !== envelope.signer.fingerprint) return { valid: false, reason: 'La huella de la clave pública no coincide.' };
    return { valid, reason: valid ? '' : 'La firma de la licencia no es válida.', fingerprint: actualFingerprint, license: body };
  } catch (error) {
    return { valid: false, reason: error?.message || 'No se pudo verificar la licencia.' };
  }
}

export const INTEGRITY_MANIFEST_PATH = MANIFEST_PATH;
export const SIGNING_KEY_FORMAT = KEY_FORMAT;
export const SIGNING_KEY_ITERATIONS = PBKDF2_ITERATIONS;
