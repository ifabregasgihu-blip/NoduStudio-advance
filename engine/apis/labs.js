import {
  createNetlifySite, deployGitHubPages, deployNetlify, inspectGitHubPages, inspectNetlifySite
} from '../../labs/publishers.js';
import { signerTrust, verifyManifest } from '../../paquetes/integridad.js';

const MAX_PROJECT_FILES = 500;
const MAX_PROJECT_BYTES = 8 * 1024 * 1024;
const META_FILE = '.nodustudio.json';
const SECRET_PATH = /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|credentials\.json|id_(?:rsa|ed25519)|[^/]+\.(?:pem|key|p12|pfx))$/i;
const SECRET_VALUE = /(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|nfp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{24,}|sk-[A-Za-z0-9_-]{24,})/;

function linea(text, index) {
  return text.slice(0, index).split('\n').length;
}

function rutaRelativa(path, root) {
  const prefix = `${root}/`;
  if (typeof path !== 'string' || !path.startsWith(prefix)) return null;
  const relative = path.slice(prefix.length).replace(/\\/g, '/');
  if (!relative || relative.startsWith('/') || relative.split('/').some(part => !part || part === '.' || part === '..')) return null;
  return relative;
}

function referenciaLocal(reference) {
  const value = String(reference || '').trim();
  if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return null;
  let path;
  try { path = decodeURIComponent(value.split(/[?#]/, 1)[0]).replace(/\\/g, '/'); }
  catch { return ''; }
  return path;
}

function resolverReferencia(origen, reference) {
  const path = referenciaLocal(reference);
  if (path === null) return null;
  if (!path) return '';
  if (path === '/') return 'index.html';
  const parts = path.startsWith('/') ? [] : origen.split('/').slice(0, -1);
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!parts.length) return '';
      parts.pop();
    } else parts.push(part);
  }
  const resolved = parts.join('/');
  return path.endsWith('/') ? resolved ? `${resolved}/` : 'index.html' : resolved;
}

function analizarProyecto(project, { maxBytes = MAX_PROJECT_BYTES, maxFiles = MAX_PROJECT_FILES } = {}) {
  const issues = [], files = [], paths = new Map();
  const add = (severity, code, path = '', lineNumber = 1) => {
    issues.push({ severity, code, path, line: lineNumber });
  };
  if (!project || typeof project.carpeta !== 'string' || !Array.isArray(project.archivos)) {
    return {
      project: null, files,
      issues: [{ severity: 'error', code: 'invalid-project', path: '', line: 1 }],
      totalBytes: 0, counts: { error: 1, warning: 0 }, publishable: false
    };
  }

  for (const document of project.archivos) {
    if (!document || document.deleted || typeof document.text !== 'string') continue;
    const path = rutaRelativa(document.name, project.carpeta);
    if (!path || path === META_FILE) {
      if (path !== META_FILE) add('error', 'unsafe-path', String(document.name || ''), 1);
      continue;
    }
    if (paths.has(path.toLowerCase())) add('error', 'duplicate-path', path, 1);
    paths.set(path.toLowerCase(), path);
    const size = new TextEncoder().encode(document.text).length;
    files.push({ path, text: document.text, size });
  }

  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (!files.length) add('error', 'empty-project');
  if (files.length > maxFiles) add('error', 'too-many-files');
  if (totalBytes > maxBytes) add('error', 'project-too-large');
  for (const file of files) {
    if (SECRET_PATH.test(file.path) || SECRET_VALUE.test(file.text)) add('error', 'possible-secret', file.path, 1);
  }

  const fileMap = new Map(files.map(file => [file.path, file]));
  const lowerMap = new Map(files.map(file => [file.path.toLowerCase(), file.path]));
  const entry = fileMap.get('index.html');
  if (!entry) add('error', 'missing-entry', 'index.html', 1);

  const pages = new Map();
  for (const file of files) {
    if (!/\.html?$/i.test(file.path)) continue;
    const ids = new Map();
    for (const match of file.text.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gi)) {
      const id = match[2];
      if (ids.has(id)) add('warning', 'duplicate-id', file.path, linea(file.text, match.index));
      ids.set(id, true);
    }
    pages.set(file.path, { ids, links: [] });
  }

  const checkReference = (file, reference, index, isLink = false) => {
    const value = String(reference || '').trim();
    const fragmentAt = value.indexOf('#');
    const fragment = fragmentAt < 0 ? '' : value.slice(fragmentAt + 1);
    const route = fragmentAt < 0 ? value : value.slice(0, fragmentAt);
    const routePath = route.split('?')[0];
    const target = routePath ? resolverReferencia(file.path, routePath) : file.path;
    if (target === null) return;
    if (!target) { add('error', 'unsafe-reference', file.path, linea(file.text, index)); return; }
    const resolved = target.endsWith('/') ? `${target}index.html` : target;
    const exists = fileMap.has(target) || fileMap.has(resolved);
    if (!exists) {
      const actual = lowerMap.get(resolved.toLowerCase()) || lowerMap.get(target.toLowerCase());
      add('error', actual ? 'case-mismatch' : 'missing-reference', file.path, linea(file.text, index));
      return;
    }
    if (fragment) {
      let anchor;
      try { anchor = decodeURIComponent(fragment); }
      catch { anchor = fragment; }
      if (!pages.get(resolved)?.ids.has(anchor)) add('error', 'missing-anchor', file.path, linea(file.text, index));
    }
    if (isLink && pages.has(resolved)) pages.get(file.path)?.links.push(resolved);
  };

  for (const file of files) {
    if (/\.html?$/i.test(file.path)) {
      if (!/<title(?:\s[^>]*)?>[\s\S]*?<\/title\s*>/i.test(file.text)) add('warning', 'missing-title', file.path, 1);
      if (!/<meta\b[^>]*name\s*=\s*["']viewport["']/i.test(file.text)) add('warning', 'missing-viewport', file.path, 1);
      if (!/<html\b[^>]*\blang\s*=/i.test(file.text)) add('warning', 'missing-language', file.path, 1);
      const images = /<img\b[^>]*>/gi;
      for (const match of file.text.matchAll(images)) {
        if (!/\balt\s*=/i.test(match[0])) add('warning', 'image-alt', file.path, linea(file.text, match.index));
      }
      const labels = new Set([...file.text.matchAll(/<label\b[^>]*\bfor\s*=\s*(["'])(.*?)\1/gi)].map(match => match[2]));
      const controls = /<(input|select|textarea)\b[^>]*>/gi;
      for (const match of file.text.matchAll(controls)) {
        if (/\btype\s*=\s*["']hidden["']/i.test(match[0])) continue;
        const id = match[0].match(/\bid\s*=\s*(["'])(.*?)\1/i)?.[2];
        const wrapped = new RegExp(`<label\\b[^>]*>[\\s\\S]*?${match[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?<\\/label\\s*>`, 'i').test(file.text);
        if (!/\baria-label\s*=\s*["'][^"']+["']/i.test(match[0]) &&
          !/\baria-labelledby\s*=\s*["'][^"']+["']/i.test(match[0]) && !(id && labels.has(id)) && !wrapped) {
          add('warning', 'unlabeled-control', file.path, linea(file.text, match.index));
        }
      }
      const refs = /\b(src|href|poster)\s*=\s*(["'])(.*?)\2/gi;
      for (const match of file.text.matchAll(refs)) {
        const tagStart = file.text.lastIndexOf('<', match.index);
        const tagEnd = file.text.indexOf('>', match.index);
        const tag = tagStart >= 0 && tagEnd >= 0 ? file.text.slice(tagStart, tagEnd + 1) : '';
        checkReference(file, match[3], match.index, match[1].toLowerCase() === 'href' && /^<(?:a|area)\b/i.test(tag));
      }
    }
    if (/\.css$/i.test(file.path)) {
      const refs = /url\(\s*(?:(["'])(.*?)\1|([^)]*?))\s*\)/gi;
      for (const match of file.text.matchAll(refs)) checkReference(file, match[2] ?? match[3], match.index);
    }
    if (/\.(?:m?js|ts)$/i.test(file.path)) {
      const refs = /(?:\bfrom\s*|\bimport\s*\(\s*)["']([^"']+)["']/g;
      for (const match of file.text.matchAll(refs)) {
        if (!match[1].startsWith('.')) continue;
        const target = resolverReferencia(file.path, match[1]);
        if (!target) { add('error', 'unsafe-reference', file.path, linea(file.text, match.index)); continue; }
        const possible = [target, `${target}.js`, `${target}.mjs`, `${target}.json`, `${target}/index.js`];
        if (!possible.some(path => fileMap.has(path))) add('error', 'missing-reference', file.path, linea(file.text, match.index));
      }
    }
  }

  if (entry && pages.has(entry.path)) {
    const reachable = new Set([entry.path]), queue = [entry.path];
    while (queue.length) {
      for (const target of pages.get(queue.shift())?.links || []) {
        if (!reachable.has(target)) { reachable.add(target); queue.push(target); }
      }
    }
    for (const path of pages.keys()) {
      if (!reachable.has(path)) add('warning', 'unreachable-page', path, 1);
    }
  }

  const counts = issues.reduce((result, issue) => { result[issue.severity]++; return result; }, { error: 0, warning: 0 });
  return {
    project: { id: project.carpeta, name: String(project.nombre || project.carpeta), principal: String(project.principal || 'index.html') },
    files,
    issues,
    totalBytes,
    pages: [...pages.keys()].map(path => ({ path, reachable: path === 'index.html' || !entry || !pages.has(entry.path) ? true : !issues.some(issue => issue.code === 'unreachable-page' && issue.path === path) })),
    counts,
    publishable: counts.error === 0 && !!entry && files.length <= maxFiles && totalBytes <= maxBytes
  };
}

function aplicarComprobaciones(report, checks = []) {
  const issues = [...report.issues];
  for (const check of checks) {
    const file = report.files.find(item => item.path === check.path);
    if (!file) {
      issues.push({ severity: 'error', code: 'check-file-missing', path: check.path, line: 1, checkName: check.name });
      continue;
    }
    if (check.mustContain && !file.text.includes(check.mustContain)) {
      issues.push({ severity: 'error', code: 'check-required-text', path: check.path, line: 1, checkName: check.name });
    }
    if (check.mustNotContain && file.text.includes(check.mustNotContain)) {
      issues.push({ severity: 'error', code: 'check-forbidden-text', path: check.path, line: 1, checkName: check.name });
    }
  }
  const counts = issues.reduce((result, issue) => { result[issue.severity]++; return result; }, { error: 0, warning: 0 });
  return { ...report, issues, counts, checks: checks.length, publishable: report.publishable && counts.error === 0 };
}

function sameReview(current, reviewed) {
  if (!reviewed || !Array.isArray(reviewed.files) || !Array.isArray(reviewed.issues)) return false;
  const fileKey = files => JSON.stringify(files.map(file => [file.path, file.text]));
  const issueKey = issues => JSON.stringify(issues.map(({ severity, code, path, line, message, checkName }) => [severity, code, path, line, message || '', checkName || '']));
  return fileKey(current.files) === fileKey(reviewed.files) && issueKey(current.issues) === issueKey(reviewed.issues);
}

export { MAX_PROJECT_BYTES, MAX_PROJECT_FILES, analizarProyecto, aplicarComprobaciones, resolverReferencia };

export default {
  init(app) {
    const archivos = app.use('archivos');
    const creador = app.use('creador');
    const datos = () => app.use('datos');
    const checksKey = projectId => `labs:checks:${projectId}`;
    const historyKey = projectId => `labs:deployments:${projectId}`;
    const signersKey = 'labs:trusted-signers';
    const profilesKey = projectId => `labs:release-profiles:${projectId}`;
    const readHistory = async projectId => {
      const value = await datos().kvGet(historyKey(projectId), []);
      if (!Array.isArray(value) || value.some(record => !record || typeof record !== 'object' ||
        typeof record.id !== 'string' || !['netlify', 'github'].includes(record.provider) ||
        !record.destination || typeof record.destination !== 'object' || !Array.isArray(record.files) ||
        record.files.length > MAX_PROJECT_FILES || record.files.some(file => !file || typeof file.path !== 'string' || typeof file.text !== 'string'))) {
        throw new Error('El formato del historial local de publicaciones no es válido.');
      }
      return value.slice(0, 3);
    };
    const getChecks = async projectId => {
      const store = datos();
      if (!store?.kvGet) throw new Error('El almacenamiento local de Labs no está disponible.');
      const value = await store.kvGet(checksKey(projectId), []);
      if (!Array.isArray(value) || value.length > 20 || value.some(check =>
        !check || typeof check.id !== 'string' || typeof check.name !== 'string' ||
        typeof check.path !== 'string' || typeof check.mustContain !== 'string' ||
        typeof check.mustNotContain !== 'string' || check.name.length > 80 ||
        check.mustContain.length > 200 || check.mustNotContain.length > 200
      )) throw new Error('El formato de las comprobaciones guardadas no es válido.');
      return value;
    };
    const getTrustedSigners = async () => {
      const value = await datos().kvGet(signersKey, []);
      if (!Array.isArray(value) || value.length > 100 || value.some(record =>
        !record || !/^[a-f0-9]{64}$/.test(record.fingerprint) ||
        typeof record.label !== 'string' || record.label.length > 100 ||
        !['trusted', 'revoked'].includes(record.status) ||
        typeof record.createdAt !== 'string'
      )) throw new Error('El registro local de firmantes confiables no es válido.');
      return value;
    };
    const getReleaseProfiles = async projectId => {
      const value = await datos().kvGet(profilesKey(projectId), []);
      if (!Array.isArray(value) || value.length > 20 || value.some(profile =>
        !profile || typeof profile.id !== 'string' || typeof profile.name !== 'string' ||
        !['netlify', 'github'].includes(profile.provider) ||
        !['production', 'staging', 'preview'].includes(profile.environment) ||
        !['stable', 'beta', 'preview'].includes(profile.channel) ||
        typeof profile.version !== 'string' || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/.test(profile.version) ||
        (profile.channel === 'preview' && profile.environment === 'production') ||
        !profile.destination || typeof profile.destination !== 'object'
      )) throw new Error('Los perfiles de publicación guardados no tienen un formato válido.');
      return value;
    };
    async function saveTrustedSigner({ fingerprint, label, independentlyVerified } = {}) {
      const key = String(fingerprint || '').trim().toLowerCase();
      const name = String(label || '').trim().slice(0, 100);
      if (!/^[a-f0-9]{64}$/.test(key) || !name || independentlyVerified !== true) {
        throw new Error('Indica la huella SHA-256, una etiqueta y confirma que la comparaste por un canal independiente.');
      }
      const records = await getTrustedSigners();
      const prior = records.find(item => item.fingerprint === key);
      if (prior?.status === 'revoked') throw new Error('Este firmante fue revocado y no se puede volver a confiar sin eliminar primero la revocación.');
      const record = { fingerprint: key, label: name, status: 'trusted', createdAt: prior?.createdAt || new Date().toISOString() };
      await datos().kvSet(signersKey, [record, ...records.filter(item => item.fingerprint !== key)].slice(0, 100));
      return record;
    }
    async function revokeTrustedSigner(fingerprint) {
      const key = String(fingerprint || '').trim().toLowerCase();
      const records = await getTrustedSigners();
      const prior = records.find(item => item.fingerprint === key);
      if (!prior) return false;
      await datos().kvSet(signersKey, records.map(item => item.fingerprint === key
        ? { ...item, status: 'revoked', revokedAt: new Date().toISOString() }
        : item));
      return true;
    }
    async function forgetTrustedSigner(fingerprint) {
      const key = String(fingerprint || '').trim().toLowerCase();
      const records = await getTrustedSigners();
      if (!records.some(item => item.fingerprint === key)) return false;
      await datos().kvSet(signersKey, records.filter(item => item.fingerprint !== key));
      return true;
    }
    const trustedSigners = () => getTrustedSigners();
    async function checkSigner(envelope) {
      return signerTrust(envelope, await getTrustedSigners());
    }
    async function projects() {
      return (await creador.proyectos())
        .filter(project => project.tipo === 'web')
        .map(({ carpeta, nombre, principal, principalId, archivos: projectFiles }) => ({
          id: carpeta, name: nombre, principal, principalId, files: projectFiles.length
        }));
    }
    async function inspect(projectId) {
      const project = (await creador.proyectos()).find(item => item.carpeta === projectId && item.tipo === 'web');
      if (!project) throw new Error('El proyecto web seleccionado ya no existe.');
      const files = (await archivos.lista()).filter(file => !file.deleted && file.name.startsWith(`${project.carpeta}/`));
      const report = analizarProyecto({ ...project, archivos: files });
      return aplicarComprobaciones(report, await getChecks(projectId));
    }
    async function saveCheck(projectId, value) {
      const report = await inspect(projectId);
      if (!value || typeof value !== 'object') throw new Error('La comprobación no es válida.');
      const name = String(value.name || '').trim().slice(0, 80);
      const path = String(value.path || '');
      const mustContain = String(value.mustContain || '').slice(0, 200);
      const mustNotContain = String(value.mustNotContain || '').slice(0, 200);
      if (!name || !report.files.some(file => file.path === path) || (!mustContain && !mustNotContain)) {
        throw new Error('Indica un nombre, un archivo del proyecto y al menos un texto que comprobar.');
      }
      const checks = await getChecks(projectId);
      if (checks.length >= 20) throw new Error('Un proyecto puede guardar hasta 20 comprobaciones.');
      const check = {
        id: globalThis.crypto?.randomUUID?.() || `check-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name, path, mustContain, mustNotContain
      };
      const store = datos();
      await store.kvSet(checksKey(projectId), [...checks, check]);
      return check;
    }
    async function deleteCheck(projectId, checkId) {
      const checks = await getChecks(projectId);
      const next = checks.filter(check => check.id !== checkId);
      if (next.length === checks.length) return false;
      await datos().kvSet(checksKey(projectId), next);
      return true;
    }
    const listChecks = projectId => getChecks(projectId);
    async function exportChecks(projectId) {
      const checks = await getChecks(projectId);
      if (!checks.length) return null;
      return { format: 'nodustudio-check-suite-v1', checks: checks.map(({ name, path, mustContain, mustNotContain }) => ({ name, path, mustContain, mustNotContain })) };
    }
    async function importChecks(projectId, suite) {
      if (!suite || suite.format !== 'nodustudio-check-suite-v1' || !Array.isArray(suite.checks) ||
        !suite.checks.length || suite.checks.length > 20 || Object.keys(suite).some(key => !['format', 'checks'].includes(key))) {
        throw new Error('El archivo de pruebas guardadas no tiene un formato compatible.');
      }
      const report = await inspect(projectId);
      const existing = await getChecks(projectId);
      const known = new Set(existing.map(check => JSON.stringify([check.path, check.mustContain, check.mustNotContain])));
      const additions = [];
      for (const candidate of suite.checks) {
        if (!candidate || Object.keys(candidate).some(key => !['name', 'path', 'mustContain', 'mustNotContain'].includes(key)) ||
          typeof candidate.name !== 'string' || typeof candidate.path !== 'string' ||
          typeof candidate.mustContain !== 'string' || typeof candidate.mustNotContain !== 'string' ||
          !candidate.name.trim() || candidate.name.length > 80 ||
          candidate.mustContain.length > 200 || candidate.mustNotContain.length > 200 ||
          (!candidate.mustContain && !candidate.mustNotContain) ||
          !report.files.some(file => file.path === candidate.path)) {
          throw new Error('Una regla importada está incompleta o apunta a un archivo que no existe en el proyecto seleccionado.');
        }
        const key = JSON.stringify([candidate.path, candidate.mustContain, candidate.mustNotContain]);
        if (known.has(key)) continue;
        known.add(key);
        additions.push({
          id: globalThis.crypto?.randomUUID?.() || `check-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          name: candidate.name.trim(), path: candidate.path,
          mustContain: candidate.mustContain, mustNotContain: candidate.mustNotContain
        });
      }
      if (existing.length + additions.length > 20) throw new Error('Un proyecto puede guardar hasta 20 comprobaciones.');
      const merged = [...existing, ...additions];
      await datos().kvSet(checksKey(projectId), merged);
      return { added: additions.length, total: merged.length };
    }
    async function saveReleaseProfile(projectId, input = {}) {
      const project = (await creador.proyectos()).find(item => item.carpeta === projectId && item.tipo === 'web');
      if (!project) throw new Error('El proyecto web seleccionado ya no existe.');
      const name = String(input.name || '').trim().slice(0, 80);
      const provider = input.provider;
      const environment = input.environment;
      const channel = input.channel;
      const version = String(input.version || '').trim();
      if (!name || !['netlify', 'github'].includes(provider) ||
        !['production', 'staging', 'preview'].includes(environment) ||
        !['stable', 'beta', 'preview'].includes(channel) ||
        !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/.test(version) ||
        (channel === 'preview' && environment === 'production')) {
        throw new Error('El perfil requiere nombre, destino, versión semántica y una combinación válida de canal y entorno.');
      }
      const destination = provider === 'netlify'
        ? { siteId: String(input.destination?.siteId || '').trim() }
        : { owner: String(input.destination?.owner || '').trim(), repo: String(input.destination?.repo || '').trim() };
      if (provider === 'netlify' && !/^[A-Za-z0-9-]{4,80}$/.test(destination.siteId)) throw new Error('Indica un Site ID de Netlify válido para este perfil.');
      if (provider === 'github' &&
        (!/^[A-Za-z0-9-]{1,39}$/.test(destination.owner) ||
          !/^[A-Za-z0-9_.-]{1,100}$/.test(destination.repo) || ['.', '..'].includes(destination.repo))) {
        throw new Error('Indica un propietario y repositorio de GitHub válidos para este perfil.');
      }
      const profiles = await getReleaseProfiles(projectId);
      if (profiles.length >= 20) throw new Error('Un proyecto puede guardar hasta 20 perfiles de publicación.');
      const profile = {
        id: globalThis.crypto?.randomUUID?.() || `release-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name, provider, environment, channel, version, destination,
        createdAt: new Date().toISOString()
      };
      await datos().kvSet(profilesKey(projectId), [profile, ...profiles]);
      return profile;
    }
    const releaseProfiles = projectId => getReleaseProfiles(projectId);
    async function deleteReleaseProfile(projectId, profileId) {
      const profiles = await getReleaseProfiles(projectId);
      const next = profiles.filter(profile => profile.id !== profileId);
      if (next.length === profiles.length) return false;
      await datos().kvSet(profilesKey(projectId), next);
      return true;
    }
    async function deploymentHistory(projectId) {
      return (await readHistory(projectId)).map(({ files, ...record }) => ({
        ...record, snapshotAvailable: files.length > 0
      }));
    }
    async function reviewDeployment(projectId, deploymentId) {
      const history = await readHistory(projectId);
      const record = history.find(item => item.id === deploymentId);
      if (!record?.files?.length || !['netlify', 'github'].includes(record.provider)) {
        throw new Error('La copia local de esta publicación ya no está disponible.');
      }
      const project = (await creador.proyectos()).find(item => item.carpeta === projectId && item.tipo === 'web');
      if (!project) throw new Error('El proyecto web seleccionado ya no existe.');
      return analizarProyecto({
        ...project,
        archivos: record.files.map(file => ({ name: `${project.carpeta}/${file.path}`, text: file.text }))
      });
    }
    async function recordDeployment({ projectId, provider, destination, result, files, release } = {}) {
      if (!['netlify', 'github'].includes(provider) || !Array.isArray(files) || !files.length) {
        throw new Error('No se puede guardar el historial de esta publicación.');
      }
      if (provider === 'netlify' && !/^[A-Za-z0-9-]{4,80}$/.test(String(destination?.siteId || ''))) {
        throw new Error('No se puede guardar el historial de esta publicación.');
      }
      if (provider === 'github' &&
        (!/^[A-Za-z0-9-]{1,39}$/.test(String(destination?.owner || '')) ||
         !/^[A-Za-z0-9_.-]{1,100}$/.test(String(destination?.repo || '')) ||
         ['.', '..'].includes(String(destination?.repo || '')))) {
        throw new Error('No se puede guardar el historial de esta publicación.');
      }
      const history = await readHistory(projectId);
      const safeResult = provider === 'netlify'
        ? { id: String(result?.id || ''), state: String(result?.state || ''), url: String(result?.url || ''), ready: !!result?.ready }
        : { commit: String(result?.commit || ''), branch: String(result?.branch || ''), url: String(result?.url || ''), pageError: result?.pageError || null };
      const releaseInfo = release == null ? null : {
        version: String(release.version || '').slice(0, 40),
        channel: String(release.channel || ''),
        environment: String(release.environment || ''),
        profileName: String(release.profileName || '').slice(0, 80)
      };
      if (releaseInfo && (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/.test(releaseInfo.version) ||
        !['stable', 'beta', 'preview'].includes(releaseInfo.channel) ||
        !['production', 'staging', 'preview'].includes(releaseInfo.environment) ||
        (releaseInfo.channel === 'preview' && releaseInfo.environment === 'production'))) {
        throw new Error('No se puede registrar un canal, versión o entorno no válido.');
      }
      const record = {
        id: globalThis.crypto?.randomUUID?.() || `deployment-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        provider, createdAt: new Date().toISOString(),
        destination: provider === 'netlify'
          ? { siteId: String(destination?.siteId || '') }
          : { owner: String(destination?.owner || ''), repo: String(destination?.repo || '') },
        release: releaseInfo,
        result: safeResult,
        files: files.map(file => ({ path: file.path, text: file.text }))
      };
      const next = [record, ...(Array.isArray(history) ? history : [])].slice(0, 3);
      while (next.length > 1 && next.reduce((sum, item) => sum + (item.files || []).reduce((bytes, file) => bytes + new TextEncoder().encode(file.text).length, 0), 0) > 12 * 1024 * 1024) next.pop();
      await datos().kvSet(historyKey(projectId), next);
      return { ...record, snapshotAvailable: true };
    }
    async function recordStatusCheck(projectId, deploymentId, value = {}) {
      const history = await readHistory(projectId);
      const index = history.findIndex(item => item.id === deploymentId);
      if (index < 0) throw new Error('No se encontró esta publicación en el historial local.');
      const status = String(value.status || '').slice(0, 40);
      const detail = String(value.detail || '').replace(SECRET_VALUE, '[redacted]').slice(0, 300);
      const candidateUrl = String(value.url || '');
      let url = '';
      if (candidateUrl) {
        let parsed;
        try { parsed = new URL(candidateUrl); }
        catch { throw new Error('La comprobación de estado contiene datos no válidos.'); }
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || candidateUrl.length > 2000) {
          throw new Error('La comprobación de estado contiene datos no válidos.');
        }
        parsed.search = '';
        parsed.hash = '';
        url = parsed.href;
      }
      if (!status || url.length > 2000) {
        throw new Error('La comprobación de estado contiene datos no válidos.');
      }
      const updated = {
        ...history[index],
        lastStatus: { status, detail, url, checkedAt: new Date().toISOString() }
      };
      const next = history.slice();
      next[index] = updated;
      await datos().kvSet(historyKey(projectId), next);
      return { status, detail, url, checkedAt: updated.lastStatus.checkedAt };
    }

    async function importSignedPackage(projectId, envelope, files) {
      const packageCheck = await verifyManifest(envelope, files);
      if (!packageCheck.valid) throw new Error(packageCheck.reason || 'El paquete no supera la verificación criptográfica.');
      const trust = await checkSigner(envelope);
      if (trust.status === 'revoked') throw new Error('El firmante de este paquete está revocado en este dispositivo.');
      if (trust.status !== 'trusted') throw new Error('El firmante no está en la lista de confianza local. Verifica su huella por un canal independiente antes de importar.');
      const project = (await creador.proyectos()).find(item => item.carpeta === projectId && item.tipo === 'web');
      if (!project) throw new Error('El proyecto de destino no existe o no es un proyecto web.');
      const textFiles = [];
      let totalBytes = 0;
      for (const file of files) {
        const bytes = file.bytes instanceof Uint8Array
          ? file.bytes
          : typeof file.text === 'string' ? new TextEncoder().encode(file.text) : null;
        if (!bytes) throw new Error(`El archivo ${file.path} no contiene datos importables.`);
        totalBytes += bytes.byteLength;
        if (totalBytes > MAX_PROJECT_BYTES || textFiles.length >= MAX_PROJECT_FILES) {
          throw new Error('El paquete supera el límite de importación de Labs.');
        }
        let text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
        catch { throw new Error(`El archivo ${file.path} es binario o no contiene texto UTF-8 compatible con el IDE.`); }
        if (text.includes('\0')) throw new Error(`El archivo ${file.path} contiene datos binarios y no se puede importar al IDE.`);
        textFiles.push({ path: file.path, text });
      }
      const prefix = `${project.carpeta}/`;
      const current = await archivos.lista();
      const currentPaths = new Set(current.filter(file => !file.deleted).map(file => file.name.toLowerCase()));
      const conflicts = textFiles.filter(file => currentPaths.has(`${prefix}${file.path}`.toLowerCase()));
      if (conflicts.length) throw new Error(`La importación no modificó nada: ya existen ${conflicts.length} rutas del paquete en el proyecto destino.`);
      const created = [];
      try {
        for (const file of textFiles) {
          const doc = await archivos.nuevo({ nombre: `${prefix}${file.path}`, texto: file.text });
          if (!doc) throw new Error('No se pudo crear un archivo durante la importación.');
          created.push({ path: file.path, name: doc.name, id: doc.id });
        }
      } catch (error) {
        const rollbackFailures = [];
        for (const file of created.reverse()) {
          try { await archivos.borrar(file.id); }
          catch { rollbackFailures.push(file.path); }
        }
        if (rollbackFailures.length) {
          throw new Error(`La importación quedó incompleta; no se pudieron retirar estos archivos: ${rollbackFailures.join(', ')}.`);
        }
        throw error;
      }
      return {
        added: created.length,
        files: created,
        signer: trust,
        package: String(envelope.manifest.name || ''),
        release: envelope.manifest.release || null
      };
    }
    async function restoreDeployment({ projectId, deploymentId, token, reviewed, reviewedDestination, onProgress } = {}) {
      const history = await readHistory(projectId);
      const record = history.find(item => item.id === deploymentId);
      if (!record?.files?.length || !['netlify', 'github'].includes(record.provider)) throw new Error('La copia local de esta publicación ya no está disponible.');
      const currentReview = await reviewDeployment(projectId, deploymentId);
      if (!currentReview.publishable) throw new Error('La copia guardada no supera la revisión de seguridad y estructura.');
      if (!sameReview(currentReview, reviewed)) throw new Error('La copia guardada cambió desde la revisión. Revisa la publicación de nuevo.');
      const currentDestination = record.provider === 'netlify'
        ? { siteId: String(record.destination?.siteId || '') }
        : { owner: String(record.destination?.owner || ''), repo: String(record.destination?.repo || '') };
      if (JSON.stringify(currentDestination) !== JSON.stringify(reviewedDestination)) {
        throw new Error('El destino cambió desde la revisión. Revisa la publicación de nuevo.');
      }
      const result = record.provider === 'netlify'
        ? await deployNetlify({ token, siteId: record.destination.siteId, files: currentReview.files, onProgress })
        : await deployGitHubPages({ token, owner: record.destination.owner, repo: record.destination.repo, files: currentReview.files, onProgress });
      await recordDeployment({ projectId, provider: record.provider, destination: record.destination, result, files: currentReview.files, release: record.release });
      return { provider: record.provider, ...result };
    }
    async function publishNetlify({ projectId, token, siteId, reviewed, onProgress } = {}) {
      const report = await inspect(projectId);
      if (!report.publishable) throw new Error('Corrige los errores del diagnóstico antes de publicar.');
      if (!sameReview(report, reviewed)) throw new Error('El proyecto o sus comprobaciones cambiaron desde la revisión. Analiza el proyecto y revisa la publicación de nuevo.');
      return deployNetlify({ token, siteId, files: report.files, onProgress });
    }
    async function publishGitHubPages({ projectId, token, owner, repo, reviewed, onProgress } = {}) {
      const report = await inspect(projectId);
      if (!report.publishable) throw new Error('Corrige los errores del diagnóstico antes de publicar.');
      if (!sameReview(report, reviewed)) throw new Error('El proyecto o sus comprobaciones cambiaron desde la revisión. Analiza el proyecto y revisa la publicación de nuevo.');
      return deployGitHubPages({ token, owner, repo, files: report.files, onProgress });
    }
    return {
      projects, inspect, createNetlifySite, inspectNetlifySite, inspectGitHubPages, publishNetlify, publishGitHubPages,
      saveCheck, deleteCheck, listChecks, exportChecks, importChecks,
      trustedSigners, checkSigner, saveTrustedSigner, revokeTrustedSigner, forgetTrustedSigner,
      releaseProfiles, saveReleaseProfile, deleteReleaseProfile,
      deploymentHistory, recordDeployment, recordStatusCheck, reviewDeployment, restoreDeployment, importSignedPackage
    };
  }
};

