/** Pruebas de los módulos base: arranque, datos, cuenta, idiomas, temas, lenguajes, archivos, versiones, móvil y ejecutar. Uso: node herramientas/pruebas/base.mjs */
globalThis.__NO_AUTOSTART = 1; const root = new URL('../../', import.meta.url).pathname;
const cls = new Set(), store = {}, vars = {}; let reloads = 0;
globalThis.document = { body: { classList: { toggle: (c, v) => ((v === undefined ? !cls.has(c) : v) ? cls.add(c) : cls.delete(c)), add: c => cls.add(c), contains: c => cls.has(c) } }, querySelector: () => null, documentElement: { dataset: {}, style: { setProperty: (k, v) => (vars[k] = v), removeProperty: k => delete vars[k] } } };
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)), removeItem: k => delete store[k] }; let claro = false; globalThis.matchMedia = () => ({ matches: claro, addEventListener() {} }); globalThis.location = { hash: '', reload: () => reloads++ };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-CO', onLine: true }, configurable: true });
const M = await import(root + 'main.js'), { crearFalso } = await import(root + 'herramientas/firestore-falso.js'), I = (p) => import(root + p);
const datosMod = (await I('plataforma/datos.js')).default, cuentaMod = (await I('cuenta/cuenta.js')).default, lanzadorModule = await I('lanzador.js'), lanzadorMod = lanzadorModule.default, idiMod = await I('interfaz/idiomas.js'), temMod = await I('interfaz/temas.js'), preferenciasMod = await I('interfaz/preferencias.js'), Len = await I('editor/lenguajes.js'), Arc = await I('proyectos/archivos.js'), Ver = await I('proyectos/versiones.js'), Mov = await I('interfaz/movil.js'), Eje = await I('ejecucion/ejecutar.js'), Ui = await I('interfaz/ui.js'), Graphics = await I('graphics/graphics.js'), FabricEditor = await I('graphics/fabric-editor.js'), graphicsApi = await I('engine/apis/graphics.js'), Engine = await I('engine/engine.js'), EngineMeta = await I('engine/metadata.js'), LabsMeta = await I('labs/metadata.js'), Sound = await I('sound/sound.js'), SoundMeta = await I('sound/metadata.js'), AIMeta = await I('ia/metadata.js'), Midi = await I('sound/midi.js'), IA = await I('ia/asistente.js'), notificacionesMod = (await I('plataforma/notificaciones.js')).default;
let ok = 0; const T = (c, m) => { if (!c) { console.log('FALLA:', m); process.exitCode = 1; } else ok++; }; const espera = ms => new Promise(r => setTimeout(r, ms));
// ---- main.js
T(JSON.stringify(M.parseHash('#/ide/a%20b?x=1')) === '{"name":"ide","params":["a b"],"q":{"x":"1"}}' && M.parseHash('').name === 'launcher', 'rutas: parseHash abre el launcher por defecto');
T(M.order([{ name: 'b', deps: ['a'] }, { name: 'a', deps: [] }, { name: 'c', deps: ['zz'] }]).map(d => d.name).join() === 'a,b', 'módulos: orden por dependencias y omite los que no tienen la suya');
let ciclo = false; try { M.order([{ name: 'x', deps: ['y'] }, { name: 'y', deps: ['x'] }]); } catch (e) { ciclo = true; } T(ciclo, 'módulos: ciclo detectado');
const bus = M.createBus(); let n = 0; const off = bus.on('e', v => (n += v)); bus.emit('e', 2); off(); bus.emit('e', 5); T(n === 2, 'bus: on/off'); T(M.esc('<a href="x">&\'') === '&lt;a href=&quot;x&quot;&gt;&amp;&#39;', 'esc escapa HTML');
T(Sound.segundosTexto(125) === '2:05' && Sound.segundosTexto(-1) === '0:00' &&
  Sound.segundosPreciso(.375) === '0.38 s' &&
  JSON.stringify(Sound.limitarTramo(-2, 99, 10)) === JSON.stringify({ inicio: 0, fin: 10 }) &&
  JSON.stringify(Sound.limitarTramo(8, 3, 10)) === JSON.stringify({ inicio: 8, fin: 8 }),
  'Sound: formatea tiempo y limita rangos de recorte');
const composition = { title: 'Intro', tempo: 120, tracks: [{ name: 'Piano', wave: 'sine', notes: [{ pitch: 60, start: 0, duration: 1, velocity: .7 }] }] };
T(Sound.validarComposicionMusical(composition).tracks[0].notes[0].pitch === 60, 'Sound: valida arreglos musicales acotados');
let compositionRejected = false;
try { Sound.validarComposicionMusical({ ...composition, tracks: [{ ...composition.tracks[0], notes: [{ pitch: 120, start: 0, duration: 1, velocity: .7 }] }] }); }
catch { compositionRejected = true; }
T(compositionRejected, 'Sound: rechaza notas fuera del rango MIDI permitido');
compositionRejected = false;
try { Sound.validarComposicionMusical({ ...composition, tracks: [{ ...composition.tracks[0], notes: [{ pitch: 60, start: 31, duration: 2, velocity: .7 }] }] }); }
catch { compositionRejected = true; }
T(compositionRejected, 'Sound: limita la longitud de arreglos para que su síntesis no exceda el tamaño previsto');
const midiComposition = { title: 'Prueba MIDI', tempo: 120, tracks: [{ name: 'Piano', wave: 'triangle', notes: [{ pitch: 60, start: .5, duration: .75, velocity: .7 }] }] };
const midiBytes = Midi.exportarMidi(midiComposition), midiParsed = Midi.importarMidi(midiBytes);
T(midiParsed.tempo === 120 && midiParsed.tracks.length === 1 && midiParsed.tracks[0].name === 'Piano' &&
  midiParsed.tracks[0].notes[0].pitch === 60 && midiParsed.tracks[0].notes[0].start === .5 &&
  midiParsed.tracks[0].notes[0].duration === .75,
  'Sound MIDI: exporta y vuelve a importar tempo, nombre de pista y notas');
let midiRejected = false;
try { Midi.importarMidi(new Uint8Array([1, 2, 3])); } catch { midiRejected = true; }
T(midiRejected, 'Sound MIDI: rechaza entradas truncadas o que no sean archivos MIDI');
const fadeEvents = [];
Sound.programarFundido({
  cancelScheduledValues: time => fadeEvents.push(['cancel', time]),
  setValueAtTime: (value, time) => fadeEvents.push(['set', value, time]),
  linearRampToValueAtTime: (value, time) => fadeEvents.push(['ramp', value, time])
}, { ganancia: .8, fundidoEntrada: 1, fundidoSalida: 1, duracionClip: 4, transcurrido: 0, cuando: 2, duracion: 4 });
T(fadeEvents[0][0] === 'cancel' && fadeEvents[1][1] === .0001 &&
  fadeEvents.some(event => event[0] === 'ramp' && event[1] === .8 && event[2] === 3) &&
  fadeEvents.at(-1)[1] === .0001 && fadeEvents.at(-1)[2] === 6,
  'Sound: programa fundidos no destructivos respetando el tiempo de reproducción y el volumen de pista');
const wavBuffer = { duration: 1, sampleRate: 4, length: 4, numberOfChannels: 2, getChannelData: channel => channel ? new Float32Array([0, .25, -.5, 1]) : new Float32Array([-.5, 0, .5, 2]) };
const wav = Sound.codificarWav(wavBuffer, 0, 1, { normalizar: true }), wavView = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
T(new TextDecoder().decode(wav.slice(0, 4)) === 'RIFF' && wav.length === 60 && wavView.getUint16(22, true) === 2 &&
  wavView.getInt16(44, true) < 0 && wavView.getInt16(56, true) === 32734,
  'Sound: codifica WAV estéreo y normaliza antes de saturar las muestras');
const aiRequest = IA.crearPeticion({ proveedor: 'openai', clave: 'test-key', modelo: 'test-model', mensaje: 'compose', instrucciones: 'Return JSON only' });
T(JSON.parse(aiRequest.options.body).instructions === 'Return JSON only' && aiRequest.options.headers.Authorization === 'Bearer test-key',
  'IA: admite instrucciones de sistema por función sin cambiar el canal seguro BYOK');
const appInitTimeout = M.createApp(); let initSignal;
globalThis.__lateBusHits = 0;
const initUrl = 'data:text/javascript,' + encodeURIComponent(`export default {name:'tardio',deps:[],routes:{tardio(){}},init(_app,{signal}){globalThis.__testInitSignal=signal;_app.bus.on('tarde',()=>globalThis.__lateBusHits++);_app.route('before-timeout',()=>{});return new Promise(resolve=>setTimeout(()=>{_app.bus.on('tarde',()=>globalThis.__lateBusHits+=10);_app.bus.emit('tarde');_app.route('tardio',()=>{});_app.routes.set('late-route',()=>{});_app.state.tardio=true;_app.navigate('tarde');resolve({ok:true})},20))}}`);
await appInitTimeout.load([['tardio', initUrl]], 5); await espera(30); initSignal = globalThis.__testInitSignal; delete globalThis.__testInitSignal;
appInitTimeout.bus.emit('tarde'); delete globalThis.__lateBusHits;
T(initSignal?.aborted && !appInitTimeout.has('tardio') && !appInitTimeout.routes.has('tardio') && !appInitTimeout.routes.has('before-timeout') && !appInitTimeout.routes.has('late-route') && !appInitTimeout.state.tardio, 'arranque: el init vencido no registra API/rutas ni conserva suscripciones y bloquea mutaciones tardías');
const vistaPrueba = { animaciones: [], replaceChildren() {}, animate(k, o) { const a = { k, o, cancelado: false, cancel() { this.cancelado = true; } }; this.animaciones.push(a); return a; } };
document.querySelector = s => s === '#view' ? vistaPrueba : null;
const appRutas = M.createApp(); appRutas.routes.set('inicio', () => {}); appRutas.routes.set('ide', () => {});
location.hash = '#/inicio'; appRutas.render(); location.hash = '#/ide'; appRutas.render();
T(vistaPrueba.animaciones.length === 1 && vistaPrueba.animaciones[0].o.duration === 180, 'rutas: cambio de pantalla con transición breve');
cls.add('sin-mov'); location.hash = '#/inicio'; appRutas.render(); T(vistaPrueba.animaciones.length === 1 && vistaPrueba.animaciones[0].cancelado, 'rutas: cancela la transición anterior y respeta movimiento reducido');
cls.delete('sin-mov'); claro = true; location.hash = '#/ide'; appRutas.render(); T(vistaPrueba.animaciones.length === 1 && vistaPrueba.animaciones[0].cancelado, 'rutas: también respeta el movimiento reducido del sistema');
claro = false; location.hash = ''; document.querySelector = () => null;
// ---- lenguajes
T(Len.porNombre('a.HTML') === 'html' && Len.porNombre('x.py') === 'py' && Len.porNombre('sin') === 'txt', 'lenguajes: por extensión'); T(!Len.resaltar('<script>alert(1)</script>', 'txt').includes('<script'), 'resaltar escapa');
T(Len.formatear('if(a){\nx;\n}', 'js') === 'if(a){\n    x;\n}' && Len.formatear('{"a":1}', 'json') === '{\n  "a": 1\n}\n' && Len.limpiar('a\u00A0b “q”  \r\n') === 'a b "q"\n', 'lenguajes: formatear y limpiar');
// ---- archivos (nombres)
T(Arc.nombreValido('a.html', ['A.html']) === 'a (2).html' && Arc.nombreValido('x'.repeat(100) + '.js').length <= 60 && Arc.nombreValido('mi/archivo?') === 'mi/archivo-.txt' && Arc.nombreValido('css\\estilos.css') === 'css/estilos.css' && Arc.nombreValido('../../etc/pasa.txt') === 'etc/pasa.txt' && Arc.nombreValido('.gitignore') === '.gitignore' && Arc.nombreValido('  ') === null, 'archivos: nombres válidos y sin repetir');
const arbol = Arc.arbolDeArchivos([{ id: 1, name: 'src/app.js' }, { id: 2, name: 'src/lib/util.js' }, { id: 3, name: 'index.html' }]);
T(arbol.folders[0].path === 'src' && arbol.folders[0].folders[0].path === 'src/lib' && arbol.folders[0].folders[0].files[0].id === 2 && arbol.files[0].id === 3, 'archivos: árbol ordenado a partir de rutas');
const home = Ui.homeHTML('<Ana>', k => k);
T(home.includes('&lt;Ana&gt;') && home.includes('data-home="nuevo"') && home.includes('data-home="importar"') && home.includes('href="#/ia?scope=ai"') && home.includes('id="cont"') && home.indexOf('id="cont"') < home.indexOf('<details class="release-board"') && home.includes('Incidencias conocidas') && home.includes('Novedades y seguimiento'), 'inicio: acciones principales, acceso a NoduStudio AI, proyecto reciente antes del tablero plegable y textos escapados');
T(Ui.rutaSeccionActiva('proyectos') === 'ide' && Ui.rutaSeccionActiva('publicaciones') === 'social' && Ui.rutaSeccionActiva('guardados') === 'biblioteca' && Ui.rutaSeccionActiva('graphics') === null, 'navegación: destaca la sección correspondiente a rutas secundarias sin asignar productos independientes al IDE');
const controlesLauncher = new Map(), crearControl = () => ({ addEventListener(evento, fn) { this[`on${evento}`] = fn; }, setAttribute(k, v) { this[k] = v; } });
controlesLauncher.set('[data-suite-signout]', crearControl()); controlesLauncher.set('[data-suite-notifications]', crearControl()); controlesLauncher.set('[data-suite-notification-count]', {});
const botonSalirSuite = controlesLauncher.get('[data-suite-signout]'), launcherRoot = { innerHTML: '', querySelector: selector => controlesLauncher.get(selector), addEventListener() {}, removeEventListener() {} };
let salidasSuite = 0;
lanzadorMod.routes.launcher(launcherRoot, {}, { use: n => n === 'cuenta' ? { usuario: () => ({ nombre: 'Ada' }), salir: async () => { salidasSuite++; } } : n === 'idiomas' ? { T: k => k, lista: () => [['es', 'Español'], ['en', 'English']], idioma: () => 'es', cambiar() {} } : n === 'temas' ? { T: k => k, lista: () => [['oscuro', 'Oscuro'], ['claro', 'Claro']], actual: () => ({ pref: 'oscuro' }), aplicar() {} } : { T: k => k }, toast() {} });
T(launcherRoot.innerHTML.includes('NoduStudio IDE') && launcherRoot.innerHTML.includes('href="#/inicio"') && launcherRoot.innerHTML.includes('NoduStudio Graphics') && launcherRoot.innerHTML.includes('0.8.1 Alpha') && launcherRoot.innerHTML.includes('NoduStudio Labs') && launcherRoot.innerHTML.includes('href="#/labs"') && launcherRoot.innerHTML.includes('suite-card-labs') && launcherRoot.innerHTML.includes(LabsMeta.LABS_VERSION) && launcherRoot.innerHTML.includes('NoduStudio AI') && launcherRoot.innerHTML.includes(AIMeta.AI_VERSION) && launcherRoot.innerHTML.includes('href="#/sound"') && launcherRoot.innerHTML.includes('NoduStudio Sound') && launcherRoot.innerHTML.includes(SoundMeta.SOUND_VERSION) && launcherRoot.innerHTML.includes('NoduStudio Engine') && launcherRoot.innerHTML.includes(`href="#/engine"`) && launcherRoot.innerHTML.includes(EngineMeta.ENGINE_VERSION) && (launcherRoot.innerHTML.match(/suite-state">Próximamente<\/span>/g) || []).length === 0 && launcherRoot.innerHTML.includes('data-suite-notifications') && !launcherRoot.innerHTML.includes('srshadowmaw.github.io'), 'launcher: presenta los seis productos activos y notificaciones globales');
T(launcherRoot.innerHTML.includes(lanzadorModule.LAUNCHER_VERSION) && launcherRoot.innerHTML.includes(M.VERSION) && launcherRoot.innerHTML.includes('href="#/novedades"') && launcherRoot.innerHTML.includes('Conectores y capacidades') && launcherRoot.innerHTML.includes('30+'), 'launcher: presenta versiones centrales y acceso visible al centro de conectores');
T(launcherRoot.innerHTML.includes('preferencias.svg#flag-es') && launcherRoot.innerHTML.includes('preferencias.svg#brush'), 'launcher: selectores de idioma y tema usan el sprite SVG');
const resumenSuiteLocal = lanzadorModule.agruparPendientes([
  { name: 'sitio/.nodustudio.json', dirty: false },
  { name: 'sitio/src/index.js', dirty: true },
  { name: 'sitio/README.md', dirty: true },
  { name: 'notas.txt', dirty: true },
  { name: 'remoto.js', dirty: false }
]);
T(resumenSuiteLocal.count === 3 && resumenSuiteLocal.projects[0]?.name === 'sitio' && resumenSuiteLocal.projects[0]?.count === 2 && resumenSuiteLocal.files[0]?.name === 'notas.txt', 'launcher: agrupa cambios pendientes por proyecto incluso si sus metadatos ya están sincronizados');
T(launcherRoot.innerHTML.includes('data-suite-sync') && launcherRoot.innerHTML.includes('data-suite-sync-now') && launcherRoot.innerHTML.includes('data-suite-export-all') && launcherRoot.innerHTML.includes('No se sube nada automáticamente.'), 'launcher: ofrece sincronización manual y exportación completa desde el panel local');
const controlesSync = new Map(), crearControlSync = () => ({ listeners: {}, addEventListener(evento, fn) { this.listeners[evento] = fn; }, removeEventListener(evento) { delete this.listeners[evento]; } });
for (const selector of ['[data-suite-signout]', '[data-suite-notifications]', '[data-suite-notification-count]', '[data-suite-sync]', '[data-suite-sync-status]', '[data-suite-sync-items]', '[data-suite-sync-now]', '[data-suite-export-all]']) controlesSync.set(selector, crearControlSync());
const syncStatusEl = controlesSync.get('[data-suite-sync-status]'), syncItemsEl = controlesSync.get('[data-suite-sync-items]'), botonSync = controlesSync.get('[data-suite-sync-now]'), botonZip = controlesSync.get('[data-suite-export-all]');
let syncPushed = 0, zipDelivered = 0; const syncToasts = [];
const appLauncherSync = {
  bus: { on: () => () => {} }, toast: text => syncToasts.push(text),
  has: name => ['datos', 'archivos'].includes(name),
  use: name => name === 'cuenta' ? { usuario: () => ({ nombre: 'Ada' }), salir: async () => {} }
    : name === 'idiomas' ? { T: key => key, lista: () => [['es', 'Español']], idioma: () => 'es', cambiar() {} }
    : name === 'temas' ? { lista: () => [['oscuro', 'Oscuro']], actual: () => ({ pref: 'oscuro' }), aplicar() {} }
    : name === 'datos' ? { status: async () => ({ sesion: true, soloLocal: false, online: true }), list: async () => [{ id: 'meta', name: 'sitio/.nodustudio.json', dirty: false }, { id: 1, name: 'sitio/index.html', dirty: true }], pendientes: async () => [{ id: 1, name: 'sitio/index.html', dirty: true }], sync: async () => ({ ok: true, pushed: syncPushed = 1, saltados: [] }) }
    : { exportarZip: async () => ({ nombre: 'todo.zip', bytes: new Uint8Array([1]) }), entregar: async () => { zipDelivered++; } },
};
const rootSync = { innerHTML: '', querySelector: selector => controlesSync.get(selector), addEventListener() {}, removeEventListener() {} };
const salirSync = lanzadorMod.routes.launcher(rootSync, {}, appLauncherSync);
await espera(0);
T(syncStatusEl.textContent.includes('1 archivos pendientes') && syncItemsEl.innerHTML.includes('Proyecto sitio</b>') && !botonSync.disabled, 'launcher: muestra pendientes y habilita sincronización con sesión y conexión');
await botonSync.listeners.click();
await botonZip.listeners.click();
T(syncPushed === 1 && zipDelivered === 1 && syncToasts.some(x => x.includes('Sincronización completada')) && syncToasts.includes('ZIP exportado.'), 'launcher: sincroniza manualmente y reutiliza la entrega de ZIP de proyectos');
salirSync();
const preferenciasHTML = preferenciasMod.preferenciasHTML({ idioma: () => 'es', lista: () => [['es', 'Español'], ['en', 'English']] }, { actual: () => ({ pref: 'oscuro' }), lista: () => [['oscuro', 'Oscuro'], ['claro', 'Claro']] }, k => k, M.esc);
T(preferenciasHTML.includes('data-preference-language="en"') && preferenciasHTML.includes('data-preference-theme="claro"') && preferenciasHTML.includes('preferencias.svg#brush'), 'preferencias: genera opciones SVG compartidas de idioma y tema');
let cambiarIdiomaPreferencia = '', cambiarTemaPreferencia = '';
const prefsRoot = { addEventListener(event, fn) { this.handler = fn; }, removeEventListener() { this.removed = true; } };
const desconectarPrefs = preferenciasMod.conectarPreferencias(prefsRoot, { use: name => name === 'idiomas' ? { cambiar: value => { cambiarIdiomaPreferencia = value; } } : { aplicar: value => { cambiarTemaPreferencia = value; } } });
prefsRoot.handler({ target: { closest: selector => selector === '[data-preference-language]' ? { dataset: { preferenceLanguage: 'en' } } : null } });
prefsRoot.handler({ target: { closest: selector => selector === '[data-preference-theme]' ? { dataset: { preferenceTheme: 'claro' } } : null } });
desconectarPrefs();
T(cambiarIdiomaPreferencia === 'en' && cambiarTemaPreferencia === 'claro' && prefsRoot.removed, 'preferencias: botones aplican idioma/tema y eliminan el listener');
const updatesControls = new Map([['[data-suite-signout]', crearControl()], ['[data-suite-notifications]', crearControl()], ['[data-suite-notification-count]', {}]]), updatesRoot = { innerHTML: '', querySelector: selector => updatesControls.get(selector), addEventListener() {}, removeEventListener() {} };
lanzadorMod.routes.novedades(updatesRoot, {}, { use: n => n === 'cuenta' ? { usuario: () => ({ nombre: 'Ada' }), salir: async () => {} } : n === 'idiomas' ? { T: k => k, lista: () => [['es', 'Español'], ['en', 'English']], idioma: () => 'es', cambiar() {} } : n === 'temas' ? { T: k => k, lista: () => [['oscuro', 'Oscuro'], ['claro', 'Claro']], actual: () => ({ pref: 'oscuro' }), aplicar() {} } : { T: k => k }, toast() {} });
T(updatesRoot.innerHTML.includes('NoduStudio Suite Launcher') && updatesRoot.innerHTML.includes('NoduStudio IDE') && updatesRoot.innerHTML.includes(lanzadorModule.LAUNCHER_VERSION) && updatesRoot.innerHTML.includes(M.VERSION) && updatesRoot.innerHTML.includes('NoduStudio Graphics') && updatesRoot.innerHTML.includes('0.8.1 Alpha') && updatesRoot.innerHTML.includes('NoduStudio Labs') && updatesRoot.innerHTML.includes(LabsMeta.LABS_VERSION) && updatesRoot.innerHTML.includes('NoduStudio AI') && updatesRoot.innerHTML.includes(AIMeta.AI_VERSION) && updatesRoot.innerHTML.includes('NoduStudio Sound') && updatesRoot.innerHTML.includes(SoundMeta.SOUND_VERSION) && updatesRoot.innerHTML.includes('Fundidos de entrada/salida') && updatesRoot.innerHTML.includes('Historial de consultas') && updatesRoot.innerHTML.includes('NoduStudio Engine') && updatesRoot.innerHTML.includes(EngineMeta.ENGINE_VERSION) && updatesRoot.innerHTML.includes('Fallos conocidos') && updatesRoot.innerHTML.includes('Correcciones'), 'launcher: reúne versiones y notas por producto');
T(Ui.itemsMisCosas('invitado')[0]?.ruta === 'launcher', 'IDE: el menú incluye una ruta de regreso al Launcher');
botonSalirSuite.onclick(); await espera(0); T(salidasSuite === 1 && botonSalirSuite.disabled === false, 'launcher: el botón de sesión usa la cuenta integrada y vuelve a estar disponible al terminar');
// ---- NoduStudio Graphics y Engine
const documentoGraphics = {
  version: 1, title: 'Prueba', width: 320, height: 240,
  layers: [{ name: 'Fondo', visible: true, opacity: 1, file: 'nodustudio-graphics/layers/layer-1.png' }],
  web: { html: '<h1>Hola</h1>', css: 'h1 { color: red }', tailwind: false }
};
T(Graphics.validarWorkspaceGraphics(documentoGraphics) === null &&
  Graphics.validarWorkspaceGraphics({ ...documentoGraphics, layers: [{ ...documentoGraphics.layers[0], blendMode: 'multiply' }] }) === null &&
  Graphics.validarWorkspaceGraphics({ ...documentoGraphics, layers: [{ ...documentoGraphics.layers[0], blendMode: 'unknown' }] }) !== null &&
  Graphics.validarWorkspaceGraphics({ ...documentoGraphics, layers: [{ ...documentoGraphics.layers[0], file: '../secreto.png' }] }) !== null &&
  Graphics.validarWorkspaceGraphics({ ...documentoGraphics, width: 99999 }) !== null, 'Graphics: valida dimensiones, capas y rutas dentro del ZIP');
const ajustesGraphics = Graphics.validarAjustesGraphics({ width: 800, height: 600, brushOpacity: 35, zoom: 150, background: 'dark' });
T(ajustesGraphics.width === 800 && ajustesGraphics.height === 600 && ajustesGraphics.brushOpacity === 35 &&
  ajustesGraphics.zoom === 150 && ajustesGraphics.background === 'dark' &&
  Graphics.validarAjustesGraphics({ width: 99999, zoom: 10, font: 'unknown' }).width === 960 &&
  Graphics.validarAjustesGraphics({ width: 99999, zoom: 10, font: 'unknown' }).zoom === 100,
  'Graphics: conserva ajustes válidos y normaliza valores fuera de rango');
const pngTestBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
T(FabricEditor.photopeaPngBytes(pngTestBytes.buffer)?.length === pngTestBytes.length &&
  FabricEditor.photopeaPngBytes({ type: 'save', data: pngTestBytes })?.length === pngTestBytes.length &&
  FabricEditor.photopeaPngBytes(new Uint8Array([1, 2, 3]).buffer) === null &&
  FabricEditor.photopeaPngBytes('not a binary image') === null,
  'Graphics: acepta exportaciones PNG de Photopea solo si el mensaje contiene la firma PNG');
T(Graphics.validarAjustesGraphics({ gradientColor: '#123abc' }).gradientColor === '#123abc' &&
  Graphics.validarAjustesGraphics({ gradientColor: 'url(javascript:1)' }).gradientColor === '#f59e0b',
  'Graphics: persiste un color de degradado válido y normaliza valores inválidos');
const workspaceRecovery = { version: 1, title: 'Boceto', width: 16, height: 16, layers: [{ name: 'Fondo', visible: true, opacity: 1, blendMode: 'source-over', png: 'data:image/png;base64,AAAA' }] };
T(Graphics.validarWorkspaceLocal(workspaceRecovery) && !Graphics.validarWorkspaceLocal({ ...workspaceRecovery, layers: [{ ...workspaceRecovery.layers[0], png: 'javascript:1' }] }),
  'Graphics: valida el documento local antes de restaurar versiones');
const snapshotRecovery = { workspace: workspaceRecovery, activeIndex: 0, nextId: 2 };
const recoveryFirst = Graphics.agregarVersionGraphics([], snapshotRecovery, 1000);
const recoveryDuplicate = Graphics.agregarVersionGraphics(recoveryFirst.versions, snapshotRecovery, 1001);
let recoveryMany = recoveryFirst.versions;
for (let i = 0; i < 6; i++) recoveryMany = Graphics.agregarVersionGraphics(recoveryMany, { ...snapshotRecovery, workspace: { ...workspaceRecovery, title: `Versión ${i}` } }, 2000 + i).versions;
T(recoveryFirst.added && recoveryDuplicate.reason === 'unchanged' && !recoveryDuplicate.added &&
  recoveryMany.length === 5 && recoveryMany[0].snapshot.workspace.title === 'Versión 5',
  'Graphics: limita a cinco versiones y no duplica puntos sin cambios');
const docsProyecto = [], proyectoPrueba = { carpeta: 'demo', nombre: 'Proyecto demo', principal: 'pages/index.html', principalId: 7 };
const archivosPrueba = {
  lista: async () => docsProyecto,
  nuevo: async ({ nombre, texto }) => {
    const name = Arc.nombreValido(nombre, docsProyecto.map(file => file.name));
    if (!name) return null;
    const file = { id: 100 + docsProyecto.length, name, text: texto }; docsProyecto.push(file); return file;
  }
};
const creadorPrueba = { proyectos: async () => [proyectoPrueba] }, apisEngine = { archivos: archivosPrueba, creador: creadorPrueba };
const appEngine = { use: name => apisEngine[name] };
const apiGraphics = graphicsApi.default.init(appEngine);
const svgGuardado = await apiGraphics.saveSvgToProject({ project: 'demo', name: 'Mi dibujo Ñ.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' });
T(svgGuardado.ok && svgGuardado.relativePath === '../assets/mi-dibujo-n.svg' && svgGuardado.html.includes('<img') &&
  (await apiGraphics.projects())[0].id === 'demo', 'Engine Graphics: guarda SVG con ruta relativa desde un HTML anidado y lista proyectos');
const webGuardada = await apiGraphics.saveWebToProject({ project: 'demo', name: 'Tarjeta visual', html: '<main class="p-4">Hola</main>', css: 'main { color: red }', tailwind: true });
T(webGuardada.ok && webGuardada.folder === 'demo/graphics/tarjeta-visual' &&
  docsProyecto.find(file => file.id === webGuardada.principalId)?.text.includes('cdn.tailwindcss.com') &&
  docsProyecto.some(file => file.name === `${webGuardada.folder}/styles.css` && file.text.includes('color: red')), 'Engine Graphics: guarda HTML y CSS reutilizables en el proyecto y añade Tailwind solo cuando se solicita');
T(!(await apiGraphics.saveSvgToProject({ project: 'otro', name: 'x.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' })).ok &&
  !(await apiGraphics.saveSvgToProject({ project: 'demo', name: 'x.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"><script></script></svg>' })).ok &&
  !(await apiGraphics.saveWebToProject({ project: 'demo', name: 'x', html: 'x'.repeat(180001), css: '' })).ok, 'Engine Graphics: rechaza proyecto inexistente, SVG ejecutable y páginas demasiado grandes');
const engineRegistry = Engine.default.init(appEngine);
let apiDesconocida = false; try { engineRegistry.api('unknown'); } catch { apiDesconocida = true; }
T(engineRegistry.list().join() === 'graphics,labs,projects' && engineRegistry.has('graphics') && engineRegistry.has('labs') && engineRegistry.has('projects') && apiDesconocida, 'Engine: registra APIs de Graphics, Labs y proyectos por nombre y rechaza una desconocida');
// ---- notificaciones compartidas entre módulos
const documentoOriginal = globalThis.document; globalThis.document = undefined;
const notiStore = new Map(), appNoti = M.createApp();
appNoti.use = name => name === 'datos' ? {
  kvGet: async (key, fallback) => notiStore.has(key) ? notiStore.get(key) : fallback,
  kvSet: async (key, value) => notiStore.set(key, value)
} : null;
appNoti.has = () => false;
const apiNoti = notificacionesMod.init(appNoti);
await apiNoti.refrescar();
appNoti.bus.emit('notif:publish', { modulo: 'Graphics', texto: 'Recurso preparado', ruta: 'graphics' });
await espera(0);
let avisosGlobales = await apiNoti.lista(), rutaInvalida = false;
try { await apiNoti.publicar({ modulo: 'Graphics', texto: 'No válido', ruta: 'https://example.com' }); } catch { rutaInvalida = true; }
T(avisosGlobales.length === 1 && avisosGlobales[0].modulo === 'Graphics' && apiNoti.contador() === 1 && rutaInvalida, 'notificaciones: agrega avisos de módulos y acepta solo rutas internas');
await apiNoti.marcarLeidas();
T(apiNoti.contador() === 0 && (await apiNoti.lista())[0].leida === true, 'notificaciones: marca como leídos los avisos locales compartidos');
globalThis.document = documentoOriginal;
// ---- datos
const falso = crearFalso(), app = M.createApp(); app.render = () => {}; const avisos = []; app.toast = x => avisos.push(x);
const dat = datosMod.init(app); dat._test.setFirebase(falso.F); const apis = { datos: dat, lenguajes: Len.default.init(app) }; app.use = k => apis[k]; app.has = k => k in apis;
T(dat._test.firestoreDocBytes({ name: 'a.js', text: '🙂'.repeat(230000), p: '', ts: 1 }) > 900000 && !dat._test.firestoreDocFits({ name: 'a.js', text: '🙂'.repeat(230000), p: '', ts: 1 }), 'datos: el límite de Firestore cuenta bytes UTF-8 y rechaza texto multibyte que cabe por caracteres');
const oldIndexedDB = globalThis.indexedDB; let idbRequest, closedLateDb = 0;
globalThis.indexedDB = { open: () => (idbRequest = { result: { close() { closedLateDb++; }, transaction() { throw new Error('backend tardío no debe activarse'); } } }) };
const localDelayed = dat._test.makeLocal(5); await localDelayed.put('kv', 'memoria', 'fallback'); await espera(12); idbRequest.onsuccess();
const fallbackRead = await localDelayed.get('kv', 'fallback'); if (oldIndexedDB === undefined) delete globalThis.indexedDB; else globalThis.indexedDB = oldIndexedDB;
T(fallbackRead === 'memoria' && closedLateDb === 1, 'datos: IndexedDB tardío se cierra y no cambia el backend de memoria');
await dat.save({ id: 1, name: 'a.js', text: 'uno' }); await dat.save({ id: 2, name: 'b.css', text: 'x' });
T((await dat.list()).length === 2 && (await dat.get(1)).dirty === true && (await dat.status()).pendientes === 2, 'datos: guardar, listar y pendientes');
T((await dat.push()).motivo === 'sin-sesion', 'datos: sin sesión no sube'); await dat.setSetting('tema', 'x'); T(dat.setting('tema') === 'x', 'datos: ajustes');
await dat.kvSet('k', { a: 1 }); T((await dat.kvGet('k')).a === 1 && (await dat.kvGet('no', 7)) === 7, 'datos: almacén genérico'); falso.entrarComo({ uid: 'u1' }); app.bus.emit('auth:user', { uid: 'u1' }); await espera(20);
const r = await dat.sync(); T(r.ok && r.pushed === 2 && falso.store.get('users/u1/docs/1').text === 'uno' && (await dat.status()).pendientes === 0, 'datos: sincroniza y queda sin pendientes');
falso.store.set('users/u1/docs/3', { name: 'c.js', text: 'remoto', p: '', ts: Date.now() + 5 }); await dat.pull(); T((await dat.get(3))?.text === 'remoto', 'datos: baja lo nuevo');
falso.store.set('users/u1/docs/2', { name: 'b.css', text: 'viejo', p: '', ts: 1 }); await dat.pull(); T((await dat.get(2)).text === 'x', 'datos: gana lo más reciente');
await dat.remove(1); T((await dat.pendientes()).find(d => d.id === 1)?.name === 'a.js' && (await dat.pendientes()).find(d => d.id === 1)?.deleted, 'datos: conserva nombre y estado de borrado pendiente para el sincronizador');
await dat.push(); T(falso.store.get('users/u1/docs/1').deleted === true && !(await dat.get(1)), 'datos: borrar deja marca en la nube');
await dat.save({ id: 9, name: 'big', text: 'x'.repeat(950000) }); T((await dat.push()).saltados.includes(9), 'datos: más de 900 KB se salta'); await dat.localOnly(true); T((await dat.push()).motivo === 'modo-local', 'datos: modo solo local');
const guardados = []; app.bus.on('datos:saved', evento => guardados.push(evento)); dat.saveSoon({ id: 5, name: 'q.txt', text: 'a' }, 30); dat.saveSoon({ id: 5, name: 'q.txt', text: 'ab' }, 30); await espera(120); T(guardados.length === 1 && guardados[0].text === 'ab' && (await dat.get(5)).text === 'ab', 'datos: saveSoon junta cambios y publica el texto persistido'); await dat.localOnly(false);
// ---- cuenta
const app2 = M.createApp(); app2.render = () => {}; const av2 = []; app2.toast = x => av2.push(x); const f2 = crearFalso(), d2 = datosMod.init(app2); d2._test.setFirebase(f2.F); const ap2 = { datos: d2 }; app2.use = k => ap2[k]; app2.has = k => k in ap2;
const cu = await cuentaMod.init(app2); ap2.cuenta = cu; const users = []; app2.bus.on('auth:user', u => users.push(u));
T(!cu._cargando && app2.guard({ name: 'cargando' }) === 'login' && app2.guard({ name: 'inicio' }) === 'login' && app2.guard({ name: 'login' }) === null && app2.guard({ name: 'legal' }) === null, 'cuenta: sin sesión protege las rutas y no expone una pantalla de espera artificial');
await cu.invitado(); T(cu.modo() === 'invitado' && app2.guard({ name: 'login' }) === 'launcher', 'cuenta: entrar sin cuenta abre el launcher'); await cu.salir(); T(cu.modo() === null && app2.guard({ name: 'launcher' }) === 'login', 'cuenta: cerrar sesión vuelve a proteger el Launcher');
const oauthScopes = [], oauthAuth = { currentUser: null, listener: null }, oauthRaw = { uid: 'oauth-user', email: 'google@example.com', displayName: 'Google User', emailVerified: true, providerData: [{ providerId: 'google.com' }] };
class GoogleProviderFake { addScope(value) { oauthScopes.push(value); } setCustomParameters(value) { this.params = value; } }
GoogleProviderFake.credentialFromResult = result => result.credential;
const firebaseOAuthFake = { auth: oauthAuth, u: {
  GoogleAuthProvider: GoogleProviderFake,
  onAuthStateChanged(auth, listener) { auth.listener = listener; listener(auth.currentUser); return () => {}; },
  getRedirectResult: async () => null,
  signInWithPopup: async auth => { auth.currentUser = oauthRaw; auth.listener(oauthRaw); return { user: oauthRaw }; },
  reauthenticateWithPopup: async raw => ({ user: raw, credential: { accessToken: 'oauth-drive-access' } }),
  linkWithPopup: async raw => ({ user: raw, credential: { accessToken: 'oauth-drive-access' } })
} };
const oauthApp = M.createApp(); oauthApp.render = () => {}; oauthApp.toast = () => {};
const oauthData = { localOnly: async () => false, firebase: async () => firebaseOAuthFake, setting: () => false, setSetting: async () => {} };
oauthApp.use = name => name === 'datos' ? oauthData : null; oauthApp.has = () => false;
const oauthAccount = await cuentaMod.init(oauthApp);
await oauthAccount.loginGoogle();
const oauthDriveState = await oauthAccount.conectarGoogleDrive();
T(oauthDriveState.conectado && oauthScopes.includes('https://www.googleapis.com/auth/drive.file') && oauthDriveState.email === 'google@example.com', 'OAuth: solicita el scope mínimo drive.file tras la sesión Firebase y lo mantiene en memoria');
const originalFetchDrive = globalThis.fetch; let driveRequest;
globalThis.fetch = async (url, options) => { driveRequest = { url, options }; return { ok: true, status: 200, json: async () => ({ id: 'drive-file-1', name: 'graphics.png', webViewLink: 'https://drive.google.com/file/d/drive-file-1' }) }; };
const driveSaved = await oauthAccount.guardarGoogleDrive({ nombre: 'graphics.png', blob: new Blob(['png'], { type: 'image/png' }), tipo: 'image/png' });
globalThis.fetch = originalFetchDrive;
T(driveSaved.id === 'drive-file-1' && driveRequest.url.includes('uploadType=multipart') && driveRequest.options.headers.Authorization === 'Bearer oauth-drive-access' && driveRequest.options.body.type.startsWith('multipart/related'), 'OAuth: sube exportaciones a Drive con multipart y token en Authorization');
oauthAccount.desconectarGoogleDrive();
T(!oauthAccount.estadoGoogleDrive().conectado, 'OAuth: al desconectar elimina el token de memoria');
f2.preparar({ uid: 'g1', email: 'g@x.com', nombre: 'Gus', verified: true }); T(await cu.loginGoogle() && cu.modo() === 'nube' && cu.usuario().email === 'g@x.com' && users.at(-1).uid === 'g1' && app2.guard({ name: 'inicio' }) === null, 'cuenta: Google abre el espacio inmediatamente al autenticar'); await cu.salir(); T(cu.modo() === null && app2.guard({ name: 'inicio' }) === 'login', 'cuenta: cerrar sesión protege de nuevo el espacio');
T(await cu.correo('nuevo', 'n@x.com', 'clave1', 'Nora') && cu.usuario().verificado === false && f2.store.get('profiles/uid-n@x.com').name === 'Nora', 'cuenta: crear con correo (sin verificar) y perfil público'); await cu.salir();
T(!(await cu.correo('nuevo', 'n@x.com', 'otra')) && /ya tiene/.test(av2.at(-1)), 'cuenta: correo repetido'); T(!(await cu.correo('entrar', 'n@x.com', 'mal')) && /incorrectos/.test(av2.at(-1)), 'cuenta: contraseña incorrecta'); T(await cu.correo('entrar', 'n@x.com', 'clave1') && cu.modo() === 'nube', 'cuenta: entrar con correo');
await d2.save({ id: 1, name: 'a', text: 'x' }); T((await cu.exportar()).documentos.length === 1, 'cuenta: exportar datos'); let limpio = null; cu.alEliminar(async uid => { limpio = uid; }); f2.store.set('users/uid-n@x.com/docs/8', { name: 'y', text: 'z', ts: 1 });
T(await cu.borrar('clave1') && limpio === 'uid-n@x.com' && ![...f2.store.keys()].some(k => k.startsWith('users/uid-n@x.com/docs/') || k.startsWith('profiles/uid-n@x.com')) && (await d2.get(1)), 'cuenta: eliminar borra la nube, avisa a otros módulos y conserva lo local');
// ---- idiomas
T(idiMod.detectar('en-US') === 'en' && idiMod.detectar('xx') === 'es', 'idiomas: detectar'); const ap3 = { datos: d2 }; const app3 = M.createApp(); app3.use = k => ap3[k]; app3.has = k => k in ap3;
const idi = await idiMod.default.init(app3); T(idi.T('Inicio') === 'Inicio', 'idiomas: español base'); await idi.cambiar('en'); T(idi.T('Inicio') === 'Home' && reloads === 1, 'idiomas: inglés y recarga'); T(idi.T('Analizar proyecto') === 'Analyze project', 'idiomas: integra las traducciones del módulo Labs'); await idi.cambiar('ja'); T(idi.T('Cerrar sesión') === 'ログアウト' && idi.T('Analizar proyecto') === 'プロジェクトを分析', 'idiomas: japonés también traduce Labs');
const notasNuevas = [...M.CAMBIOS_VERSION, 'Elige un archivo para consultar o guardar sus versiones.', 'Si abres el historial sin seleccionar un archivo, puedes elegirlo desde una lista.', 'El acceso rápido a Asistente IA abre NoduStudio AI.', 'Flujos de acceso, navegación y diálogos más claros y coherentes en toda la Suite.', 'Cuenta creada, pero no se pudo enviar el correo de verificación. Puedes volver a solicitarlo desde tu perfil.', 'Escribe ELIMINAR o DELETE para confirmar.', 'Inicio renovado para continuar proyectos recientes y acceder rápidamente a crear, importar y abrir proyectos.', 'Acceso rediseñado y adaptable, con Google, correo y modo sin cuenta.', 'Novedades de esta versión', 'Preparando tu espacio', 'Accediendo a tu cuenta', 'Verificando tu cuenta', 'Cargando tu perfil', 'Preparando tus proyectos', 'Sincronizando tu espacio', 'Fabricando tu entorno', 'Todo listo, abriendo NoduStudio Suite',
  'NoduStudio IDE 1.1.9 Beta endurece el arranque, la persistencia local y los límites de documentos en Firestore.', 'Los módulos se importan en paralelo y conservan el orden de inicialización definido por dependencias.', 'Un timeout aborta la señal del módulo y evita registrar sus API y rutas cuando termina tarde.', 'Si IndexedDB responde después del fallback, se cierra y la sesión permanece en memoria.', 'El límite de tamaño en Firestore mide el documento serializado en UTF-8 con margen de seguridad.', 'La cuota de comentarios se aplica en reglas de Firestore y exige guardar contador y comentario en una sola transacción.', 'El smoke test consulta las versiones publicadas desde sus módulos, sin duplicar números.', 'La cuota diaria de comentarios se valida en Firestore y no depende del contador local del navegador.', 'Los archivos grandes cambian a modo de texto plano para reducir el coste de edición.', 'Las pestañas del IDE tienen navegación completa por teclado y estado accesible.', 'Se evita que una apertura antigua de archivo termine después de una selección más reciente.', 'Se evita que el estado Guardado sustituya cambios más nuevos del mismo documento.', 'El resaltado, los números de línea y el minimapa dejan de procesar documentos por encima de 200.000 caracteres.', 'Las aperturas de archivo se guardan y validan por generación para evitar resultados fuera de orden.', 'El autosave compara el texto persistido antes de marcar el documento como guardado.', 'Preparando tu espacio', 'Accediendo a tu cuenta', 'Verificando tu cuenta', 'Cargando tu perfil', 'Preparando tus proyectos', 'Sincronizando tu espacio', 'Fabricando tu entorno', 'Todo listo, abriendo NoduStudio Suite',
  'Versión', 'Versiones y novedades', 'Volver al Launcher', 'Preparando NoduStudio Suite', 'Verificando el acceso', 'Cargando el catálogo de productos', 'Consulta las versiones, cambios, correcciones e incidencias de cada producto.', 'Cada producto conserva su propio ciclo de publicación.', 'Novedades', 'Correcciones', 'Fallos conocidos', 'En desarrollo', 'No hay elementos documentados en esta categoría para esta versión.', 'Sin versión publicada', 'Las notas de esta aplicación aparecerán cuando se publique su primera versión.', 'Catálogo de productos y acceso integrado al IDE.', 'Notas de versión independientes para cada producto de la Suite.', 'Se sustituyó la carga del IDE por una carga propia de NoduStudio Suite.', 'Google Drive se autoriza con OAuth explícito y permite exportar creaciones PNG desde Graphics.', 'Graphics añade un editor local con Fabric.js y una conexión opcional con Photopea.',
  'En Sincronizador local, revisa los archivos pendientes agrupados por proyecto. Sincronizar todo requiere sesión, conexión y modo nube; Exportar todo (ZIP) descarga la biblioteca local sin subirla.',
  'Asistente IA', 'TU CLAVE, TU ELECCIÓN', 'Conecta tu cuenta de OpenAI, Claude o Gemini con tu propia clave API.', 'Privacidad y coste', 'La clave solo se mantiene en la memoria de esta pestaña. No se envía a servidores de NoduStudio ni se guarda. Al enviar, la petición va directamente al proveedor y se aplican sus tarifas.', 'Mientras la pestaña esté abierta, el código de la app puede acceder a la clave. Usa una clave con permisos mínimos y revócala si crees que se expuso.', 'El uso de la API se factura aparte de las suscripciones de ChatGPT, Claude o Gemini.', 'La conversación solo vive en esta pestaña y se borra al recargar.', 'Cada nueva pregunta reenvía al proveedor el historial reciente de esta conversación.', 'Conversación de esta sesión', 'Limpiar conversación', 'Configuración del proveedor', 'Proveedor', 'ID del modelo', 'Clave API', 'Pega tu clave API', 'Borrar clave de esta sesión', 'Incluir el archivo actual', 'Tu pregunta', 'Escribe tu pregunta o pega el error que quieres revisar…', 'Enviar pregunta', 'Clave activa solo en esta pestaña', 'La clave no está configurada', 'Asistente', 'Tú', 'Configura tu proveedor y pregunta lo que quieras sobre programación.', 'Introduce tu clave API para continuar.', 'Escribe una pregunta antes de enviar.', 'Archivo adjunto', 'Consultando al proveedor…', 'No se pudo completar la petición.', 'Preguntar al asistente sobre este archivo', 'Usa tu propia clave API para consultar modelos', 'Algunos proveedores pueden bloquear llamadas directas desde el navegador.', 'El código solo se comparte si adjuntas el archivo y envías la pregunta.'];
const graphicsKeys = [
  'En móvil, el lienzo aparece antes que los controles y las capas; la barra de modos se desplaza de forma independiente para mantener la página dentro de la pantalla.',
  'Crear punto de recuperación', 'Versiones guardadas', 'Guardado automáticamente en este dispositivo · {hora}', 'Editor web guardado automáticamente · {hora}',
  'El documento supera el límite para crear un punto de recuperación. Exporta el proyecto ZIP.',
  'Punto de recuperación guardado.', 'No hay cambios desde el último punto de recuperación.',
  'Aún no hay puntos de recuperación guardados.', 'Versiones locales de Graphics',
  '¿Restaurar esta versión? El documento actual se guardará antes de reemplazarlo.',
  'Punto de recuperación restaurado.', 'No se pudo restaurar el punto de recuperación.',
  'Crear punto de recuperación y Versiones guardadas conservan hasta cinco versiones locales del lienzo y editor web; al restaurar, el estado actual se guarda primero. No se sincronizan con Firestore.',
  'Pincel', 'Borrador', 'Línea', 'Rectángulo', 'Elipse', 'Texto', 'Recortar', 'Cuentagotas',
  'Deshacer', 'Rehacer', 'No se añadió al historial porque el documento ocupa demasiado espacio.', 'No se pudo cambiar el historial por el tamaño del documento.',
  'Aislada en un marco seguro', 'Aplicar filtro a la capa', 'Biblioteca de ejemplos', 'Biblioteca y ejemplos', 'Blanco y negro', 'Capa', 'Cargar ejemplo', 'Desenfoque', 'Diseño gráfico', 'Diseño web',
  'Edita HTML y CSS y observa los cambios en la vista previa.', 'Editor web', 'El ZIP contiene archivos inesperados', 'El ZIP contiene archivos inválidos o que superan los límites', 'El ZIP no contiene un proyecto de Graphics válido',
  'El archivo ZIP supera el límite de 60 MB', 'El archivo de Graphics no tiene un formato válido.', 'El foro y la biblioteca son compartidos por los productos de NoduStudio Suite.', 'Elige un ejemplo',
  'Escribe el texto que quieres insertar', 'Espacio de trabajo', 'Exportar proyecto ZIP', 'Filtro de imagen', 'Foro de Graphics', 'Girar lienzo 90°', 'Guardar web en proyecto', 'HTML',
  'Importar archivo ZIP', 'Invertir colores', 'Las dimensiones de una capa no coinciden con el lienzo',   'No se pudieron cargar las notificaciones', 'No se pudo guardar el editor web', 'No se pudo importar el proyecto ZIP',
  'Portada con Tailwind', 'Proyecto ZIP exportado', 'Proyecto ZIP importado', 'Página web guardada en el proyecto', 'Rellenar capa', 'Selecciona un área de al menos 16 píxeles',
  'Sepia', 'Sin filtro', 'Tarjeta con degradado', 'Texto para insertar', 'Todo al día', 'Tu texto', 'Una capa del ZIP no es una imagen PNG válida', 'Página web guardada en el proyecto',
  'Usar Tailwind CSS desde CDN (requiere conexión)', 'Vista previa web', 'Voltear capa',
  'Editor avanzado Fabric.js', 'Editor avanzado con Fabric.js', 'Edición local por objetos: agrega texto, formas e imágenes; selecciona y transforma cada objeto.',
  'Editor Photopea', 'Abre una imagen en Photopea, edítala y envía un PNG de vuelta como capa nueva.', 'Editor externo',
  'Photopea es un servicio de terceros que necesita conexión a Internet. La imagen que elijas se transfiere a Photopea para editarla. No incluyas contenido privado o sensible.',
  'Enviar imagen a Photopea', 'Enviar PNG editado a Graphics', 'Abrir Photopea en otra pestaña', 'Photopea se carga cuando abres este modo.',
  'Conectando con Photopea…', 'Photopea está listo. Elige una imagen para enviarla al editor.', 'PNG recibido como una capa nueva en Graphics.',
  'Espera a que Photopea termine de cargar antes de exportar.', 'Solicitando el PNG al documento activo de Photopea…', 'Imagen enviada a Photopea',
  'Photopea aún no está listo.', 'No se pudo enviar la imagen a Photopea.', 'No se pudo iniciar Fabric.js.',
  'No se pudo conectar con Photopea. Comprueba tu conexión e inténtalo de nuevo.',
  'El documento avanzado supera el límite de guardado local.', 'No se pudo guardar el documento avanzado.',
  'Usa una imagen PNG, JPEG o WebP de hasta 15 MB.', 'No se pudo cargar la imagen en Fabric.js.',
  'Diseño Fabric añadido como una capa en Graphics.', 'PNG exportado desde Fabric.js.',
  'Editor avanzado listo. Selecciona, transforma y organiza objetos.',
  'Fabric.js se ejecuta desde el paquete local. El documento avanzado se guarda por separado del lienzo por capas.',
  'Editor avanzado local con Fabric.js: objetos de texto, formas, dibujo libre e importación de imágenes.',
  'Integración opcional con Photopea para editar una imagen externa y devolverla como nueva capa PNG.',
  'Objetos', 'Objeto', 'Lienzo de edición avanzada', 'Añadir texto', 'Añadir rectángulo', 'Añadir círculo',
  'Dibujo libre', 'Eliminar selección', 'Limpiar editor avanzado', 'Añadir como capa en Graphics',
  'Deshacer', 'Rehacer',
  'Editor de imágenes por capas con pincel, borrador, texto, recorte, cuentagotas, filtros y transformaciones.',
  'Deshacer y rehacer acciones recientes, incluidos los atajos Ctrl/Cmd+Z y Ctrl/Cmd+Y.',
  'Importación de PNG, JPEG, WebP y proyectos gráficos ZIP; exportación de imágenes y espacios de trabajo ZIP.',
  'Editor web con ejemplos HTML/CSS, vista previa aislada y Tailwind CSS opcional desde CDN.',
  'Guardado de recursos gráficos y páginas web dentro de proyectos del IDE mediante la API Graphics de NoduStudio Engine.',
  'Herramienta de degradado lineal con color final configurable y persistente.',
  'Exportación de PNG, JPEG con fondo blanco, WebP y SVG.',
  'Autorización OAuth bajo demanda para guardar exportaciones PNG en Google Drive.',
  'Exportar JPEG', 'Exportar WebP',
  'Acceso al foro y a la biblioteca compartidos de NoduStudio Suite.',
  'La exportación SVG conserva cada capa como una imagen rasterizada; no se importan archivos PSD.',
  'Ampliar herramientas, formatos y recursos de la biblioteca visual.',
  'NoduStudio Graphics integra edición de imágenes, diseño web y exportación de proyectos.',
  'NoduStudio Sound incorpora proyectos multipista locales y composición guiada por IA.',
  'El Launcher reúne notificaciones de Social y avisos publicados por los módulos.'
];
const notaFabricHistory = 'Deshacer/rehacer de hasta 30 cambios en el editor avanzado Fabric.js, con botones y atajos de teclado.';
notasNuevas.push(notaFabricHistory);
notasNuevas.push(...SoundMeta.SOUND_CHANGES.added, ...SoundMeta.SOUND_CHANGES.issues, ...SoundMeta.SOUND_CHANGES.progress,
  ...EngineMeta.ENGINE_CHANGES.added, ...EngineMeta.ENGINE_CHANGES.issues, ...EngineMeta.ENGINE_CHANGES.progress,
  LabsMeta.LABS_CHANGES.added.at(-1));
graphicsKeys.push(notaFabricHistory);
for (const idioma of ['en', 'fr', 'de', 'zh', 'ja', 'it', 'pt']) {
  const dic = { ...(await I(`interfaz/i18n/${idioma}.js`)).default, ...(await I('interfaz/i18n/labs.js')).default[idioma] };
  const faltan = [...notasNuevas, ...graphicsKeys].filter(k => typeof dic[k] !== 'string' || (dic[k] === k && !['HTML', 'Sepia', 'Texto'].includes(k)));
  T(!faltan.length, `idiomas: novedades de la versión traducidas (${idioma})${faltan.length ? `; faltan: ${faltan.join(', ')}` : ''}`);
}
idi.T('texto nuevo'); T(idi.faltan().includes('texto nuevo'), 'idiomas: anota lo que falta'); await idi.cambiar('xx'); T(idi.idioma() === 'es', 'idiomas: idioma inexistente vuelve a español'); await idi.cambiar('es');
// ---- temas
const vv = temMod.varsPersonalizado({ bg: '#101010', texto: '#fff', acento: '#ffe600' }); T(Object.keys(vv).length === 9 && vv['--sobre-acento'] === '#000' && temMod.varsPersonalizado({ acento: '#101080' })['--sobre-acento'] === '#fff', 'temas: personalizado con texto legible');
const tm = await temMod.default.init(Object.assign(app3, { has: k => k in ap3 })); T(document.documentElement.dataset.tema === 'oscuro', 'temas: por defecto oscuro'); await tm.aplicar('claro'); T(document.documentElement.dataset.tema === 'claro' && store.gms_tema === 'claro', 'temas: claro y se recuerda');
await tm.aplicar('personalizado'); T(vars['--bg'] && JSON.parse(store.gms_pers)['--acento'], 'temas: personalizado'); await tm.aplicar('oscuro'); T(!vars['--bg'], 'temas: salir de personalizado limpia'); await tm.aplicar('nada'); T(tm.actual().pref === 'oscuro', 'temas: id inválido se ignora');
claro = true; await tm.aplicar('auto'); T(document.documentElement.dataset.tema === 'claro', 'temas: automático sigue al sistema'); await tm.reducirMovimiento(true); T(cls.has('sin-mov'), 'temas: reducir animaciones');
await tm.ponerResaltado({ c3: '#FF0000', c1: 'rojo', c9: '#00ff00', c2: 'javascript:1' }); T(vars['--c3'] === '#ff0000' && !vars['--c1'] && !vars['--c9'] && !vars['--c2'] && tm.resaltado().c3 === '#ff0000' && d2.setting('resaltado').c3 === '#ff0000', 'colores del código: solo #rrggbb y solo c0..c4; se aplican y se guardan');
await tm.aplicar('oscuro'); T(vars['--c3'] === '#ff0000', 'colores del código: sobreviven al cambio de tema'); await tm.reiniciarResaltado(); T(!vars['--c3'] && Object.keys(tm.resaltado()).length === 0 && Object.keys(d2.setting('resaltado')).length === 0, 'colores del código: restablecer')
// ---- personalización (fuentes, tamaño, fondo)
await tm.aplicar('dracula'); T(document.documentElement.dataset.tema === 'dracula' && store.gms_tema === 'dracula', 'temas: Dracula');
await tm.ponerExtra({ fuenteCodigo: 'courier', fuenteUI: 'serif', tamanoCodigo: 99, velo: 200, editor: 10, hack: 'x', fuenteInventada: 'y' });
T(vars['--fuente-codigo'].includes('Courier') && vars['--fuente-ui'].includes('Georgia') && vars['--tam-codigo'] === '24px' && tm.extra().velo === 90 && tm.extra().editor === 50 && !('hack' in tm.extra()), 'personalización: fuentes, tamaño limitado a 12–24 px, velo 0–90 y editor 50–100; lo desconocido se ignora');
const mirror = JSON.parse(store.gms_pers2); T(mirror['--tam-codigo'] === '24px' && mirror['--fuente-codigo'].includes('Courier'), 'personalización: se copia a localStorage para aplicarla antes de que cargue la app (sin parpadeo)');
await tm.ponerExtra({ fuenteCodigo: 'inventada', tamanoCodigo: 'abc' }); T(vars['--fuente-codigo'].includes('Courier') && vars['--tam-codigo'] === '14px', 'personalización: fuente inventada se ignora y un tamaño no numérico vuelve a 14 px');
await tm.ponerFondo('data:image/jpeg;base64,AAAA'); T(vars['--fondo-img'] === 'url("data:image/jpeg;base64,AAAA")' && cls.has('con-fondo') && vars['--velo'] === '0.9' && vars['--ed-op'] === '0.5' && (await d2.kvGet('fondo_img')) === 'data:image/jpeg;base64,AAAA', 'fondo: se aplica con velo y editor translúcido, y se guarda en el dispositivo');
await tm.aplicar('claro'); T(vars['--fondo-img'] && cls.has('con-fondo') && vars['--fuente-codigo'], 'personalización: sobrevive al cambio de tema');
await tm.ponerFondo(null); T(!vars['--fondo-img'] && !vars['--velo'] && !cls.has('con-fondo') && (await d2.kvGet('fondo_img', 'nada')) === 'nada', 'fondo: quitar lo borra del todo');
await tm.reiniciarExtra(); T(!vars['--fuente-codigo'] && !vars['--fuente-ui'] && !vars['--tam-codigo'] && Object.keys(tm.extra()).length === 0 && store.gms_pers2 === undefined, 'personalización: restablecer'); await tm.aplicar('oscuro');
// ---- papelera
ap3.lenguajes = Len.default.init(app3); const AR = Arc.default.init(app3); const t1 = await AR.nuevo({ nombre: 'papelera.js', texto: 'contenido importante' }); await AR.borrar(t1.id);
T(!(await d2.get(t1.id)) && (await AR.papelera()).length === 1 && (await AR.papelera())[0].text === 'contenido importante', 'papelera: lo borrado se guarda con su texto');
const rs = await AR.restaurar(t1.id); T(rs.name === 'papelera.js' && rs.text === 'contenido importante' && (await AR.papelera()).length === 0, 'papelera: restaurar recupera nombre y texto');
const t2 = await AR.nuevo({ nombre: 'otro.js', texto: 'x' }); await AR.borrar(t2.id); await AR.quitar(t2.id); T((await AR.papelera()).length === 0, 'papelera: eliminar definitivamente');
await d2.kvSet('papelera', [{ id: 1, name: 'viejo', text: 'x', p: '', borrado: Date.now() - 31 * 864e5 }, { id: 2, name: 'nuevo', text: 'y', p: '', borrado: Date.now() }]); T((await AR.papelera()).length === 1 && (await AR.papelera())[0].name === 'nuevo', 'papelera: a los 30 días caduca');
for (let i = 0; i < 40; i++) { const x = await AR.nuevo({ nombre: `m${i}.txt`, texto: 'z' }); await AR.borrar(x.id); } T((await AR.papelera()).length === 30, 'papelera: máximo 30 archivos');
const gordo = await AR.nuevo({ nombre: 'gordo.txt', texto: 'x'.repeat(900000) }); const g2 = await AR.nuevo({ nombre: 'gordo2.txt', texto: 'x'.repeat(900000) }); await AR.borrar(gordo.id); await AR.borrar(g2.id); T((await AR.papelera()).reduce((a, x) => a + x.text.length, 0) <= 15e5 + 900000 && (await AR.papelera())[0].name === 'gordo2.txt', 'papelera: tope de tamaño, lo último borrado siempre se conserva');
await AR.vaciar(); T((await AR.papelera()).length === 0, 'papelera: vaciar');
const fa = await AR.nuevo({ nombre: 'explorer/src/app.js', texto: 'app' }), fb = await AR.nuevo({ nombre: 'explorer/src/lib.js', texto: 'lib' });
const mover = await AR.renombrarCarpeta('explorer/src', 'codigo');
T(mover.ok && (await d2.get(fa.id)).name === 'explorer/codigo/app.js' && (await d2.get(fb.id)).name === 'explorer/codigo/lib.js', 'explorador: renombrar carpeta propaga todas las rutas');
const vacia = await AR.crearCarpeta('explorer', 'docs'), vaciaTree = await AR.arbol();
T(vacia.ok && vaciaTree.folders.some(x => x.path === 'explorer' && x.folders.some(y => y.path === vacia.ruta)), 'explorador: crea y muestra carpetas vacías');
const vaciaRename = await AR.renombrarCarpeta(vacia.ruta, 'manual'), vaciaCopy = await AR.duplicarCarpeta(vaciaRename.ruta);
T(vaciaRename.ok && vaciaCopy.ok && (await AR.arbol()).folders[0].folders.some(x => x.path === vaciaCopy.ruta), 'explorador: renombra y duplica carpetas vacías');
const vaciaDel = await AR.borrarCarpeta(vaciaCopy.ruta), vaciaGroup = (await AR.papelera()).find(x => x.name === vaciaCopy.ruta);
T(vaciaDel.ok && vaciaGroup?.archivos.length === 0 && vaciaGroup.carpetas.includes(vaciaCopy.ruta) && Array.isArray(await AR.restaurar(vaciaGroup.id)), 'explorador: conserva y restaura carpetas vacías desde papelera');
const grandeA = await AR.nuevo({ nombre: 'explorer/grande/a.txt', texto: 'a'.repeat(800000) }), grandeB = await AR.nuevo({ nombre: 'explorer/grande/b.txt', texto: 'b'.repeat(800000) }), limiteDir = await AR.borrarCarpeta('explorer/grande');
T(!limiteDir.ok && (await d2.get(grandeA.id))?.text.length === 800000 && (await d2.get(grandeB.id))?.text.length === 800000, 'explorador: no elimina carpetas que exceden el límite de la papelera');
await AR.borrar(grandeA.id); await AR.borrar(grandeB.id);
const copia = await AR.duplicarCarpeta('explorer/codigo');
T(copia.ok && copia.creados.length === 2 && (await d2.get(copia.creados[0].id)).text.length > 0, 'explorador: duplicar carpeta conserva archivos');
const eliminado = await AR.borrarCarpeta(copia.ruta), grupo = (await AR.papelera()).find(x => Array.isArray(x.archivos));
T(eliminado.ok && eliminado.n === 2 && grupo?.name === copia.ruta && grupo.archivos[0].name.startsWith(copia.ruta + '/') && !(await d2.get(copia.creados[0].id)), 'explorador: borrar carpeta agrupa archivos y conserva rutas en papelera');
const restaurados = await AR.restaurar(grupo.id);
T(Array.isArray(restaurados) && restaurados.length === 2 && restaurados.every(x => x.name.startsWith(copia.ruta + '/')) && !(await AR.papelera()).some(x => x.id === grupo.id), 'explorador: restaurar carpeta recupera contenido y rutas');
await AR.vaciar();
// ---- versiones, móvil, ejecutar
const f = ops => ops && ops.filter(o => o[0] !== ' ').map(o => o[0] + o[1]).join('|'); T(f(Ver.diff('a\nb\nc', 'a\nB\nc')) === '-b|+B' && Ver.diff('x\n'.repeat(3000), 'y\n'.repeat(3000)) === null, 'versiones: diff'); T(Ver.recortar(Array.from({ length: 50 }, (_, i) => ({ ts: i, text: 'x', e: '' }))).length === 30, 'versiones: máximo 30');
const ver = Ver.default.init(app3); ap3.versiones = ver; const dd = await d2.save({ id: 20, name: 'v.js', text: 'uno' }); await ver.guardar(dd); const d3 = await d2.save({ ...dd, text: 'dos' }); await ver.guardar(d3, { etiqueta: 'x' });
T((await ver.lista(20)).length === 2 && (await ver.guardar(d3)) === null, 'versiones: guarda y no repite'); const viejo = (await ver.lista(20)).at(-1); await ver.restaurar(20, viejo.ts); T((await d2.get(20)).text === 'uno', 'versiones: restaurar');
const listaVersionesEl = { innerHTML: '' }; await ver._pantalla(listaVersionesEl, { params: [] });
T(listaVersionesEl.innerHTML.includes('Historial de versiones') && listaVersionesEl.innerHTML.includes('href="#/versiones/20"') && listaVersionesEl.innerHTML.includes('v.js'), 'versiones: sin archivo muestra una lista para elegir en vez de intentar leer un identificador vacío');
const tx = 'ab\ncd\nef'; T(Mov.posLinea(tx, 4, -1) === 1 && Mov.posLinea(tx, 4, 1) === 7 && Mov.insertarEn('hola mundo', 5, 5, '!').valor === 'hola !mundo' && Mov.simbolos('sql').includes("'"), 'móvil: cursor por líneas, insertar y símbolos');
const CSPM = '<meta http-equiv="Content-Security-Policy"'; T(Eje.documento({ name: 'a.html', text: '<!DOCTYPE html><p>x</p>' }).startsWith('<!DOCTYPE html>' + CSPM) && Eje.documento({ name: 'a.html', text: '<p>x</p>' }).startsWith(CSPM) && Eje.documento({ name: 'a.js', text: '1' }).startsWith('<!DOCTYPE html>') && Eje.documento({ name: 'a.rb', text: '1' }) === null && Eje.documento({ name: 'a.py', text: '1' }).includes('pyodide'), 'ejecutar: doctype del usuario primero y la política de seguridad justo detrás; sin doctype se queda en quirks; lenguajes no ejecutables');
console.log('base.mjs:', ok, 'comprobaciones OK');
