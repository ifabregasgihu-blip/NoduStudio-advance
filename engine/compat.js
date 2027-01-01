const MAX_MAP_LAYERS = 16;
const MAX_MAP_CELLS = 8192;
const BEHAVIORS = new Set(['player', 'solid', 'collectible', 'hazard', 'moving']);
const LOGIC_TRIGGERS = new Set(['collect', 'hazard', 'start']);
const LOGIC_ACTIONS = new Set(['score', 'sound', 'hide']);
const COLOR = /^#[0-9a-f]{6}$/i;

const fail = message => { throw new Error(message); };
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const number = (value, min, max, label) => {
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max) fail(`El valor ${label} del mapa está fuera de rango.`);
  return result;
};
const slug = (value, fallback) => {
  const result = String(value || fallback).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 42);
  return result || fallback;
};
const baseName = value => String(value || '').replace(/\\/g, '/').split('/').at(-1).toLowerCase();
const assetIdFor = (path, assets) => {
  const key = Object.keys(assets || {}).find(id => baseName(assets[id]?.name || id) === baseName(path));
  return key || '';
};
const isConvex = points => {
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], c = points[(i + 2) % points.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-8) continue;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return sign !== 0;
};

export function easeProgress(kind, value) {
  const t = Math.max(0, Math.min(1, Number(value) || 0));
  if (kind === 'ease-in') return t * t;
  if (kind === 'ease-out') return 1 - (1 - t) ** 2;
  if (kind === 'ease-in-out') return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
  return t;
}

export function polygonsOverlap(a, b) {
  const polygon = entity => Array.isArray(entity.collisionPoints) && entity.collisionPoints.length >= 3
    ? entity.collisionPoints.map(point => [entity.x + point.x, entity.y + point.y])
    : [[entity.x, entity.y], [entity.x + entity.width, entity.y], [entity.x + entity.width, entity.y + entity.height], [entity.x, entity.y + entity.height]];
  const left = polygon(a), right = polygon(b);
  for (const current of [left, right]) {
    for (let i = 0; i < current.length; i++) {
      const next = current[(i + 1) % current.length], axis = [-(next[1] - current[i][1]), next[0] - current[i][0]];
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const [x, y] of left) { const p = x * axis[0] + y * axis[1]; minA = Math.min(minA, p); maxA = Math.max(maxA, p); }
      for (const [x, y] of right) { const p = x * axis[0] + y * axis[1]; minB = Math.min(minB, p); maxB = Math.max(maxB, p); }
      if (maxA < minB || maxB < minA) return false;
    }
  }
  return true;
}

function objectEntity(object, index, xOffset = 0, yOffset = 0) {
  const props = Object.fromEntries((object.properties || []).filter(item => item && typeof item.name === 'string').map(item => [item.name, item.value]));
  const type = String(props.engineBehavior || object.class || object.type || object.__identifier || '').toLowerCase();
  const normalizedType = BEHAVIORS.has(type) ? type
    : /player/.test(type) ? 'player'
      : /solid|platform|wall|collision/.test(type) ? 'solid'
        : /collect|coin|item|chest/.test(type) ? 'collectible'
          : /hazard|enemy|danger/.test(type) ? 'hazard'
            : /moving/.test(type) ? 'moving' : '';
  const behavior = normalizedType ? [normalizedType] : [];
  const width = number(object.width || 32, 1, 2000, 'ancho de entidad');
  const height = number(object.height || 32, 1, 2000, 'alto de entidad');
  if (Array.isArray(object.polygon) && (object.polygon.length < 3 || object.polygon.length > 12)) fail('Los polígonos de Tiled requieren de 3 a 12 puntos.');
  const points = Array.isArray(object.polygon) ? object.polygon.map(point => ({
    x: number(point.x, -width, width * 2, 'polígono x'),
    y: number(point.y, -height, height * 2, 'polígono y')
  })) : [];
  if (points.length && !isConvex(points)) fail('Los colisionadores importados deben ser polígonos convexos.');
  return {
    id: slug(`map-${object.id || object.iid || index}`, `map-${index}`),
    name: String(object.name || object.__identifier || `Objeto ${index + 1}`).slice(0, 60),
    kind: 'rect', x: number(object.x ?? object.px?.[0] ?? 0, -2000, 4000, 'x') + xOffset,
    y: number(object.y ?? object.px?.[1] ?? 0, -2000, 4000, 'y') + yOffset,
    width, height, color: COLOR.test(props.engineColor) ? props.engineColor : '#50e3c2',
    text: '', asset: '', sound: '', speed: 120, easing: 'ease-in-out', behaviors: behavior,
    collisionPoints: points
  };
}

function sceneFromMap(baseScene, map, tilemaps, objects, title) {
  if (tilemaps.length > MAX_MAP_LAYERS || tilemaps.reduce((sum, layer) => sum + layer.tiles.length, 0) > MAX_MAP_CELLS) {
    fail('El mapa supera el límite de 16 capas o 8.192 celdas.');
  }
  if (objects.length > 63) fail('El mapa contiene demasiados objetos para la escena (máximo 63 además del jugador).');
  const entities = objects.length ? objects : [{
    id: 'player', name: 'Jugador', kind: 'rect', x: 32, y: 32, width: 32, height: 40,
    color: '#50e3c2', text: '', asset: '', sound: '', speed: 120, easing: 'ease-in-out',
    behaviors: ['player'], collisionPoints: []
  }];
  if (!entities.some(entity => entity.behaviors.includes('player'))) {
    entities.unshift({
      id: 'player', name: 'Jugador', kind: 'rect', x: 32, y: 32, width: 32, height: 40,
      color: '#50e3c2', text: '', asset: '', sound: '', speed: 120, easing: 'ease-in-out',
      behaviors: ['player'], collisionPoints: []
    });
  }
  const right = Math.max(Number(map.width) || 0, ...tilemaps.map(layer => layer.x + layer.width * layer.tileWidth), ...entities.map(entity => entity.x + entity.width));
  const bottom = Math.max(Number(map.height) || 0, ...tilemaps.map(layer => layer.y + layer.height * layer.tileHeight), ...entities.map(entity => entity.y + entity.height));
  const width = Math.max(320, right), height = Math.max(240, bottom);
  if (width > 8192 || height > 8192 || width * height > 8_388_608) fail('El nivel supera el límite de lienzo de 8 megapíxeles.');
  return {
    ...baseScene, title: String(title || map.name || 'Mapa importado').slice(0, 80),
    width, height, tilemaps, entities: entities.slice(0, 64), logic: []
  };
}

export function importarTiled(map, assets = {}, baseScene = {}) {
  if (!record(map) || map.type !== 'map' || map.orientation !== 'orthogonal' || map.infinite || !Array.isArray(map.layers)) {
    fail('Formato Tiled no compatible: se requiere un mapa JSON ortogonal y finito.');
  }
  const tileWidth = number(map.tilewidth, 1, 256, 'tilewidth'), tileHeight = number(map.tileheight, 1, 256, 'tileheight');
  const layers = map.layers.filter(layer => layer.type === 'tilelayer' && layer.visible !== false);
  const tilesets = map.tilesets || [];
  if (tilesets.some(set => set.source) || tilesets.length > 1) fail('Tiled: incrusta un único tileset en el JSON antes de importarlo.');
  const set = tilesets[0];
  const tilemaps = layers.map((layer, index) => {
    if (layer.encoding || layer.compression || !Array.isArray(layer.data)) fail('Tiled: cada capa debe usar datos JSON sin comprimir.');
    const width = number(layer.width || map.width, 1, 256, 'ancho de capa'), height = number(layer.height || map.height, 1, 256, 'alto de capa');
    if (layer.data.length !== width * height) fail('Tiled: los datos de una capa no coinciden con sus dimensiones.');
    const firstGid = Number(set?.firstgid || 1), maximumGid = firstGid + Number(set?.tilecount || 65535);
    const tiles = layer.data.map(gid => {
      const value = number(gid, 0, 0xffffffff, 'índice de tile');
      if (!value) return 0;
      if (value < firstGid || value >= maximumGid) fail('Tiled: hay tiles que no pertenecen al tileset incluido.');
      return value - firstGid + 1;
    });
    const image = set?.image || '';
    return {
      id: slug(layer.id || layer.name, `tiled-layer-${index}`), name: String(layer.name || `Capa ${index + 1}`).slice(0, 60),
      x: number(layer.offsetx || (layer.x || 0) * tileWidth, -2000, 4000, 'offset x'),
      y: number(layer.offsety || (layer.y || 0) * tileHeight, -2000, 4000, 'offset y'),
      width, height, tileWidth, tileHeight, tiles,
      solid: /solid|collision|colision/i.test(String(layer.name || '')),
      collisionTiles: /solid|collision|colision/i.test(String(layer.name || '')) ? tiles.map(value => value ? 1 : 0) : [],
      color: '#465a70',
      tileset: set ? {
        firstGid, columns: number(set.columns || 1, 1, 256, 'columnas de tileset'),
        tileCount: number(set.tilecount || 1, 1, 65535, 'tileset tilecount'),
        tileWidth: number(set.tilewidth || tileWidth, 1, 256, 'ancho de tile del tileset'),
        tileHeight: number(set.tileheight || tileHeight, 1, 256, 'alto de tile del tileset'),
        margin: number(set.margin || 0, 0, 128, 'margen de tileset'),
        spacing: number(set.spacing || 0, 0, 128, 'espaciado del tileset'),
        asset: assetIdFor(image, assets)
      } : null
    };
  });
  const objects = map.layers.filter(layer => layer.type === 'objectgroup' && layer.visible !== false)
    .flatMap(layer => (layer.objects || []).map((object, index) => objectEntity(object, index, layer.offsetx || 0, layer.offsety || 0)));
  return sceneFromMap(baseScene, map, tilemaps, objects, map.name);
}

export function importarLdtk(project, assets = {}, baseScene = {}) {
  if (!record(project) || !Array.isArray(project.levels) || !record(project.defs)) fail('El archivo no parece un proyecto LDtk JSON válido.');
  if (project.externalLevels) fail('LDtk: convierte los niveles externos a un único archivo JSON antes de importarlos.');
  const level = project.levels?.[0];
  if (!record(level)) fail('LDtk: el proyecto no contiene niveles para importar.');
  const defs = project.defs?.tilesets || [];
  const tilemaps = [];
  let cellsTotal = 0;
  for (const [index, layer] of (level.layerInstances || []).entries()) {
    if (!record(layer) || layer.visible === false) continue;
    const width = number(layer.__cWid, 1, 256, 'ancho de capa');
    const height = number(layer.__cHei, 1, 256, 'alto de capa');
    const tileSize = number(layer.__gridSize, 1, 256, 'tamaño de cuadrícula');
    let tiles = Array(width * height).fill(0), collisionTiles = [];
    if (layer.__type === 'IntGrid') {
      if (!Array.isArray(layer.intGridCsv) || layer.intGridCsv.length !== tiles.length) fail('LDtk: la capa IntGrid no contiene una cuadrícula válida.');
      collisionTiles = layer.intGridCsv.map(value => number(value, 0, 65535, 'IntGrid') ? 1 : 0);
      if (!layer.autoLayerTiles?.length) tiles = layer.intGridCsv.map(value => number(value, 0, 65535, 'IntGrid'));
    }
    for (const tile of [...(layer.gridTiles || []), ...(layer.autoLayerTiles || [])]) {
      const col = Math.floor(number(tile.px?.[0] ?? 0, 0, width * tileSize, 'tile x') / tileSize);
      const row = Math.floor(number(tile.px?.[1] ?? 0, 0, height * tileSize, 'tile y') / tileSize);
      if (col < width && row < height) tiles[row * width + col] = number(tile.t ?? 0, 0, 65535, 'tile ID') + 1;
    }
    cellsTotal += tiles.length;
    if (cellsTotal > MAX_MAP_CELLS) fail('LDtk: el nivel supera el límite de 8.192 celdas.');
    const definition = defs.find(item => item.uid === layer.__tilesetDefUid);
    const image = definition?.relPath || '';
    if (!tiles.some(Boolean) && !collisionTiles.some(Boolean)) continue;
    tilemaps.push({
      id: slug(layer.iid || layer.__identifier, `ldtk-layer-${index}`),
      name: String(layer.__identifier || `Capa ${index + 1}`).slice(0, 60),
      x: Number(layer.pxTotalOffsetX) || 0, y: Number(layer.pxTotalOffsetY) || 0,
      width, height, tileWidth: tileSize, tileHeight: tileSize, tiles,
      solid: layer.__type === 'IntGrid' || /solid|collision|colision/i.test(layer.__identifier || ''),
      collisionTiles,
      color: '#465a70',
      tileset: definition ? {
        firstGid: 0, columns: Math.max(1, Math.floor(definition.pxWid / definition.tileGridSize)),
        tileCount: Math.floor(definition.pxWid / definition.tileGridSize) * Math.floor(definition.pxHei / definition.tileGridSize),
        tileWidth: tileSize, tileHeight: tileSize, margin: 0, spacing: 0,
        asset: assetIdFor(image, assets)
      } : null
    });
  }
  const objects = (level.layerInstances || []).flatMap(layer =>
    (layer.entityInstances || []).map((instance, index) => objectEntity(instance, index, layer.pxTotalOffsetX || 0, layer.pxTotalOffsetY || 0))
  );
  return sceneFromMap(baseScene, { name: level.identifier, width: level.pxWid, height: level.pxHei }, tilemaps, objects, level.identifier);
}

export function validarReglas(input, entityIds = []) {
  if (!Array.isArray(input) || input.length > 16) fail('El grafo admite hasta 16 reglas.');
  const ids = new Set(entityIds), ruleIds = new Set();
  return input.map((rule, index) => {
    if (!record(rule) || !LOGIC_TRIGGERS.has(rule.trigger) || !LOGIC_ACTIONS.has(rule.action)) fail(`La regla ${index + 1} usa un nodo desconocido.`);
    const target = String(rule.target || '*').slice(0, 50);
    if (target !== '*' && !ids.has(target)) fail(`La regla ${index + 1} apunta a una entidad que no existe.`);
    if (rule.trigger === 'start' && target !== '*') fail(`La regla ${index + 1}: el evento de inicio requiere todas las entidades.`);
    if (rule.trigger === 'start' && rule.action !== 'score') fail(`La regla ${index + 1}: al iniciar solo se puede sumar un punto.`);
    const id = slug(rule.id, `rule-${index + 1}`);
    if (ruleIds.has(id)) fail(`La regla ${index + 1} tiene un identificador duplicado.`);
    ruleIds.add(id);
    return { id, trigger: rule.trigger, action: rule.action, target };
  });
}
