/**
 * sw.js — FUNCIONAMIENTO SIN CONEXIÓN (service worker)
 * Estrategia: red primero y, si no hay red, lo último que se guardó. Solo peticiones GET del mismo origen
 * (Firebase y otros servicios externos NO pasan por aquí). Debe estar en la raíz para controlar toda la app.
 * Al añadir un módulo nuevo: añade su ruta a ARCHIVOS y sube el número de V. (herramientas/auditar.mjs lo comprueba.)
 */
const V = 'nodustudio-suite-v55';
const ARCHIVOS = ['./', 'index.html', 'styles.css?v=launcher-38', 'main.js', 'lanzador.js', 'interfaz/fuegos-bits.js', 'engine/engine.js', 'engine/metadata.js', 'engine/runtime.js', 'engine/compat.js', 'engine/studio.js', 'engine/3d/addons.js', 'engine/3d/studio.js', 'engine/3d/build.mjs', 'engine/3d/player.js', 'engine/apis/graphics.js', 'engine/apis/labs.js', 'engine/apis/projects.js', 'vendor/engine3d/studio.js', 'vendor/engine3d/HavokPhysics.wasm', 'vendor/engine3d/THIRD-PARTY-NOTICES.txt', 'graphics/graphics.js', 'graphics/fabric-editor.js', 'graphics/metadata.js', 'graphics/examples.js', 'labs/labs.js', 'labs/publishers.js', 'labs/metadata.js', 'sound/sound.js', 'sound/midi.js', 'sound/metadata.js', 'paquetes/integridad.js', 'interfaz/i18n/labs.js', 'vendor/fabric.min.js', 'manifest.json', 'plataforma/datos.js', 'plataforma/zip.js', 'cuenta/cuenta.js', 'interfaz/idiomas.js', 'interfaz/temas.js', 'interfaz/ui.js', 'interfaz/movil.js', 'interfaz/preferencias.js', 'assets/iconos/preferencias.svg', 'editor/lenguajes.js', 'editor/ide.js', 'editor/busqueda.js', 'editor/documentos.js', 'editor/pestanas.js', 'editor/minimapa.js', 'editor/insertar.js', 'ia/asistente.js', 'ia/metadata.js', 'proyectos/versiones.js', 'plataforma/notificaciones.js', 'comunidad/muro-foro.js', 'biblioteca/recursos.js', 'cuenta/legal.js', 'negocio/admin-moderacion.js', 'ayuda/comentarios.js', 'proyectos/plazos.js', 'proyectos/planificador.js', 'proyectos/plantillas.js', './proyectos/creador.js', 'ejecucion/sandbox.js', 'biblioteca/datos/ejemplos.js', 'ejecucion/ejecutar.js', 'proyectos/archivos.js', 'assets/iconos/icon-192.png', 'assets/iconos/marca.png', 'assets/iconos/favicon-32.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const k = res.clone(); caches.open(V).then(c => c.put(r, k)); } return res; })
    .catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
