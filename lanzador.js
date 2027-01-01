import { esc, VERSION, CAMBIOS_VERSION } from './main.js';
import { TABLERO_VERSION } from './interfaz/ui.js';
import { GRAPHICS_VERSION, GRAPHICS_CHANGES } from './graphics/metadata.js';
import { AI_VERSION, AI_CHANGES } from './ia/metadata.js';
import { LABS_VERSION, LABS_CHANGES } from './labs/metadata.js';
import { SOUND_VERSION, SOUND_CHANGES } from './sound/metadata.js';
import { ENGINE_VERSION, ENGINE_CHANGES } from './engine/metadata.js';
import { conectarPreferencias, preferenciasHTML } from './interfaz/preferencias.js';
import { montarFuegosBits } from './interfaz/fuegos-bits.js';

export const LAUNCHER_VERSION = '1.0.18 Beta';

const LAUNCHER_CHANGES = {
  added: [
    'NoduStudio IDE 1.1.9 Beta endurece el arranque, la persistencia local y los límites de documentos en Firestore.',
    'La cuota diaria de comentarios se valida en Firestore y no depende del contador local del navegador.',
    'Los archivos grandes cambian a modo de texto plano para reducir el coste de edición.',
    'Las pestañas del IDE tienen navegación completa por teclado y estado accesible.',
    'NoduStudio Labs debuta con análisis web, vista previa aislada y publicación explícita a Netlify o GitHub Pages.',
    'En Sincronizador local, revisa los archivos pendientes agrupados por proyecto. Sincronizar todo requiere sesión, conexión y modo nube; Exportar todo (ZIP) descarga la biblioteca local sin subirla.',
    'Catálogo de productos y acceso integrado al IDE.',
    'Notas de versión independientes para cada producto de la Suite.',
    'NoduStudio Graphics añade herramientas de edición por capas, ejemplos visuales y ajustes independientes.',
    'NoduStudio AI está disponible en Alpha con BYOK, historial y catálogo de respuestas.',
    'El Launcher reúne notificaciones de Social y avisos publicados por los módulos.',
    'Centro de conectores y capacidades con más de 30 servicios y requisitos documentados.',
    'Google Drive se autoriza con OAuth explícito y permite exportar creaciones PNG desde Graphics.',
    'Graphics añade un editor local con Fabric.js y una conexión opcional con Photopea.',
    'Deshacer/rehacer de hasta 30 cambios en el editor avanzado Fabric.js, con botones y atajos de teclado.',
    'Fuegos artificiales permanentes de bits y colores en el Launcher y el acceso.',
    'Saludo festivo de Año Nuevo con brillo dorado en el Launcher y el acceso.',
    'NoduStudio Sound incorpora proyectos multipista locales y composición guiada por IA.',
    'NoduStudio Engine importa mapas Tiled/LDtk e incorpora easing, colisión poligonal, mezcla de audio y reglas visuales seguras.'
  ],
  fixed: [
    'Los fuegos artificiales se muestran encima del contenido sin bloquear controles, tanto en móvil como en escritorio.',
    'Se evita que una apertura antigua de archivo termine después de una selección más reciente.',
    'Se evita que el estado Guardado sustituya cambios más nuevos del mismo documento.',
    'El resaltado, los números de línea y el minimapa dejan de procesar documentos por encima de 200.000 caracteres.',
    'Si abres el historial sin seleccionar un archivo, puedes elegirlo desde una lista.',
    'El acceso rápido a Asistente IA abre NoduStudio AI.',
    'Flujos de acceso, navegación y diálogos más claros y coherentes en toda la Suite.'
  ],
  issues: [],
  progress: []
};

const PRODUCTS = [
  {
    name: 'NoduStudio IDE',
    description: 'Entorno de desarrollo integrado para crear, editar, ejecutar y gestionar proyectos de software.',
    icon: 'code',
    available: true,
    version: VERSION
  },
  {
    name: 'NoduStudio Graphics',
    description: 'Herramientas de creación y edición gráfica, imágenes, vídeo, logotipos, Canvas, CSS y recursos para juegos y aplicaciones.',
    icon: 'graphics',
    available: true,
    route: 'graphics',
    action: 'Abrir NoduStudio Graphics',
    version: GRAPHICS_VERSION
  },
  {
    name: 'NoduStudio Labs',
    description: 'Analiza proyectos web, detecta referencias rotas, prueba en una vista aislada y publica en Netlify o GitHub Pages.',
    icon: 'labs',
    available: true,
    route: 'labs',
    action: 'Abrir NoduStudio Labs',
    version: LABS_VERSION
  },
  {
    name: 'NoduStudio AI',
    description: 'Espacio de inteligencia artificial para consultar modelos con tu propia clave API, con más herramientas en desarrollo.',
    icon: 'ai',
    available: true,
    route: 'ia?scope=ai',
    action: 'Abrir NoduStudio AI',
    version: AI_VERSION
  },
  {
    name: 'NoduStudio Sound',
    description: 'Estudio local multipista para importar, recortar, mezclar y exportar audio; crea arreglos simbólicos con NoduStudio AI.',
    icon: 'sound',
    available: true,
    route: 'sound',
    action: 'Abrir NoduStudio Sound',
    version: SOUND_VERSION
  },
  {
    name: 'NoduStudio Engine',
    description: 'Crea escenas y juegos 2D, combina recursos de Graphics y Sound, prueba en un runtime aislado y exporta proyectos web.',
    icon: 'engine',
    available: true,
    route: 'engine',
    action: 'Abrir NoduStudio Engine',
    version: ENGINE_VERSION
  }
];

const ICONS = {
  code: '<path d="m8 8-5 4 5 4m8-8 5 4-5 4m-2-11-4 14"/>',
  graphics: '<path d="M4 5h16v14H4zM8 15l3-4 2 2 2-3 3 5M8 8h.01"/>',
  labs: '<path d="M9 3h6m-5 0v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3m-6 11h10"/>',
  ai: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 11 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z"/>',
  sound: '<path d="M3 9c2.5 0 2.5 6 5 6s2.5-6 5-6 2.5 6 5 6 2.5-6 5-6"/>',
  engine: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm-8 4.5 8 4.5 8-4.5M12 12v9"/>'
};

function card(product, t) {
  const icon = `<span class="suite-icon suite-icon-${product.icon}" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[product.icon]}</svg></span>`;
  const state = product.available
    ? `<span class="suite-state suite-state-live">${esc(t('Disponible'))}</span>`
    : `<span class="suite-state">${esc(t('Próximamente'))}</span>`;
  const version = product.version
    ? `<span class="suite-card-version">${esc(t('Versión'))} ${esc(product.version)}</span>`
    : '';
  const body = `${icon}${state}<span class="suite-card-copy"><span class="suite-card-title-row"><span class="suite-card-title">${esc(product.name)}</span>${version}</span><span class="suite-card-description">${esc(t(product.description))}</span><span class="suite-card-action">${esc(t(product.available ? product.action || 'Abrir NoduStudio IDE' : 'Parte de la Suite'))}<span aria-hidden="true">↗</span></span></span>`;
  const cardStyle = product.icon === 'labs' ? 'suite-card-labs' : product.route === 'graphics' ? 'suite-card-graphics' : product.icon === 'ai' ? 'suite-card-ai' : product.icon === 'engine' ? 'suite-card-engine' : 'suite-card-ide';

  return product.available
    ? `<a class="suite-card ${cardStyle}" href="#/${esc(product.route || 'inicio')}" aria-label="${esc(t(product.action || 'Abrir NoduStudio IDE'))}">${body}</a>`
    : `<article class="suite-card suite-card-soon" aria-disabled="true">${body}</article>`;
}

function header(cuenta, user, t, onUpdates, app) {
  const nombre = user?.nombre || user?.email?.split('@')[0] || t('Invitado');
  const idiomas = app.use('idiomas'), temas = app.use('temas');
  const action = onUpdates
    ? `<a class="suite-header-link" href="#/novedades">${esc(t('Versiones y novedades'))}</a>`
    : `<a class="suite-header-link" href="#/launcher">${esc(t('Volver al Launcher'))}</a>`;

  return `<header class="suite-header">
    <a class="suite-brand" href="#/launcher" aria-label="NoduStudio Suite Launcher">
      <img src="assets/iconos/marca.png" alt="" width="40" height="40">
      <span>NoduStudio <b>Suite</b></span>
    </a>
    <div class="suite-header-tools">${preferenciasHTML(idiomas, temas, t, esc)}</div>
    <div class="suite-account">${action}
      <button class="suite-notifications" type="button" data-suite-notifications aria-label="${esc(t('Notificaciones'))}" aria-haspopup="dialog" aria-expanded="false" title="${esc(t('Notificaciones'))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 13h4"/></svg>
        <span class="suite-notification-count" data-suite-notification-count hidden></span>
      </button>
      <span class="suite-account-name">${esc(t('Hola'))}, ${esc(nombre)}</span>
      <button class="suite-signout" type="button" data-suite-signout>${esc(t('Cerrar sesión'))}</button>
    </div>
  </header>`;
}

function bindHeader(el, cuenta, app, t) {
  const signout = el.querySelector('[data-suite-signout]');
  signout?.addEventListener('click', async () => {
    signout.disabled = true;
    try { await cuenta.salir(); }
    catch (error) {
      console.error('[launcher] no se pudo cerrar sesión', error);
      app.toast(t('No se pudo cerrar sesión'));
    } finally { signout.disabled = false; }
  });
  const notifications = el.querySelector('[data-suite-notifications]');
  const badge = el.querySelector('[data-suite-notification-count]');
  const api = app.has?.('notificaciones') ? app.use('notificaciones') : null;
  const updateCount = count => {
    if (!badge) return;
    badge.hidden = count < 1;
    badge.textContent = count > 99 ? '99+' : String(count);
    notifications?.setAttribute?.('aria-label', `${t('Notificaciones')}${count ? ` (${count})` : ''}`);
  };
  updateCount(api?.contador() || 0);
  const off = app.bus?.on('notif:count', updateCount) || (() => {});
  const desconectarPreferencias = conectarPreferencias(el, app);
  notifications?.addEventListener('click', async () => {
    if (!api) return;
    try {
      const items = await api.lista();
      const html = items.length
        ? `<div class="suite-notification-list">${items.map(item => `<button class="suite-notification-item ${item.leida ? '' : 'is-unread'}" type="button" data-notification-route="${esc(item.ruta)}"><b>${esc(item.modulo || 'Social')}</b><span>${esc(item.texto)}</span><small>${esc(new Date(item.ts).toLocaleString())}</small></button>`).join('')}</div>`
        : `<p class="suite-notification-empty">${esc(t('Todo al día'))}</p>`;
      const sheet = app.use('ui').hoja({ titulo: t('Notificaciones'), html, alCerrar: () => notifications.setAttribute('aria-expanded', 'false') });
      notifications.setAttribute('aria-expanded', 'true');
      sheet.el.querySelectorAll('[data-notification-route]').forEach(button => button.addEventListener('click', () => {
        const route = button.dataset.notificationRoute;
        sheet.cerrar();
        app.navigate(route);
      }));
      await api.marcarLeidas();
    } catch (error) {
      console.error('[launcher] no se pudieron cargar las notificaciones', error);
      app.toast(t('No se pudieron cargar las notificaciones'));
    }
  });
  return () => { off(); desconectarPreferencias(); };
}

function render(el, app) {
  const cuenta = app.use('cuenta');
  const user = cuenta.usuario();
  const t = key => app.use('idiomas').T(key);

  el.innerHTML = `<main class="suite-launcher">
    ${header(cuenta, user, t, true, app)}
    <section class="suite-intro" aria-labelledby="suite-title">
      <p class="suite-kicker">NODUSTUDIO SUITE LAUNCHER <span class="suite-version">${esc(t('Versión'))} ${LAUNCHER_VERSION}</span></p>
      <span class="new-year-badge"><span aria-hidden="true">✦</span>${esc(t('¡Feliz 2027!'))}<span aria-hidden="true">✦</span></span>
      <h1 id="suite-title">${esc(t('Un ecosistema. Múltiples herramientas. Una experiencia conectada.'))}</h1>
      <p>${esc(t('Centro de acceso y gestión del ecosistema NoduStudio Suite'))}</p>
      <a class="btn btn-primario suite-connectors-cta" href="#/conectores"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3A5 5 0 0 0 13 2.93l-1.72 1.71m2.72 6.36a5 5 0 0 0-7.07 0l-3 3A5 5 0 0 0 11 21.07l1.72-1.71"/></svg>${esc(t('Conectores y capacidades'))}<span class="suite-connectors-count">30+</span></a>
    </section>
    <section class="suite-sync" data-suite-sync aria-labelledby="suite-sync-title">
      <div class="suite-sync-copy"><p class="suite-kicker">${esc(t('RESPALDO Y SINCRONIZACIÓN'))}</p><h2 id="suite-sync-title">${esc(t('Sincronizador local'))}</h2>
        <p>${esc(t('Sincroniza manualmente los cambios guardados aquí o descarga una copia completa. No se sube nada automáticamente.'))}</p>
        <p class="suite-sync-status" data-suite-sync-status role="status">${esc(t('Comprobando archivos locales…'))}</p>
        <ul class="suite-sync-items" data-suite-sync-items></ul>
      </div>
      <div class="suite-sync-actions">
        <button class="btn btn-primario" type="button" data-suite-sync-now>${esc(t('Sincronizar todo'))}</button>
        <button class="btn" type="button" data-suite-export-all>${esc(t('Exportar todo (ZIP)'))}</button>
      </div>
    </section>
    <section class="suite-products" aria-labelledby="suite-products-title">
      <div class="suite-section-heading">
        <div><p class="suite-kicker">${esc(t('PRODUCTOS Y APLICACIONES'))}</p><h2 id="suite-products-title">${esc(t('Elige tu espacio'))}</h2></div>
        <p>${esc(t('Cada producto evoluciona de forma independiente y se conecta desde aquí.'))}</p>
      </div>
      <div class="suite-grid">${PRODUCTS.map(product => card(product, t)).join('')}</div>
    </section>
    <footer class="suite-footer"><span>NoduStudio Suite</span><span>${esc(t('Crea, desarrolla, diseña, experimenta y despliega desde un mismo entorno.'))}</span></footer>
  </main>`;

  const desconectarHeader = bindHeader(el, cuenta, app, t);
  const desconectarSync = bindSyncPanel(el, app, t);
  const desconectarFuegos = montarFuegosBits(el.querySelector('.suite-launcher'));
  return () => { desconectarHeader(); desconectarSync(); desconectarFuegos(); };
}

export function agruparPendientes(docs) {
  const pendientes = docs.filter(doc => doc.dirty);
  const proyectos = new Set(docs.map(doc => /^([^/]+)\/\.nodustudio\.json$/.exec(doc.name)?.[1]).filter(Boolean));
  const grupos = new Map();
  const sueltos = [];
  for (const doc of pendientes) {
    const proyecto = [...proyectos].find(carpeta => doc.name.startsWith(carpeta + '/'));
    if (!proyecto) { sueltos.push({ name: doc.name || `#${doc.id}`, deleted: !!doc.deleted }); continue; }
    if (!grupos.has(proyecto)) grupos.set(proyecto, []);
    grupos.get(proyecto).push(doc.name);
  }
  return {
    count: pendientes.length,
    projects: [...grupos].map(([name, files]) => ({ name, count: files.length })),
    files: sueltos
  };
}

function bindSyncPanel(el, app, t) {
  if (!app.has?.('datos')) return () => {};
  const datos = app.use('datos'), panel = el.querySelector('[data-suite-sync]');
  const statusEl = el.querySelector('[data-suite-sync-status]'), itemsEl = el.querySelector('[data-suite-sync-items]');
  const syncButton = el.querySelector('[data-suite-sync-now]'), exportButton = el.querySelector('[data-suite-export-all]');
  if (!panel || !statusEl || !itemsEl || !syncButton || !exportButton) return () => {};
  let activo = true;
  const refrescar = async () => {
    const [status, docs, pendientes] = await Promise.all([datos.status(), datos.list(), datos.pendientes()]);
    if (!activo) return;
    const todos = [...new Map([...docs, ...pendientes].map(doc => [String(doc.id), doc])).values()];
    const resumen = agruparPendientes(todos);
    if (!resumen.count) statusEl.textContent = t('Todo sincronizado. No hay cambios locales pendientes.');
    else if (!status.sesion) statusEl.textContent = t('{n} archivos pendientes de sincronizar. Sin sesión: los cambios permanecen en este dispositivo.').replace('{n}', resumen.count);
    else if (status.soloLocal) statusEl.textContent = t('{n} archivos pendientes de sincronizar. El modo solo local impide subirlos.').replace('{n}', resumen.count);
    else if (!status.online) statusEl.textContent = t('{n} archivos pendientes de sincronizar. Sin conexión; puedes exportar el ZIP.').replace('{n}', resumen.count);
    else statusEl.textContent = t('{n} archivos pendientes de sincronizar.').replace('{n}', resumen.count);
    itemsEl.innerHTML = [
      ...resumen.projects.map(proyecto => `<li><b>${esc(t('Proyecto'))} ${esc(proyecto.name)}</b><span>${esc(t('{n} archivos').replace('{n}', proyecto.count))}</span></li>`),
      ...resumen.files.map(file => `<li><span>${file.deleted ? `${esc(t('Eliminación pendiente'))}: ` : ''}${esc(file.name)}</span></li>`)
    ].join('');
    syncButton.disabled = !status.sesion || status.soloLocal || !status.online;
  };
  const onSync = async () => {
    syncButton.disabled = true;
    statusEl.textContent = t('Sincronización en curso…');
    try {
      const resultado = await datos.sync();
      if (!resultado.ok) {
        const detalle = resultado.motivo === 'sin-sesion' ? 'Sin sesión: los cambios permanecen en este dispositivo.' : resultado.motivo === 'sin-conexion' ? 'Sin conexión; puedes exportar el ZIP.' : 'El modo solo local impide subirlos.';
        app.toast(t(detalle));
      } else {
        app.toast(resultado.saltados?.length
          ? t('Sincronización parcial: {n} archivos subidos; {m} no se pudieron subir.').replace('{n}', resultado.pushed || 0).replace('{m}', resultado.saltados.length)
          : t('Sincronización completada: {n} archivos subidos.').replace('{n}', resultado.pushed || 0));
      }
      await refrescar();
    } catch (error) {
      console.error('[launcher] no se pudo sincronizar', error);
      app.toast(t('No se pudo sincronizar todo.'));
      try { await refrescar(); } catch (refreshError) { console.error('[launcher] no se pudo actualizar el estado local', refreshError); }
    }
  };
  const onExport = async () => {
    if (!app.has?.('archivos')) return;
    exportButton.disabled = true;
    try {
      const archivo = await app.use('archivos').exportarZip();
      if (!archivo) { app.toast(t('No hay archivos para exportar.')); return; }
      await app.use('archivos').entregar(archivo.nombre, archivo.bytes);
      app.toast(t('ZIP exportado.'));
    } catch (error) {
      console.error('[launcher] no se pudo exportar la copia ZIP', error);
      app.toast(t('No se pudo exportar el ZIP.'));
    } finally { exportButton.disabled = false; }
  };
  syncButton.addEventListener('click', onSync);
  exportButton.disabled = !app.has?.('archivos');
  exportButton.addEventListener('click', onExport);
  const offDirty = app.bus.on('datos:dirty', () => refrescar().catch(error => console.error('[launcher] no se pudo actualizar el estado local', error)));
  refrescar().catch(error => {
    console.error('[launcher] no se pudo leer el estado local', error);
    statusEl.textContent = t('No se pudo comprobar el estado local.');
  });
  return () => { activo = false; syncButton.removeEventListener('click', onSync); exportButton.removeEventListener('click', onExport); offDirty(); };
}

function releaseGroup(title, changes, t) {
  return `<section class="suite-release-group"><h3>${esc(t(title))}</h3>${changes.length
    ? `<ul>${changes.map(change => `<li>${esc(t(change))}</li>`).join('')}</ul>`
    : `<p class="suite-release-empty">${esc(t('No hay elementos documentados en esta categoría para esta versión.'))}</p>`}</section>`;
}

function releaseCard({ name, version, available, changes }, t) {
  const state = available ? 'Disponible' : 'Próximamente';
  const versionLabel = version ? `${t('Versión')} ${version}` : t('Sin versión publicada');
  const history = available
    ? `<div class="suite-release-groups">
        ${releaseGroup('Novedades', changes.added, t)}
        ${releaseGroup('Correcciones', changes.fixed, t)}
        ${releaseGroup('Fallos conocidos', changes.issues, t)}
        ${releaseGroup('En desarrollo', changes.progress, t)}
      </div>`
    : `<p class="suite-release-pending">${esc(t('Las notas de esta aplicación aparecerán cuando se publique su primera versión.'))}</p>`;

  return `<article class="suite-release-card">
    <header class="suite-release-card-head"><div><span class="suite-release-state ${available ? 'is-live' : ''}">${esc(t(state))}</span><h2>${esc(name)}</h2></div><span class="suite-version">${esc(versionLabel)}</span></header>
    ${history}
  </article>`;
}

function renderUpdates(el, app) {
  const cuenta = app.use('cuenta');
  const user = cuenta.usuario();
  const t = key => app.use('idiomas').T(key);
  const releases = [
    {
      name: 'NoduStudio Suite Launcher',
      version: LAUNCHER_VERSION,
      available: true,
      changes: LAUNCHER_CHANGES
    },
    {
      name: 'NoduStudio IDE',
      version: VERSION,
      available: true,
      changes: {
        added: CAMBIOS_VERSION,
        fixed: TABLERO_VERSION.corregido,
        issues: TABLERO_VERSION.incidencias,
        progress: TABLERO_VERSION.enCurso
      }
    },
    {
      name: 'NoduStudio Graphics',
      version: GRAPHICS_VERSION,
      available: true,
      changes: GRAPHICS_CHANGES
    },
    {
      name: 'NoduStudio Labs',
      version: LABS_VERSION,
      available: true,
      changes: LABS_CHANGES
    },
    {
      name: 'NoduStudio AI',
      version: AI_VERSION,
      available: true,
      changes: AI_CHANGES
    },
    {
      name: 'NoduStudio Sound',
      version: SOUND_VERSION,
      available: true,
      changes: SOUND_CHANGES
    },
    {
      name: 'NoduStudio Engine',
      version: ENGINE_VERSION,
      available: true,
      changes: ENGINE_CHANGES
    },
    ...PRODUCTS.filter(product => !product.available).map(product => ({
      name: product.name,
      version: null,
      available: false
    }))
  ];

  el.innerHTML = `<main class="suite-launcher suite-updates-page">
    ${header(cuenta, user, t, false, app)}
    <section class="suite-updates-intro" aria-labelledby="updates-title">
      <p class="suite-kicker">NODUSTUDIO SUITE</p>
      <h1 id="updates-title">${esc(t('Versiones y novedades'))}</h1>
      <p>${esc(t('Consulta las versiones, cambios, correcciones e incidencias de cada producto.'))}</p>
    </section>
    <section class="suite-release-list" aria-label="${esc(t('Versiones y novedades'))}">
      ${releases.map(release => releaseCard(release, t)).join('')}
    </section>
    <footer class="suite-footer"><span>NoduStudio Suite</span><span>${esc(t('Cada producto conserva su propio ciclo de publicación.'))}</span></footer>
  </main>`;

  return bindHeader(el, cuenta, app, t);
}

export default {
  name: 'lanzador',
  deps: ['cuenta', 'idiomas'],
  init() {
    return {};
  },
  routes: {
    launcher: (el, ctx, app) => render(el, app),
    novedades: (el, ctx, app) => renderUpdates(el, app)
  }
};
