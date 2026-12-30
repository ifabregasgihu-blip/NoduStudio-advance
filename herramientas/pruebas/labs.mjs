import { analizarProyecto, aplicarComprobaciones, resolverReferencia } from '../../engine/apis/labs.js';
import {
  createNetlifySite, deployGitHubPages, deployNetlify, inspectGitHubPages, inspectNetlifySite
} from '../../labs/publishers.js';
import engineModule from '../../engine/engine.js';
import { MODULES } from '../../main.js';
import translations from '../../interfaz/i18n/labs.js';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { createManifest, createSigningKey, signManifest } from '../../paquetes/integridad.js';

if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;
let ok = 0;
const T = (condition, message) => {
  if (!condition) { console.error('FALLA:', message); process.exitCode = 1; }
  else ok++;
};
const makeResponse = (status, data = {}) => ({
  status, ok: status >= 200 && status < 300,
  json: async () => data
});
const projectFiles = [
  { path: 'index.html', text: '<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width"><title>Demo</title><link href="site.css"></head><body><img src="logo.png" alt="Logo"><script type="module" src="app.js"></script></body></html>' },
  { path: 'site.css', text: 'body { color: #123; }' },
  { path: 'logo.png', text: 'image' },
  { path: 'app.js', text: 'console.log("ok")' }
];
const fixture = files => ({
  carpeta: 'demo', nombre: 'Demo', tipo: 'web', principal: 'index.html',
  archivos: files.map(file => ({ name: `demo/${file.path}`, text: file.text }))
});

T(MODULES.some(([name, path]) => name === 'labs' && path === './labs/labs.js'), 'Labs está registrado como módulo activo');
T(resolverReferencia('pages/index.html', '../assets/site.css') === 'assets/site.css', 'diagnóstico resuelve referencias relativas');
T(resolverReferencia('index.html', '../../outside.css') === '', 'diagnóstico detecta escape de la raíz');
T(resolverReferencia('index.html', '/') === 'index.html' && resolverReferencia('index.html', './') === 'index.html', 'diagnóstico permite enlaces a la raíz del sitio');
T(analizarProyecto(null).counts.error === 1 && !analizarProyecto(null).publishable, 'diagnóstico devuelve un resultado consistente para proyectos inválidos');
const valid = analizarProyecto(fixture(projectFiles));
T(valid.publishable && valid.counts.error === 0 && valid.files.length === 4, 'proyecto web bien formado queda publicable');
const queryLink = analizarProyecto(fixture([{ ...projectFiles[0], text: projectFiles[0].text.replace('</body>', '<a href="?preview=1">Same page</a></body>') }, ...projectFiles.slice(1)]));
T(queryLink.publishable, 'las rutas con solo una query permanecen en la página actual');
const multipage = analizarProyecto(fixture([
  { path: 'index.html', text: '<html lang="es"><head><meta name="viewport" content="width=device-width"><title>Home</title></head><body><a href="pages/about.html#team">About</a><a href="#missing">Missing anchor</a></body></html>' },
  { path: 'pages/about.html', text: '<html lang="es"><head><meta name="viewport" content="width=device-width"><title>About</title></head><body><h2 id="team">Team</h2><h3 id="team">Duplicate</h3><input name="email"></body></html>' },
  { path: 'orphan.html', text: '<html lang="es"><head><meta name="viewport" content="width=device-width"><title>Orphan</title></head><body></body></html>' }
]));
T(multipage.issues.some(issue => issue.code === 'missing-anchor') && multipage.issues.some(issue => issue.code === 'duplicate-id'), 'diagnóstico comprueba fragmentos locales e ids duplicados');
T(multipage.issues.some(issue => issue.code === 'unlabeled-control' && issue.path === 'pages/about.html'), 'diagnóstico detecta controles sin etiqueta accesible');
T(multipage.pages.some(page => page.path === 'orphan.html' && !page.reachable) && multipage.issues.some(issue => issue.code === 'unreachable-page'), 'diagnóstico identifica páginas fuera del grafo desde index.html');
const checkReport = aplicarComprobaciones(valid, [{ id: 'release', name: 'Release marker', path: 'index.html', mustContain: 'release-ready', mustNotContain: 'TODO' }]);
T(!checkReport.publishable && checkReport.issues.some(issue => issue.code === 'check-required-text' && issue.checkName === 'Release marker'), 'las comprobaciones persistentes fallidas bloquean publicar con un hallazgo identificable');
const missing = analizarProyecto(fixture([{ ...projectFiles[0], text: projectFiles[0].text.replace('site.css', 'missing.css') }, ...projectFiles.slice(1)]));
T(missing.issues.some(issue => issue.code === 'missing-reference' && issue.path === 'index.html'), 'detecta referencias locales inexistentes');
const secret = analizarProyecto(fixture([...projectFiles, { path: '.env', text: 'PRIVATE=value' }]));
T(!secret.publishable && secret.issues.some(issue => issue.code === 'possible-secret'), 'bloquea archivos secretos');
const traversal = analizarProyecto({ ...fixture(projectFiles), archivos: [...fixture(projectFiles).archivos, { name: 'demo/../outside.html', text: 'no' }] });
T(!traversal.publishable && traversal.issues.some(issue => issue.code === 'unsafe-path'), 'rechaza archivos fuera de la carpeta');
const duplicate = analizarProyecto(fixture([...projectFiles, { path: 'APP.js', text: 'duplicate' }]));
T(!duplicate.publishable && duplicate.issues.some(issue => issue.code === 'duplicate-path'), 'detecta colisiones de rutas sin distinguir mayúsculas');
const noEntry = analizarProyecto(fixture(projectFiles.filter(file => file.path !== 'index.html')));
T(!noEntry.publishable && noEntry.issues.some(issue => issue.code === 'missing-entry'), 'bloquea proyectos sin index.html raíz');
const overLimit = analizarProyecto(fixture(projectFiles), { maxBytes: 2 });
T(!overLimit.publishable && overLimit.issues.some(issue => issue.code === 'project-too-large'), 'aplica el límite de tamaño');

const created = await createNetlifySite({ token: '  netlify-test  ', name: 'Demo Site' }, async (url, options) => {
  T(url.endsWith('/sites') && options.method === 'POST', 'Netlify crea sitios en el endpoint esperado');
  T(options.headers.Authorization === 'Bearer netlify-test' && options.credentials === 'omit' && options.redirect === 'error', 'Netlify limpia tokens y evita credenciales y redirecciones automáticas');
  T(JSON.parse(options.body).name === 'demo-site', 'Netlify normaliza el nombre del sitio');
  return makeResponse(201, { id: 'site-1234', ssl_url: 'https://demo.netlify.app' });
});
T(created.id === 'site-1234' && created.url === 'https://demo.netlify.app', 'Netlify devuelve Site ID y URL');

const netlifyStatus = await inspectNetlifySite({ token: 'netlify-test', siteId: 'site-1234' }, async (url, options) => {
  T(url.endsWith('/sites/site-1234') && options.method === 'GET', 'Netlify consulta el sitio con el token del usuario');
  return makeResponse(200, {
    id: 'site-1234', ssl_url: 'https://demo.netlify.app', custom_domain: 'example.com',
    published_deploy: { id: 'deploy-7', state: 'ready', ssl_url: 'https://deploy-7--demo.netlify.app' }
  });
});
T(netlifyStatus.deploy.state === 'ready' && netlifyStatus.customDomain === 'example.com' &&
  netlifyStatus.deploy.deployUrl.includes('deploy-7') && netlifyStatus.environmentUrl.includes('/configuration/env'),
  'Netlify devuelve preview, producción, dominio, estado y enlaces a los ajustes');

const indexHash = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(projectFiles[0].text)))]
  .map(byte => byte.toString(16).padStart(2, '0')).join('');
const netlifyCalls = [];
const duplicateFiles = [...projectFiles, { path: 'copy.html', text: projectFiles[0].text }];
const duplicateHash = indexHash;
const netlifyResult = await deployNetlify({ token: ' netlify-test ', siteId: 'site-1234', files: duplicateFiles }, async (url, options) => {
  netlifyCalls.push({ url, options });
  if (url.endsWith('/sites/site-1234/deploys')) return makeResponse(200, { id: 'deploy-1', state: 'building', required: [duplicateHash] });
  if (/\/files\/(?:index\.html|copy\.html)$/.test(url)) return makeResponse(200);
  if (url.endsWith('/deploys/deploy-1')) return makeResponse(200, { id: 'deploy-1', state: 'ready', ssl_url: 'https://demo.netlify.app' });
  throw new Error(`Unexpected Netlify endpoint ${url}`);
}, async () => {});
T(netlifyResult.ready && netlifyResult.url === 'https://demo.netlify.app', 'Netlify confirma estado ready y URL pública');
T(netlifyCalls.length === 4 && netlifyCalls[0].options.headers.Authorization === 'Bearer netlify-test', 'Netlify registra hashes, sube todos los archivos requeridos y consulta el estado');
T(netlifyCalls[1].options.headers.Authorization === 'Bearer netlify-test', 'la carga binaria también recorta el token antes de enviarlo');
T(netlifyCalls.some(call => call.url.endsWith('/files/index.html')) && netlifyCalls.some(call => call.url.endsWith('/files/copy.html')), 'Netlify sube ambas rutas cuando archivos distintos comparten contenido');

let netlifyBuildError;
try {
  await deployNetlify({ token: 'netlify-test', siteId: 'site-1234', files: projectFiles }, async url => {
    if (url.endsWith('/sites/site-1234/deploys')) return makeResponse(200, {
      id: 'deploy-failed', state: 'error', required: [], error_message: 'Build command failed'
    });
    throw new Error(`Unexpected Netlify endpoint ${url}`);
  });
} catch (error) { netlifyBuildError = error; }
T(netlifyBuildError?.key?.includes('Netlify no pudo completar la compilación del sitio') &&
  netlifyBuildError.params.error === 'Build command failed', 'Netlify expone el mensaje de error del build al usuario');

const githubCalls = [];
const githubResult = await deployGitHubPages({ token: 'github-test', owner: 'demo-owner', repo: 'demo-site', files: projectFiles }, async (url, options) => {
  githubCalls.push({ url, options });
  if (url.endsWith('/repos/demo-owner/demo-site')) return makeResponse(200, { html_url: 'https://github.com/demo-owner/demo-site', permissions: { push: true } });
  if (url.endsWith('/git/ref/heads/gh-pages') || (url.endsWith('/pages') && options.method === 'GET')) return makeResponse(404, { message: 'Not Found' });
  if (url.endsWith('/git/trees')) return makeResponse(201, { sha: 'tree-1' });
  if (url.endsWith('/git/commits')) return makeResponse(201, { sha: 'commit-1' });
  if (url.endsWith('/git/refs')) return makeResponse(201, { ref: 'refs/heads/gh-pages' });
  if (url.endsWith('/pages') && options.method === 'POST') return makeResponse(201, { html_url: 'https://demo-owner.github.io/demo-site/' });
  throw new Error(`Unexpected GitHub endpoint ${url}`);
});
T(githubResult.branch === 'gh-pages' && githubResult.commit === 'commit-1', 'GitHub Pages crea la rama dedicada');
T(githubResult.url === 'https://demo-owner.github.io/demo-site/', 'GitHub Pages devuelve la URL pública esperada');
T(githubCalls.some(call => call.url.endsWith('/git/trees') && JSON.parse(call.options.body).tree.length === projectFiles.length), 'GitHub Pages carga el árbol completo de archivos');
T(githubCalls.some(call => call.url.endsWith('/git/refs') && JSON.parse(call.options.body).ref === 'refs/heads/gh-pages'), 'GitHub Pages crea la referencia de la rama');
T(githubCalls.every(call => call.options.credentials === 'omit' && call.options.redirect === 'error'), 'GitHub rechaza credenciales automáticas y redirecciones');

const githubStatus = await inspectGitHubPages({ token: 'github-test', owner: 'demo-owner', repo: 'demo-site' }, async url => {
  if (url.endsWith('/repos/demo-owner/demo-site')) return makeResponse(200, { html_url: 'https://github.com/demo-owner/demo-site' });
  if (url.endsWith('/pages')) return makeResponse(200, {
    html_url: 'https://demo-owner.github.io/demo-site/', status: 'built',
    source: { branch: 'gh-pages', path: '/' }, cname: 'example.com', https_enforced: true, build_type: 'legacy'
  });
  throw new Error(`Unexpected GitHub endpoint ${url}`);
});
T(githubStatus.status === 'built' && githubStatus.source.branch === 'gh-pages' &&
  githubStatus.customDomain === 'example.com' && githubStatus.httpsEnforced &&
  githubStatus.dashboardUrl.endsWith('/settings/pages') && githubStatus.environmentUrl.endsWith('/settings/secrets/actions'),
  'GitHub Pages devuelve estado, rama, dominio, HTTPS y enlaces de configuración');

const existingCalls = [];
const existingResult = await deployGitHubPages({ token: 'github-test', owner: 'demo-owner', repo: 'demo-site', files: projectFiles }, async (url, options) => {
  existingCalls.push({ url, options });
  if (url.endsWith('/repos/demo-owner/demo-site')) return makeResponse(200, { html_url: 'https://github.com/demo-owner/demo-site', permissions: { push: true } });
  if (url.endsWith('/git/ref/heads/gh-pages')) return makeResponse(200, { object: { sha: 'old-commit' } });
  if (url.endsWith('/pages')) return makeResponse(200, { build_type: 'workflow', source: { branch: 'main', path: '/' } });
  if (url.endsWith('/git/trees')) return makeResponse(201, { sha: 'new-tree' });
  if (url.endsWith('/git/commits')) return makeResponse(201, { sha: 'new-commit' });
  if (url.endsWith('/git/refs/heads/gh-pages')) return makeResponse(200, { ref: 'refs/heads/gh-pages' });
  throw new Error(`Unexpected GitHub endpoint ${url}`);
});
const updateRef = existingCalls.find(call => call.url.endsWith('/git/refs/heads/gh-pages'));
const updateCommit = existingCalls.find(call => call.url.endsWith('/git/commits'));
T(updateRef?.options.method === 'PATCH' && JSON.parse(updateRef.options.body).force === false, 'GitHub Pages actualiza la rama existente sin forzar ni sobrescribir una carrera');
T(JSON.parse(updateCommit.options.body).parents[0] === 'old-commit', 'el nuevo commit conserva el historial de gh-pages existente');
T(existingResult.pageError?.key?.includes('GitHub Pages está configurado con GitHub Actions') && !existingCalls.some(call => call.url.endsWith('/pages') && call.options.method !== 'GET'), 'no altera la configuración de Pages administrada por Actions');

const engine = engineModule.init({ use: name => ({ archivos: {}, creador: {} })[name] });
T(engine.has('labs') && typeof engine.api('labs').publishGitHubPages === 'function' &&
  typeof engine.api('labs').inspectNetlifySite === 'function' && typeof engine.api('labs').inspectGitHubPages === 'function',
  'Engine registra las APIs de publicación y estado de Labs');
const stored = new Map();
const storedDocs = fixture(projectFiles).archivos.slice();
let failCreateName = '';
const projectApi = engineModule.init({ use: name => ({
  archivos: {
    lista: async () => storedDocs,
    nuevo: async ({ nombre, texto }) => {
      if (nombre === failCreateName) return null;
      const doc = { id: Date.now() + storedDocs.length, name: nombre, text: texto };
      storedDocs.push(doc);
      return doc;
    },
    borrar: async id => {
      const doc = storedDocs.find(file => file.id === id);
      if (!doc) return false;
      doc.deleted = true;
      return true;
    }
  },
  creador: { proyectos: async () => [
    { carpeta: 'demo', nombre: 'Demo', tipo: 'web', principal: 'index.html', archivos: projectFiles },
    { carpeta: 'dest', nombre: 'Destination', tipo: 'web', principal: 'index.html', archivos: [] }
  ] },
  datos: {
    kvGet: async (key, fallback) => stored.has(key) ? stored.get(key) : fallback,
    kvSet: async (key, value) => { stored.set(key, value); }
  }
})[name] }).api('labs');
const savedCheck = await projectApi.saveCheck('demo', { name: 'Release tag', path: 'index.html', mustContain: 'release-ready' });
const failedCheck = await projectApi.inspect('demo');
T(failedCheck.checks === 1 && !failedCheck.publishable && failedCheck.issues.some(issue => issue.checkName === 'Release tag'), 'Engine aplica comprobaciones guardadas al reanalizar el proyecto');
await projectApi.deleteCheck('demo', savedCheck.id);
const cleanReview = await projectApi.inspect('demo');
let staleReviewRejected = false;
try { await projectApi.publishNetlify({ projectId: 'demo', token: 'test', siteId: 'site-1234', reviewed: { ...cleanReview, files: [] } }); }
catch (error) { staleReviewRejected = error.message.includes('cambiaron desde la revisión'); }
T(staleReviewRejected, 'publicar exige que los archivos y hallazgos coincidan con lo revisado');
await projectApi.recordDeployment({ projectId: 'demo', provider: 'netlify', destination: { siteId: 'site-1234' }, result: { id: 'deploy-1', url: 'https://demo.netlify.app' }, files: cleanReview.files });
const history = await projectApi.deploymentHistory('demo');
T(history.length === 1 && history[0].snapshotAvailable && !Object.hasOwn(history[0], 'files'), 'historial conserva una copia local pero solo expone sus metadatos');
T(!JSON.stringify(stored.get('labs:deployments:demo')).includes('test'), 'historial de publicación no conserva credenciales');
T(await projectApi.recordStatusCheck('demo', history[0].id, {
  status: 'ready', detail: 'Build failed', url: 'https://demo.netlify.app/deploy?access_token=example#details'
}).then(check => check.status === 'ready' && check.url === 'https://demo.netlify.app/deploy') &&
  (await projectApi.deploymentHistory('demo'))[0].lastStatus.status === 'ready' &&
  (await projectApi.deploymentHistory('demo'))[0].lastStatus.detail === 'Build failed' &&
  !JSON.stringify(stored.get('labs:deployments:demo')).includes('access_token=example'),
  'el chequeo operativo conserva solo detalle breve y limpia query/fragmentos de URLs antes de guardar el estado');
let credentialUrlRejected = false;
try {
  await projectApi.recordStatusCheck('demo', history[0].id, {
    status: 'ready', url: 'https://user:password@demo.netlify.app/'
  });
} catch { credentialUrlRejected = true; }
T(credentialUrlRejected, 'el historial operativo rechaza URLs HTTPS que contienen credenciales');
const deploymentReview = await projectApi.reviewDeployment('demo', history[0].id);
T(deploymentReview.publishable && deploymentReview.files.length === cleanReview.files.length, 'cada snapshot se vuelve a analizar antes de habilitar una restauración');
let changedDestinationRejected = false;
try {
  await projectApi.restoreDeployment({
    projectId: 'demo', deploymentId: history[0].id, token: 'test',
    reviewed: deploymentReview, reviewedDestination: { siteId: 'other-site' }
  });
} catch (error) { changedDestinationRejected = error.message.includes('El destino cambió'); }
T(changedDestinationRejected, 'restaurar bloquea un destino que no coincide con lo confirmado');

const releaseProfile = await projectApi.saveReleaseProfile('demo', {
  name: 'Production stable', provider: 'netlify', environment: 'production', channel: 'stable',
  version: '1.2.3', destination: { siteId: 'site-1234' }
});
T((await projectApi.releaseProfiles('demo')).length === 1 && releaseProfile.destination.siteId === 'site-1234' &&
  !JSON.stringify(stored.get('labs:release-profiles:demo')).includes('token'),
  'perfiles de publicación conservan destino y metadata de versión, pero no credenciales');
let badPreviewProfile = false;
try {
  await projectApi.saveReleaseProfile('demo', {
    name: 'Unsafe', provider: 'netlify', environment: 'production', channel: 'preview', version: '1.0.0',
    destination: { siteId: 'site-1234' }
  });
} catch { badPreviewProfile = true; }
T(badPreviewProfile, 'perfiles de publicación bloquean canal preview en entorno production');
const suiteCheck = await projectApi.saveCheck('demo', { name: 'Page title', path: 'index.html', mustContain: '<title>' });
const suite = await projectApi.exportChecks('demo');
T(suite?.format === 'nodustudio-check-suite-v1' && suite.checks.length === 1, 'las comprobaciones del proyecto se exportan como suite reutilizable');
await projectApi.deleteCheck('demo', suiteCheck.id);
const importedSuite = await projectApi.importChecks('demo', {
  format: 'nodustudio-check-suite-v1',
  checks: [{ name: 'Page title', path: 'index.html', mustContain: '<title>', mustNotContain: '' }]
});
T(importedSuite.added === 1 && (await projectApi.inspect('demo')).checks === 1, 'las suites de comprobación se importan y aplican al proyecto');
let unsafeSuite = false;
try {
  await projectApi.importChecks('demo', {
    format: 'nodustudio-check-suite-v1', checks: [{ name: 'Bad', path: '../outside', mustContain: 'x', mustNotContain: '' }]
  });
} catch { unsafeSuite = true; }
T(unsafeSuite, 'rechaza suites con rutas ajenas al proyecto antes de guardarlas');

const signingPair = await createSigningKey();
const packageFiles = [{ path: 'shared/component.html', text: '<section>Shared component</section>' }];
const signedPackage = await signManifest(await createManifest(packageFiles, 'Shared component', {
  version: '1.2.3', channel: 'stable', environment: 'production'
}), { privateKey: signingPair.privateKey, publicKeyJwk: {
  kty: signingPair.publicKey.kty, crv: signingPair.publicKey.crv, x: signingPair.publicKey.x, y: signingPair.publicKey.y
}, fingerprint: signingPair.fingerprint });
T((await projectApi.checkSigner(signedPackage)).status === 'unknown', 'las firmas importadas desconocidas no se marcan como confiables por defecto');
let unknownBlocked = false;
try { await projectApi.importSignedPackage('dest', signedPackage, packageFiles); } catch { unknownBlocked = true; }
T(unknownBlocked, 'bloquea importar al proyecto un paquete de firmante desconocido');
let trustNoConsent = false;
try { await projectApi.saveTrustedSigner({ fingerprint: signingPair.fingerprint, label: 'release team' }); } catch { trustNoConsent = true; }
T(trustNoConsent, 'no guarda confianza en una huella sin confirmación de verificación independiente');
await projectApi.saveTrustedSigner({ fingerprint: signingPair.fingerprint, label: 'release team', independentlyVerified: true });
const importedPackage = await projectApi.importSignedPackage('dest', signedPackage, packageFiles);
T(importedPackage.added === 1 && importedPackage.release.version === '1.2.3' &&
  storedDocs.some(file => file.name === 'dest/shared/component.html' && file.text.includes('Shared component')),
  'importa archivos firmados de un paquete confiable a otro proyecto sin perder rutas');
let collisionRejected = false;
try { await projectApi.importSignedPackage('dest', signedPackage, packageFiles); } catch { collisionRejected = true; }
T(collisionRejected, 'la importación entre proyectos no sobrescribe archivos existentes');
const rollbackFiles = [
  { path: 'shared/first.html', text: '<p>First</p>' },
  { path: 'shared/second.html', text: '<p>Second</p>' }
];
const rollbackPackage = await signManifest(await createManifest(rollbackFiles, 'Rollback test'), {
  privateKey: signingPair.privateKey, publicKeyJwk: {
    kty: signingPair.publicKey.kty, crv: signingPair.publicKey.crv, x: signingPair.publicKey.x, y: signingPair.publicKey.y
  }, fingerprint: signingPair.fingerprint
});
failCreateName = 'dest/shared/second.html';
let partialImportFailed = false;
try { await projectApi.importSignedPackage('dest', rollbackPackage, rollbackFiles); } catch { partialImportFailed = true; }
finally { failCreateName = ''; }
T(partialImportFailed && !storedDocs.some(file => !file.deleted && ['dest/shared/first.html', 'dest/shared/second.html'].includes(file.name)),
  'una falla durante la escritura revierte los archivos creados y evita una importación parcial');
await projectApi.revokeTrustedSigner(signingPair.fingerprint);
T((await projectApi.checkSigner(signedPackage)).status === 'revoked', 'el firmante revocado queda bloqueado por la política local');
await projectApi.forgetTrustedSigner(signingPair.fingerprint);
T((await projectApi.checkSigner(signedPackage)).status === 'unknown', 'eliminar una huella revocada elimina su estado local y vuelve a exigir verificación explícita');

let rejected = false;
try { await deployNetlify({ token: 'x', siteId: 'site-1234', files: [{ path: '../escape', text: 'x' }] }, async () => { throw new Error('must not fetch'); }); }
catch { rejected = true; }
T(rejected, 'los clientes de publicación rechazan rutas no seguras antes de llamar a la red');
rejected = false;
try { await deployNetlify({ token: 'x', siteId: 'site-1234', files: [...projectFiles, { path: 'Index.html', text: 'duplicate' }] }, async () => { throw new Error('must not fetch'); }); }
catch { rejected = true; }
T(rejected, 'el publicador también rechaza rutas duplicadas sin distinguir mayúsculas');
const locales = Object.keys(translations);
const keys = Object.keys(translations.en).sort().join('|');
T(locales.length === 7 && locales.every(locale => Object.keys(translations[locale]).sort().join('|') === keys), 'las traducciones de Labs cubren las mismas claves en los siete idiomas');
T(locales.every(locale => Object.values(translations[locale]).every(value => typeof value === 'string' && value.trim())), 'ningún idioma de Labs tiene traducciones vacías');
const expectedLabKeys = [
  'La publicación se bloquea si el diagnóstico detecta errores o posibles secretos.',
  'No se encontró el archivo local referenciado.',
  'El token de {provider} no es válido o ha caducado.',
  'Analiza el informe de NoduStudio Labs, prioriza los problemas y explica cómo corregirlos. No modifiques ni publiques el proyecto.'
];
T(expectedLabKeys.every(key => Object.hasOwn(translations.en, key)), 'las vistas, diagnósticos y errores del proveedor están traducidos');
const newLabKeys = [
  'Pruebas guardadas del proyecto',
  'Historial de publicaciones',
  'Revisar publicación',
  'Desbordamiento horizontal detectado ({document}px / {viewport}px).',
  'El destino cambió desde la revisión. Revisa la publicación de nuevo.',
  'La comprobación encontró texto que debía estar ausente.',
  'Canal, versión y entorno',
  'Firmantes de confianza en este dispositivo',
  'Importar al proyecto seleccionado',
  'Importar suite de pruebas',
  'El firmante no está en la lista de confianza local. Verifica su huella por un canal independiente antes de importar.',
  'La versión, canal o entorno de publicación no cumple la política.'
];
T(newLabKeys.every(key => locales.every(locale => Object.hasOwn(translations[locale], key))), 'las funciones nuevas y sus incidencias están traducidas en los siete idiomas');
const auditSource = await readFile(new URL('../auditar.mjs', import.meta.url), 'utf8');
T(auditSource.includes("i18n/labs.js"), 'el auditor incluye las traducciones del módulo Labs');

console.log(`Labs: ${ok} comprobaciones.`);
