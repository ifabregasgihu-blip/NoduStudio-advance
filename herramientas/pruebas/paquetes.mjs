import { webcrypto } from 'node:crypto';
import {
  createManifest, createSigningKey, encryptSigningKey, unlockSigningKey,
  signManifest, verifyManifest, signLicense, verifyLicense, signerTrust
} from '../../paquetes/integridad.js';
import { crearZip, leerZip } from '../../plataforma/zip.js';

if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;
let ok = 0;
const T = (condition, message) => {
  if (!condition) { console.error('FALLA:', message); process.exitCode = 1; }
  else ok++;
};
const files = [
  { path: 'index.html', text: '<title>NoduStudio</title>' },
  { path: 'assets/logo.bin', bytes: new Uint8Array([0, 1, 2, 255]) }
];
const manifest = await createManifest(files, 'Demo');
T(manifest.algorithm === 'SHA-256' && manifest.files.length === 2 && manifest.files.every(file => /^[a-f0-9]{64}$/.test(file.sha256)), 'genera un manifiesto con hashes SHA-256 para texto y binarios');
T(manifest.files[0].path === 'assets/logo.bin', 'ordena las entradas de forma estable');
T((await createManifest([{ path: 'a.txt', text: 'abc' }])).files[0].sha256 === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256 coincide con un vector de referencia');
const releaseManifest = await createManifest(files, 'Release', { version: '1.2.3-beta.1', channel: 'beta', environment: 'staging' });
let invalidRelease = false;
try { await createManifest(files, 'Invalid', { version: 'v1', channel: 'preview', environment: 'production' }); } catch { invalidRelease = true; }
T(releaseManifest.release.version === '1.2.3-beta.1' && invalidRelease, 'manifiestos firmados aceptan release versionado y rechazan políticas inválidas');

const key = await createSigningKey();
const encrypted = await encryptSigningKey(key.privateKey, 'frase secreta extensa 123');
T(encrypted.format === 'nodustudio-encrypted-signing-key-v1' && encrypted.ciphertext && encrypted.iterations >= 300_000, 'exporta la clave privada solo cifrada con PBKDF2 y AES-GCM');
T(!Object.hasOwn(encrypted.publicKey, 'd') && !Object.hasOwn(encrypted, 'privateKey'), 'el archivo exportado no incluye componentes privados sin cifrar');
const unlocked = await unlockSigningKey(encrypted, 'frase secreta extensa 123');
T(unlocked.fingerprint === key.fingerprint, 'desbloquea la clave y verifica que el par criptográfico coincide');
let badPassword = false;
try { await unlockSigningKey(encrypted, 'contraseña equivocada'); } catch { badPassword = true; }
T(badPassword, 'rechaza una contraseña incorrecta sin filtrar detalles criptográficos');
let weakPassword = false;
try { await encryptSigningKey(key.privateKey, 'corta'); } catch { weakPassword = true; }
T(weakPassword, 'rechaza contraseñas débiles al exportar la clave');

const signed = await signManifest(manifest, unlocked);
const verified = await verifyManifest(signed, files);
T(verified.valid && verified.fingerprint === key.fingerprint, 'verifica la firma ECDSA y devuelve la huella pública');
const trusted = await signerTrust(signed, []);
const trustedMatch = await signerTrust(signed, [{ fingerprint: key.fingerprint, label: 'release-team', status: 'trusted' }]);
const revoked = await signerTrust(signed, [{ fingerprint: key.fingerprint, label: 'release-team', status: 'revoked' }]);
T(trusted.status === 'unknown' && trustedMatch.status === 'trusted' && revoked.status === 'revoked', 'el paquete distingue firmantes desconocidos, confiables y revocados');
const packageZip = crearZip([
  ...files.map(file => ({ ruta: file.path, datos: file.bytes || file.text })),
  { ruta: 'META-INF/nodustudio/manifest.json', datos: JSON.stringify(signed) }
]);
const unpacked = await leerZip(packageZip, { maxArchivos: 501, maxArchivo: 8 * 1024 * 1024, maxTotal: 9 * 1024 * 1024 });
const zipManifest = JSON.parse(new TextDecoder().decode(unpacked.entradas.find(entry => entry.ruta === 'META-INF/nodustudio/manifest.json').datos));
T(unpacked.omitidos.length === 0 && (await verifyManifest(zipManifest, unpacked.entradas.filter(entry => entry.ruta !== 'META-INF/nodustudio/manifest.json').map(entry => ({ path: entry.ruta, bytes: entry.datos })))).valid,
  'el ZIP empaquetado con el manifiesto se lee y verifica de extremo a extremo');
T(!(await verifyManifest(signed, [{ ...files[0], text: 'modified' }, files[1]])).valid, 'detecta archivos alterados después de firmar');
T(!(await verifyManifest(signed, [...files, { path: 'extra.txt', text: 'extra' }])).valid, 'rechaza archivos adicionales no incluidos en el manifiesto');
const changedEnvelope = structuredClone(signed);
changedEnvelope.manifest.name = 'Falsificado';
T(!(await verifyManifest(changedEnvelope, files)).valid, 'detecta cambios en metadatos firmados');
const extraManifestField = structuredClone(signed);
extraManifestField.manifest.untrusted = true;
T(!(await verifyManifest(extraManifestField, files)).valid, 'rechaza campos extra que no forman parte del manifiesto canónico');
let unsafePath = false;
try { await createManifest([{ path: '../secret.txt', text: 'x' }]); } catch { unsafePath = true; }
T(unsafePath, 'rechaza rutas de paquete que intentan salir de la raíz');
let reservedPath = false;
try { await createManifest([{ path: 'META-INF/nodustudio/manifest.json', text: 'spoof' }]); } catch { reservedPath = true; }
T(reservedPath, 'reserva la ruta interna del manifiesto para impedir suplantaciones');
let tooManyFiles = false;
try { await createManifest(Array.from({ length: 501 }, (_, i) => ({ path: `f${i}`, text: '' }))); } catch { tooManyFiles = true; }
T(tooManyFiles, 'aplica el límite de cantidad de archivos antes de firmar');

const license = await signLicense({
  product: 'NoduStudio', holder: 'Demo User', permissions: ['commercial', 'redistribution'],
  expiresAt: '2099-12-31'
}, unlocked);
const validLicense = await verifyLicense(license, { now: new Date('2026-01-01T00:00:00Z') });
T(validLicense.valid && validLicense.license.holder === 'Demo User' && validLicense.fingerprint === key.fingerprint, 'firma y verifica una licencia legible con expiración opcional');
const alteredLicense = structuredClone(license);
alteredLicense.license.holder = 'Other User';
T(!(await verifyLicense(alteredLicense)).valid, 'rechaza licencias alteradas después de firmarlas');
const extraLicenseField = structuredClone(license);
extraLicenseField.license.privilege = 'admin';
T(!(await verifyLicense(extraLicenseField)).valid, 'rechaza campos de licencia que no están firmados');
T(!(await verifyLicense(license, { now: new Date('2100-01-01T00:00:00Z') })).valid, 'marca como inválida una licencia firmada expirada');
let invalidLicense = false;
try { await signLicense({ product: '', holder: 'User', permissions: [] }, unlocked); } catch { invalidLicense = true; }
T(invalidLicense, 'no firma licencias sin producto ni datos requeridos');
let invalidDate = false;
try { await signLicense({ product: 'NoduStudio', holder: 'User', permissions: [], expiresAt: '2026-02-31' }, unlocked); } catch { invalidDate = true; }
T(invalidDate, 'rechaza fechas de expiración imposibles');
console.log(`paquetes.mjs: ${ok} comprobaciones OK.`);
