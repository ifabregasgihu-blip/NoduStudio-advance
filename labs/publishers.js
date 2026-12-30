const NETLIFY_API = 'https://api.netlify.com/api/v1';
const GITHUB_API = 'https://api.github.com';
const MAX_PUBLISH_BYTES = 8 * 1024 * 1024;
const FILE_LIMIT = 500;

class LabsPublishError extends Error {
  constructor(key, params = {}) {
    super(key);
    this.name = 'LabsPublishError';
    this.key = key;
    this.params = params;
  }
}

const fail = (key, params) => { throw new LabsPublishError(key, params); };

function providerError(status, provider) {
  if (status === 401) return new LabsPublishError('El token de {provider} no es válido o ha caducado.', { provider });
  if (status === 403) return new LabsPublishError('El token de {provider} no tiene los permisos necesarios.', { provider });
  if (status === 404) return new LabsPublishError('No se encontró el recurso de {provider} o el token no puede acceder a él.', { provider });
  if (status === 409) return new LabsPublishError('El destino de {provider} cambió durante la publicación; vuelve a intentarlo.', { provider });
  if (status === 422) return new LabsPublishError('{provider} rechazó la configuración o el contenido de la publicación.', { provider });
  return new LabsPublishError('{provider} respondió con HTTP {status}.', { provider, status });
}

async function requestJson(fetcher, url, token, provider, method = 'GET', body) {
  let response;
  try {
    response = await fetcher(url, {
      method,
      headers: {
        Authorization: `Bearer ${String(token || '').trim()}`,
        Accept: provider === 'GitHub' ? 'application/vnd.github+json' : 'application/json',
        ...(provider === 'GitHub' ? { 'X-GitHub-Api-Version': '2022-11-28' } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error'
    });
  } catch (error) {
    if (error?.name === 'AbortError')     throw new LabsPublishError('La solicitud a {provider} se canceló.', { provider });
    throw new LabsPublishError('No se pudo conectar con {provider}. Comprueba la red y el acceso desde el navegador.', { provider });
  }
  if (response.status === 204) return null;
  if (!response.ok) throw providerError(response.status, provider);
  try { return await response.json(); }
  catch { throw new LabsPublishError('{provider} devolvió una respuesta no válida.', { provider }); }
}

function validarPublicacion({ token, files }) {
  if (!String(token || '').trim()) fail('Introduce un token para publicar.');
  if (!Array.isArray(files) || !files.length || files.length > FILE_LIMIT) fail('El proyecto no tiene archivos publicables o supera el límite de archivos.');
  const sourceFiles = Array.from(files);
  if (!sourceFiles.some(file => file?.path === 'index.html')) fail('Se necesita un index.html en la raíz del proyecto.');
  if (sourceFiles.some(file => !file || typeof file.path !== 'string' || typeof file.text !== 'string')) fail('El proyecto contiene una ruta no válida.');
  const total = sourceFiles.reduce((sum, file) => sum + new TextEncoder().encode(file.text).length, 0);
  if (total > MAX_PUBLISH_BYTES) fail('El proyecto supera el límite de tamaño para esta publicación.');
  const paths = new Set();
  return sourceFiles.map(file => {
    if (typeof file.path !== 'string' || !file.path || file.path.includes('\\') || /[\u0000-\u001f\u007f]/.test(file.path) || file.path.startsWith('/') ||
      file.path.split('/').some(part => !part || part === '.' || part === '..') || typeof file.text !== 'string') {
      fail('El proyecto contiene una ruta no válida.');
    }
    if (paths.has(file.path.toLowerCase())) fail('El proyecto contiene rutas duplicadas.');
    paths.add(file.path.toLowerCase());
    return { path: file.path, text: file.text, bytes: new TextEncoder().encode(file.text) };
  });
}

async function sha1(bytes) {
  if (!globalThis.crypto?.subtle)   fail('Este navegador no permite calcular la huella necesaria para publicar.');
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function createNetlifySite({ token, name }, fetcher = globalThis.fetch) {
  if (!String(token || '').trim()) fail('Introduce un token para publicar.');
  if (!String(name || '').trim()) fail('Escribe un nombre para el sitio de Netlify.');
  const slug = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!slug) fail('El nombre del sitio no es válido.');
  const site = await requestJson(fetcher, `${NETLIFY_API}/sites`, String(token).trim(), 'Netlify', 'POST', { name: slug });
  if (!site?.id) fail('Netlify no devolvió el identificador del sitio.');
  return { id: String(site.id), url: String(site.ssl_url || site.url || '') };
}

export async function inspectNetlifySite({ token, siteId }, fetcher = globalThis.fetch) {
  const id = String(siteId || '').trim();
  if (!String(token || '').trim()) fail('Introduce un token para consultar el estado.');
  if (!/^[A-Za-z0-9-]{4,80}$/.test(id)) fail('Introduce un Site ID de Netlify válido.');
  const site = await requestJson(fetcher, `${NETLIFY_API}/sites/${encodeURIComponent(id)}`, String(token).trim(), 'Netlify');
  if (!site?.id) fail('Netlify no devolvió el estado del sitio.');
  const deploy = site.published_deploy || {};
  return {
    id: String(site.id),
    siteUrl: String(site.ssl_url || site.url || ''),
    customDomain: String(site.custom_domain || ''),
    deploy: {
      id: String(deploy.id || ''),
      state: String(deploy.state || 'unknown'),
      errorMessage: String(deploy.error_message || ''),
      deployUrl: String(deploy.ssl_url || deploy.deploy_url || ''),
      updatedAt: String(deploy.published_at || deploy.created_at || '')
    },
    dashboardUrl: `https://app.netlify.com/sites/${encodeURIComponent(id)}/overview`,
    domainsUrl: `https://app.netlify.com/sites/${encodeURIComponent(id)}/domain-management`,
    environmentUrl: `https://app.netlify.com/sites/${encodeURIComponent(id)}/configuration/env`
  };
}

export async function deployNetlify({ token, siteId, files, onProgress }, fetcher = globalThis.fetch, wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const entries = validarPublicacion({ token, files });
  const id = String(siteId || '').trim();
  if (!/^[A-Za-z0-9-]{4,80}$/.test(id)) fail('Introduce un Site ID de Netlify válido.');
  const hashes = Object.create(null);
  for (const file of entries) {
    const hash = await sha1(file.bytes);
    hashes[file.path] = hash;
  }
  const deploy = await requestJson(fetcher, `${NETLIFY_API}/sites/${encodeURIComponent(id)}/deploys`, String(token).trim(), 'Netlify', 'POST', { files: hashes });
  if (!deploy?.id || !Array.isArray(deploy.required)) fail('Netlify devolvió una solicitud de despliegue no válida.');
  const required = new Set(deploy.required);
  if ([...required].some(hash => !Object.values(hashes).includes(hash))) fail('Netlify solicitó un archivo que no pertenece a esta publicación.');
  const uploads = entries.filter(file => required.has(hashes[file.path]));
  for (let index = 0; index < uploads.length; index++) {
    const file = uploads[index];
    const path = file.path.split('/').map(encodeURIComponent).join('/');
    let response;
    try {
      response = await fetcher(`${NETLIFY_API}/deploys/${encodeURIComponent(deploy.id)}/files/${path}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${String(token).trim()}`, 'Content-Type': 'application/octet-stream' },
        body: file.bytes,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error'
      });
    } catch { fail('No se pudo subir un archivo a Netlify.'); }
    if (!response.ok) throw providerError(response.status, 'Netlify');
    onProgress?.(index + 1, uploads.length);
  }
  let state = String(deploy.state || 'building');
  let result = deploy;
  for (let attempt = 0; attempt < 12 && !['ready', 'error'].includes(state); attempt++) {
    await wait(1500);
    result = await requestJson(fetcher, `${NETLIFY_API}/deploys/${encodeURIComponent(deploy.id)}`, token, 'Netlify');
    state = String(result.state || state);
  }
  if (state === 'error') {
    const error = String(result.error_message || deploy.error_message || '').slice(0, 500);
    if (error) fail('Netlify no pudo completar la compilación del sitio: {error}', { error });
    fail('Netlify no pudo completar la compilación del sitio.');
  }
  return {
    id: String(deploy.id),
    state,
    url: String(result.deploy_ssl_url || result.ssl_url || result.url || deploy.deploy_ssl_url || deploy.ssl_url || ''),
    siteUrl: String(result.ssl_url || result.url || deploy.ssl_url || ''),
    errorMessage: String(result.error_message || ''),
    ready: state === 'ready'
  };
}

function githubPath(owner, repo, path = '') {
  return `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${path}`;
}

async function githubRequest(fetcher, url, token, method = 'GET', body, allowNotFound = false) {
  if (allowNotFound) {
    try { return await requestJson(fetcher, url, token, 'GitHub', method, body); }
    catch (error) {
      if (error.message.startsWith('No se encontró')) return null;
      throw error;
    }
  }
  return requestJson(fetcher, url, token, 'GitHub', method, body);
}

export async function deployGitHubPages({ token, owner, repo, files, onProgress }, fetcher = globalThis.fetch) {
  const entries = validarPublicacion({ token, files });
  const user = String(owner || '').trim(), repository = String(repo || '').trim();
  if (!/^[A-Za-z0-9-]{1,39}$/.test(user) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repository) || repository === '.' || repository === '..') {
    fail('Escribe el propietario y repositorio de GitHub con un formato válido.');
  }
  const totalBytes = entries.reduce((sum, file) => sum + file.bytes.length, 0);
  if (totalBytes > 6 * 1024 * 1024) fail('GitHub Pages admite hasta 6 MB por publicación desde Labs.');

  const repoInfo = await githubRequest(fetcher, githubPath(user, repository), token);
  if (!repoInfo?.permissions || repoInfo.permissions.push !== true) fail('El token no puede escribir en este repositorio.');
  const ref = await githubRequest(fetcher, githubPath(user, repository, '/git/ref/heads/gh-pages'), token, 'GET', undefined, true);
  const previousCommit = ref?.object?.sha || null;
  let page = null, pageError = null;
  try { page = await githubRequest(fetcher, githubPath(user, repository, '/pages'), token, 'GET', undefined, true); }
  catch (error) { pageError = { key: error?.key || 'No se pudo configurar GitHub Pages.', params: error?.params || {} }; }

  const tree = await githubRequest(fetcher, githubPath(user, repository, '/git/trees'), token, 'POST', {
    tree: entries.map((file, index) => {
      onProgress?.(index + 1, entries.length);
      return { path: file.path, mode: '100644', type: 'blob', content: file.text };
    })
  });
  if (!tree?.sha) fail('GitHub no devolvió el árbol de archivos.');
  const commit = await githubRequest(fetcher, githubPath(user, repository, '/git/commits'), token, 'POST', {
    message: 'Deploy site from NoduStudio Labs',
    tree: tree.sha,
    parents: previousCommit ? [previousCommit] : []
  });
  if (!commit?.sha) fail('GitHub no devolvió el commit de publicación.');
  if (previousCommit) {
    await githubRequest(fetcher, githubPath(user, repository, '/git/refs/heads/gh-pages'), token, 'PATCH', { sha: commit.sha, force: false });
  } else {
    await githubRequest(fetcher, githubPath(user, repository, '/git/refs'), token, 'POST', { ref: 'refs/heads/gh-pages', sha: commit.sha });
  }

  const desiredSource = { branch: 'gh-pages', path: '/' };
  try {
    if (!pageError && page?.build_type === 'workflow') {
      pageError = { key: 'GitHub Pages está configurado con GitHub Actions. No se modificó esa configuración; configura el sitio para usar gh-pages si quieres servir esta publicación.', params: {} };
    } else if (!pageError && !page) {
      await githubRequest(fetcher, githubPath(user, repository, '/pages'), token, 'POST', { build_type: 'legacy', source: desiredSource });
    } else if (!pageError && (page.build_type !== 'legacy' || page.source?.branch !== desiredSource.branch || page.source?.path !== desiredSource.path)) {
      await githubRequest(fetcher, githubPath(user, repository, '/pages'), token, 'PUT', { build_type: 'legacy', source: desiredSource });
    }
  } catch (error) {
    if (!pageError) pageError = { key: error?.key || 'No se pudo configurar GitHub Pages.', params: error?.params || {} };
  }

  const url = String(page?.html_url || repoInfo.html_url && (
    repository.toLowerCase() === `${user.toLowerCase()}.github.io` ? `https://${user}.github.io/` : `https://${user}.github.io/${repository}/`
  ) || '');
  return { commit: commit.sha, branch: 'gh-pages', url, pageError };
}

export async function inspectGitHubPages({ token, owner, repo }, fetcher = globalThis.fetch) {
  const user = String(owner || '').trim(), repository = String(repo || '').trim();
  if (!String(token || '').trim()) fail('Introduce un token para consultar el estado.');
  if (!/^[A-Za-z0-9-]{1,39}$/.test(user) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repository) || ['.', '..'].includes(repository)) {
    fail('Escribe el propietario y repositorio de GitHub con un formato válido.');
  }
  const [repoInfo, page] = await Promise.all([
    githubRequest(fetcher, githubPath(user, repository), String(token).trim()),
    githubRequest(fetcher, githubPath(user, repository, '/pages'), String(token).trim())
  ]);
  if (!page || typeof page !== 'object') fail('GitHub Pages todavía no está configurado para este repositorio.');
  const url = String(page.html_url || (repository.toLowerCase() === `${user.toLowerCase()}.github.io`
    ? `https://${user}.github.io/` : `https://${user}.github.io/${repository}/`));
  const base = `${repoInfo.html_url || `https://github.com/${user}/${repository}`}/settings`;
  return {
    url,
    status: String(page.status || 'unknown'),
    source: page.source ? { branch: String(page.source.branch || ''), path: String(page.source.path || '') } : null,
    customDomain: String(page.cname || ''),
    httpsEnforced: !!page.https_enforced,
    buildType: String(page.build_type || ''),
    dashboardUrl: `${base}/pages`,
    environmentUrl: `${base}/secrets/actions`
  };
}

export { LabsPublishError, MAX_PUBLISH_BYTES };
