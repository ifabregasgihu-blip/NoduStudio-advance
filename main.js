/**
 * main.js — CAPA 0: ARRANQUE
 *
 * Qué hace:
 *   1. Carga los módulos de MODULES (los que aún no existen se omiten sin romper nada).
 *   2. Ordena por dependencias y llama a init(app) de cada uno.
 *   3. Ofrece a todos: bus de eventos, enrutador por hash, avisos y helpers ($, esc).
 *
 * Contrato de un módulo (export default):
 *   { name:'datos', deps:['otro'], init(app){ return api }, routes:{ ruta(el,ctx,app){ ... } } }
 *   - El valor que devuelve init() es su API pública: otros la piden con app.use('datos').
 *   - Un módulo nunca importa a otro: se comunican por app.use() y por app.bus.
 *
 * Rutas: #/launcher  #/inicio  #/ide/ID  #/labs  #/social  #/biblioteca  #/perfil
 * Seguridad: todo texto que venga de datos se escapa con esc() antes de usar innerHTML.
 */
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Módulos que SE CARGAN: [nombre, ruta]. Al crear un archivo nuevo, se mueve su línea de PROXIMOS a MODULES. */
export const MODULES = [
  ['datos', './plataforma/datos.js'], ['cuenta', './cuenta/cuenta.js'], ['idiomas', './interfaz/idiomas.js'],
  ['lanzador', './lanzador.js'],
  ['temas', './interfaz/temas.js'], ['ui', './interfaz/ui.js'], ['movil', './interfaz/movil.js'],
  ['lenguajes', './editor/lenguajes.js'], ['ejecutar', './ejecucion/ejecutar.js'], ['archivos', './proyectos/archivos.js'], ['insertar', './editor/insertar.js'], ['versiones', './proyectos/versiones.js'], ['ide', './editor/ide.js'], ['ia', './ia/asistente.js'],
  ['notificaciones', './plataforma/notificaciones.js'], ['muroforo', './comunidad/muro-foro.js'], ['recursos', './biblioteca/recursos.js'], ['legal', './cuenta/legal.js'],
  ['moderacion', './negocio/admin-moderacion.js'], ['comentarios', './ayuda/comentarios.js'], ['plazos', './proyectos/plazos.js'], ['planificador', './proyectos/planificador.js'], ['creador', './proyectos/creador.js'],
  ['engine', './engine/engine.js'], ['graphics', './graphics/graphics.js'], ['labs', './labs/labs.js'], ['sound', './sound/sound.js']
];
/** Módulos planificados que todavía NO existen (no se cargan, así no hay errores 404 en la consola). */
export const PROXIMOS = [
];
export const INIT_MAX = 8000;

function scopeModuleApp(app, signal) {
  const subscriptions = new Set(), routeChanges = new Map(), state = new Proxy(app.state, {
    set(target, key, value) { return signal.aborted || Reflect.set(target, key, value); },
    deleteProperty(target, key) { return signal.aborted || Reflect.deleteProperty(target, key); }
  });
  const bus = {
    on(event, fn) {
      if (signal.aborted) return () => {};
      const off = app.bus.on(event, fn); subscriptions.add(off);
      return () => { subscriptions.delete(off); off(); };
    },
    emit(event, data) { if (!signal.aborted) app.bus.emit(event, data); }
  };
  const routes = new Proxy(app.routes, {
    get(target, key) {
      if (key === 'set') return (name, fn) => {
        if (signal.aborted) return routes;
        if (!routeChanges.has(name)) routeChanges.set(name, { had: target.has(name), previous: target.get(name), current: fn });
        else routeChanges.get(name).current = fn;
        target.set(name, fn); return routes;
      };
      if (key === 'delete') return name => {
        if (signal.aborted) return false;
        if (!routeChanges.has(name)) routeChanges.set(name, { had: target.has(name), previous: target.get(name), current: undefined });
        else routeChanges.get(name).current = undefined;
        return target.delete(name);
      };
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
  const cleanup = () => {
    for (const off of subscriptions) off();
    subscriptions.clear();
    for (const [name, change] of routeChanges) {
      if (app.routes.get(name) !== change.current) continue;
      if (change.had) app.routes.set(name, change.previous);
      else app.routes.delete(name);
    }
    routeChanges.clear();
  };
  signal.addEventListener('abort', cleanup, { once: true });
  const scoped = new Proxy(app, {
    get(target, key) {
      if (key === 'bus') return bus;
      if (key === 'routes') return routes;
      if (key === 'state') return state;
      if (key === 'route') return (name, fn) => signal.aborted ? undefined : routes.set(name, fn);
      if (['navigate', 'render', 'toast'].includes(key)) return (...args) => signal.aborted ? undefined : target[key](...args);
      return Reflect.get(target, key, target);
    }
  });
  return { app: scoped, commit: () => signal.removeEventListener('abort', cleanup) };
}

export async function initModule(def, app, timeoutMs = INIT_MAX) {
  const controller = new AbortController();
  const scope = scopeModuleApp(app, controller.signal);
  let timer;
  try {
    const result = await Promise.race([
      Promise.resolve().then(() => def.init(scope.app, { signal: controller.signal })),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(`"${def.name}" tardó más de ${timeoutMs / 1000} s en iniciarse`);
          controller.abort(error);
          reject(error);
        }, timeoutMs);
      })
    ]);
    scope.commit();
    return result ?? {};
  } catch (error) {
    if (!controller.signal.aborted) controller.abort(error);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Bus de eventos mínimo. on() devuelve la función para darse de baja. */
export function createBus() {
  const h = new Map();
  return {
    on(e, f) { if (!h.has(e)) h.set(e, new Set()); h.get(e).add(f); return () => h.get(e)?.delete(f); },
    emit(e, d) { for (const f of [...(h.get(e) || [])]) { try { f(d); } catch (x) { console.error('[bus]', e, x); } } }
  };
}

/** Quita los módulos cuyas dependencias no existen (avisando) y ordena el resto. Lanza error si hay ciclos. */
export function order(defs) {
  let list = [...defs], changed = true;
  while (changed) {
    changed = false;
    const names = new Set(list.map(d => d.name));
    for (const d of list) if ((d.deps || []).some(x => !names.has(x))) {
      console.warn(`[main] "${d.name}" se omite: falta alguna dependencia de ${d.deps}`); list = list.filter(x => x !== d); changed = true;
    }
  }
  const by = new Map(list.map(d => [d.name, d])), out = [], st = new Map();
  const visit = n => {
    const s = st.get(n); if (s === 2) return; if (s === 1) throw new Error('Dependencia circular en ' + n);
    st.set(n, 1); for (const x of by.get(n).deps || []) visit(x); st.set(n, 2); out.push(by.get(n));
  };
  list.forEach(d => visit(d.name));
  return out;
}

/** '#/ide/abc?x=1' -> { name:'ide', params:['abc'], q:{x:'1'} } */
export function parseHash(h) {
  const [p, q = ''] = String(h || '').replace(/^#\/?/, '').split('?');
  const seg = p.split('/').filter(Boolean), name = seg.shift() || 'launcher';
  return { name, params: seg.map(decodeURIComponent), q: Object.fromEntries(new URLSearchParams(q)) };
}

export const VERSION = '1.1.9 Beta';
export const CAMBIOS_VERSION = [
  'Los módulos se importan en paralelo y conservan el orden de inicialización definido por dependencias.',
  'Un timeout aborta la señal del módulo y evita registrar sus API y rutas cuando termina tarde.',
  'Si IndexedDB responde después del fallback, se cierra y la sesión permanece en memoria.',
  'El límite de tamaño en Firestore mide el documento serializado en UTF-8 con margen de seguridad.',
  'La cuota de comentarios se aplica en reglas de Firestore y exige guardar contador y comentario en una sola transacción.',
  'El smoke test consulta las versiones publicadas desde sus módulos, sin duplicar números.'
];
/** Nombre de la aplicación: se cambia AQUÍ (y en index.html/manifest.json, que no pueden leer este archivo; una prueba comprueba que coincidan). */
export const APP = { nombre: 'NoduStudio Suite Launcher', lema: 'Centro de acceso y gestión del ecosistema NoduStudio Suite' };
export function createApp() {
  const bus = createBus(), apis = new Map(), routes = new Map();
  let lastRoute = null, viewAnimation = null;
  let leave = null, tt;
  const app = {
    version: VERSION,
    bus, state: {}, routes,
    use(n) { if (!apis.has(n)) throw new Error('Módulo no iniciado: ' + n); return apis.get(n); },
    has: n => apis.has(n),
    route(name, fn) { routes.set(name, fn); },
    navigate(p) { if (typeof location !== 'undefined' && location.hash === '#/' + p) app.render(); else location.hash = '#/' + p; },   // si ya estás ahí, repinta
    toast(t, ms = 2500) {
      const el = typeof document !== 'undefined' && $('#toast'); if (!el) return console.info('[toast]', t);
      el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), ms);
    },
    async load(list = MODULES, initTimeoutMs = INIT_MAX) {
      const loaded = await Promise.all(list.map(async ([n, url]) => {
        try { const m = await import(url); return m.default?.name ? m.default : null; }
        catch (e) { console.info(`[main] módulo "${n}" no disponible todavía (${e.message})`); return null; }
      }));
      const defs = loaded.filter(Boolean);
      for (const d of order(defs)) {
        try {
          apis.set(d.name, await initModule(d, app, initTimeoutMs));
          for (const [r, fn] of Object.entries(d.routes || {})) routes.set(r, fn);
        } catch (e) { console.error(`[main] error iniciando "${d.name}"`, e); bus.emit('error', { modulo: d.name, error: e }); }
      }
      bus.emit('ready', [...apis.keys()]);
    },
    render() {
      const el = $('#view'), ctx = parseHash(location.hash);
      const to = app.guard?.(ctx);                                  // app.guard(ctx) -> ruta a la que redirigir, o null (lo define cuenta.js)
      if (to && to !== ctx.name) { location.hash = '#/' + to; return; }
      const route = `${ctx.name}/${ctx.params.join('/')}`, cambiaRuta = lastRoute !== null && route !== lastRoute;
      lastRoute = route;
      const fn = routes.get(ctx.name) || routes.get('inicio');
      if (typeof leave === 'function') { try { leave(); } catch (e) { console.error(e); } } leave = null;
      viewAnimation?.cancel(); viewAnimation = null;
      el.replaceChildren();
      if (!fn) { el.innerHTML = `<p class="cargando">Módulos cargados: ${esc([...apis.keys()].join(', '))}. Falta la ruta «inicio» (interfaz/ui.js).</p>`; return; }
      const r = fn(el, ctx, app);                                      // las pantallas pueden ser async: su limpieza llega cuando la promesa se resuelve
      const reduceMotion = document.body?.classList?.contains?.('sin-mov') || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (cambiaRuta && !reduceMotion && typeof el.animate === 'function') {
        viewAnimation = el.animate([{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 180, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
      leave = () => Promise.resolve(r).then(f => typeof f === 'function' && f()).catch(e => console.error('[limpieza]', e)); bus.emit('route', ctx);
    }
  };
  return app;
}

/** Si algo falla al arrancar, lo muestra en pantalla (en vez de dejar "Cargando…" para siempre). */
function mostrarFallo(e) {
  const v = typeof document !== 'undefined' && $('#view'); if (!v) return;
  const d = document.createElement('div'), h = document.createElement('h1'), p = document.createElement('p');
  d.className = 'fallo'; h.textContent = 'La app no ha podido arrancar'; p.textContent = String(e?.message || e); d.append(h, p); v.replaceChildren(d);
}
export async function start(list = MODULES) {
  try {
    const app = createApp();
    addEventListener('error', e => app.bus.emit('error', { error: e.error || e.message }));
    addEventListener('unhandledrejection', e => app.bus.emit('error', { error: e.reason }));
    app.bus.on('error', e => console.error('[error]', e));
    await app.load(list);
    addEventListener('hashchange', () => app.render());
    globalThis.__arrancado = true; globalThis.__app = app;   // __app: para revisar desde la consola del navegador (F12)
    app.render();
    return app;
  } catch (e) { console.error('[main] fallo de arranque', e); mostrarFallo(e); throw e; }
}

if (typeof document !== 'undefined' && !globalThis.__NO_AUTOSTART) start();
