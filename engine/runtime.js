export const ENGINE_VERSION = '0.1.0 Alpha';
export const ENGINE_CHANGES = {
  added: [
    'Editor local de escenas 2D con entidades editables, física básica y comportamiento de juego.',
    'Vista previa aislada y exportación web autónoma de escenas.',
    'Gestión de proyectos y recursos gráficos y de audio locales.'
  ],
  fixed: [],
  issues: ['El runtime ofrece física y componentes 2D básicos; no ejecuta scripts arbitrarios ni sustituye un motor 3D.'],
  progress: []
};

export const ENGINE_META = '.nodustudio-engine.json';
export const SCENE_FILE = 'scene.json';
export const ASSETS_FILE = 'assets.json';
export const MAX_ENTITIES = 64;
export const MAX_SCENE_BYTES = 100_000;
export const MAX_ASSET_BYTES = 1_500_000;
export const MAX_ASSETS_BYTES = 8_000_000;

const BEHAVIORS = new Set(['player', 'solid', 'collectible', 'hazard', 'moving']);
const KINDS = new Set(['rect', 'circle', 'text', 'image']);
const COLOR = /^#[0-9a-f]{6}$/i;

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
    return {
      id, name: String(entity.name || `Entidad ${index + 1}`).trim().slice(0, 60) || `Entidad ${index + 1}`,
      kind, x: number(entity.x ?? 0, -2000, 4000, 'x'), y: number(entity.y ?? 0, -2000, 4000, 'y'),
      width: number(entity.width ?? 40, 1, 2000, 'ancho'), height: number(entity.height ?? 40, 1, 2000, 'alto'),
      color, text: String(entity.text || '').slice(0, 300), asset, sound, behaviors,
      speed: number(entity.speed ?? 120, 0, 1000, 'velocidad')
    };
  });
  return {
    format: 'nodustudio.engine-scene', version: 1,
    title: String(input.title || 'Escena').trim().slice(0, 80) || 'Escena',
    width: number(input.width ?? 960, 320, 1920, 'ancho del lienzo'),
    height: number(input.height ?? 540, 240, 1080, 'alto del lienzo'),
    background: COLOR.test(input.background) ? input.background : '#101827',
    gravity: number(input.gravity ?? 900, 0, 2400, 'gravedad'),
    entities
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
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080d16;color:#f3f6ff;font:14px system-ui,sans-serif}.game{width:min(100vw,1280px);padding:12px}.hud{display:flex;justify-content:space-between;gap:12px;padding:8px 4px;color:#c3d0e7}.stage{width:100%;overflow:hidden;border:1px solid #36435a;border-radius:12px;background:#101827}canvas{display:block;width:100%;height:auto;aspect-ratio:${scene.width}/${scene.height};touch-action:none}.help{color:#9eabc1;font-size:12px}</style></head>
<body><main class="game"><header class="hud"><b>${scene.title.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))}</b><span>Marcador: <output id="score">0</output></span></header><div class="stage"><canvas id="game" width="${scene.width}" height="${scene.height}" aria-label="Vista previa del juego"></canvas></div><p class="help">Mover: ← → o A/D · Saltar: Espacio/↑ · Reiniciar: R · Toca el lienzo para jugar</p></main>
<script type="application/json" id="config">${config}</script>
<script>
'use strict';
(() => {
 const {scene,assets}=JSON.parse(document.getElementById('config').textContent),canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),scoreNode=document.getElementById('score');
 const entities=scene.entities.map(e=>({...e,vy:0,originX:e.x,originY:e.y,alive:true,loaded:null}));
 for(const e of entities)if(e.kind==='image'&&assets[e.asset]?.data){const image=new Image();image.onload=()=>{e.loaded=image};image.src=assets[e.asset].data}
 const sounds=Object.fromEntries(Object.entries(assets).filter(([,a])=>a.data.startsWith('data:audio/')).map(([id,a])=>[id,new Audio(a.data)]));
 const player=entities.find(e=>e.behaviors.includes('player')),keys=new Set();let score=0,previous=0,lastMove=0;
 const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 function reset(){for(const e of entities){e.x=e.originX;e.y=e.originY;e.vy=0;e.alive=true}score=0;scoreNode.value='0';if(player)player.grounded=false}
 function play(id){const audio=sounds[id];if(audio){audio.currentTime=0;audio.play().catch(()=>{})}}
 addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp',' ','a','A','d','D','r','R'].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());if(e.key==='r'||e.key==='R')reset()});
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));canvas.addEventListener('pointerdown',()=>canvas.focus?.());
 function tick(now){const dt=Math.min(.032,Math.max(0,(now-previous)/1000));previous=now;
  for(const e of entities)if(e.behaviors.includes('moving'))e.x=e.originX+Math.sin(now/1000*Math.max(.1,e.speed/100))*80;
  if(player){const left=keys.has('arrowleft')||keys.has('a'),right=keys.has('arrowright')||keys.has('d');if(left||right){player.x+=((right?1:0)-(left?1:0))*player.speed*dt;lastMove=now}
   player.x=Math.max(0,Math.min(scene.width-player.width,player.x));player.vy+=scene.gravity*dt;player.y+=player.vy*dt;player.grounded=false;
   for(const solid of entities.filter(e=>e.alive&&e.behaviors.includes('solid'))){if(overlap(player,solid)&&player.vy>=0&&player.y+player.height-player.vy*dt<=solid.y+8){player.y=solid.y-player.height;player.vy=0;player.grounded=true}}
   if((keys.has(' ')||keys.has('arrowup')||keys.has('w'))&&player.grounded){player.vy=-Math.max(300,Math.sqrt(scene.gravity*2*150));player.grounded=false}
   if(player.y>scene.height+100)reset();
   for(const item of entities){if(item!==player&&item.alive&&item.behaviors.includes('collectible')&&overlap(player,item)){item.alive=false;score++;scoreNode.value=String(score);play(item.sound)}if(item.alive&&item.behaviors.includes('hazard')&&overlap(player,item)){reset();break}}
  }
  ctx.fillStyle=scene.background;ctx.fillRect(0,0,scene.width,scene.height);
  for(const e of entities){if(!e.alive)continue;ctx.fillStyle=e.color;if(e.kind==='circle'){ctx.beginPath();ctx.ellipse(e.x+e.width/2,e.y+e.height/2,e.width/2,e.height/2,0,0,Math.PI*2);ctx.fill()}else if(e.kind==='text'){ctx.font='bold 24px system-ui';ctx.fillText(e.text||e.name,e.x,e.y+24)}else if(e.kind==='image'&&e.loaded){ctx.drawImage(e.loaded,e.x,e.y,e.width,e.height)}else{ctx.fillRect(e.x,e.y,e.width,e.height);if(e.behaviors.includes('collectible')){ctx.fillStyle='#fff7';ctx.fillRect(e.x+e.width*.2,e.y+e.height*.2,e.width*.2,e.height*.2)}}}
  requestAnimationFrame(tick)}
 requestAnimationFrame(tick);
})();
</script></body></html>`;
}
