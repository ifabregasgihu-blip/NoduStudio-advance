/** Pruebas de los comentarios y reportes: validación, envío, límite diario, reglas y gestión desde el panel. Uso: node herramientas/pruebas/comentarios.mjs */
globalThis.__NO_AUTOSTART = 1; const root = new URL('../../', import.meta.url).pathname;
globalThis.location = { hash: '#/ide' }; globalThis.innerWidth = 390; globalThis.innerHeight = 800; globalThis.matchMedia = () => ({ matches: false });
const { createApp } = await import(root + 'main.js'), { crearFalso } = await import(root + 'herramientas/firestore-falso.js');
const datosMod = (await import(root + 'plataforma/datos.js')).default, Len = (await import(root + 'editor/lenguajes.js')).default, MF = (await import(root + 'comunidad/muro-foro.js')).default, MOD = (await import(root + 'negocio/admin-moderacion.js')).default, CO = await import(root + 'ayuda/comentarios.js');
let ok = 0; const T = (c, m) => { if (!c) { console.log('FALLA:', m); process.exitCode = 1; } else ok++; }; const bloquea = async (fn, cod = 'permission-denied') => { try { await fn(); return false; } catch (e) { return e.code === cod; } };
T(CO.validar({ texto: '' }).error === 'Escribe un mensaje' && CO.validar({ texto: '   ' }).error && CO.validar({ texto: 'x'.repeat(1501) }).error === 'El mensaje es demasiado largo' && CO.validar({ texto: 'hola', tipo: 'bug' }).tipo === 'bug' && CO.validar({ texto: 'hola', tipo: 'hackeo' }).tipo === 'otro', 'validar: vacío, largo y tipo desconocido -> otro');
const tc = CO.tecnico({ version: '1.0', ua: 'u'.repeat(400), ancho: 390, alto: 800, idioma: 'es', ruta: '#/ide', modo: 'nube', standalone: 1, online: false }); T(tc.ua.length === 250 && tc.vp === '390x800' && tc.standalone === true && tc.online === false && Object.keys(tc).length === 8, 'tecnico: recorta a lo que aceptan las reglas');
const falso = crearFalso(), app = createApp(); app.render = () => {}; app.toast = () => {}; const dat = datosMod.init(app); dat._test.setFirebase(falso.F);
let actual = null; const projectTools = { list: async () => [], exportProject: async () => ({ name: 'proyecto.zip', bytes: new Uint8Array() }), duplicate: async id => `${id}-copia` };
const apis = { datos: dat, lenguajes: Len.init(app), cuenta: { usuario: () => actual, modo: () => (actual ? 'nube' : null), alEliminar() {} },
  engine: { api: name => { if (name !== 'projects') throw new Error(`API Engine desconocida: ${name}`); return projectTools; } } };
app.use = n => apis[n]; app.has = n => n in apis;
apis.muroforo = MF.init(app); const co = CO.default.init(app); apis.comentarios = co; const mod = MOD.init(app); apis.moderacion = mod;
const ent = (uid, { verified = true, admin = false } = {}) => { falso.entrarComo({ uid, email: uid + '@x.com', nombre: uid[0].toUpperCase() + uid.slice(1), verified, admin }); actual = { uid, email: uid + '@x.com', nombre: uid[0].toUpperCase() + uid.slice(1), verificado: verified, admin }; };
const F = falso.F.f, db = falso.F.db, docs = () => [...falso.store].filter(([k]) => /^feedback\/[^/]+$/.test(k));
T(await bloquea(() => co.enviar({ texto: 'hola' }), 'login'), 'sin sesión no se envía'); ent('zoe', { verified: false }); T(await bloquea(() => co.enviar({ texto: 'hola' }), 'verificar'), 'con el correo sin verificar no se envía');
ent('ana'); T((await co.enviar({ texto: '' })).error === 'Escribe un mensaje' && docs().length === 0, 'mensaje vacío: no escribe nada');
T((await co.enviar({ tipo: 'bug', texto: 'No carga la biblioteca' })).ok && docs().length === 1, 'enviar un problema'); const d1 = docs()[0][1]; T(d1.uid === 'ana' && d1.tipo === 'bug' && d1.estado === 'nuevo' && d1.name === 'Ana' && d1.tec.vp === '390x800' && d1.tec.ruta === '#/ide' && !('correo' in d1), 'queda con su cuenta, estado nuevo, datos técnicos y sin correo');
await co.enviar({ tipo: 'idea', texto: 'Modo claro automático' }, { tec: false, correo: true }); const d2 = docs().map(x => x[1]).find(x => x.tipo === 'idea'); T(d2.correo === 'ana@x.com' && !('tec' in d2), 'sin datos técnicos y con correo solo si se marca');
for (let i = 0; i < 3; i++) await co.enviar({ texto: 'otro ' + i }); T((await co.enviar({ texto: 'el sexto' })).error === 'Has enviado muchos comentarios hoy. Inténtalo mañana' && docs().length === 5, 'límite de 5 al día');
await dat.kvSet('feedback_dia', { dia: '2000-01-01', n: 0 }); T((await co.enviar({ texto: 'intento extra' })).error === 'Has enviado muchos comentarios hoy. Inténtalo mañana' && docs().length === 5, 'alterar el contador local no elude el límite remoto');
falso.escribirComoServidor('feedback_limits/ana', { window: Date.now() - 86400000, count: 5, lastId: 'previo' });
T((await co.enviar({ texto: 'otro día' })).ok, 'el contador remoto se reinicia al cambiar el día');
// reglas
const base = { uid: 'ana', tipo: 'bug', texto: 'x', ts: 1, estado: 'nuevo' }, fb = x => F.addDoc(F.collection(db, 'feedback'), { ...base, ...x });
const escrituraAtomica = async (uid, extra = {}, count = 1) => {
  ent(uid); const r = F.doc(F.collection(db, 'feedback')), c = F.doc(db, 'feedback_limits', uid), b = F.writeBatch();
  b.set(r, { ...base, uid, ...extra }); b.set(c, { window: F.serverTimestamp(), count, lastId: r.id }); await b.commit(); return r.id;
};
T(await bloquea(() => fb({})), 'reglas: bloquea una escritura directa sin el contador atómico');
T(await escrituraAtomica('regla-valida', { tec: { v: '1', vp: '1x1', online: true } }), 'reglas: acepta feedback válido solo con contador atómico');
T(await bloquea(() => escrituraAtomica('regla-uid', { uid: 'otro' })) && await bloquea(() => escrituraAtomica('regla-estado', { estado: 'resuelto' })) && await bloquea(() => escrituraAtomica('regla-tipo', { tipo: 'spam' })) && await bloquea(() => escrituraAtomica('regla-vacio', { texto: '' })) && await bloquea(() => escrituraAtomica('regla-largo', { texto: 'x'.repeat(1501) })) && await bloquea(() => escrituraAtomica('regla-extra', { extra: 1 })) && await bloquea(() => escrituraAtomica('regla-count', {}, 6)), 'reglas: limita campos, estado, tipo, tamaño, cuenta y máximo diario en escritura atómica');
T(await bloquea(() => escrituraAtomica('regla-ua-largo', { tec: { ua: 'u'.repeat(300) } })) && await bloquea(() => escrituraAtomica('regla-campo-extra', { tec: { v: '1', hack: 'x' } })) && await bloquea(() => escrituraAtomica('regla-online', { tec: { online: 'si' } })), 'reglas: valida los campos técnicos incluso dentro de escrituras atómicas');
ent('zoe', { verified: false }); T(await bloquea(() => fb({ uid: 'zoe' })), 'reglas: correo sin verificar no escribe'); ent('adm', { admin: true }); await mod.suspender('ana', 'x'); ent('ana'); T(await bloquea(() => fb()), 'reglas: una cuenta suspendida no envía comentarios'); ent('adm', { admin: true }); await mod.levantar('ana');
ent('ana'); T(await bloquea(() => F.getDocs(F.collection(db, 'feedback'))) && await bloquea(() => F.updateDoc(F.doc(db, 'feedback', docs()[0][0].split('/')[1]), { estado: 'visto' })) && await bloquea(() => F.deleteDoc(F.doc(db, 'feedback', docs()[0][0].split('/')[1]))), 'reglas: ni la propia autora puede leer, cambiar ni borrar');
ent('adm', { admin: true }); const lista = await mod.comentarios(); T(lista.length >= 5 && lista.every((x, i, l) => !i || Number(l[i - 1].ts) >= Number(x.ts)), 'el administrador los lee, de más nuevo a más antiguo');
const id = lista[0].id; await mod.estadoComentario(id, 'visto'); T(falso.store.get('feedback/' + id).estado === 'visto', 'marcar como visto'); await mod.estadoComentario(id, 'resuelto'); T(falso.store.get('feedback/' + id).estado === 'resuelto', 'marcar como resuelto');
T(await bloquea(() => F.updateDoc(F.doc(db, 'feedback', id), { texto: 'editado' })) && await bloquea(() => F.updateDoc(F.doc(db, 'feedback', id), { estado: 'inventado' })), 'reglas: el administrador solo cambia el estado, y a un valor válido');
const antes = (await mod.comentarios()).length; await mod.borrarComentario(id); T((await mod.comentarios()).length === antes - 1 && !falso.store.has('feedback/' + id), 'borrar un comentario');
console.log('comentarios.mjs:', ok, 'comprobaciones OK');
