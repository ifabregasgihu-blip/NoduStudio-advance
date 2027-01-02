import { ASSETS_FILE, ENGINE_META, SCENE_FILE, crearDocumentoRuntime, escenaNueva, validarEscena } from '../../engine/runtime.js';
import { easeProgress, importarLdtk, importarTiled, polygonsOverlap, validarReglas } from '../../engine/compat.js';
import { ENGINE3D_ADDONS, ENGINE3D_ADDON_COUNT } from '../../engine/3d/addons.js';
import projectsModule from '../../engine/apis/projects.js';
import { leerZip } from '../../plataforma/zip.js';
import { readFile } from 'node:fs/promises';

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
test(easeProgress('ease-in-out', 0.25) === 0.125 && easeProgress('linear', 0.4) === 0.4,
  'Engine tween easing implements predictable normalized progress');
const triangle = { x: 0, y: 0, width: 10, height: 10, collisionPoints: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }] };
test(!polygonsOverlap(triangle, { x: 8, y: 8, width: 4, height: 4 }) &&
  polygonsOverlap(triangle, { x: 2, y: 2, width: 3, height: 3 }),
  'Engine SAT collision separates polygon bounds from actual convex shape overlap');
const tiledScene = importarTiled({
  type: 'map', orientation: 'orthogonal', name: 'Tiled demo', width: 4, height: 1, tilewidth: 32, tileheight: 32,
  tilesets: [{ firstgid: 1, name: 'terrain', image: 'tiles.png', imagewidth: 64, imageheight: 32, tilewidth: 32, tileheight: 32, tilecount: 2, columns: 2 }],
  layers: [
    { id: 1, name: 'Solids', type: 'tilelayer', width: 4, height: 1, data: [1, 0, 2, 0] },
    { id: 2, name: 'Objects', type: 'objectgroup', objects: [{ id: 7, name: 'Player', type: 'player', x: 4, y: 5, width: 24, height: 28 }] }
  ]
}, { 'tiles.png': { name: 'tiles.png' } }, escenaNueva('Base'));
test(tiledScene.tilemaps.length === 1 && tiledScene.tilemaps[0].solid && tiledScene.tilemaps[0].tileset.asset === 'tiles.png' &&
  tiledScene.entities[0].behaviors.includes('player'),
  'Engine imports Tiled JSON tile layers, tileset assets, and typed objects');
const ldtkScene = importarLdtk({
  jsonVersion: '1.5.3', defs: { tilesets: [] },
  levels: [{ identifier: 'Level_0', pxWid: 96, pxHei: 32, layerInstances: [
    { iid: 'int-grid', __identifier: 'Collision', __type: 'IntGrid', __cWid: 3, __cHei: 1, __gridSize: 32, intGridCsv: [1, 0, 2], autoLayerTiles: [{ px: [0, 0], t: 4 }, { px: [64, 0], t: 8 }], entityInstances: [] },
    { __identifier: 'Entities', __type: 'Entities', __cWid: 3, __cHei: 1, __gridSize: 32, entityInstances: [{ iid: 'danger', __identifier: 'Enemy', px: [64, 0], width: 24, height: 24 }] }
  ] }]
}, {}, escenaNueva('Base'));
test(ldtkScene.tilemaps.length === 1 && ldtkScene.tilemaps[0].tiles[2] === 9 &&
  ldtkScene.tilemaps[0].collisionTiles.join() === '1,0,1' &&
  ldtkScene.entities.some(entity => entity.behaviors.includes('hazard')),
  'Engine imports LDtk IntGrid collision masks, rendered atlas tiles, and entity instances');
rejected = false;
try { importarTiled({ type: 'map', orientation: 'orthogonal', infinite: true, layers: [] }); } catch { rejected = true; }
test(rejected, 'Engine rejects infinite Tiled maps outside the supported offline subset');
rejected = false;
try { validarReglas([{ trigger: 'collect', action: 'run-code', target: '*' }]); } catch { rejected = true; }
test(rejected, 'Engine event graph rejects arbitrary script actions');
rejected = false;
try { validarEscena({ ...starter, entities: starter.entities.map((entity, index) => index ? entity : { ...entity, collisionPoints: [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }] }) }); } catch { rejected = true; }
test(rejected, 'Engine rejects concave SAT colliders instead of silently using invalid geometry');
rejected = false;
try { validarEscena({ ...starter, entities: [starter.entities[0], { ...starter.entities[0] }] }); } catch { rejected = true; }
test(rejected, 'Engine rejects duplicate entity identifiers');
rejected = false;
try { validarEscena({ ...starter, entities: [{ ...starter.entities[0], x: Infinity }] }); } catch { rejected = true; }
test(rejected, 'Engine rejects non-finite entity coordinates');
rejected = false;
try { validarEscena({ ...starter, entities: Array(65).fill(starter.entities[0]).map((entity, index) => ({ ...entity, id: `e-${index}` })) }); } catch { rejected = true; }
test(rejected, 'Engine enforces the entity-count limit');

const runtime = crearDocumentoRuntime(starter, {});
let runtimeSyntax = true;
try { new Function(runtime.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1] || 'throw new Error("missing runtime")'); }
catch { runtimeSyntax = false; }
test(runtimeSyntax, 'Engine generated runtime JavaScript parses before it is exported');
test(runtime.includes('sandbox') === false && runtime.includes("default-src 'none'") &&
  runtime.includes("connect-src 'none'") && runtime.includes('requestAnimationFrame') &&
  runtime.includes('addEventListener'),
  'Engine runtime exports a playable document with network access disabled');
const xssScene = { ...starter, title: '</title><script>alert(1)</script>' };
const safeHtml = crearDocumentoRuntime(xssScene, {});
test(!safeHtml.includes('</title><script>alert(1)</script>'), 'Engine escapes scene titles in exported HTML');
const advancedHtml = crearDocumentoRuntime({ ...tiledScene, logic: [{ id: 'collect-score', trigger: 'collect', action: 'score', target: '*' }] }, {});
test(advancedHtml.includes('drawTilemaps') && advancedHtml.includes('createMediaElementSource') &&
  advancedHtml.includes('id="volume"') && advancedHtml.includes("runRules('collect'"),
  'Engine runtime exports tile rendering, safe event rules, and a master audio mixer');
test(ENGINE3D_ADDON_COUNT >= 40 && ENGINE3D_ADDONS.length === ENGINE3D_ADDON_COUNT &&
  new Set(ENGINE3D_ADDONS.map(addon => addon.id)).size === ENGINE3D_ADDON_COUNT &&
  ENGINE3D_ADDONS.some(addon => addon.id === 'physics-havok') && ENGINE3D_ADDONS.some(addon => addon.id === 'export-glb'),
  'Engine registers at least 40 unique 3D add-ons including Havok and GLB export');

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
const threeD = {
  version: 1, camera: 'orbit', addons: ['bloom', 'grid'],
  meshes: [{ name: 'Modelo de prueba', type: 'box', position: [0, 1, 0], rotation: [0, 0, 0], scaling: [1, 1, 1], color: '#50e3c2' }],
  models: []
};
await engine.save3d(projectId, threeD);
test((await engine.load3d(projectId)).meshes[0]?.name === 'Modelo de prueba', 'Engine saves and reloads 3D scene meshes and add-on settings');
const modelBase64 = Buffer.from([0, 1, 2, 3]).toString('base64');
await engine.save3dAsset(projectId, 'demo.glb', modelBase64);
await engine.save3d(projectId, { ...threeD, models: ['demo.glb'] });
test((await engine.load3d(projectId)).assets.some(asset => asset.name === 'demo.glb' && asset.base64 === modelBase64),
  'Engine stores 3D model files within their owning local project');
rejected = false;
try { await engine.save3dAsset(projectId, 'unsupported.3mf', modelBase64); } catch { rejected = true; }
test(rejected, 'Engine rejects formats whose Babylon loaders are not bundled');
rejected = false;
try { await engine.save3d(projectId, { ...threeD, meshes: [{ ...threeD.meshes[0], type: 'script' }] }); } catch { rejected = true; }
test(rejected, 'Engine rejects unsupported or unsafe persisted 3D geometry types');
rejected = false;
try { await engine.save3dAsset(projectId, '../outside.glb', modelBase64); } catch { rejected = true; }
test(rejected, 'Engine rejects path traversal in 3D model asset names');
const overview = await engine.overview(projectId);
test(overview.files >= 5 && overview.scene.valid && overview.scene.entities === 6 && overview.principalExists,
  'Engine project overview reports files, entry point, and scene health');
const originalFetch = globalThis.fetch;
globalThis.fetch = async url => {
  const name = new URL(url).pathname.split('/').at(-1);
  const bytes = await readFile(new URL(`../../vendor/engine3d/${name}`, import.meta.url));
  return new Response(bytes, { status: 200 });
};
const exported = await engine.exportProject(projectId), zip = await leerZip(exported.bytes, { maxArchivo: 20 * 1024 * 1024, maxTotal: 250 * 1024 * 1024 });
test(zip.entradas.some(entry => entry.ruta === SCENE_FILE) &&
  zip.entradas.some(entry => entry.ruta === 'scene3d.json') &&
  zip.entradas.some(entry => entry.ruta === '3d-assets/demo.glb') &&
  zip.entradas.some(entry => entry.ruta === ENGINE_META) &&
  zip.entradas.some(entry => entry.ruta === ASSETS_FILE),
  'Engine export includes its saved 2D/3D scenes, project metadata, and asset catalogs');
test(zip.entradas.some(entry => entry.ruta === 'game3d.html' && new TextDecoder().decode(entry.datos).includes('./engine3d/studio.js')),
  'Engine ZIP includes the standalone 3D game player');
test(zip.entradas.some(entry => entry.ruta === 'engine3d/studio.js' && entry.datos.length > 10_000_000),
  'Engine ZIP includes the locally bundled Babylon.js engine and addons');
test(zip.entradas.some(entry => entry.ruta === 'engine3d/HavokPhysics.wasm' && entry.datos.length > 1_000_000),
  'Engine ZIP includes the Havok WebAssembly binary');
test(zip.entradas.some(entry => entry.ruta === 'engine3d/THIRD-PARTY-NOTICES.txt'),
  'Engine ZIP includes bundled third-party license notices');
test(
  zip.entradas.some(entry => entry.ruta === 'index.html' && new TextDecoder().decode(entry.datos).includes('NoduStudio Engine') &&
    new TextDecoder().decode(entry.datos).includes('requestAnimationFrame')),
  'Engine exports a complete project ZIP with a standalone playable runtime');
globalThis.fetch = originalFetch;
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
