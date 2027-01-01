import { crearZip } from '../../plataforma/zip.js';
import {
  ASSETS_FILE, ENGINE_META, MAX_ASSET_BYTES, MAX_ASSETS_BYTES, MAX_SCENE_BYTES,
  SCENE_FILE, crearDocumentoRuntime, escenaNueva, validarEscena
} from '../runtime.js';

const MAX_EXPORT_BYTES = 32 * 1024 * 1024;
const DATA_URI = /^data:(image\/(?:png|jpeg|webp|gif|svg\+xml)|audio\/(?:mpeg|wav|ogg|webm));base64,([A-Za-z0-9+/]+=*)$/i;
const safeSegment = value => String(value || '').trim().replace(/\\/g, '/').split('/').filter(part => part && part !== '.' && part !== '..' && !part.startsWith('.')).join('/');

function base64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}

function bytesFromDataUri(data) {
  const match = DATA_URI.exec(String(data || ''));
  if (!match) throw new Error('El recurso no tiene un formato de imagen o audio compatible.');
  const size = Math.floor(match[2].length * 3 / 4);
  if (!size || size > MAX_ASSET_BYTES) throw new Error('Cada recurso debe ocupar menos de 1,5 MB.');
  return size;
}

export default {
  init(app) {
    const data = app.use('datos'), files = app.use('archivos'), creator = app.use('creador');
    const ownProjects = async () => (await creator.proyectos()).filter(project => project.tipo === 'web');

    async function projectFiles(id) {
      const project = (await ownProjects()).find(item => item.carpeta === id);
      if (!project) throw new Error('El proyecto seleccionado ya no existe en este dispositivo.');
      return { project, files: (await data.list()).filter(file => !file.deleted && file.name.startsWith(`${project.carpeta}/`)) };
    }

    async function readEngineFiles(id) {
      const { project, files: documents } = await projectFiles(id);
      const get = name => documents.find(file => file.name === `${id}/${name}`);
      let scene = escenaNueva(project.nombre), assets = {};
      const marker = get(ENGINE_META), sceneDoc = get(SCENE_FILE), assetsDoc = get(ASSETS_FILE);
      if (marker) {
        try {
          const metadata = JSON.parse(marker.text);
          if (metadata?.format !== 'nodustudio.engine-project' || metadata.version !== 1) throw new Error();
        } catch { throw new Error('Los metadatos de NoduStudio Engine del proyecto están dañados.'); }
      }
      if (sceneDoc) {
        try { scene = validarEscena(JSON.parse(sceneDoc.text)); }
        catch (error) { throw new Error(`La escena del proyecto no se puede abrir: ${error.message}`); }
      }
      if (assetsDoc) {
        try {
          const parsed = JSON.parse(assetsDoc.text);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
          assets = parsed;
          let total = 0;
          for (const asset of Object.values(assets)) {
            total += bytesFromDataUri(asset?.data);
            if (typeof asset?.name !== 'string') throw new Error();
          }
          if (total > MAX_ASSETS_BYTES) throw new Error();
        } catch { throw new Error('El catálogo de recursos del proyecto no es válido.'); }
      }
      for (const file of documents) {
        if (!/^assets\/[^/]+\.svg$/i.test(file.name.slice(id.length + 1))) continue;
        const name = file.name.slice(id.length + 1);
        if (file.text.length > 300_000 || /<(?:script|foreignObject|iframe)\b|\bon[a-z]+\s*=|javascript:/i.test(file.text)) continue;
        assets[name] = { name, type: 'image/svg+xml', data: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(file.text)))}` };
      }
      const totalAssetBytes = Object.values(assets).reduce((sum, asset) => sum + bytesFromDataUri(asset.data), 0);
      if (totalAssetBytes > MAX_ASSETS_BYTES) throw new Error('Los recursos vinculados al proyecto superan el límite de 8 MB.');
      return { project, documents, scene, assets, engineReady: !!marker, sceneFile: sceneDoc || null };
    }

    async function saveDocument(path, text) {
      const existing = (await data.list()).find(file => !file.deleted && file.name === path);
      const saved = existing ? await data.save({ ...existing, text }) : await files.nuevo({ nombre: path, texto: text });
      if (!saved) throw new Error(`No se pudo guardar el archivo del proyecto «${path}».`);
      app.bus.emit('archivos:cambio', { id: saved.id, engine: true });
      return saved;
    }

    async function initialize(id) {
      const current = await readEngineFiles(id);
      if (!current.engineReady) await saveDocument(`${id}/${ENGINE_META}`, JSON.stringify({ format: 'nodustudio.engine-project', version: 1, createdAt: new Date().toISOString() }, null, 2));
      if (!current.sceneFile) await saveDocument(`${id}/${SCENE_FILE}`, JSON.stringify(escenaNueva(current.project.nombre), null, 2));
      if (!current.documents.some(file => file.name === `${id}/${ASSETS_FILE}`)) await saveDocument(`${id}/${ASSETS_FILE}`, '{}');
      return readEngineFiles(id);
    }

    async function list() {
      const projects = await ownProjects();
      return Promise.all(projects.map(async project => {
        const documents = project.archivos || [];
        const marker = documents.find(file => file.name === `${project.carpeta}/${ENGINE_META}`);
        const scene = documents.find(file => file.name === `${project.carpeta}/${SCENE_FILE}`);
        let sceneStatus = 'not-initialized';
        if (marker && scene) {
          try { validarEscena(JSON.parse(scene.text)); sceneStatus = 'ready'; }
          catch { sceneStatus = 'invalid'; }
        }
        return {
          id: project.carpeta, name: project.nombre, type: project.tipo, principal: project.principal,
          principalId: project.principalId, files: documents.length,
          bytes: documents.reduce((sum, file) => sum + new TextEncoder().encode(file.text || '').length, 0),
          engineReady: !!marker, sceneStatus
        };
      }));
    }

    async function create(name) {
      const title = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (title.length < 2) throw new Error('Escribe un nombre de proyecto de al menos 2 caracteres.');
      const result = await creator.crear({ nombre: title, descripcion: 'Proyecto interactivo creado con NoduStudio Engine.', modo: 'simple', tipo: 'web' });
      if (!result?.ok || !result.carpeta) throw new Error(result?.error || 'No se pudo crear el proyecto.');
      await saveDocument(`${result.carpeta}/${ENGINE_META}`, JSON.stringify({ format: 'nodustudio.engine-project', version: 1, createdAt: new Date().toISOString() }, null, 2));
      await saveDocument(`${result.carpeta}/${SCENE_FILE}`, JSON.stringify(escenaNueva(title), null, 2));
      await saveDocument(`${result.carpeta}/${ASSETS_FILE}`, '{}');
      return result.carpeta;
    }

    async function load(id) {
      const project = await initialize(String(id || ''));
      return {
        id: project.project.carpeta, name: project.project.nombre, scene: project.scene,
        assets: Object.entries(project.assets).map(([key, value]) => ({ id: key, name: value.name, type: value.type, size: bytesFromDataUri(value.data), data: value.data })),
        sceneStatus: 'ready'
      };
    }

    async function save(id, sceneInput) {
      const scene = validarEscena(sceneInput);
      const serialized = JSON.stringify(scene, null, 2);
      if (new TextEncoder().encode(serialized).length > MAX_SCENE_BYTES) throw new Error('La escena supera el tamaño máximo de 100 KB.');
      await initialize(String(id || ''));
      await saveDocument(`${id}/${SCENE_FILE}`, serialized);
      return scene;
    }

    async function overview(id) {
      const { project, files: documents } = await projectFiles(String(id || ''));
      const counts = {};
      let bytes = 0;
      for (const file of documents) {
        const extension = file.name.includes('.') ? file.name.split('.').at(-1).toLowerCase() : '(sin extensión)';
        counts[extension] = (counts[extension] || 0) + 1;
        bytes += new TextEncoder().encode(file.text || '').length;
      }
      const principal = documents.find(file => file.name === `${id}/${project.principal || 'index.html'}`);
      const engine = documents.some(file => file.name === `${id}/${ENGINE_META}`);
      let validation = { valid: true, entities: 0 };
      const sceneFile = documents.find(file => file.name === `${id}/${SCENE_FILE}`);
      if (sceneFile) {
        try { validation.entities = validarEscena(JSON.parse(sceneFile.text)).entities.length; }
        catch (error) { validation = { valid: false, message: error.message, entities: 0 }; }
      }
      return {
        id: project.carpeta, name: project.nombre, principal: project.principal || 'index.html',
        files: documents.length, bytes, counts, principalExists: !!principal, engine, scene: validation
      };
    }

    async function duplicate(id) {
      const { project } = await projectFiles(String(id || ''));
      const result = await files.duplicarCarpeta(project.carpeta);
      if (!result?.ok) throw new Error('No se pudo duplicar el proyecto.');
      return result.ruta;
    }

    async function exportProject(id) {
      const { project, files: documents } = await projectFiles(String(id || ''));
      const entries = documents.map(file => ({ ruta: file.name.slice(project.carpeta.length + 1), datos: file.text || '', fecha: file.ts }));
      if (documents.some(file => file.name === `${project.carpeta}/${ENGINE_META}`)) {
        const engineProject = await readEngineFiles(String(id || ''));
        const main = entries.find(item => item.ruta === 'index.html');
        const runtimeHtml = crearDocumentoRuntime(engineProject.scene, engineProject.assets);
        if (main) main.datos = runtimeHtml;
        else entries.push({ ruta: 'index.html', datos: runtimeHtml });
      }
      const bytes = crearZip(entries, { maxTotal: MAX_EXPORT_BYTES });
      return { name: `${project.carpeta}-nodustudio.zip`, bytes };
    }

    async function saveAsset(id, asset) {
      const safeId = String(id || '');
      const current = await initialize(safeId);
      const name = safeSegment(asset?.name);
      if (!name || name.length > 100 || name.includes('/')) throw new Error('El nombre del recurso no es válido.');
      const size = bytesFromDataUri(asset.data);
      const assets = { ...current.assets };
      assets[name] = { name, type: DATA_URI.exec(asset.data)[1].toLowerCase(), data: asset.data };
      const total = Object.values(assets).reduce((sum, entry) => sum + bytesFromDataUri(entry.data), 0);
      if (total > MAX_ASSETS_BYTES) throw new Error('Los recursos del proyecto superarían el límite total de 8 MB.');
      await saveDocument(`${safeId}/${ASSETS_FILE}`, JSON.stringify(assets));
      return { id: name, name, type: assets[name].type, size };
    }

    async function audioCatalog() {
      const records = await data.kvGet('ai_catalog_sound_v1', []);
      return (Array.isArray(records) ? records : []).filter(item => item?.type === 'audio' && item.audioBlob instanceof Blob && item.audioBlob.size > 0)
        .slice(-50).reverse().map(item => ({ id: String(item.id), title: String(item.title || 'Audio de Sound').slice(0, 100), provider: String(item.provider || ''), size: item.audioBlob.size }));
    }

    async function importCatalogAudio(id, catalogId) {
      const records = await data.kvGet('ai_catalog_sound_v1', []);
      const item = Array.isArray(records) ? records.find(record => record?.id === catalogId && record?.type === 'audio' && record.audioBlob instanceof Blob) : null;
      if (!item) throw new Error('No se encontró el audio en el catálogo local de Sound.');
      if (item.audioBlob.size > MAX_ASSET_BYTES) throw new Error('El audio supera el límite de 1,5 MB por recurso. Puedes importarlo directamente desde Sound.');
      const encoded = `data:${item.audioBlob.type};base64,${base64(new Uint8Array(await item.audioBlob.arrayBuffer()))}`;
      const extension = item.audioBlob.type.includes('mpeg') ? 'mp3' : item.audioBlob.type.includes('wav') ? 'wav' : item.audioBlob.type.includes('ogg') ? 'ogg' : 'webm';
      return saveAsset(id, { name: `sound-${String(catalogId).slice(0, 32)}.${extension}`, data: encoded });
    }

    async function runtime(id) {
      const project = await initialize(String(id || ''));
      return crearDocumentoRuntime(project.scene, project.assets);
    }

    return { list, create, load, save, overview, duplicate, exportProject, saveAsset, audioCatalog, importCatalogAudio, runtime };
  }
};
