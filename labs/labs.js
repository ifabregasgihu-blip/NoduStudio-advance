import { esc } from '../main.js';
import { LABS_VERSION } from './metadata.js';
import { crearZip, leerZip } from '../plataforma/zip.js';
import {
  createManifest, createSigningKey, encryptSigningKey, unlockSigningKey,
  signManifest, verifyManifest, signLicense, verifyLicense, INTEGRITY_MANIFEST_PATH
} from '../paquetes/integridad.js';

const ISSUE_LABELS = {
  'invalid-project': 'El proyecto no tiene una estructura válida.',
  'unsafe-path': 'La ruta sale de la carpeta del proyecto o no es válida.',
  'duplicate-path': 'Hay rutas duplicadas que solo cambian en mayúsculas o minúsculas.',
  'empty-project': 'El proyecto no contiene archivos publicables.',
  'too-many-files': 'El proyecto supera el máximo de 500 archivos.',
  'project-too-large': 'El proyecto supera el límite de 8 MB.',
  'possible-secret': 'Posible credencial o archivo secreto. Quita el secreto antes de publicar.',
  'missing-entry': 'Falta index.html en la raíz del proyecto.',
  'unsafe-reference': 'Una referencia local usa una ruta no segura.',
  'case-mismatch': 'La referencia existe, pero no coincide en mayúsculas y minúsculas.',
  'missing-reference': 'No se encontró el archivo local referenciado.',
  'missing-title': 'La página no tiene un elemento title.',
  'missing-viewport': 'La página no declara el meta viewport.',
  'missing-language': 'El elemento html no declara el idioma.',
  'image-alt': 'Una imagen no declara el atributo alt.',
  'missing-anchor': 'El fragmento no existe en la página enlazada.',
  'duplicate-id': 'El id aparece más de una vez.',
  'unlabeled-control': 'Control de formulario sin etiqueta accesible.',
  'unreachable-page': 'Página no alcanzable desde index.html.',
  'check-file-missing': 'El archivo de la comprobación guardada ya no existe.',
  'check-required-text': 'Falta el texto requerido por la comprobación guardada.',
  'check-forbidden-text': 'La comprobación encontró texto que debía estar ausente.'
};

function issueMarkup(issue, t) {
  const label = issue.checkName
    ? `${issue.checkName}: ${t(ISSUE_LABELS[issue.code] || 'No se pudo analizar este elemento.')}`
    : issue.message || t(ISSUE_LABELS[issue.code] || 'No se pudo analizar este elemento.');
  return `<li class="labs-issue is-${issue.severity}"><span class="labs-issue-state">${esc(t(issue.severity === 'error' ? 'Error' : 'Aviso'))}</span><div><b>${esc(label)}</b><small>${issue.path ? `${esc(issue.path)} · ` : ''}${esc(t('Línea'))} ${issue.line}</small></div></li>`;
}

function injectResponsiveProbe(text) {
  const probe = `<script>(function(){var last='';function check(){try{var d=document.documentElement,v=window.innerWidth,w=d.scrollWidth;var result={viewport:v,document:w,overflow:w>v+1};var key=JSON.stringify(result);if(key!==last){last=key;console.info('NODUSTUDIO_LABS_RESPONSIVE '+key)}}catch(e){console.warn('NODUSTUDIO_LABS_RESPONSIVE_ERROR')}}window.addEventListener('load',function(){setTimeout(check,100)},{once:true});window.addEventListener('resize',function(){setTimeout(check,150)});setTimeout(check,500)})();</script>`;
  return `${String(text || '')}\n${probe}`;
}

function bytesLabel(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function publishLink(container, message, url, t, links = []) {
  container.replaceChildren();
  const text = document.createElement('span');
  text.textContent = localize(message, t);
  container.append(text);
  const appendLink = (href, label = href) => {
    try {
      const target = new URL(href);
      if (target.protocol !== 'https:') return;
      const link = document.createElement('a');
      link.href = target.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = label;
      container.append(document.createTextNode(' '), link);
    } catch { }
  };
  if (url) appendLink(url);
  for (const item of links) appendLink(item.url, t(item.label));
}

function localize(message, t) {
  const key = typeof message === 'string' ? message : message?.key;
  const params = typeof message === 'object' ? message.params || {} : {};
  return Object.entries(params).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, typeof value === 'object' ? localize(value, t) : String(value)), t(key || 'No se pudo completar la publicación.'));
}

function downloadJson(value, filename) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function packageSlug(value) {
  return String(value || 'nodustudio').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'nodustudio';
}

export default {
  name: 'labs',
  deps: ['engine', 'ejecutar', 'ia'],
  init(app) {
    const t = key => app.use('idiomas').T(key);
    const labsApi = app.use('engine').api('labs');
    const projectTools = app.use('engine').api('projects');

    async function pantalla(el, ctx = {}) {
      let projects;
      try { projects = await labsApi.projects(); }
      catch (error) {
        el.innerHTML = `<main class="labs-page"><h1>NoduStudio Labs</h1><p role="alert">${esc(t(error?.message || 'No se pudieron cargar los proyectos web.'))}</p><a class="btn btn-ghost" href="#/launcher">${esc(t('Volver al Launcher'))}</a></main>`;
        return;
      }
      const requested = ctx.q?.project || '';
      let selectedId = projects.some(project => project.id === requested) ? requested : projects[0]?.id || '';
      let report = null, runner = null, previewDocs = [], previewObserver = null, selectedReleaseProfileProvider = null;
      let signingKey = null;
      let verifiedPackage = null, importedCheckSuite = null;
      el.innerHTML = `<main class="labs-page">
        <header class="labs-head"><div><p class="labs-kicker">NODUSTUDIO LABS · ${esc(LABS_VERSION)}</p><h1>NoduStudio Labs</h1><p>${esc(t('Revisa, prueba y publica proyectos web con controles antes de subir archivos.'))}</p></div><a class="btn btn-ghost" href="#/launcher">${esc(t('Volver al Launcher'))}</a></header>
        <aside class="labs-safety"><b>${esc(t('Publicación explícita y credenciales temporales'))}</b><p>${esc(t('La publicación puede hacer públicos todos los archivos del proyecto. Los tokens solo se usan durante la acción, no se guardan y no se envían a NoduStudio. Nunca incluyas secretos ni datos privados en un sitio público.'))}</p><p>${esc(t('El análisis es estático: no ejecuta compiladores ni verifica servicios de backend; las comprobaciones de accesibilidad son básicas.'))}</p></aside>
        <section class="labs-project-card">
          <label class="labs-project-select">${esc(t('Proyecto web'))}<select class="campo" data-labs-project ${projects.length ? '' : 'disabled'}>${projects.length ? projects.map(project => `<option value="${esc(project.id)}" ${project.id === selectedId ? 'selected' : ''}>${esc(project.name)} · ${project.files} ${esc(t('archivos'))}</option>`).join('') : `<option value="">${esc(t('No hay proyectos web. Crea uno desde NoduStudio IDE.'))}</option>`}</select></label>
          <div class="labs-actions"><button class="btn btn-primario" type="button" data-labs-audit ${projects.length ? '' : 'disabled'}>${esc(t('Analizar proyecto'))}</button><button class="btn" type="button" data-labs-preview ${projects.length ? '' : 'disabled'}>${esc(t('Abrir vista previa'))}</button><button class="btn" type="button" data-labs-ai disabled>${esc(t('Revisar informe con NoduStudio AI'))}</button></div><p class="labs-disclosure">${esc(t('Al abrir NoduStudio AI se comparte solo el nombre del proyecto y este informe (errores y avisos), no el código fuente. La consulta no se envía hasta que la revises y la envíes desde AI.'))}</p>
          <p class="labs-status" data-labs-status role="status" aria-live="polite">${esc(t('Analiza el proyecto para ver los resultados y habilitar la publicación.'))}</p>
        </section>
        <section class="labs-project-card labs-project-tools" aria-labelledby="labs-project-tools-title">
          <div class="labs-section-head"><div><p class="labs-kicker">${esc(t('GESTIÓN DEL PROYECTO'))}</p><h2 id="labs-project-tools-title">${esc(t('Inventario y herramientas del proyecto'))}</h2></div></div>
          <p class="labs-disclosure">${esc(t('Estas herramientas solo inspeccionan y modifican el proyecto que eliges en este dispositivo. No administran cuentas, servicios ni la configuración interna de NoduStudio.'))}</p>
          <div class="labs-project-overview" data-labs-project-overview role="status" aria-live="polite">${esc(t('Cargando inventario del proyecto…'))}</div>
          <div class="labs-actions"><button class="btn" type="button" data-project-open-engine ${projects.length ? '' : 'disabled'}>${esc(t('Abrir en NoduStudio Engine'))}</button><button class="btn" type="button" data-project-export ${projects.length ? '' : 'disabled'}>${esc(t('Exportar artefacto ZIP'))}</button><button class="btn" type="button" data-project-duplicate ${projects.length ? '' : 'disabled'}>${esc(t('Duplicar proyecto'))}</button></div>
          <p class="labs-provider-status" data-project-tools-status role="status" aria-live="polite"></p>
        </section>
        <section class="labs-project-card labs-checks" aria-labelledby="labs-checks-title"><div class="labs-section-head"><div><p class="labs-kicker">${esc(t('REVISIÓN ESTÁTICA'))}</p><h2 id="labs-checks-title">${esc(t('Pruebas guardadas del proyecto'))}</h2></div></div><p class="labs-disclosure">${esc(t('Las comprobaciones guardadas son literales: buscan texto en archivos y no ejecutan código.'))}</p><form class="labs-check-form" data-labs-check-form><label>${esc(t('Nombre de la comprobación'))}<input class="campo" name="name" maxlength="80" required></label><label>${esc(t('Archivo'))}<select class="campo" name="path" data-labs-check-path required><option value="">${esc(t('Analiza el proyecto para ver los resultados y habilitar la publicación.'))}</option></select></label><label>${esc(t('Debe contener (opcional)'))}<input class="campo" name="mustContain" maxlength="200"></label><label>${esc(t('No debe contener (opcional)'))}<input class="campo" name="mustNotContain" maxlength="200"></label><button class="btn" type="submit" data-labs-check-save>${esc(t('Guardar comprobación'))}</button></form><div class="labs-actions"><button class="btn" type="button" data-checks-export>${esc(t('Exportar suite de pruebas'))}</button><label class="labs-file-button">${esc(t('Importar suite de pruebas'))}<input class="campo" data-checks-file type="file" accept=".nschecks.json,.json,application/json"></label><button class="btn" type="button" data-checks-import disabled>${esc(t('Añadir suite al proyecto'))}</button></div><p class="labs-provider-status" data-checks-status role="status"></p><ul class="labs-history-list" data-labs-check-list><li>${esc(t('No hay comprobaciones guardadas.'))}</li></ul></section>
        <section class="labs-report" data-labs-report hidden aria-labelledby="labs-report-title"><div class="labs-section-head"><div><p class="labs-kicker">${esc(t('REVISIÓN ESTÁTICA'))}</p><h2 id="labs-report-title">${esc(t('Informe del proyecto'))}</h2></div><span class="labs-counts" data-labs-counts></span></div><p class="labs-pages" data-labs-pages></p><ul class="labs-issues" data-labs-issues></ul></section>
        <section class="labs-preview" data-labs-preview-panel hidden aria-labelledby="labs-preview-title"><div class="labs-section-head"><div><p class="labs-kicker">${esc(t('PRUEBA AISLADA'))}</p><h2 id="labs-preview-title">${esc(t('Vista adaptable'))}</h2></div><div class="labs-viewports"><button class="btn" type="button" data-labs-width="375" aria-pressed="true">${esc(t('Móvil'))}</button><button class="btn" type="button" data-labs-width="768" aria-pressed="false">${esc(t('Tablet'))}</button><button class="btn" type="button" data-labs-width="100%" aria-pressed="false">${esc(t('Escritorio'))}</button></div></div><p class="labs-live-title">${esc(t('Prueba en vivo'))}</p><ul class="labs-live-results" data-labs-live role="log" aria-live="polite"><li>${esc(t('Medición pendiente; cambia de tamaño para probar overflow.'))}</li></ul><div class="labs-preview-frame" data-labs-runner></div></section>
        <section class="labs-publish" aria-labelledby="labs-publish-title"><div class="labs-section-head"><div><p class="labs-kicker">${esc(t('PUBLICACIÓN'))}</p><h2 id="labs-publish-title">${esc(t('Desplegar sitio web'))}</h2></div><p>${esc(t('La publicación se bloquea si el diagnóstico detecta errores o posibles secretos.'))}</p></div>
          <div class="labs-release-profile"><h3>${esc(t('Canal, versión y entorno'))}</h3><div class="labs-profile-grid"><label>${esc(t('Perfil guardado'))}<select class="campo" data-release-profile><option value="">${esc(t('Sin perfil guardado'))}</option></select></label><label>${esc(t('Nombre del perfil'))}<input class="campo" data-release-name maxlength="80"></label><label>${esc(t('Proveedor'))}<select class="campo" data-release-provider><option value="netlify">Netlify</option><option value="github">GitHub Pages</option></select></label><label>${esc(t('Entorno'))}<select class="campo" data-release-environment><option value="production">${esc(t('Producción'))}</option><option value="staging">${esc(t('Preproducción'))}</option><option value="preview">${esc(t('Vista previa'))}</option></select></label><label>${esc(t('Canal'))}<select class="campo" data-release-channel><option value="stable">${esc(t('Estable'))}</option><option value="beta">Beta</option><option value="preview">Preview</option></select></label><label>${esc(t('Versión (SemVer)'))}<input class="campo" data-release-version maxlength="40" placeholder="1.2.3-beta.1"></label></div><div class="labs-actions"><button class="btn" type="button" data-release-save>${esc(t('Guardar perfil de destino'))}</button><button class="btn" type="button" data-release-delete disabled>${esc(t('Eliminar perfil'))}</button></div><p class="labs-disclosure">${esc(t('Los perfiles guardan nombres, versión y destino, nunca tokens. Separa producción, preproducción y previews en destinos distintos; la selección de canal no crea entornos aislados en el proveedor.'))}</p><p class="labs-provider-status" data-release-status role="status"></p></div>
          <div class="labs-publish-grid">
            <article class="labs-provider"><h3>Netlify</h3><p>${esc(t('Usa un Personal access token de Netlify. Puedes crear un sitio aquí o publicar en un Site ID existente.'))}</p><label>${esc(t('Nombre del sitio nuevo'))}<input class="campo" data-netlify-name maxlength="50" autocomplete="off"></label><label>${esc(t('Site ID de Netlify'))}<input class="campo" data-netlify-site maxlength="80" autocomplete="off" spellcheck="false"></label><label>${esc(t('Token de Netlify'))}<input class="campo" data-netlify-token type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false"></label><div class="labs-provider-actions"><button class="btn" type="button" data-netlify-create>${esc(t('Crear sitio'))}</button><button class="btn btn-primario" type="button" data-netlify-publish disabled>${esc(t('Publicar en Netlify'))}</button><button class="btn" type="button" data-netlify-status-check>${esc(t('Consultar estado y ajustes'))}</button></div><p class="labs-provider-status" data-netlify-status role="status"></p></article>
              <article class="labs-provider"><h3>GitHub Pages</h3><p>${esc(t('El token necesita acceso de escritura al repositorio y permiso para configurar Pages. Se publicará una rama gh-pages dedicada.'))}</p><p>${esc(t('GitHub Pages reemplazará el contenido de gh-pages. Si Pages usa GitHub Actions, Labs no cambiará esa configuración; el flujo podría requerir ajustes manuales.'))}</p><label>${esc(t('Propietario de GitHub'))}<input class="campo" data-github-owner maxlength="39" autocomplete="off" autocapitalize="off"></label><label>${esc(t('Repositorio'))}<input class="campo" data-github-repo maxlength="100" autocomplete="off" autocapitalize="off"></label><label>${esc(t('Token de GitHub'))}<input class="campo" data-github-token type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false"></label><button class="btn btn-primario" type="button" data-github-publish disabled>${esc(t('Publicar en GitHub Pages'))}</button><button class="btn" type="button" data-github-status-check>${esc(t('Consultar estado y ajustes'))}</button><p class="labs-provider-status" data-github-status role="status"></p></article>
          </div>
        </section>
        <section class="labs-package labs-project-card" aria-labelledby="labs-package-title"><div class="labs-section-head"><div><p class="labs-kicker">${esc(t('INTEGRIDAD DEL PAQUETE'))}</p><h2 id="labs-package-title">${esc(t('Firmas y licencias'))}</h2></div></div><p class="labs-disclosure">${esc(t('SHA-256 detecta cambios; la firma ECDSA identifica una clave, no demuestra por sí sola la identidad de su propietario ni que el contenido sea seguro.'))}</p>
          <div class="labs-package-key"><label>${esc(t('Contraseña para la clave (mínimo 12 caracteres)'))}<input class="campo" data-signing-passphrase type="password" minlength="12" maxlength="1024" autocomplete="new-password"></label><button class="btn" type="button" data-signing-create>${esc(t('Crear clave cifrada'))}</button><label>${esc(t('Archivo de clave cifrada'))}<input class="campo" data-signing-file type="file" accept=".nskey,application/json"></label><button class="btn" type="button" data-signing-unlock>${esc(t('Desbloquear clave'))}</button></div><p class="labs-provider-status" data-signing-status role="status">${esc(t('La clave privada solo permanece en memoria mientras esta vista está abierta.'))}</p>
          <div class="labs-package-grid"><article class="labs-provider"><h3>${esc(t('Paquete de proyecto'))}</h3><label>${esc(t('Nombre del paquete'))}<input class="campo" data-package-name maxlength="100" value="NoduStudio package"></label><label>${esc(t('Versión del paquete (SemVer)'))}<input class="campo" data-package-version maxlength="40" placeholder="1.2.3"></label><label>${esc(t('Canal del paquete'))}<select class="campo" data-package-channel><option value="stable">${esc(t('Estable'))}</option><option value="beta">Beta</option><option value="preview">Preview</option></select></label><label>${esc(t('Entorno del paquete'))}<select class="campo" data-package-environment><option value="production">${esc(t('Producción'))}</option><option value="staging">${esc(t('Preproducción'))}</option><option value="preview">${esc(t('Vista previa'))}</option></select></label><button class="btn btn-primario" type="button" data-package-sign disabled>${esc(t('Firmar y descargar paquete ZIP'))}</button><label>${esc(t('Paquete ZIP para verificar o importar'))}<input class="campo" data-package-file type="file" accept=".zip,application/zip"></label><button class="btn" type="button" data-package-verify disabled>${esc(t('Verificar paquete'))}</button><button class="btn" type="button" data-package-install disabled>${esc(t('Importar al proyecto seleccionado'))}</button><p class="labs-provider-status" data-package-status role="status"></p></article>
          <article class="labs-provider"><h3>${esc(t('Licencia firmada'))}</h3><label>${esc(t('Producto'))}<input class="campo" data-license-product maxlength="100" value="NoduStudio"></label><label>${esc(t('Titular'))}<input class="campo" data-license-holder maxlength="200"></label><label>${esc(t('Permisos (separados por coma)'))}<input class="campo" data-license-permissions maxlength="400"></label><label>${esc(t('Expira el (opcional)'))}<input class="campo" data-license-expiry type="date"></label><button class="btn btn-primario" type="button" data-license-sign disabled>${esc(t('Firmar y descargar licencia'))}</button><label>${esc(t('Archivo de licencia para verificar'))}<input class="campo" data-license-file type="file" accept=".nslicense,.json,application/json"></label><button class="btn" type="button" data-license-verify disabled>${esc(t('Verificar licencia'))}</button><p class="labs-provider-status" data-license-status role="status"></p></article></div>
          <p class="labs-disclosure">${esc(t('La clave cifrada se descarga a tu dispositivo y no se conserva en NoduStudio. Guarda una copia segura: olvidar la contraseña puede impedir volver a firmar. Las licencias son documentos firmados, no un mecanismo infalible contra copias.'))}</p>
          <div class="labs-trust"><h3>${esc(t('Firmantes de confianza en este dispositivo'))}</h3><p class="labs-disclosure">${esc(t('Añade una huella solo después de comprobarla por un canal independiente, por ejemplo una web oficial o una comunicación autenticada. Las claves incluidas en un ZIP no se confían automáticamente.'))}</p><div class="labs-trust-form"><label>${esc(t('Huella SHA-256 del firmante'))}<input class="campo" data-trust-fingerprint maxlength="64" spellcheck="false"></label><label>${esc(t('Etiqueta del firmante'))}<input class="campo" data-trust-label maxlength="100"></label><label class="labs-consent"><input type="checkbox" data-trust-consent><span>${esc(t('Confirmo que comparé esta huella con una fuente independiente.'))}</span></label><button class="btn" type="button" data-trust-add>${esc(t('Confiar en esta huella'))}</button></div><p class="labs-provider-status" data-trust-status role="status"></p><ul class="labs-history-list" data-trust-list><li>${esc(t('No hay firmantes registrados.'))}</li></ul></div>
        </section>
        <section class="labs-history labs-project-card" aria-labelledby="labs-history-title"><div class="labs-section-head"><div><p class="labs-kicker">${esc(t('PUBLICACIÓN'))}</p><h2 id="labs-history-title">${esc(t('Historial de publicaciones'))}</h2></div></div><p class="labs-disclosure">${esc(t('La copia local permite volver a desplegar versiones recientes. Las credenciales se solicitan de nuevo y nunca se guardan.'))}</p><ul class="labs-history-list" data-labs-history><li>${esc(t('No hay publicaciones guardadas en este dispositivo.'))}</li></ul></section>
      </main>`;

      const $ = selector => el.querySelector(selector);
      const status = $('[data-labs-status]');
      const select = $('[data-labs-project]');
      const projectOverview = $('[data-labs-project-overview]');
      const reportPanel = $('[data-labs-report]');
      const auditButton = $('[data-labs-audit]');
      const previewButton = $('[data-labs-preview]');
      const aiButton = $('[data-labs-ai]');
      const previewPanel = $('[data-labs-preview-panel]');
      const netlifyToken = $('[data-netlify-token]');
      const githubToken = $('[data-github-token]');
      const signingPassphrase = $('[data-signing-passphrase]');
      const providerStatus = (name, message, url = '', links = []) => publishLink($(`[data-${name}-status]`), message, url, t, links);
      const setBusy = (button, busy, message = '') => { button.disabled = busy; if (message) status.textContent = t(message); };
      const getProject = () => projects.find(project => project.id === selectedId);
      const refreshProjectOverview = async () => {
        if (!selectedId) { projectOverview.textContent = t('No hay ningún proyecto seleccionado.'); return; }
        projectOverview.textContent = t('Cargando inventario del proyecto…');
        try {
          const info = await projectTools.overview(selectedId);
          projectOverview.innerHTML = `<div class="labs-project-metrics"><span><b>${info.files}</b>${esc(t('archivos'))}</span><span><b>${(info.bytes / 1024).toFixed(1)} KB</b>${esc(t('Tamaño local'))}</span><span><b>${info.scene.entities}</b>${esc(t('Entidades de escena'))}</span><span><b>${info.scene.valid ? esc(t('Listo')) : esc(t('Revisar escena'))}</b>${esc(t(info.engine ? 'Proyecto Engine' : 'Proyecto web'))}</span></div><p>${esc(t('Archivo principal'))}: <code>${esc(info.principal)}</code> · ${esc(t(info.principalExists ? 'Existe' : 'No encontrado'))}</p>${!info.scene.valid ? `<p role="alert">${esc(t(info.scene.message || 'La escena necesita revisión.'))}</p>` : ''}<ul class="labs-project-extensions">${Object.entries(info.counts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([extension, count]) => `<li><code>${esc(extension)}</code><span>${count}</span></li>`).join('')}</ul>`;
        } catch (error) { projectOverview.textContent = error.message || t('No se pudo cargar el inventario del proyecto.'); }
      };
      const setProjectToolStatus = value => { $('[data-project-tools-status]').textContent = t(value); };
      const releaseData = provider => {
        const version = $('[data-release-version]').value.trim();
        if (!version) return null;
        if ($('[data-release-provider]').value !== provider || selectedReleaseProfileProvider && selectedReleaseProfileProvider !== provider) {
          throw new Error(t('El proveedor del perfil no coincide con el destino de publicación seleccionado.'));
        }
        if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
          throw new Error(t('La versión debe seguir SemVer, por ejemplo 1.2.3-beta.1.'));
        }
        const release = {
          version,
          channel: $('[data-release-channel]').value,
          environment: $('[data-release-environment]').value,
          profileName: $('[data-release-name]').value.trim()
        };
        if (release.channel === 'preview' && release.environment === 'production') {
          throw new Error(t('No se puede desplegar el canal preview en production.'));
        }
        return release;
      };
      const updatePackageButtons = () => {
        $('[data-package-sign]').disabled = !signingKey || !report;
        $('[data-license-sign]').disabled = !signingKey;
        $('[data-package-verify]').disabled = !$('[data-package-file]').files?.length;
        $('[data-license-verify]').disabled = !$('[data-license-file]').files?.length;
        $('[data-package-install]').disabled = !verifiedPackage?.valid || verifiedPackage?.trust?.status !== 'trusted' || !selectedId;
        $('[data-checks-import]').disabled = !importedCheckSuite || !selectedId;
      };

      const createSigningIdentity = async () => {
        const password = signingPassphrase.value;
        const button = $('[data-signing-create]');
        button.disabled = true;
        try {
          const identity = await createSigningKey();
          const encrypted = await encryptSigningKey(identity.privateKey, password);
          signingKey = { privateKey: identity.privateKey, publicKeyJwk: encrypted.publicKey, fingerprint: identity.fingerprint };
          downloadJson(encrypted, `nodustudio-signing-key-${identity.fingerprint.slice(0, 12)}.nskey`);
          signingPassphrase.value = '';
          $('[data-signing-status]').textContent = `${t('Clave generada y descargada cifrada. Huella pública')}: ${identity.fingerprint}`;
          updatePackageButtons();
        } catch (error) {
          $('[data-signing-status]').textContent = t(error.message || 'No se pudo crear la clave de firma.');
        } finally { button.disabled = false; }
      };

      const unlockSigningIdentity = async () => {
        const file = $('[data-signing-file]').files?.[0];
        const password = signingPassphrase.value;
        const button = $('[data-signing-unlock]');
        button.disabled = true;
        try {
          if (!file || file.size > 20_000) throw new Error(t('Selecciona un archivo de clave cifrada de hasta 20 KB.'));
          const envelope = JSON.parse(await file.text());
          signingKey = await unlockSigningKey(envelope, password);
          signingPassphrase.value = '';
          $('[data-signing-status]').textContent = `${t('Clave desbloqueada solo en memoria. Huella pública')}: ${signingKey.fingerprint}`;
          updatePackageButtons();
        } catch (error) {
          signingKey = null;
          updatePackageButtons();
          $('[data-signing-status]').textContent = t(error.message || 'No se pudo desbloquear la clave.');
        } finally { button.disabled = false; }
      };

      const signCurrentPackage = async () => {
        const button = $('[data-package-sign]');
        button.disabled = true;
        try {
          if (!report || !signingKey) throw new Error(t('Analiza un proyecto y desbloquea una clave antes de firmar.'));
          const name = $('[data-package-name]').value.trim() || getProject()?.name || 'NoduStudio package';
          const version = $('[data-package-version]').value.trim();
          const release = version ? {
            version, channel: $('[data-package-channel]').value, environment: $('[data-package-environment]').value
          } : null;
          const manifest = await createManifest(report.files, name, release);
          const signed = await signManifest(manifest, signingKey);
          const bytes = crearZip([
            ...report.files.map(file => ({ ruta: file.path, datos: file.text })),
            { ruta: INTEGRITY_MANIFEST_PATH, datos: JSON.stringify(signed, null, 2) }
          ], { maxTotal: 9 * 1024 * 1024 });
          const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `${packageSlug(name)}-signed.zip`;
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          $('[data-package-status]').textContent = `${t('Paquete firmado y descargado. Verifica la huella pública del firmante')}: ${signed.signer.fingerprint}`;
        } catch (error) {
          $('[data-package-status]').textContent = t(error.message || 'No se pudo firmar el paquete.');
        } finally { updatePackageButtons(); }
      };

      const verifySelectedPackage = async () => {
        const button = $('[data-package-verify]');
        button.disabled = true;
        try {
          const file = $('[data-package-file]').files?.[0];
          if (!file || file.size > 9 * 1024 * 1024) throw new Error(t('Selecciona un paquete ZIP de hasta 9 MB.'));
          const { entradas, omitidos } = await leerZip(new Uint8Array(await file.arrayBuffer()), {
            maxArchivos: 501, maxArchivo: 8 * 1024 * 1024, maxTotal: 9 * 1024 * 1024
          });
          if (omitidos.length) throw new Error(t('No se pudo leer cada archivo del ZIP con integridad.'));
          const metadata = entradas.find(entry => entry.ruta === INTEGRITY_MANIFEST_PATH);
          if (!metadata) throw new Error(t('El ZIP no contiene un manifiesto de NoduStudio firmado.'));
          if (metadata.datos.byteLength > 200_000) throw new Error(t('El manifiesto firmado supera el tamaño permitido.'));
          let envelope;
          try { envelope = JSON.parse(new TextDecoder().decode(metadata.datos)); }
          catch { throw new Error(t('El manifiesto firmado del paquete no es JSON válido.')); }
          const result = await verifyManifest(envelope, entradas.filter(entry => entry !== metadata).map(entry => ({
            path: entry.ruta, bytes: entry.datos
          })));
          const trust = result.valid ? await labsApi.checkSigner(envelope) : { status: 'invalid' };
          verifiedPackage = result.valid
            ? { valid: true, trust, envelope, files: entradas.filter(entry => entry !== metadata).map(entry => ({ path: entry.ruta, bytes: entry.datos })) }
            : null;
          const release = envelope.manifest?.release;
          const releaseLabel = release ? ` · ${release.version} · ${t(release.channel)} · ${t(release.environment)}` : '';
          const trustLabel = trust.status === 'trusted'
            ? `${t('Firmante de confianza')}: ${trust.label}`
            : trust.status === 'revoked' ? t('El firmante está revocado en este dispositivo.')
              : t('Firmante desconocido: valida su huella independientemente antes de confiar.');
          $('[data-package-status]').textContent = result.valid
            ? `${t('Firma e integridad válidas')}${releaseLabel} · ${trustLabel} · ${result.fingerprint}`
            : `${t('Paquete no válido')}: ${t(result.reason)}`;
        } catch (error) {
          verifiedPackage = null;
          $('[data-package-status]').textContent = t(error.message || 'No se pudo verificar el paquete.');
        } finally { updatePackageButtons(); }
      };

      const installVerifiedPackage = async () => {
        if (!verifiedPackage?.valid || verifiedPackage.trust.status !== 'trusted') return;
        const release = verifiedPackage.envelope.manifest.release;
        const summary = `${t('Paquete')}: ${verifiedPackage.envelope.manifest.name} · ${t('Firmante')}: ${verifiedPackage.trust.label} · ${verifiedPackage.files.length} ${t('archivos')} · ${t('Proyecto destino')}: ${getProject()?.name || selectedId}${release ? ` · ${release.version} (${t(release.channel)})` : ''}`;
        if (!(await app.use('ui').confirmar(summary, t('Importar paquete verificado'), false))) return;
        const button = $('[data-package-install]');
        button.disabled = true;
        try {
          const result = await labsApi.importSignedPackage(selectedId, verifiedPackage.envelope, verifiedPackage.files);
          $('[data-package-status]').textContent = `${t('Paquete importado en el proyecto seleccionado')}: ${result.added} ${t('archivos')}.`;
          verifiedPackage = null;
          await runAudit();
        } catch (error) {
          $('[data-package-status]').textContent = t(error.message || 'No se pudo importar el paquete verificado.');
        } finally { updatePackageButtons(); }
      };

      const trustSigner = async () => {
        try {
          const record = await labsApi.saveTrustedSigner({
            fingerprint: $('[data-trust-fingerprint]').value,
            label: $('[data-trust-label]').value,
            independentlyVerified: $('[data-trust-consent]').checked
          });
          $('[data-trust-status]').textContent = `${t('Firmante guardado como confiable en este dispositivo')}: ${record.label}`;
          $('[data-trust-fingerprint]').value = '';
          $('[data-trust-label]').value = '';
          $('[data-trust-consent]').checked = false;
          await renderTrustedSigners();
          if ($('[data-package-file]').files?.length) await verifySelectedPackage();
        } catch (error) { $('[data-trust-status]').textContent = t(error.message || 'No se pudo guardar la confianza del firmante.'); }
      };

      const saveReleaseProfile = async () => {
        const provider = $('[data-release-provider]').value;
        const destination = provider === 'netlify'
          ? { siteId: $('[data-netlify-site]').value.trim() }
          : { owner: $('[data-github-owner]').value.trim(), repo: $('[data-github-repo]').value.trim() };
        try {
          const profile = await labsApi.saveReleaseProfile(selectedId, {
            name: $('[data-release-name]').value,
            provider,
            environment: $('[data-release-environment]').value,
            channel: $('[data-release-channel]').value,
            version: $('[data-release-version]').value,
            destination
          });
          $('[data-release-status]').textContent = `${t('Perfil de publicación guardado')}: ${profile.name}`;
          await renderReleaseProfiles();
          $('[data-release-profile]').value = profile.id;
          selectedReleaseProfileProvider = profile.provider;
          $('[data-release-delete]').disabled = false;
        } catch (error) { $('[data-release-status]').textContent = t(error.message || 'No se pudo guardar el perfil de publicación.'); }
      };

      const applyReleaseProfile = async profileId => {
        const profiles = await labsApi.releaseProfiles(selectedId);
        const profile = profiles.find(item => item.id === profileId);
        selectedReleaseProfileProvider = profile?.provider || null;
        $('[data-release-delete]').disabled = !profile;
        if (!profile) return;
        $('[data-release-name]').value = profile.name;
        $('[data-release-provider]').value = profile.provider;
        $('[data-release-environment]').value = profile.environment;
        $('[data-release-channel]').value = profile.channel;
        $('[data-release-version]').value = profile.version;
        if (profile.provider === 'netlify') $('[data-netlify-site]').value = profile.destination.siteId;
        else {
          $('[data-github-owner]').value = profile.destination.owner;
          $('[data-github-repo]').value = profile.destination.repo;
        }
        $('[data-release-status]').textContent = `${t('Perfil de publicación seleccionado')}: ${profile.name}`;
      };

      const exportCheckSuite = async () => {
        try {
          const suite = await labsApi.exportChecks(selectedId);
          if (!suite) throw new Error(t('No hay comprobaciones que exportar.'));
          downloadJson(suite, `${packageSlug(getProject()?.name)}-checks.nschecks.json`);
          $('[data-checks-status]').textContent = `${t('Suite de comprobaciones descargada')}: ${suite.checks.length}`;
        } catch (error) { $('[data-checks-status]').textContent = t(error.message || 'No se pudo exportar la suite de pruebas.'); }
      };

      const importCheckSuite = async () => {
        try {
          if (!importedCheckSuite) return;
          const result = await labsApi.importChecks(selectedId, importedCheckSuite);
          importedCheckSuite = null;
          $('[data-checks-file]').value = '';
          $('[data-checks-status]').textContent = `${t('Suite añadida')}: ${result.added} · ${t('Total')}: ${result.total}`;
          await renderSavedChecks();
          await runAudit();
        } catch (error) { $('[data-checks-status]').textContent = t(error.message || 'No se pudo importar la suite de pruebas.'); }
        finally { updatePackageButtons(); }
      };

      const refreshDeploymentStatus = async deploymentId => {
        const record = (await labsApi.deploymentHistory(selectedId)).find(item => item.id === deploymentId);
        if (!record) throw new Error(t('No se encontró esta publicación en el historial local.'));
        const provider = record.provider;
        const credentials = await app.use('ui').dialogo({
          titulo: t('Introduce token de {provider}').replace('{provider}', provider === 'netlify' ? 'Netlify' : 'GitHub'),
          campos: [{ id: 'token', label: t('Token temporal'), tipo: 'password' }],
          ok: t('Consultar estado')
        });
        if (!credentials?.token?.trim()) return;
        try {
          const result = provider === 'netlify'
            ? await labsApi.inspectNetlifySite({ token: credentials.token, siteId: record.destination.siteId })
            : await labsApi.inspectGitHubPages({ token: credentials.token, owner: record.destination.owner, repo: record.destination.repo });
          const latest = provider === 'netlify' ? result.deploy : result;
          const checked = await labsApi.recordStatusCheck(selectedId, deploymentId, {
            status: latest.state || latest.status,
            detail: latest.errorMessage || (latest.customDomain ? `${t('Dominio personalizado')}: ${latest.customDomain}` : ''),
            url: latest.deployUrl || result.url || result.siteUrl || ''
          });
          providerStatus(provider, `${t('Última comprobación')}: ${checked.status}${checked.detail ? ` · ${checked.detail}` : ''}`, checked.url);
          await refreshHistory();
        } finally {
          if (provider === 'netlify') netlifyToken.value = '';
          else githubToken.value = '';
        }
      };

      const signLicenseFile = async () => {
        const button = $('[data-license-sign]');
        button.disabled = true;
        try {
          const license = await signLicense({
            product: $('[data-license-product]').value,
            holder: $('[data-license-holder]').value,
            permissions: $('[data-license-permissions]').value.split(','),
            expiresAt: $('[data-license-expiry]').value
          }, signingKey);
          downloadJson(license, `nodustudio-license-${packageSlug(license.license.product)}.nslicense.json`);
          $('[data-license-status]').textContent = `${t('Licencia firmada y descargada. Huella pública')}: ${license.signer.fingerprint}`;
        } catch (error) {
          $('[data-license-status]').textContent = t(error.message || 'No se pudo firmar la licencia.');
        } finally { updatePackageButtons(); }
      };

      const verifySelectedLicense = async () => {
        const button = $('[data-license-verify]');
        button.disabled = true;
        try {
          const file = $('[data-license-file]').files?.[0];
          if (!file || file.size > 100_000) throw new Error(t('Selecciona un archivo de licencia de hasta 100 KB.'));
          const envelope = JSON.parse(await file.text());
          const result = await verifyLicense(envelope);
          $('[data-license-status]').textContent = result.valid
            ? `${t('Licencia válida')}: ${result.license.product} · ${result.license.holder} · ${result.fingerprint}`
            : `${t('Licencia no válida')}: ${t(result.reason)}`;
        } catch (error) {
          $('[data-license-status]').textContent = t(error.message || 'No se pudo verificar la licencia.');
        } finally { updatePackageButtons(); }
      };

      const showReport = result => {
        report = result;
        reportPanel.hidden = false;
        $('[data-labs-counts]').textContent = `${result.counts.error} ${t('errores')} · ${result.counts.warning} ${t('avisos')} · ${result.files.length} ${t('archivos')}`;
        $('[data-labs-pages]').textContent = `${t('Páginas')}: ${result.pages?.length || 0}`;
        $('[data-labs-issues]').innerHTML = result.issues.length
          ? result.issues.map(issue => issueMarkup(issue, t)).join('')
          : `<li class="labs-issue is-ok">${esc(t('No se encontraron problemas en las comprobaciones disponibles.'))}</li>`;
        aiButton.disabled = false;
        updatePackageButtons();
        $('[data-netlify-publish]').disabled = !result.publishable;
        $('[data-github-publish]').disabled = !result.publishable;
        status.textContent = t(result.publishable ? 'No hay errores bloqueantes. Revisa los avisos antes de publicar.' : 'Corrige los errores antes de publicar.');
        updateCheckForm(result);
      };

      const renderChecks = async () => {
        await renderSavedChecks();
      };

      const updateCheckForm = result => {
        $('[data-labs-check-path]').innerHTML = result.files.map(file => `<option value="${esc(file.path)}">${esc(file.path)}</option>`).join('');
        renderChecks();
      };

      const refreshHistory = async (projectId = selectedId) => {
        const list = $('[data-labs-history]');
        try {
          const history = await labsApi.deploymentHistory(projectId);
          list.innerHTML = history.length ? history.map(item => {
            const provider = item.provider === 'netlify' ? 'Netlify' : 'GitHub Pages';
            const destination = item.provider === 'netlify' ? item.destination.siteId : `${item.destination.owner}/${item.destination.repo}`;
            const date = Number.isFinite(Date.parse(item.createdAt)) ? new Date(item.createdAt).toLocaleString() : '';
            const release = item.release ? `${item.release.version} · ${t(item.release.channel)} · ${t(item.release.environment)}` : '';
            const checked = item.lastStatus ? `${t('Última comprobación')}: ${item.lastStatus.status} · ${new Date(item.lastStatus.checkedAt).toLocaleString()}` : '';
            return `<li><span><b>${esc(provider)} · ${esc(destination)}</b><small>${esc(release)}${release && date ? ' · ' : ''}${esc(date)}${checked ? `<br>${esc(checked)}` : ''}</small></span><span class="labs-history-actions"><button class="btn" type="button" data-deploy-status="${esc(item.id)}">${esc(t('Consultar estado'))}</button><button class="btn" type="button" data-labs-restore="${esc(item.id)}" ${item.snapshotAvailable ? '' : 'disabled'}>${esc(t('Redesplegar esta versión'))}</button></span></li>`;
          }).join('') : `<li>${esc(t('No hay publicaciones guardadas en este dispositivo.'))}</li>`;
        } catch (error) { list.innerHTML = `<li role="alert">${esc(error.message || t('No se pudo analizar el proyecto.'))}</li>`; }
      };

      const renderTrustedSigners = async () => {
        const list = $('[data-trust-list]');
        try {
          const signers = await labsApi.trustedSigners();
          list.innerHTML = signers.length ? signers.map(item => `<li><span><b>${esc(item.label)} · ${esc(t(item.status === 'revoked' ? 'Revocado' : 'Confiable'))}</b><small>${esc(item.fingerprint)}</small></span><span class="labs-history-actions">${item.status === 'trusted' ? `<button class="btn" type="button" data-trust-revoke="${esc(item.fingerprint)}">${esc(t('Revocar'))}</button>` : ''}<button class="btn" type="button" data-trust-forget="${esc(item.fingerprint)}">${esc(t('Eliminar huella'))}</button></span></li>`).join('') : `<li>${esc(t('No hay firmantes registrados.'))}</li>`;
        } catch (error) { list.innerHTML = `<li role="alert">${esc(t(error.message || 'El registro local de firmantes confiables no es válido.'))}</li>`; }
      };

      const renderReleaseProfiles = async () => {
        const select = $('[data-release-profile]');
        selectedReleaseProfileProvider = null;
        try {
          const profiles = await labsApi.releaseProfiles(selectedId);
          select.innerHTML = `<option value="">${esc(t('Sin perfil guardado'))}</option>${profiles.map(item => `<option value="${esc(item.id)}">${esc(item.name)} · ${esc(item.version)} · ${esc(t(item.environment))}</option>`).join('')}`;
          $('[data-release-delete]').disabled = true;
        } catch (error) { $('[data-release-status]').textContent = t(error.message || 'No se pudieron cargar los perfiles de publicación.'); }
      };

      const renderSavedChecks = async () => {
        const list = $('[data-labs-check-list]');
        try {
          const checks = await labsApi.listChecks(selectedId);
          list.innerHTML = checks.length ? checks.map(check => `<li><span><b>${esc(check.name)}</b><small>${esc(check.path)}</small></span><button class="btn" type="button" data-labs-check-delete="${esc(check.id)}">${esc(t('Eliminar'))}</button></li>`).join('') : `<li>${esc(t('No hay comprobaciones guardadas.'))}</li>`;
        } catch (error) { list.innerHTML = `<li role="alert">${esc(t(error.message || 'No se pudo analizar el proyecto.'))}</li>`; }
      };

      const runAudit = async () => {
        if (!selectedId) return;
        setBusy(auditButton, true, 'Analizando proyecto…');
        report = null;
        reportPanel.hidden = true;
        $('[data-netlify-publish]').disabled = true;
        $('[data-github-publish]').disabled = true;
        aiButton.disabled = true;
        try { showReport(await labsApi.inspect(selectedId)); }
        catch (error) { status.textContent = t(error.message || 'No se pudo analizar el proyecto.'); }
        finally { auditButton.disabled = false; }
      };

      const openPreview = async () => {
        if (!selectedId) return;
        setBusy(previewButton, true, 'Preparando vista previa…');
        try {
          showReport(await labsApi.inspect(selectedId));
          const project = getProject();
          const entry = report.files.find(file => file.path === project?.principal) ||
            report.files.find(file => file.path === 'index.html');
          if (!entry || !/\.html?$/i.test(entry.path)) throw new Error(t('No se encontró una página HTML para abrir la vista previa.'));
          previewDocs = report.files.map(file => ({ name: `${selectedId}/${file.path}`, text: /\.html?$/i.test(file.path) ? injectResponsiveProbe(file.text) : file.text }));
          const doc = previewDocs.find(file => file.name === `${selectedId}/${entry.path}`);
          previewPanel.hidden = false;
          $('[data-labs-live]').innerHTML = `<li>${esc(t('Medición pendiente; cambia de tamaño para probar overflow.'))}</li>`;
          const runnerEl = $('[data-labs-runner]');
          previewObserver?.disconnect();
          runner?.destroy();
          runner = app.use('ejecutar').montar(runnerEl);
          await runner.run(doc, previewDocs);
          const previewFrame = runnerEl.querySelector('iframe');
          if (previewFrame) { previewFrame.style.width = '375px'; previewFrame.style.maxWidth = '100%'; }
          const consoleEl = runnerEl.querySelector('.cons');
          if (consoleEl) {
            const seen = new Set();
            const collect = () => {
              for (const line of consoleEl.children) {
                const text = line.textContent || '';
                if (text.startsWith('NODUSTUDIO_LABS_RESPONSIVE ')) {
                  try {
                    const value = JSON.parse(text.slice('NODUSTUDIO_LABS_RESPONSIVE '.length));
                    const key = `${value.viewport}:${value.document}`;
                    if (seen.has(key)) continue;
                    if (!seen.size) $('[data-labs-live]').replaceChildren();
                    seen.add(key);
                    const item = document.createElement('li');
                    item.textContent = value.overflow
                      ? t('Desbordamiento horizontal detectado ({document}px / {viewport}px).').replace('{document}', value.document).replace('{viewport}', value.viewport)
                      : t('Sin desbordamiento horizontal ({viewport}px).').replace('{viewport}', value.viewport);
                    item.classList.toggle('is-warning', !!value.overflow);
                    $('[data-labs-live]').prepend(item);
                  } catch {}
                } else if (line.classList.contains('error') || line.classList.contains('warn')) {
                  const key = `${line.className}:${text}`;
                  if (seen.has(key)) continue;
                  seen.add(key);
                  const item = document.createElement('li');
                  item.textContent = text.slice(0, 300);
                  item.classList.add('is-warning');
                  $('[data-labs-live]').append(item);
                }
              }
            };
            previewObserver = new MutationObserver(collect);
            previewObserver.observe(consoleEl, { childList: true, subtree: true });
            collect();
          }
          status.textContent = t('Vista previa aislada lista. Los enlaces y la red siguen protegidos por el entorno del IDE.');
        } catch (error) { status.textContent = t(error.message || 'No se pudo abrir la vista previa.'); }
        finally { previewButton.disabled = false; }
      };

      const auditContext = () => {
        if (!report) return null;
        const issues = report.issues.map(issue => `${issue.severity.toUpperCase()} ${issue.path}${issue.path ? ':' + issue.line : ''}: ${issue.checkName ? `${issue.checkName}: ` : ''}${t(ISSUE_LABELS[issue.code] || 'No se pudo analizar este elemento.')}`);
        return {
          nombre: `NoduStudio Labs · ${report.project.name}`,
          texto: [
            `Proyecto web: ${report.project.name}`,
            `Archivos: ${report.files.length}; errores: ${report.counts.error}; avisos: ${report.counts.warning}.`,
            ...issues
          ].join('\n').slice(0, 20_000)
        };
      };

      const confirmReview = (provider, destination, reviewed, release = null) => new Promise(resolve => {
        const warningCount = reviewed.counts.warning;
        const names = reviewed.files.map(file => `<li>${esc(file.path)} <small>${bytesLabel(file.size)}</small></li>`).join('');
        let closed = false;
        const sheet = app.use('ui').hoja({
          titulo: t('Revisar publicación'),
          alCerrar: () => { if (!closed) resolve(false); },
          html: `<div class="labs-review"><p><b>${esc(provider)}</b> · ${esc(t('Destino'))}: ${esc(destination)}</p>${release ? `<p>${esc(t('Versión'))}: ${esc(release.version)} · ${esc(t(release.channel))} · ${esc(t(release.environment))}${release.profileName ? ` · ${esc(release.profileName)}` : ''}</p>` : ''}<p>${reviewed.files.length} ${esc(t('archivos'))} · ${esc(t('Total'))}: ${bytesLabel(reviewed.totalBytes)}</p><details open><summary>${esc(t('Archivos que se publicarán'))}</summary><ul class="labs-review-files">${names}</ul></details><div class="labs-review-issues">${reviewed.issues.filter(issue => issue.severity === 'warning').map(issue => issueMarkup(issue, t)).join('')}</div><label><input type="checkbox" data-review-files> ${esc(t('Confirmo que he revisado los archivos y el destino.'))}</label><label><input type="checkbox" data-review-public> ${esc(t('Entiendo que el sitio será público y sustituirá el contenido del destino.'))}</label>${warningCount ? `<p>${esc(t('Revisar los avisos antes de continuar.'))} (${warningCount})</p><label><input type="checkbox" data-review-warnings> ${esc(t('Revisar los avisos antes de continuar.'))}</label>` : ''}<div class="labs-review-actions"><button class="btn btn-ghost" type="button" data-review-cancel>${esc(t('Cancelar'))}</button><button class="btn btn-primario" type="button" data-review-accept disabled>${esc(t('Publicar ahora'))}</button></div></div>`
        });
        const accept = sheet.el.querySelector('[data-review-accept]');
        const controls = [...sheet.el.querySelectorAll('input[type=checkbox]')];
        const update = () => { accept.disabled = !controls.every(input => input.checked); };
        controls.forEach(input => input.addEventListener('change', update));
        sheet.el.querySelector('[data-review-cancel]').addEventListener('click', () => sheet.cerrar());
        accept.addEventListener('click', () => { closed = true; resolve(true); sheet.cerrar(); });
      });

      const saveHistory = async (projectId, provider, destination, result, reviewed, release = null) => {
        try {
          await labsApi.recordDeployment({ projectId, provider, destination, result, files: reviewed.files, release });
          if (selectedId === projectId) await refreshHistory(projectId);
        } catch (error) {
          providerStatus(provider, { key: 'Publicación completada, pero no se pudo guardar su copia local: {error}', params: { error: error.message || '' } }, result.url);
        }
      };

      const checkNetlifyStatus = async () => {
        const button = $('[data-netlify-status-check]');
        button.disabled = true;
        try {
          const result = await labsApi.inspectNetlifySite({
            token: netlifyToken.value, siteId: $('[data-netlify-site]').value
          });
          const message = {
            key: 'Último despliegue de Netlify: {state}{detail}',
            params: {
              state: result.deploy.state,
              detail: result.deploy.errorMessage ? ` · ${result.deploy.errorMessage}` : result.customDomain ? ` · ${t('Dominio personalizado')}: ${result.customDomain}` : ''
            }
          };
          providerStatus('netlify', message, result.deploy.deployUrl || result.siteUrl, [
            { label: 'Abrir sitio de producción', url: result.siteUrl },
            { label: 'Panel de Netlify', url: result.dashboardUrl },
            { label: 'Dominios y DNS', url: result.domainsUrl },
            { label: 'Variables de entorno', url: result.environmentUrl }
          ]);
        } catch (error) {
          providerStatus('netlify', error?.key ? error : error.message || 'No se pudo consultar el estado de Netlify.');
        } finally { netlifyToken.value = ''; button.disabled = false; }
      };

      const checkGitHubStatus = async () => {
        const button = $('[data-github-status-check]');
        button.disabled = true;
        try {
          const result = await labsApi.inspectGitHubPages({
            token: githubToken.value, owner: $('[data-github-owner]').value, repo: $('[data-github-repo]').value
          });
          const source = result.source ? ` · ${result.source.branch}${result.source.path}` : '';
          const domain = result.customDomain ? ` · ${t('Dominio personalizado')}: ${result.customDomain}` : '';
          const https = result.httpsEnforced ? ` · ${t('HTTPS obligatorio')}` : '';
          providerStatus('github', { key: 'Estado de GitHub Pages: {status}{source}{domain}{https}', params: { status: result.status, source, domain, https } }, result.url, [
            { label: 'Ajustes de Pages', url: result.dashboardUrl },
            { label: 'Variables y secretos de Actions', url: result.environmentUrl }
          ]);
        } catch (error) {
          providerStatus('github', error?.key ? error : error.message || 'No se pudo consultar el estado de GitHub Pages.');
        } finally { githubToken.value = ''; button.disabled = false; }
      };

      const restore = async deploymentId => {
        const item = (await labsApi.deploymentHistory(selectedId)).find(record => record.id === deploymentId);
        if (!item?.snapshotAvailable) return;
        const provider = item.provider === 'netlify' ? 'Netlify' : 'GitHub';
        const destination = item.provider === 'netlify' ? item.destination.siteId : `${item.destination.owner}/${item.destination.repo}`;
        const reviewed = await labsApi.reviewDeployment(selectedId, deploymentId);
        if (!reviewed.publishable) throw new Error(t('Corrige los errores antes de publicar.'));
        if (!(await confirmReview(provider, destination, reviewed))) return;
        const credentials = await app.use('ui').dialogo({
          titulo: t('Introduce token de {provider}').replace('{provider}', provider),
          campos: [{ id: 'token', label: t('Introduce token de {provider}').replace('{provider}', provider), tipo: 'password' }],
          ok: t('Publicar ahora')
        });
        if (!credentials?.token?.trim()) return;
        providerStatus(item.provider, item.provider === 'netlify' ? 'Publicando en Netlify…' : 'Publicando en GitHub Pages…');
        try {
          const result = await labsApi.restoreDeployment({
            projectId: selectedId, deploymentId, token: credentials.token, reviewed, reviewedDestination: item.destination,
            onProgress: (done, total) => providerStatus(item.provider, item.provider === 'netlify'
              ? `Subiendo archivos a Netlify: ${done}/${total}…`
              : `Preparando archivos para GitHub: ${done}/${total}…`)
          });
          providerStatus(item.provider, item.provider === 'netlify' ? 'Publicación de Netlify lista.' : 'Publicación enviada a GitHub Pages. Puede tardar unos minutos en estar disponible.', result.url);
          await refreshHistory();
        } catch (error) { providerStatus(item.provider, error?.key ? error : error.message || 'No se pudo completar la publicación.'); }
      };

      const createSite = async () => {
        const button = $('[data-netlify-create]');
        const token = netlifyToken.value.trim();
        button.disabled = true;
        providerStatus('netlify', 'Creando sitio de Netlify…');
        try {
          const result = await labsApi.createNetlifySite({ token, name: $('[data-netlify-name]').value || getProject()?.name });
          $('[data-netlify-site]').value = result.id;
          providerStatus('netlify', 'Sitio de Netlify creado. Conserva el Site ID para publicarlo después.', result.url);
        } catch (error) { providerStatus('netlify', error?.key ? error : error.message || 'No se pudo crear el sitio de Netlify.'); }
        finally { netlifyToken.value = ''; button.disabled = false; }
      };

      const publishNetlify = async () => {
        const button = $('[data-netlify-publish]');
        if (!report?.publishable || !selectedId) { providerStatus('netlify', 'Analiza y corrige el proyecto antes de publicar.'); return; }
        const projectId = selectedId;
        const token = netlifyToken.value.trim(), siteId = $('[data-netlify-site]').value.trim();
        let release;
        try { release = releaseData('netlify'); }
        catch (error) { providerStatus('netlify', error.message); return; }
        button.disabled = true;
        try {
          const reviewed = await labsApi.inspect(projectId);
          if (selectedId !== projectId) return;
          showReport(reviewed);
          if (!reviewed.publishable) throw new Error(t('Corrige los errores antes de publicar.'));
          if (!(await confirmReview('Netlify', siteId || $('[data-netlify-name]').value.trim(), reviewed, release))) return;
          if (selectedId !== projectId) return;
          providerStatus('netlify', 'Publicando en Netlify…');
          const result = await labsApi.publishNetlify({
            projectId, token, siteId, reviewed,
            onProgress: (done, total) => providerStatus('netlify', `Subiendo archivos a Netlify: ${done}/${total}…`)
          });
          providerStatus('netlify', result.ready ? 'Publicación de Netlify lista.' : 'Netlify recibió la publicación y sigue procesándola.', result.url, [
            { label: 'Abrir sitio de producción', url: result.siteUrl },
            { label: 'Panel de Netlify', url: `https://app.netlify.com/sites/${encodeURIComponent(siteId)}/overview` },
            { label: 'Dominios y DNS', url: `https://app.netlify.com/sites/${encodeURIComponent(siteId)}/domain-management` },
            { label: 'Variables de entorno', url: `https://app.netlify.com/sites/${encodeURIComponent(siteId)}/configuration/env` }
          ]);
          await saveHistory(projectId, 'netlify', { siteId }, result, reviewed, release);
        } catch (error) { providerStatus('netlify', error?.key ? error : error.message || 'No se pudo publicar en Netlify.'); }
        finally { netlifyToken.value = ''; button.disabled = !report?.publishable; }
      };

      const publishGitHub = async () => {
        const button = $('[data-github-publish]');
        if (!report?.publishable || !selectedId) { providerStatus('github', 'Analiza y corrige el proyecto antes de publicar.'); return; }
        const projectId = selectedId;
        const token = githubToken.value.trim(), owner = $('[data-github-owner]').value.trim(), repo = $('[data-github-repo]').value.trim();
        let release;
        try { release = releaseData('github'); }
        catch (error) { providerStatus('github', error.message); return; }
        button.disabled = true;
        try {
          const reviewed = await labsApi.inspect(projectId);
          if (selectedId !== projectId) return;
          showReport(reviewed);
          if (!reviewed.publishable) throw new Error(t('Corrige los errores antes de publicar.'));
          if (!(await confirmReview('GitHub Pages', `${owner}/${repo} · gh-pages`, reviewed, release))) return;
          if (selectedId !== projectId) return;
          providerStatus('github', 'Publicando en GitHub Pages…');
          const result = await labsApi.publishGitHubPages({
            projectId, token, owner, repo, reviewed,
            onProgress: (done, total) => providerStatus('github', `Preparando archivos para GitHub: ${done}/${total}…`)
          });
          providerStatus('github', result.pageError
            ? { key: 'Los archivos están en gh-pages, pero no se pudo configurar Pages: {error}', params: { error: result.pageError } }
            : 'Publicación enviada a GitHub Pages. Puede tardar unos minutos en estar disponible.',
          result.url, [
            { label: 'Ajustes de Pages', url: `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/settings/pages` },
            { label: 'Variables y secretos de Actions', url: `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/settings/secrets/actions` }
          ]);
          await saveHistory(projectId, 'github', { owner, repo }, result, reviewed, release);
        } catch (error) { providerStatus('github', error?.key ? error : error.message || 'No se pudo publicar en GitHub Pages.'); }
        finally { githubToken.value = ''; button.disabled = !report?.publishable; }
      };

      const click = event => {
        const action = event.target.closest('[data-labs-audit], [data-labs-preview], [data-labs-ai], [data-netlify-create], [data-netlify-publish], [data-github-publish], [data-netlify-status-check], [data-github-status-check], [data-labs-width], [data-labs-check-delete], [data-labs-restore], [data-signing-create], [data-signing-unlock], [data-package-sign], [data-package-verify], [data-package-install], [data-license-sign], [data-license-verify], [data-trust-add], [data-trust-revoke], [data-trust-forget], [data-release-save], [data-release-delete], [data-checks-export], [data-checks-import], [data-deploy-status], [data-project-open-engine], [data-project-export], [data-project-duplicate]');
        if (!action) return;
        if (action.hasAttribute('data-project-open-engine')) location.hash = `#/engine?project=${encodeURIComponent(selectedId)}`;
        else if (action.hasAttribute('data-project-export')) {
          action.disabled = true;
          projectTools.exportProject(selectedId).then(result => app.use('archivos').entregar(result.name, result.bytes))
            .then(() => setProjectToolStatus('ZIP del proyecto exportado.'))
            .catch(error => setProjectToolStatus(error.message || 'No se pudo exportar el proyecto.'))
            .finally(() => { action.disabled = false; });
        } else if (action.hasAttribute('data-project-duplicate')) {
          action.disabled = true;
          projectTools.duplicate(selectedId).then(async id => {
            projects = await labsApi.projects();
            select.innerHTML = projects.map(project => `<option value="${esc(project.id)}" ${project.id === selectedId ? 'selected' : ''}>${esc(project.name)} · ${project.files} ${esc(t('archivos'))}</option>`).join('');
            setProjectToolStatus('Proyecto duplicado en este dispositivo.');
          }).catch(error => setProjectToolStatus(error.message || 'No se pudo duplicar el proyecto.'))
            .finally(() => { action.disabled = false; });
        } else if (action.hasAttribute('data-labs-audit')) runAudit();
        else if (action.hasAttribute('data-labs-preview')) openPreview();
        else if (action.hasAttribute('data-labs-ai')) {
          const context = auditContext();
          if (context) app.use('ia').abrirLabs(context);
        } else if (action.hasAttribute('data-netlify-create')) createSite();
        else if (action.hasAttribute('data-netlify-publish')) publishNetlify();
        else if (action.hasAttribute('data-github-publish')) publishGitHub();
        else if (action.hasAttribute('data-netlify-status-check')) checkNetlifyStatus();
        else if (action.hasAttribute('data-github-status-check')) checkGitHubStatus();
        else if (action.hasAttribute('data-signing-create')) createSigningIdentity();
        else if (action.hasAttribute('data-signing-unlock')) unlockSigningIdentity();
        else if (action.hasAttribute('data-package-sign')) signCurrentPackage();
        else if (action.hasAttribute('data-package-verify')) verifySelectedPackage();
        else if (action.hasAttribute('data-package-install')) installVerifiedPackage();
        else if (action.hasAttribute('data-license-sign')) signLicenseFile();
        else if (action.hasAttribute('data-license-verify')) verifySelectedLicense();
        else if (action.hasAttribute('data-trust-add')) trustSigner();
        else if (action.hasAttribute('data-trust-revoke')) {
          action.disabled = true;
          labsApi.revokeTrustedSigner(action.dataset.trustRevoke).then(renderTrustedSigners)
            .catch(error => { $('[data-trust-status]').textContent = t(error.message || 'No se pudo revocar al firmante.'); });
        } else if (action.hasAttribute('data-trust-forget')) {
          action.disabled = true;
          app.use('ui').confirmar(t('Al eliminar la huella se borra también su estado de revocación local.'), t('Eliminar huella'), true)
            .then(confirmed => confirmed ? labsApi.forgetTrustedSigner(action.dataset.trustForget) : false)
            .then(renderTrustedSigners)
            .catch(error => { $('[data-trust-status]').textContent = t(error.message || 'No se pudo eliminar la huella.'); });
        } else if (action.hasAttribute('data-release-save')) saveReleaseProfile();
        else if (action.hasAttribute('data-release-delete')) {
          const profileId = $('[data-release-profile]').value;
          action.disabled = true;
          labsApi.deleteReleaseProfile(selectedId, profileId).then(renderReleaseProfiles)
            .then(() => { $('[data-release-name]').value = ''; $('[data-release-version]').value = ''; $('[data-release-status]').textContent = t('Perfil de publicación eliminado.'); })
            .catch(error => { $('[data-release-status]').textContent = t(error.message || 'No se pudo eliminar el perfil.'); });
        } else if (action.hasAttribute('data-checks-export')) exportCheckSuite();
        else if (action.hasAttribute('data-checks-import')) importCheckSuite();
        else if (action.hasAttribute('data-deploy-status')) refreshDeploymentStatus(action.dataset.deployStatus)
          .catch(error => { status.textContent = t(error.message || 'No se pudo consultar el estado de la publicación.'); });
        else if (action.hasAttribute('data-labs-check-delete')) {
          action.disabled = true;
          labsApi.deleteCheck(selectedId, action.dataset.labsCheckDelete).then(runAudit)
            .catch(error => { status.textContent = t(error.message || 'No se pudo analizar el proyecto.'); action.disabled = false; });
        } else if (action.hasAttribute('data-labs-restore')) restore(action.dataset.labsRestore).catch(error => { status.textContent = t(error.message || 'No se pudo completar la publicación.'); });
        else if (action.hasAttribute('data-labs-width')) {
          const frame = $('[data-labs-runner] iframe');
          if (frame) { frame.style.width = action.dataset.labsWidth === '100%' ? '100%' : `${action.dataset.labsWidth}px`; frame.style.maxWidth = '100%'; }
          el.querySelectorAll('[data-labs-width]').forEach(button => button.setAttribute('aria-pressed', String(button === action)));
        }
      };
      const change = event => {
        if (event.target.matches('[data-package-file]')) { verifiedPackage = null; updatePackageButtons(); return; }
        if (event.target.matches('[data-license-file]')) { updatePackageButtons(); return; }
        if (event.target.matches('[data-checks-file]')) {
          const file = event.target.files?.[0];
          importedCheckSuite = null;
          if (file) {
            if (file.size > 100_000) $('[data-checks-status]').textContent = t('La suite de comprobaciones supera 100 KB.');
            else file.text().then(text => {
              const suite = JSON.parse(text);
              if (suite?.format !== 'nodustudio-check-suite-v1' || !Array.isArray(suite.checks)) throw new Error(t('La suite de comprobaciones no tiene un formato compatible.'));
              importedCheckSuite = suite;
              $('[data-checks-status]').textContent = `${t('Suite preparada para validar e importar')}: ${suite.checks.length}`;
              updatePackageButtons();
            }).catch(error => { $('[data-checks-status]').textContent = t(error.message || 'No se pudo leer la suite de pruebas.'); });
          }
          updatePackageButtons();
          return;
        }
        if (event.target.matches('[data-release-profile]')) {
          if (event.target.value) applyReleaseProfile(event.target.value)
            .catch(error => { $('[data-release-status]').textContent = t(error.message || 'No se pudo cargar el perfil de publicación.'); });
          else {
            selectedReleaseProfileProvider = null;
            $('[data-release-delete]').disabled = true;
          }
          return;
        }
        if (event.target !== select) return;
        selectedId = select.value;
        selectedReleaseProfileProvider = null;
        $('[data-release-name]').value = '';
        $('[data-release-version]').value = '';
        $('[data-release-channel]').value = 'stable';
        $('[data-release-environment]').value = 'production';
        report = null;
        reportPanel.hidden = true;
        previewPanel.hidden = true;
        aiButton.disabled = true;
        $('[data-netlify-publish]').disabled = true;
        $('[data-github-publish]').disabled = true;
        updatePackageButtons();
        status.textContent = t('Analiza el proyecto para ver los resultados y habilitar la publicación.');
        runner?.destroy();
        previewObserver?.disconnect();
        runner = null;
        renderChecks();
        refreshHistory();
        renderReleaseProfiles();
        $('[data-release-status]').textContent = '';
        $('[data-checks-status]').textContent = '';
        importedCheckSuite = null;
        verifiedPackage = null;
        updatePackageButtons();
        refreshProjectOverview();
      };
      const submit = event => {
        if (event.target !== $('[data-labs-check-form]')) return;
        event.preventDefault();
        const form = event.target, values = Object.fromEntries(new FormData(form));
        const button = form.querySelector('[data-labs-check-save]');
        button.disabled = true;
        labsApi.saveCheck(selectedId, values).then(() => { form.reset(); return runAudit(); })
          .catch(error => { status.textContent = t(error.message || 'No se pudo analizar el proyecto.'); })
          .finally(() => { button.disabled = false; });
      };
      el.addEventListener('click', click);
      el.addEventListener('change', change);
      el.addEventListener('submit', submit);
      renderChecks();
      refreshProjectOverview();
      refreshHistory();
      renderTrustedSigners();
      renderReleaseProfiles();
      updatePackageButtons();
      return () => {
        el.removeEventListener('click', click);
        el.removeEventListener('change', change);
        el.removeEventListener('submit', submit);
        previewObserver?.disconnect();
        runner?.destroy();
        netlifyToken.value = '';
        githubToken.value = '';
        signingKey = null;
        signingPassphrase.value = '';
        verifiedPackage = null;
        importedCheckSuite = null;
      };
    }

    return { pantalla };
  },
  routes: { labs: (el, ctx, app) => app.use('labs').pantalla(el, ctx) }
};
