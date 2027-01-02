import { validarReglas } from './compat.js';

export const ENGINE_VERSION = '0.3.0 Alpha';
export const ENGINE_CHANGES = {
  added: [
    'Editor local de escenas 2D con entidades editables, física básica y comportamiento de juego.',
    'Vista previa aislada y exportación web autónoma de escenas.',
    'Gestión de proyectos y recursos gráficos y de audio locales.',
    'Importación de mapas Tiled y niveles LDtk, movimiento con easing, colisiones poligonales SAT, mezclador de audio y reglas visuales de eventos.',
    'Estudio 3D Babylon.js offline con 57 addons locales, físicas Havok/Rapier/Cannon, importación glTF/OBJ/STL y exportación GLB.'
  ],
  fixed: [],
  issues: ['El runtime 2D conserva colisión de tiles descendente; la física 3D ofrece Havok, Rapier y Cannon con perfiles básicos que pueden ajustarse por proyecto.'],
  progress: []
};

export const ENGINE_META = '.nodustudio-engine.json';
export const SCENE_FILE = 'scene.json';
export const ASSETS_FILE = 'assets.json';
export const MAX_ENTITIES = 64;
export const MAX_MAP_LAYERS = 16;
export const MAX_MAP_CELLS = 8192;
export const MAX_SCENE_BYTES = 500_000;
export const MAX_ASSET_BYTES = 1_500_000;
export const MAX_ASSETS_BYTES = 8_000_000;

const BEHAVIORS = new Set(['player', 'solid', 'collectible', 'hazard', 'moving']);
const KINDS = new Set(['rect', 'circle', 'text', 'image']);
const COLOR = /^#[0-9a-f]{6}$/i;
const EASINGS = new Set(['linear', 'ease-in', 'ease-out', 'ease-in-out']);

function convex(points) {
  if (points.length < 3) return false;
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], c = points[(i + 2) % points.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-8) continue;
    const current = Math.sign(cross);
    if (sign && current !== sign) return false;
    sign = current;
  }
  return sign !== 0;
}

export function escenaNueva(title = 'Mi primera escena') {
  return {
    format: 'nodustudio.engine-scene',
    version: 1,
    title: String(title).slice(0, 80),
    width: 960,
    height: 540,
    background: '#101827',
    gravity: 900,
    entities: [
      { id: 'player', name: 'Jugador', kind: 'rect', x: 72, y: 398, width: 34, height: 42, color: '#50e3c2', behaviors: ['player'] },
      { id: 'ground', name: 'Suelo', kind: 'rect', x: 0, y: 490, width: 960, height: 50, color: '#29374f', behaviors: ['solid'] },
      { id: 'platform', name: 'Plataforma', kind: 'rect', x: 250, y: 390, width: 190, height: 24, color: '#536987', behaviors: ['solid'] },
      { id: 'coin', name: 'Coleccionable', kind: 'circle', x: 510, y: 420, width: 26, height: 26, color: '#ffd166', behaviors: ['collectible'] },
      { id: 'goal', name: 'Meta', kind: 'rect', x: 860, y: 430, width: 34, height: 60, color: '#ff6b6b', behaviors: ['hazard'] }
    ]
  };
}

export function validarEscena(input) {
  if (!input || typeof input !== 'object' || input.format !== 'nodustudio.engine-scene' || input.version !== 1 ||
      !Array.isArray(input.entities) || input.entities.length < 1 || input.entities.length > MAX_ENTITIES) {
    throw new Error('La escena no es válida o supera el límite de entidades.');
  }
  const number = (value, min, max, label) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`El valor ${label} está fuera de rango.`);
    return n;
  };
  const ids = new Set();
  const entities = input.entities.map((entity, index) => {
    const id = String(entity?.id || `entity-${index + 1}`).slice(0, 50);
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || ids.has(id)) throw new Error('La escena contiene identificadores de entidad inválidos o duplicados.');
    ids.add(id);
    const kind = KINDS.has(entity.kind) ? entity.kind : 'rect';
    const color = COLOR.test(entity.color) ? entity.color : '#50e3c2';
    const behaviors = Array.isArray(entity.behaviors) ? [...new Set(entity.behaviors.filter(item => BEHAVIORS.has(item)))] : [];
    const asset = String(entity.asset || '').slice(0, 150);
    const sound = String(entity.sound || '').slice(0, 150);
    const collisionPoints = Array.isArray(entity.collisionPoints) ? entity.collisionPoints.map(point => ({
      x: number(point.x, -2000, 4000, 'polígono x'),
      y: number(point.y, -2000, 4000, 'polígono y')
    })) : [];
    if (collisionPoints.length === 1 || collisionPoints.length === 2 || collisionPoints.length > 12 ||
        collisionPoints.length >= 3 && !convex(collisionPoints)) {
      throw new Error('El colisionador requiere un polígono convexo de 3 a 12 puntos.');
    }
    return {
      id, name: String(entity.name || `Entidad ${index + 1}`).trim().slice(0, 60) || `Entidad ${index + 1}`,
      kind, x: number(entity.x ?? 0, -2000, 4000, 'x'), y: number(entity.y ?? 0, -2000, 4000, 'y'),
      width: number(entity.width ?? 40, 1, 2000, 'ancho'), height: number(entity.height ?? 40, 1, 2000, 'alto'),
      color, text: String(entity.text || '').slice(0, 300), asset, sound, behaviors,
      speed: number(entity.speed ?? 120, 0, 1000, 'velocidad'),
      easing: EASINGS.has(entity.easing) ? entity.easing : 'ease-in-out',
      collisionPoints
    };
  });
  const tilemaps = Array.isArray(input.tilemaps) ? input.tilemaps : [];
  if (tilemaps.length > MAX_MAP_LAYERS) throw new Error('La escena admite hasta 16 capas de mapa.');
  let totalCells = 0;
  const tilemapIds = new Set();
  const validatedTilemaps = tilemaps.map((layer, index) => {
    const id = String(layer?.id || `layer-${index + 1}`).slice(0, 50);
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || tilemapIds.has(id)) throw new Error('La escena contiene capas de mapa duplicadas o inválidas.');
    tilemapIds.add(id);
    const layerWidth = number(layer.width ?? 1, 1, 256, 'ancho de capa');
    const layerHeight = number(layer.height ?? 1, 1, 256, 'alto de capa');
    const tileWidth = number(layer.tileWidth ?? 32, 1, 256, 'ancho del tile');
    const tileHeight = number(layer.tileHeight ?? 32, 1, 256, 'alto del tile');
    if (!Array.isArray(layer.tiles) || layer.tiles.length !== layerWidth * layerHeight) throw new Error('Los datos de tiles no coinciden con las dimensiones de su capa.');
    const collisionTiles = Array.isArray(layer.collisionTiles) ? layer.collisionTiles : [];
    if (collisionTiles.length && collisionTiles.length !== layer.tiles.length) throw new Error('La máscara de colisión no coincide con las dimensiones de su capa.');
    totalCells += layer.tiles.length;
    if (totalCells > MAX_MAP_CELLS) throw new Error('La escena supera el límite de 8.192 celdas de mapa.');
    const tileset = layer.tileset && typeof layer.tileset === 'object' ? {
      firstGid: number(layer.tileset.firstGid ?? 0, 0, 0xffffffff, 'firstgid'),
      columns: number(layer.tileset.columns ?? 1, 1, 256, 'columnas de tileset'),
      tileCount: number(layer.tileset.tileCount ?? 1, 1, 65535, 'cantidad de tiles'),
      tileWidth: number(layer.tileset.tileWidth ?? tileWidth, 1, 256, 'ancho de tile'),
      tileHeight: number(layer.tileset.tileHeight ?? tileHeight, 1, 256, 'alto de tile'),
      margin: number(layer.tileset.margin ?? 0, 0, 128, 'margen de tileset'),
      spacing: number(layer.tileset.spacing ?? 0, 0, 128, 'espaciado de tileset'),
      asset: String(layer.tileset.asset || '').slice(0, 150)
    } : null;
    return {
      id, name: String(layer.name || `Capa ${index + 1}`).slice(0, 60),
      x: number(layer.x ?? 0, -2000, 4000, 'posición x'), y: number(layer.y ?? 0, -2000, 4000, 'posición y'),
      width: layerWidth, height: layerHeight, tileWidth, tileHeight,
      tiles: layer.tiles.map(value => number(value, 0, 65535, 'índice de tile')),
      collisionTiles: collisionTiles.map(value => number(value, 0, 1, 'colisión')),
      solid: layer.solid === true, color: COLOR.test(layer.color) ? layer.color : '#465a70', tileset
    };
  });
  const width = number(input.width ?? 960, 320, 8192, 'ancho del lienzo');
  const height = number(input.height ?? 540, 240, 8192, 'alto del lienzo');
  if (width * height > 8_388_608) throw new Error('El lienzo supera el límite de 8 megapíxeles.');
  const logic = validarReglas(Array.isArray(input.logic) ? input.logic : [], entities.map(item => item.id));
  return {
    format: 'nodustudio.engine-scene', version: 1,
    title: String(input.title || 'Escena').trim().slice(0, 80) || 'Escena',
    width, height,
    background: COLOR.test(input.background) ? input.background : '#101827',
    gravity: number(input.gravity ?? 900, 0, 2400, 'gravedad'),
    entities, tilemaps: validatedTilemaps, logic
  };
}

function jsonScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function crearDocumentoRuntime(sceneInput, assetsInput = {}) {
  const scene = validarEscena(sceneInput);
  const assets = Object.fromEntries(Object.entries(assetsInput || {}).filter(([, value]) =>
    typeof value?.data === 'string' && value.data.length <= MAX_ASSET_BYTES * 1.4 &&
    /^(?:data:image\/(?:png|jpeg|webp|gif|svg\+xml)|data:audio\/(?:mpeg|wav|ogg|webm));base64,/i.test(value.data)
  ));
  const config = jsonScript({ scene, assets });
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; media-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>${scene.title.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))} · NoduStudio Engine</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080d16;color:#f3f6ff;font:14px system-ui,sans-serif}.game{width:min(100vw,1280px);padding:12px}.hud{display:flex;justify-content:space-between;gap:12px;padding:8px 4px;color:#c3d0e7}.stage{width:100%;overflow:hidden;border:1px solid #36435a;border-radius:12px;background:#101827}canvas{display:block;width:100%;height:auto;aspect-ratio:${scene.width}/${scene.height};touch-action:none}.audio{display:flex;justify-content:flex-end;align-items:center;gap:14px;color:#c3d0e7}.audio button{padding:6px 10px;border:1px solid #36435a;border-radius:8px;background:#101827;color:inherit}.audio label{display:flex;align-items:center;gap:6px}.help{color:#9eabc1;font-size:12px}</style></head>
<body><main class="game"><header class="hud"><b>${scene.title.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))}</b><span>Marcador: <output id="score">0</output></span></header><div class="stage"><canvas id="game" width="${scene.width}" height="${scene.height}" aria-label="Vista previa del juego"></canvas></div><div class="audio"><button id="mute" type="button" aria-pressed="false">Silenciar</button><label>Volumen <input id="volume" type="range" min="0" max="1" step=".01" value=".8"></label></div><p class="help">Mover: ← → o A/D · Saltar: Espacio/↑ · Reiniciar: R · Toca el lienzo para jugar</p></main>
<script type="application/json" id="config">${config}</script>
<script>
'use strict';
(() => {
 const {scene,assets}=JSON.parse(document.getElementById('config').textContent),canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),scoreNode=document.getElementById('score');
 const entities=scene.entities.map(e=>({...e,vy:0,originX:e.x,originY:e.y,alive:true,loaded:null}));
 for(const e of entities)if(e.kind==='image'&&assets[e.asset]?.data){const image=new Image();image.onload=()=>{e.loaded=image};image.src=assets[e.asset].data}
 const mapImages=new Map();
 for(const layer of scene.tilemaps){const id=layer.tileset?.asset;if(id&&assets[id]?.data&&!mapImages.has(id)){const image=new Image();image.onload=()=>{};image.src=assets[id].data;mapImages.set(id,image)}}
 const sounds=Object.fromEntries(Object.entries(assets).filter(([,a])=>a.data.startsWith('data:audio/')).map(([id,a])=>[id,new Audio(a.data)]));
 const audioContext=window.AudioContext||window.webkitAudioContext;let audioCtx=null,master=null,muted=false,masterVolume=.8;
 const player=entities.find(e=>e.behaviors.includes('player')),keys=new Set();let score=0,previous=0,lastMove=0;
 function polygon(e){return Array.isArray(e.collisionPoints)&&e.collisionPoints.length>=3?e.collisionPoints.map(p=>[e.x+p.x,e.y+p.y]):[[e.x,e.y],[e.x+e.width,e.y],[e.x+e.width,e.y+e.height],[e.x,e.y+e.height]]}
 function overlap(a,b){const pa=polygon(a),pb=polygon(b);for(const shape of [pa,pb])for(let i=0;i<shape.length;i++){const next=shape[(i+1)%shape.length],axis=[-(next[1]-shape[i][1]),next[0]-shape[i][0]];let amin=Infinity,amax=-Infinity,bmin=Infinity,bmax=-Infinity;for(const p of pa){const v=p[0]*axis[0]+p[1]*axis[1];amin=Math.min(amin,v);amax=Math.max(amax,v)}for(const p of pb){const v=p[0]*axis[0]+p[1]*axis[1];bmin=Math.min(bmin,v);bmax=Math.max(bmax,v)}if(amax<bmin||bmax<amin)return false}return true}
 function ease(kind,t){if(kind==='ease-in')return t*t;if(kind==='ease-out')return 1-(1-t)*(1-t);if(kind==='ease-in-out')return t<.5?2*t*t:1-((-2*t+2)**2)/2;return t}
 function setVolume(value){masterVolume=Math.max(0,Math.min(1,Number(value)||0));if(master)master.gain.value=muted?0:masterVolume;for(const audio of Object.values(sounds))audio.volume=muted?0:masterVolume}
 function play(id){const audio=sounds[id];if(!audio)return;try{if(audioContext){audioCtx ||= new audioContext();if(!audio._source){audio._source=audioCtx.createMediaElementSource(audio);audio._gain=audioCtx.createGain();audio._source.connect(audio._gain);if(!master){master=audioCtx.createGain();master.connect(audioCtx.destination)}audio._gain.connect(master)}audio._gain.gain.value=1;audioCtx.resume().catch(()=>{})}audio.currentTime=0;audio.play().catch(()=>{})}catch{audio.volume=muted?0:masterVolume;audio.currentTime=0;audio.play().catch(()=>{})}}
 function runRules(trigger,source){for(const rule of scene.logic){if(rule.trigger!==trigger||rule.target!=='*'&&rule.target!==source?.id)continue;if(rule.action==='score'){score++;scoreNode.value=String(score)}else if(rule.action==='sound')play(source?.sound);else if(rule.action==='hide'&&source)source.alive=false}}
 function drawTilemaps(){for(const layer of scene.tilemaps){const image=layer.tileset&&mapImages.get(layer.tileset.asset);for(let i=0;i<layer.tiles.length;i++){const tile=layer.tiles[i];if(!tile)continue;const x=layer.x+(i%layer.width)*layer.tileWidth,y=layer.y+Math.floor(i/layer.width)*layer.tileHeight;let drawn=false;if(image?.complete&&image.naturalWidth&&layer.tileset){const index=tile-1;if(index>=0&&index<layer.tileset.tileCount){const sx=layer.tileset.margin+(index%layer.tileset.columns)*(layer.tileset.tileWidth+layer.tileset.spacing),sy=layer.tileset.margin+Math.floor(index/layer.tileset.columns)*(layer.tileset.tileHeight+layer.tileset.spacing);if(sx+layer.tileset.tileWidth<=image.naturalWidth&&sy+layer.tileset.tileHeight<=image.naturalHeight){ctx.drawImage(image,sx,sy,layer.tileset.tileWidth,layer.tileset.tileHeight,x,y,layer.tileWidth,layer.tileHeight);drawn=true}}}if(!drawn){const hue=(tile*47)%360;ctx.fillStyle=layer.solid?layer.color:'hsl('+hue+' 34% 42%)';ctx.fillRect(x,y,layer.tileWidth,layer.tileHeight);ctx.strokeStyle='#fff2';ctx.strokeRect(x,y,layer.tileWidth,layer.tileHeight)}}}}
 function tileHits(player,tile){return overlap(player,{x:tile[0],y:tile[1],width:tile[2],height:tile[3],collisionPoints:[]})}
 function collideTiles(entity,layer,dt){if(!layer.solid)return false;const left=Math.max(0,Math.floor((entity.x-layer.x)/layer.tileWidth)),right=Math.min(layer.width-1,Math.floor((entity.x+entity.width-layer.x)/layer.tileWidth)),top=Math.max(0,Math.floor((entity.y-layer.y)/layer.tileHeight)),bottom=Math.min(layer.height-1,Math.floor((entity.y+entity.height-layer.y)/layer.tileHeight));for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){const index=row*layer.width+col;if((layer.collisionTiles?.[index]??layer.tiles[index])){const tile=[layer.x+col*layer.tileWidth,layer.y+row*layer.tileHeight,layer.tileWidth,layer.tileHeight],box={x:tile[0],y:tile[1],width:tile[2],height:tile[3]};if(tileHits(entity,tile)&&entity.vy>=0&&entity.y+entity.height-entity.vy*dt<=box.y+8){entity.y=box.y-entity.height;entity.vy=0;entity.grounded=true;return true}}}return false}
 function reset(){for(const e of entities){e.x=e.originX;e.y=e.originY;e.vy=0;e.alive=true}score=0;scoreNode.value='0';if(player)player.grounded=false}
 runRules('start',null);
 addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp',' ','a','A','d','D','r','R'].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());if(audioCtx?.state==='suspended')audioCtx.resume().catch(()=>{});if(e.key==='r'||e.key==='R')reset()});
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));canvas.addEventListener('pointerdown',()=>canvas.focus?.());
 function tick(now){const dt=Math.min(.032,Math.max(0,(now-previous)/1000));previous=now;
  for(const e of entities)if(e.behaviors.includes('moving')){const duration=Math.max(600,6000-e.speed*5),phase=(now%(duration*2))/duration,progress=phase<=1?phase:2-phase;e.x=e.originX+80*ease(e.easing,progress)}
  if(player){const left=keys.has('arrowleft')||keys.has('a'),right=keys.has('arrowright')||keys.has('d');if(left||right){player.x+=((right?1:0)-(left?1:0))*player.speed*dt;lastMove=now}
   player.x=Math.max(0,Math.min(scene.width-player.width,player.x));player.vy+=scene.gravity*dt;player.y+=player.vy*dt;player.grounded=false;
   for(const solid of entities.filter(e=>e.alive&&e.behaviors.includes('solid'))){if(overlap(player,solid)&&player.vy>=0&&player.y+player.height-player.vy*dt<=solid.y+8){player.y=solid.y-player.height;player.vy=0;player.grounded=true}}
   for(const layer of scene.tilemaps)collideTiles(player,layer,dt);
   if((keys.has(' ')||keys.has('arrowup')||keys.has('w'))&&player.grounded){player.vy=-Math.max(300,Math.sqrt(scene.gravity*2*150));player.grounded=false}
   if(player.y>scene.height+100)reset();
   for(const item of entities){if(item!==player&&item.alive&&item.behaviors.includes('collectible')&&overlap(player,item)){item.alive=false;score++;scoreNode.value=String(score);play(item.sound);runRules('collect',item)}if(item.alive&&item.behaviors.includes('hazard')&&overlap(player,item)){runRules('hazard',item);if(item.alive)reset();break}}
  }
  ctx.fillStyle=scene.background;ctx.fillRect(0,0,scene.width,scene.height);
  drawTilemaps();
  for(const e of entities){if(!e.alive)continue;ctx.fillStyle=e.color;if(e.kind==='circle'){ctx.beginPath();ctx.ellipse(e.x+e.width/2,e.y+e.height/2,e.width/2,e.height/2,0,0,Math.PI*2);ctx.fill()}else if(e.kind==='text'){ctx.font='bold 24px system-ui';ctx.fillText(e.text||e.name,e.x,e.y+24)}else if(e.kind==='image'&&e.loaded){ctx.drawImage(e.loaded,e.x,e.y,e.width,e.height)}else{ctx.fillRect(e.x,e.y,e.width,e.height);if(e.behaviors.includes('collectible')){ctx.fillStyle='#fff7';ctx.fillRect(e.x+e.width*.2,e.y+e.height*.2,e.width*.2,e.height*.2)}}}
  requestAnimationFrame(tick)}
 requestAnimationFrame(tick);
 const volume=document.getElementById('volume'),mute=document.getElementById('mute');volume?.addEventListener('input',()=>setVolume(volume.value));mute?.addEventListener('click',()=>{muted=!muted;mute.setAttribute('aria-pressed',String(muted));mute.textContent=muted?'Activar audio':'Silenciar';setVolume(masterVolume)});
})();
</script></body></html>`;
}
