const safeModel = value => typeof value === 'string' && /^[a-zA-Z0-9._-]{1,120}$/.test(value);

export function createBabylonPlayerDocument(input) {
  const scene = {
    version: 1,
    camera: ['orbit', 'free', 'follow'].includes(input?.camera) ? input.camera : 'orbit',
    addons: Array.isArray(input?.addons) ? input.addons.filter(name => typeof name === 'string').slice(0, 100) : [],
    models: Array.isArray(input?.models) ? input.models.filter(safeModel).slice(0, 64) : [],
    meshes: Array.isArray(input?.meshes) ? input.meshes.filter(mesh => mesh && typeof mesh.name === 'string' &&
      ['box', 'sphere', 'cylinder', 'plane', 'torus', 'capsule', 'cone', 'ground', 'polyhedron', 'knot', 'sky'].includes(mesh.type) &&
      ['position', 'rotation', 'scaling'].every(key => Array.isArray(mesh[key]) && mesh[key].length === 3 && mesh[key].every(Number.isFinite)) &&
      /^#[0-9a-f]{6}$/i.test(mesh.color || '')).slice(0, 512) : []
  };
  if (!scene.meshes.length && !scene.models.length) {
    scene.meshes = [
      { name: 'Suelo', type: 'ground', position: [0, -1, 0], rotation: [0, 0, 0], scaling: [1, 1, 1], color: '#59677c' },
      { name: 'Cubo', type: 'box', position: [0, 0, 0], rotation: [0, 0, 0], scaling: [1, 1, 1], color: '#50e3c2' }
    ];
  }
  const config = JSON.stringify(scene).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self';">
<title>NoduStudio · juego 3D</title><style>*{box-sizing:border-box}body{margin:0;background:#080e18;color:#eef4ff;font:14px system-ui;min-height:100vh;display:grid;place-items:center}.game{width:min(100vw,1500px);padding:14px}.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 2px}.bar h1{font-size:16px}canvas{display:block;width:100%;height:min(82vh,900px);min-height:300px;border:1px solid #36435a;border-radius:12px;background:#101827;touch-action:none}p{color:#9eabc1;font-size:12px}</style></head>
<body><main class="game"><header class="bar"><h1>NoduStudio Engine · escena 3D</h1><button id="fullscreen" type="button">Pantalla completa</button></header><canvas id="game3d" aria-label="Juego 3D"></canvas><p>Arrastra para orbitar y usa la rueda para acercar o alejar.</p></main>
<script type="application/json" id="scene">${config}</script>
<script type="module">
import { BABYLON_API as B } from './engine3d/studio.js';
const data=JSON.parse(document.getElementById('scene').textContent),canvas=document.getElementById('game3d');
const engine=new B.Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true,antialias:true}),scene=new B.Scene(engine);
scene.clearColor=new B.Color4(.035,.055,.085,1);
const camera=new B.ArcRotateCamera('camera',-Math.PI/2,1.08,10,B.Vector3.Zero(),scene);camera.attachControl(canvas,true);camera.lowerRadiusLimit=1.5;scene.activeCamera=camera;
new B.HemisphericLight('ambient',new B.Vector3(0,1,0),scene).intensity=.9;
const light=new B.DirectionalLight('key',new B.Vector3(-.5,-1,-.4),scene);light.position=new B.Vector3(4,8,5);light.intensity=1.3;
const builders={box:(n)=>B.MeshBuilder.CreateBox(n,{size:1.5},scene),sphere:(n)=>B.MeshBuilder.CreateSphere(n,{diameter:1.5,segments:32},scene),cylinder:(n)=>B.MeshBuilder.CreateCylinder(n,{height:2,diameter:1.2},scene),plane:(n)=>B.MeshBuilder.CreatePlane(n,{size:2},scene),torus:(n)=>B.MeshBuilder.CreateTorus(n,{diameter:1.5,thickness:.35},scene),capsule:(n)=>B.MeshBuilder.CreateCapsule(n,{height:2,radius:.45},scene),cone:(n)=>B.MeshBuilder.CreateCylinder(n,{height:2,diameterTop:0,diameterBottom:1.5},scene),ground:(n)=>B.MeshBuilder.CreateGround(n,{width:8,height:8},scene),polyhedron:(n)=>B.MeshBuilder.CreatePolyhedron(n,{type:1,size:1.2},scene),knot:(n)=>B.MeshBuilder.CreateTorusKnot(n,{radius:.8,tube:.18},scene),sky:(n)=>B.MeshBuilder.CreateSphere(n,{diameter:80},scene)};
for(const item of data.meshes){const mesh=(builders[item.type]||builders.box)(item.name);mesh.position=B.Vector3.FromArray(item.position);mesh.rotation=B.Vector3.FromArray(item.rotation);mesh.scaling=B.Vector3.FromArray(item.scaling);const mat=new B.StandardMaterial('mat-'+item.name,scene);mat.diffuseColor=B.Color3.FromHexString(item.color);mesh.material=mat;if(item.type==='ground')mesh.receiveShadows=true}
for(const name of data.models){await B.SceneLoader.ImportMeshAsync(null,'','./3d-assets/'+encodeURIComponent(name),scene)}
if(data.addons.includes('bloom')||data.addons.includes('fxaa')||data.addons.includes('grain')||data.addons.includes('ssao')){const p=new B.DefaultRenderingPipeline('postprocess',true,scene,[camera]);p.bloomEnabled=data.addons.includes('bloom');p.fxaaEnabled=data.addons.includes('fxaa');p.grainEnabled=data.addons.includes('grain');p.ssaoEnabled=data.addons.includes('ssao')}
document.getElementById('fullscreen').addEventListener('click',()=>canvas.requestFullscreen?.());
window.addEventListener('resize',()=>engine.resize());engine.runRenderLoop(()=>scene.render());
</script></body></html>`;
}
