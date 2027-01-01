import { ASSETS_FILE, ENGINE_META, SCENE_FILE, crearDocumentoRuntime, escenaNueva, validarEscena } from '../../engine/runtime.js';
import projectsModule from '../../engine/apis/projects.js';
import { leerZip } from '../../plataforma/zip.js';

let checks = 0;
const test = (condition, message) => {
  if (!condition) { console.error(`FAIL: ${message}`); process.exitCode = 1; }
  else checks++;
};

const starter = escenaNueva('Prueba');
test(starter.entities.length === 5 && starter.entities.some(entity => entity.behaviors.includes('player')) &&
  starter.entities.some(entity => entity.behaviors.includes('solid')),
  'Engine scene starter includes player, platforms, collectible, and hazard');
test(validarEscena(starter).entities.length === 5, 'Engine scene schema accepts a valid starter scene');

let rejected = false;
try { validarEscena({ ...starter, entities: [starter.entities[0], { ...starter.entities[0] }] }); } catch { rejected = true; }
test(rejected, 'Engine rejects duplicate entity identifiers');
rejected = false;
try { validarEscena({ ...starter, entities: [{ ...starter.entities[0], x: Infinity }] }); } catch { rejected = true; }
test(rejected, 'Engine rejects non-finite entity coordinates');
rejected = false;
try { validarEscena({ ...starter, entities: Array(65).fill(starter.entities[0]).map((entity, index) => ({ ...entity, id: `e-${index}` })) }); } catch { rejected = true; }
test(rejected, 'Engine enforces the entity-count limit');

const runtime = crearDocumentoRuntime(starter, {});
test(runtime.includes('sandbox') === false && runtime.includes("default-src 'none'") &&
  runtime.includes("connect-src 'none'") && runtime.includes('requestAnimationFrame') &&
  runtime.includes('addEventListener'),
  'Engine runtime exports a playable document with network access disabled');
const xssScene = { ...starter, title: '</title><script>alert(1)</script>' };
const safeHtml = crearDocumentoRuntime(xssScene, {});
test(!safeHtml.includes('</title><script>alert(1)</script>'), 'Engine escapes scene titles in exported HTML');

const docs = [], folders = new Set();
let nextId = 1;
const data = {
  list: async () => docs.map(item => ({ ...item })),
  save: async item => {
    const found = item.id ? docs.findIndex(doc => doc.id === item.id) : -1;
    const saved = { ...item, id: found >= 0 ? docs[found].id : nextId++, deleted: false, ts: Date.now() };
    if (found >= 0) docs[found] = saved; else docs.push(saved);
    return { ...saved };
  },
  kvGet: async key => key === 'ai_catalog_sound_v1'
    ? [{ id: 'audio-one', title: 'Local tune', provider: 'ElevenLabs', type: 'audio', audioBlob: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' }) }]
    : []
};
const projectCreator = {
  proyectos: async () => [...folders].map(folder => {
    const projectDocs = docs.filter(item => !item.deleted && item.name.startsWith(`${folder}/`));
    const metadata = JSON.parse(projectDocs.find(item => item.name === `${folder}/.nodustudio.json`).text);
    return { ...metadata, carpeta: folder, archivos: projectDocs, principalId: projectDocs.find(item => item.name === `${folder}/${metadata.principal}`)?.id };
  }),
  crear: async ({ nombre }) => {
    const folder = `proyecto-${folders.size + 1}`;
    folders.add(folder);
    await data.save({ name: `${folder}/.nodustudio.json`, text: JSON.stringify({ nombre, tipo: 'web', modo: 'simple', principal: 'index.html' }) });
    const principal = await data.save({ name: `${folder}/index.html`, text: '<h1>Demo</h1>' });
    return { ok: true, carpeta: folder, principal };
  }
};
const files = {
  nuevo: async ({ nombre, texto }) => data.save({ id: nextId++, name: nombre, text: texto, p: '' }),
  duplicarCarpeta: async folder => {
    const destination = `${folder}-copia`;
    folders.add(destination);
    for (const doc of docs.filter(item => !item.deleted && item.name.startsWith(`${folder}/`))) {
      await data.save({ name: `${destination}${doc.name.slice(folder.length)}`, text: doc.text });
    }
    return { ok: true, ruta: destination };
  }
};
const app = { use: name => ({ datos: data, archivos: files, creador: projectCreator })[name], bus: { emit() {} } };
const engine = projectsModule.init(app);
const projectId = await engine.create('Proyecto de prueba');
test(projectId === 'proyecto-1' && (await engine.list()).some(item => item.engineReady && item.sceneStatus === 'ready'),
  'Engine creates and lists a project with its scene and metadata');
const loaded = await engine.load(projectId);
const scene = { ...loaded.scene, title: 'Escena guardada', entities: [...loaded.scene.entities, { id: 'bonus', name: 'Bonus', kind: 'circle', x: 250, y: 120, width: 28, height: 28, color: '#ffd166', behaviors: ['collectible'] }] };
await engine.save(projectId, scene);
test((await engine.load(projectId)).scene.entities.length === 6, 'Engine persists validated scene edits');
const tinyAsset = { name: 'sprite.png', data: `data:image/png;base64,${btoa('image')}` };
await engine.saveAsset(projectId, tinyAsset);
test((await engine.load(projectId)).assets.some(asset => asset.name === 'sprite.png' && asset.data === tinyAsset.data),
  'Engine persists and reloads imported project assets for scene rendering');
const audioCatalog = await engine.audioCatalog();
test(audioCatalog.length === 1 && audioCatalog[0].id === 'audio-one', 'Engine reads only locally cataloged Sound audio');
await engine.importCatalogAudio(projectId, 'audio-one');
test((await engine.load(projectId)).assets.some(asset => asset.type === 'audio/mpeg'), 'Engine imports generated audio from the local Sound catalog');
const overview = await engine.overview(projectId);
test(overview.files >= 5 && overview.scene.valid && overview.scene.entities === 6 && overview.principalExists,
  'Engine project overview reports files, entry point, and scene health');
const exported = await engine.exportProject(projectId), zip = await leerZip(exported.bytes);
test(zip.entradas.some(entry => entry.ruta === SCENE_FILE) &&
  zip.entradas.some(entry => entry.ruta === ENGINE_META) &&
  zip.entradas.some(entry => entry.ruta === ASSETS_FILE) &&
  zip.entradas.some(entry => entry.ruta === 'index.html' && new TextDecoder().decode(entry.datos).includes('NoduStudio Engine') &&
    new TextDecoder().decode(entry.datos).includes('requestAnimationFrame')),
  'Engine exports a complete project ZIP with a standalone playable runtime');
const duplicatedId = await engine.duplicate(projectId);
test(duplicatedId === `${projectId}-copia` && (await engine.list()).some(item => item.id === duplicatedId && item.engineReady),
  'Engine duplicates projects using project-scoped storage');
const regularProject = await projectCreator.crear({ nombre: 'Proyecto normal', modo: 'simple', tipo: 'web' });
await data.save({ id: nextId++, name: `${regularProject.carpeta}/scene.json`, text: 'documento ajeno a Engine' });
const regularZip = await engine.exportProject(regularProject.carpeta), regularFiles = await leerZip(regularZip.bytes);
test(regularFiles.entradas.some(entry => entry.ruta === 'index.html' && new TextDecoder().decode(entry.datos) === '<h1>Demo</h1>') &&
  regularFiles.entradas.some(entry => entry.ruta === 'scene.json'),
  'Engine export leaves non-Engine projects and similarly named files untouched');
console.log(`engine.mjs: ${checks} checks passed`);
