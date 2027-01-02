import {
  Animation, ArcRotateCamera, Color3, Color4, DefaultRenderingPipeline, DirectionalLight,
  Engine, FollowCamera, FreeCamera, HemisphericLight, HighlightLayer, MeshBuilder,
  ParticleSystem, PhysicsImpostor, PointLight, PBRMaterial, Scene, SceneLoader,
  ShadowGenerator, SpotLight, StandardMaterial, UniversalCamera, Vector2, Vector3
} from '@babylonjs/core';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { CannonJSPlugin } from '@babylonjs/core/Physics/v1/Plugins/cannonJSPlugin';
import { GLTF2Export } from '@babylonjs/serializers';
import { GridMaterial } from '@babylonjs/materials/grid';
import { FireMaterial } from '@babylonjs/materials/fire';
import { WaterMaterial } from '@babylonjs/materials/water';
import { LavaMaterial } from '@babylonjs/materials/lava';
import { SkyMaterial } from '@babylonjs/materials/sky';
import { TerrainMaterial } from '@babylonjs/materials/terrain';
import { TriPlanarMaterial } from '@babylonjs/materials/triPlanar';
import { GradientMaterial } from '@babylonjs/materials/gradient';
import { FurMaterial } from '@babylonjs/materials/fur';
import { CellMaterial } from '@babylonjs/materials/cell';
import { AdvancedDynamicTexture, Rectangle, TextBlock } from '@babylonjs/gui';
import * as Core from '@babylonjs/core';
import * as GUI from '@babylonjs/gui';
import * as Materials from '@babylonjs/materials';
import * as BabylonAddons from '@babylonjs/addons';
import * as ProceduralTextures from '@babylonjs/procedural-textures';
import * as PostProcesses from '@babylonjs/post-processes';
import { BrickProceduralTexture } from '@babylonjs/procedural-textures/brick';
import { CloudProceduralTexture } from '@babylonjs/procedural-textures/cloud';
import { FireProceduralTexture } from '@babylonjs/procedural-textures/fire';
import { GrassProceduralTexture } from '@babylonjs/procedural-textures/grass';
import { MarbleProceduralTexture } from '@babylonjs/procedural-textures/marble';
import { PerlinNoiseProceduralTexture } from '@babylonjs/procedural-textures/perlinNoise';
import { RoadProceduralTexture } from '@babylonjs/procedural-textures/road';
import { StarfieldProceduralTexture } from '@babylonjs/procedural-textures/starfield';
import { WoodProceduralTexture } from '@babylonjs/procedural-textures/wood';
import HavokPhysics from '@babylonjs/havok';
import * as CANNON from 'cannon-es';
import * as RAPIER from '@dimforge/rapier3d-compat';
import { ENGINE3D_ADDONS, ENGINE3D_ADDON_COUNT } from './addons.js';
import '@babylonjs/loaders/glTF';
import '@babylonjs/loaders/OBJ';
import '@babylonjs/loaders/STL';

export const BABYLON_API = {
  ...Core, ...GUI, ...Materials, GLTF2Export, CannonJSPlugin, HavokPlugin,
  BabylonAddons, ProceduralTextures, PostProcesses,
  HavokPhysics, CANNON, RAPIER
};

const DEFAULT_SCENE = {
  version: 1, camera: 'orbit', addons: [], models: [], meshes: [
    { name: 'Suelo', type: 'ground', position: [0, -1, 0], scaling: [1, 1, 1], color: '#59677c' },
    { name: 'Cubo', type: 'box', position: [0, 0, 0], scaling: [1, 1, 1], color: '#50e3c2' }
  ]
};
const COLORS = ['#50e3c2', '#ffd166', '#ff6b6b', '#8da7ff', '#d39bff', '#7de3a1'];
const safe = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function fileBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}
function bytesFromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function mountBabylonStudio(host, projects, projectId, setStatus, onClose = () => {}) {
  const BABYLON = BABYLON_API;
  const panel = document.createElement('section');
  panel.className = 'engine3d-panel';
  panel.innerHTML = `<header class="engine3d-toolbar"><div><p class="engine-kicker">BABYLON.JS · 3D OFFLINE</p><h2>Estudio 3D</h2><p>57 addons: geometría, materiales, texturas, cámaras, luces, física, GUI y exportación.</p></div><div class="engine3d-actions"><button class="btn" type="button" data-3d-save>Guardar escena 3D</button><button class="btn" type="button" data-3d-export>Exportar GLB</button><label class="btn engine-file-button">Importar modelo<input data-3d-import type="file" accept=".glb,.gltf,.obj,.stl" hidden></label><button class="btn btn-ghost" type="button" data-3d-close>Cerrar estudio 3D</button></div></header><div class="engine3d-layout"><div class="engine3d-viewport"><canvas data-3d-canvas aria-label="Vista interactiva de la escena 3D"></canvas><p data-3d-hint>Arrastra para orbitar · rueda para zoom · selecciona objetos con un toque.</p></div><aside class="engine3d-tools"><label>Buscar addon<input class="campo" type="search" data-3d-search placeholder="Modelos, físicas, PBR…"></label><nav data-3d-addon-groups aria-label="Addons 3D"></nav><p class="engine3d-count">${ENGINE3D_ADDON_COUNT} addons locales · sin llamadas de red</p></aside></div>`;
  host.replaceChildren(panel);
  const canvas = panel.querySelector('[data-3d-canvas]');
  const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
  const scene = new BABYLON.Scene(engine);
  scene.clearColor = new BABYLON.Color4(.035, .055, .085, 1);
  scene.gravity = new BABYLON.Vector3(0, -9.81, 0);
  scene.collisionsEnabled = true;
  const camera = new BABYLON.ArcRotateCamera('editor-camera', -Math.PI / 2, 1.08, 10, BABYLON.Vector3.Zero(), scene);
  camera.attachControl(canvas, true);
  camera.lowerRadiusLimit = 1.5; camera.upperRadiusLimit = 150; camera.wheelPrecision = 35;
  scene.activeCamera = camera;
  new BABYLON.HemisphericLight('ambient', new BABYLON.Vector3(0, 1, 0), scene).intensity = .9;
  const keyLight = new BABYLON.DirectionalLight('key', new BABYLON.Vector3(-.5, -1, -.4), scene);
  keyLight.position = new BABYLON.Vector3(4, 8, 5); keyLight.intensity = 1.3;
  const highlight = new BABYLON.HighlightLayer('selection', scene);
  let selected = null, material = null, pipeline = null, shadow = null, particles = null, ui = null, havok = null, rapierObserver = null, rapierWorld = null, physicsMode = null;
  const persistentAddons = new Set(['bloom', 'fxaa', 'ssao', 'grain', 'physics-cannon', 'physics-havok', 'physics-rapier']);
  let saved = await projects.load3d(projectId), disposed = false, importCount = 0;
  const imported = new Map();
  const allMeshes = () => scene.meshes.filter(mesh => mesh.metadata?.noduGeometry);
  const chooseMesh = mesh => { selected = mesh; highlight.removeAllMeshes(); if (mesh) highlight.addMesh(mesh, BABYLON.Color3.FromHexString('#50e3c2')); };
  const addMesh = (type, label = type) => {
    const builders = {
      box: () => BABYLON.MeshBuilder.CreateBox(`${label}-${Date.now()}`, { size: 1.5 }, scene),
      sphere: () => BABYLON.MeshBuilder.CreateSphere(`${label}-${Date.now()}`, { diameter: 1.5, segments: 32 }, scene),
      cylinder: () => BABYLON.MeshBuilder.CreateCylinder(`${label}-${Date.now()}`, { height: 2, diameter: 1.2, tessellation: 32 }, scene),
      plane: () => BABYLON.MeshBuilder.CreatePlane(`${label}-${Date.now()}`, { size: 2 }, scene),
      torus: () => BABYLON.MeshBuilder.CreateTorus(`${label}-${Date.now()}`, { diameter: 1.5, thickness: .35, tessellation: 48 }, scene),
      capsule: () => BABYLON.MeshBuilder.CreateCapsule(`${label}-${Date.now()}`, { height: 2, radius: .45 }, scene),
      cone: () => BABYLON.MeshBuilder.CreateCylinder(`${label}-${Date.now()}`, { height: 2, diameterTop: 0, diameterBottom: 1.5, tessellation: 32 }, scene),
      ground: () => BABYLON.MeshBuilder.CreateGround(`${label}-${Date.now()}`, { width: 8, height: 8, subdivisions: 12 }, scene),
      polyhedron: () => BABYLON.MeshBuilder.CreatePolyhedron(`${label}-${Date.now()}`, { type: 1, size: 1.2 }, scene),
      knot: () => BABYLON.MeshBuilder.CreateTorusKnot(`${label}-${Date.now()}`, { radius: .8, tube: .18, radialSegments: 128 }, scene)
    };
    const mesh = (builders[type] || builders.box)();
    mesh.position = new BABYLON.Vector3((allMeshes().length % 5 - 2) * 1.8, type === 'ground' ? -1 : 0, Math.floor(allMeshes().length / 5) * 1.8);
    mesh.metadata = { noduGeometry: type, noduExportable: true };
    const standard = new BABYLON.StandardMaterial(`material-${mesh.name}`, scene);
    standard.diffuseColor = BABYLON.Color3.FromHexString(COLORS[allMeshes().length % COLORS.length]);
    standard.specularColor = new BABYLON.Color3(.3, .3, .3);
    mesh.material = material || standard;
    mesh.isPickable = true;
    mesh.actionManager = new BABYLON.ActionManager(scene);
    mesh.actionManager.registerAction(new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPickTrigger, () => chooseMesh(mesh)));
    chooseMesh(mesh);
    return mesh;
  };
  const setMaterial = next => { material = next; if (selected) selected.material = next; };
  const applyStandard = (name, color = '#65a7dd') => {
    const next = new BABYLON.StandardMaterial(`${name}-${Date.now()}`, scene);
    next.diffuseColor = BABYLON.Color3.FromHexString(color); next.specularColor = new BABYLON.Color3(.3, .3, .3); setMaterial(next); return next;
  };
  const procedural = (name, TextureClass) => {
    const texture = new TextureClass(`${name}-${Date.now()}`, 256, scene);
    const next = applyStandard(name); next.diffuseTexture = texture; next.diffuseColor = BABYLON.Color3.White(); return next;
  };
  const setupCamera = type => {
    camera.detachControl();
    const target = selected?.position.clone() || BABYLON.Vector3.Zero();
    if (type === 'free') {
      const next = new BABYLON.FreeCamera('free-camera', new BABYLON.Vector3(0, 4, -10), scene);
      next.setTarget(target); next.speed = .4; next.attachControl(canvas, true); scene.activeCamera = next; panel.dataset.camera = type;
    } else if (type === 'follow') {
      const next = new BABYLON.FollowCamera('follow-camera', new BABYLON.Vector3(0, 4, -10), scene);
      next.lockedTarget = selected || allMeshes()[0]; next.radius = 8; next.heightOffset = 3; next.rotationOffset = 180;
      next.attachControl(canvas, true); scene.activeCamera = next; panel.dataset.camera = type;
    } else {
      const next = new BABYLON.ArcRotateCamera('orbit-camera', -Math.PI / 2, 1.08, 10, target, scene);
      next.lowerRadiusLimit = 1.5; next.upperRadiusLimit = 150; next.wheelPrecision = 35; next.attachControl(canvas, true);
      scene.activeCamera = next; panel.dataset.camera = 'orbit';
    }
    camera.detachControl();
  };
  const getPipeline = () => pipeline ||= new BABYLON.DefaultRenderingPipeline('engine3d-postprocess', true, scene, [scene.activeCamera]);
  const handlers = {
    box: () => addMesh('box'), sphere: () => addMesh('sphere'), cylinder: () => addMesh('cylinder'),
    plane: () => addMesh('plane'), torus: () => addMesh('torus'), capsule: () => addMesh('capsule'),
    cone: () => addMesh('cone'), ground: () => addMesh('ground'), polyhedron: () => addMesh('polyhedron'),
    knot: () => addMesh('knot'),
    pbr: () => { const next = new BABYLON.PBRMaterial(`pbr-${Date.now()}`, scene); next.albedoColor = BABYLON.Color3.FromHexString('#50e3c2'); next.metallic = .72; next.roughness = .22; setMaterial(next); },
    grid: () => setMaterial(Object.assign(new GridMaterial(`grid-${Date.now()}`, scene), { majorUnitFrequency: 5, minorUnitVisibility: .35 })),
    fire: () => setMaterial(Object.assign(new FireMaterial(`fire-${Date.now()}`, scene), { speed: .8 })),
    water: () => { const next = new WaterMaterial(`water-${Date.now()}`, scene, new BABYLON.Vector2(512, 512));     setMaterial(next); },
    lava: () => setMaterial(new LavaMaterial(`lava-${Date.now()}`, scene)),
    sky: () => { const sky = BABYLON.MeshBuilder.CreateSphere(`sky-${Date.now()}`, { diameter: 80, segments: 32 }, scene); sky.isPickable = false; const next = new SkyMaterial(`sky-material-${Date.now()}`, scene); next.backFaceCulling = false; sky.material = next; sky.metadata = { noduGeometry: 'sky', noduExportable: true }; },
    terrain: () => setMaterial(new TerrainMaterial(`terrain-${Date.now()}`, scene)),
    triplanar: () => setMaterial(new TriPlanarMaterial(`triplanar-${Date.now()}`, scene)),
    gradient: () => { const next = new GradientMaterial(`gradient-${Date.now()}`, scene); next.topColor = BABYLON.Color3.FromHexString('#50e3c2'); next.bottomColor = BABYLON.Color3.FromHexString('#18223a'); setMaterial(next); },
    fur: () => setMaterial(Object.assign(new FurMaterial(`fur-${Date.now()}`, scene), { furLength: .2, furAngle: .3, furDensity: 20 })),
    cell: () => setMaterial(new CellMaterial(`cell-${Date.now()}`, scene)),
    'brick-texture': () => procedural('brick', BrickProceduralTexture),
    'cloud-texture': () => procedural('cloud', CloudProceduralTexture),
    'fire-texture': () => procedural('fire-texture', FireProceduralTexture),
    'grass-texture': () => procedural('grass', GrassProceduralTexture),
    'marble-texture': () => procedural('marble', MarbleProceduralTexture),
    'noise-texture': () => procedural('perlin-noise', PerlinNoiseProceduralTexture),
    'road-texture': () => procedural('road', RoadProceduralTexture),
    'stars-texture': () => procedural('starfield', StarfieldProceduralTexture),
    'wood-texture': () => procedural('wood', WoodProceduralTexture),
    'orbit-camera': () => setupCamera('orbit'), 'free-camera': () => setupCamera('free'), 'follow-camera': () => setupCamera('follow'),
    'zoom-camera': () => { const active = scene.activeCamera; if (active instanceof BABYLON.ArcRotateCamera) { active.setTarget(selected?.position || BABYLON.Vector3.Zero()); active.radius = 6; } },
    'hemi-light': () => { const light = new BABYLON.HemisphericLight(`hemi-${Date.now()}`, new BABYLON.Vector3(0, 1, 0), scene); light.intensity = .8; },
    'direction-light': () => { const light = new BABYLON.DirectionalLight(`direction-${Date.now()}`, new BABYLON.Vector3(-1, -2, -1), scene); light.position = new BABYLON.Vector3(4, 8, 4); light.intensity = 1.4; },
    'point-light': () => { const light = new BABYLON.PointLight(`point-${Date.now()}`, selected?.position || new BABYLON.Vector3(2, 3, 0), scene); light.intensity = 1.2; light.range = 18; },
    'spot-light': () => { const light = new BABYLON.SpotLight(`spot-${Date.now()}`, new BABYLON.Vector3(0, 8, 0), new BABYLON.Vector3(0, -1, 0), Math.PI / 3, 2, scene); light.intensity = 2; },
    shadows: () => {
      shadow ||= new BABYLON.ShadowGenerator(1024, keyLight);
      for (const mesh of allMeshes()) { mesh.receiveShadows = true; shadow.addShadowCaster(mesh); }
      setStatus('Sombras activadas en la escena.');
    },
    environment: () => { scene.createDefaultEnvironment({ createSkybox: true, createGround: false, skyboxSize: 100, skyboxColor: new BABYLON.Color3(.12, .22, .38) }); },
    bloom: () => { getPipeline().bloomEnabled = true; getPipeline().bloomWeight = .45; },
    fxaa: () => { getPipeline().fxaaEnabled = true; },
    ssao: () => { getPipeline().ssaoEnabled = true; },
    grain: () => { getPipeline().grainEnabled = true; getPipeline().grain.intensity = 18; },
    highlight: () => { if (selected) highlight.addMesh(selected, BABYLON.Color3.FromHexString('#ffd166')); },
    gui: () => {
      ui ||= AdvancedDynamicTexture.CreateFullscreenUI('engine3d-ui', true, scene);
      const card = new Rectangle(`hud-${Date.now()}`); card.width = '240px'; card.height = '76px'; card.cornerRadius = 12; card.color = '#50e3c2'; card.thickness = 1; card.background = '#101827dd'; card.horizontalAlignment = BABYLON.Control.HORIZONTAL_ALIGNMENT_RIGHT; card.verticalAlignment = BABYLON.Control.VERTICAL_ALIGNMENT_TOP; card.paddingTop = '14px'; card.paddingRight = '14px';
      const text = new TextBlock(`hud-text-${Date.now()}`, selected?.name || 'NoduStudio 3D'); text.color = 'white'; text.fontSize = 18; card.addControl(text); ui.addControl(card);
    },
    particles: () => {
      if (particles) { particles.stop(); particles.dispose(); }
      particles = new BABYLON.ParticleSystem(`particles-${Date.now()}`, 1200, scene);
      particles.particleTexture = new BABYLON.DynamicTexture(`particle-texture-${Date.now()}`, { width: 32, height: 32 }, scene, false);
      const textureContext = particles.particleTexture.getContext();
      const particleGlow = textureContext.createRadialGradient(16, 16, 1, 16, 16, 16);
      particleGlow.addColorStop(0, '#ffffff'); particleGlow.addColorStop(.4, '#ffffffcc'); particleGlow.addColorStop(1, '#ffffff00');
      textureContext.fillStyle = particleGlow; textureContext.fillRect(0, 0, 32, 32); particles.particleTexture.update();
      particles.emitter = selected || BABYLON.Vector3.Zero(); particles.minEmitBox = new BABYLON.Vector3(-.5, 0, -.5); particles.maxEmitBox = new BABYLON.Vector3(.5, 1, .5);
      particles.color1 = new BABYLON.Color4(.2, .9, .76, 1); particles.color2 = new BABYLON.Color4(1, .75, .24, 1); particles.minSize = .04; particles.maxSize = .22; particles.minLifeTime = .4; particles.maxLifeTime = 1.8; particles.emitRate = 140; particles.gravity = new BABYLON.Vector3(0, -1, 0); particles.start();
    },
    gizmo: () => { const manager = new BABYLON.GizmoManager(scene); manager.positionGizmoEnabled = true; manager.rotationGizmoEnabled = true; manager.scaleGizmoEnabled = true; manager.usePointerToAttachGizmos = false; if (selected) manager.attachToMesh(selected); },
    animation: () => {
      if (!selected) { setStatus('Selecciona una malla para animarla.'); return; }
      const anim = new BABYLON.Animation(`rotation-${selected.name}`, 'rotation.y', 30, BABYLON.Animation.ANIMATIONTYPE_FLOAT, BABYLON.Animation.ANIMATIONLOOPMODE_CYCLE);
      anim.setKeys([{ frame: 0, value: selected.rotation.y }, { frame: 60, value: selected.rotation.y + Math.PI * 2 }]); selected.animations = [...selected.animations, anim]; scene.beginAnimation(selected, 0, 60, true);
    },
    'physics-cannon': () => {
      if (!scene.isPhysicsEnabled()) scene.enablePhysics(new BABYLON.Vector3(0, -9.81, 0), new BABYLON.CannonJSPlugin(true, 10, CANNON));
      for (const mesh of allMeshes()) if (!mesh.physicsImpostor) mesh.physicsImpostor = new BABYLON.PhysicsImpostor(mesh, mesh.metadata.noduGeometry === 'ground' ? BABYLON.PhysicsImpostor.BoxImpostor : BABYLON.PhysicsImpostor.SphereImpostor, { mass: mesh.metadata.noduGeometry === 'ground' ? 0 : 1, restitution: .25 }, scene);
      physicsMode = 'cannon';
    },
    'physics-havok': async () => {
      havok ||= await HavokPhysics({ locateFile: filename => new URL(`./${filename}`, import.meta.url).href });
      if (!scene.isPhysicsEnabled()) scene.enablePhysics(new BABYLON.Vector3(0, -9.81, 0), new BABYLON.HavokPlugin(true, havok));
      for (const mesh of allMeshes()) if (!mesh.physicsBody) {
        const type = mesh.metadata.noduGeometry === 'ground' ? BABYLON.PhysicsShapeType.BOX : BABYLON.PhysicsShapeType.SPHERE;
        mesh.physicsAggregate = new BABYLON.PhysicsAggregate(mesh, type, { mass: mesh.metadata.noduGeometry === 'ground' ? 0 : 1, restitution: .2 }, scene);
      }
      physicsMode = 'havok';
    },
    'import-model': () => panel.querySelector('[data-3d-import]').click(),
    'export-glb': async () => {
      const glb = await BABYLON.GLTF2Export.GLBAsync(scene, 'nodustudio-scene', {
        shouldExportNode: node => !(node instanceof BABYLON.Mesh) ||
          (node.metadata?.noduExportable === true && Boolean(node.geometry?.getVerticesData(BABYLON.VertexBuffer.PositionKind)?.length))
      });
      const file = glb.glTFFiles['nodustudio-scene.glb']; if (!file) throw new Error('Babylon no generó el archivo GLB.');
      const link = document.createElement('a'); link.href = URL.createObjectURL(file); link.download = 'nodustudio-scene.glb'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setStatus('Escena exportada como GLB.');
    },
    screenshot: () => {
      const image = canvas.toDataURL('image/png');
      const link = document.createElement('a'); link.href = image; link.download = 'nodustudio-scene.png'; link.click();
    },
    stats: () => { const text = `Mallas: ${scene.meshes.length} · vértices: ${scene.getTotalVertices().toLocaleString()} · luces: ${scene.lights.length} · addons: ${ENGINE3D_ADDON_COUNT}`; panel.querySelector('[data-3d-hint]').textContent = text; setStatus(text); }
  };
  handlers['html-mesh'] = () => {
    const renderer = new BABYLON.BabylonAddons.HtmlMeshRenderer(scene);
    const html = document.createElement('div'); html.textContent = 'NoduStudio · HTML 3D'; html.style.cssText = 'padding:18px;background:#101827;color:#50e3c2;border:1px solid #50e3c2;border-radius:12px;font:700 18px system-ui';
    const mesh = new BABYLON.BabylonAddons.HtmlMesh(scene, `html-mesh-${Date.now()}`);
    mesh.setContent(html, 3, 1); mesh.position = new BABYLON.Vector3(0, 2, 0);
    return renderer;
  };
  handlers['physics-rapier'] = async () => {
    await BABYLON.RAPIER.init();
    rapierWorld ||= new BABYLON.RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const bodies = allMeshes().map(mesh => {
      const fixed = mesh.metadata.noduGeometry === 'ground';
      const descriptor = fixed ? BABYLON.RAPIER.RigidBodyDesc.fixed() : BABYLON.RAPIER.RigidBodyDesc.dynamic();
      descriptor.setTranslation(mesh.position.x, mesh.position.y, mesh.position.z);
      const body = rapierWorld.createRigidBody(descriptor);
      rapierWorld.createCollider(BABYLON.RAPIER.ColliderDesc.cuboid(
        Math.max(.05, mesh.scaling.x / 2), Math.max(.05, mesh.scaling.y / 2), Math.max(.05, mesh.scaling.z / 2)
      ), body);
      return { mesh, body };
    });
    if (!rapierObserver) rapierObserver = scene.onBeforeRenderObservable.add(() => {
      if (!rapierWorld) return;
      rapierWorld.timestep = Math.min(.032, engine.getDeltaTime() / 1000);
      rapierWorld.step();
      for (const { mesh, body } of bodies) {
        const position = body.translation();
        mesh.position.set(position.x, position.y, position.z);
      }
    });
    physicsMode = 'rapier';
    setStatus(`Física Rapier ${BABYLON.RAPIER.version()} WebAssembly activa en ${bodies.length} mallas.`);
  };
  const renderToolGroups = filter => {
    const selectedFilter = String(filter || '').toLowerCase();
    const groups = new Map();
    for (const addon of ENGINE3D_ADDONS) {
      if (selectedFilter && !`${addon.name} ${addon.category} ${addon.id}`.toLowerCase().includes(selectedFilter)) continue;
      if (!groups.has(addon.category)) groups.set(addon.category, []);
      groups.get(addon.category).push(addon);
    }
    panel.querySelector('[data-3d-addon-groups]').innerHTML = [...groups].map(([category, addons]) =>
      `<details class="engine3d-addon-group" ${selectedFilter || category === 'Modelado' ? 'open' : ''}><summary>${safe(category)} <small>${addons.length}</small></summary><div>${addons.map(addon =>
        `<button class="engine3d-addon" type="button" data-3d-addon="${safe(addon.id)}" title="${safe(addon.name)}">${safe(addon.name)}</button>`
      ).join('')}</div></details>`
    ).join('') || '<p>No hay addons que coincidan.</p>';
  };
  renderToolGroups('');
  const restore = async () => {
    for (const savedMesh of saved.meshes || []) {
      const mesh = addMesh(savedMesh.type, savedMesh.name || savedMesh.type);
      mesh.position = BABYLON.Vector3.FromArray(savedMesh.position || [0, 0, 0]);
      mesh.rotation = BABYLON.Vector3.FromArray(savedMesh.rotation || [0, 0, 0]);
      mesh.scaling = BABYLON.Vector3.FromArray(savedMesh.scaling || [1, 1, 1]);
      const mat = mesh.material;
      if (mat instanceof BABYLON.StandardMaterial && /^#[0-9a-f]{6}$/i.test(savedMesh.color || '')) mat.diffuseColor = BABYLON.Color3.FromHexString(savedMesh.color);
    }
    for (const model of saved.models || []) {
      const asset = saved.assets?.find(item => item.name === model);
      if (asset) {
        const result = await BABYLON.SceneLoader.ImportMeshAsync(null, '', new File([bytesFromBase64(asset.base64)], model), scene);
        for (const mesh of result.meshes) if (mesh instanceof BABYLON.Mesh && mesh.geometry?.getVerticesData(BABYLON.VertexBuffer.PositionKind)?.length) {
          mesh.metadata = { ...mesh.metadata, noduExportable: true };
        }
        imported.set(model, true);
      }
    }
    setupCamera(saved.camera || 'orbit');
    for (const id of saved.addons || []) if (persistentAddons.has(id)) await handlers[id]?.();
  };
  const save = async () => {
    const meshes = allMeshes().map(mesh => ({
      name: mesh.name.slice(0, 100), type: mesh.metadata.noduGeometry,
      position: mesh.position.asArray(), rotation: mesh.rotation.asArray(), scaling: mesh.scaling.asArray(),
      color: mesh.material instanceof BABYLON.StandardMaterial ? mesh.material.diffuseColor.toHexString() : '#50e3c2'
    }));
    await projects.save3d(projectId, {
      ...saved, version: 1, camera: panel.dataset.camera || 'orbit', meshes,
      models: [...imported.keys()], addons: [...new Set([
        ...(pipeline?.bloomEnabled ? ['bloom'] : []), ...(pipeline?.fxaaEnabled ? ['fxaa'] : []),
        ...(pipeline?.ssaoEnabled ? ['ssao'] : []), ...(pipeline?.grainEnabled ? ['grain'] : []),
        ...(physicsMode ? [`physics-${physicsMode}`] : [])
      ])]
    });
    saved = await projects.load3d(projectId);
    setStatus('Escena 3D guardada en el proyecto local.');
  };
  const onClick = async event => {
    const button = event.target.closest('[data-3d-addon],[data-3d-save],[data-3d-export],[data-3d-close]');
    if (!button) return;
    try {
      if (button.matches('[data-3d-close]')) { onClose(); return; }
      if (button.matches('[data-3d-save]')) { await save(); return; }
      if (button.matches('[data-3d-export]')) { await handlers['export-glb'](); return; }
      const id = button.dataset['3dAddon'];
      if (!handlers[id]) throw new Error(`El addon «${id}» no está disponible.`);
      await handlers[id]();
      if (persistentAddons.has(id)) saved.addons = [...new Set([...(saved.addons || []), id])];
      setStatus(`${ENGINE3D_ADDONS.find(addon => addon.id === id)?.name || id} activado.`);
    } catch (error) { setStatus(error?.message || 'No se pudo activar el addon 3D.'); }
  };
  const onInput = event => {
    if (event.target.matches('[data-3d-search]')) renderToolGroups(event.target.value);
  };
  const onChange = async event => {
    if (!event.target.matches('[data-3d-import]')) return;
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) { setStatus('Los modelos 3D no pueden superar 50 MB.'); return; }
    const extension = file.name.split('.').at(-1).toLowerCase();
    if (!['glb', 'gltf', 'obj', 'stl'].includes(extension)) { setStatus('Formato no compatible. Elige GLB, glTF, OBJ o STL.'); return; }
    try {
      const base64 = fileBase64(new Uint8Array(await file.arrayBuffer()));
      const name = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100)}`;
      await projects.save3dAsset(projectId, name, base64);
      const result = await BABYLON.SceneLoader.ImportMeshAsync(null, '', file, scene);
      for (const mesh of result.meshes) if (mesh instanceof BABYLON.Mesh && mesh.geometry?.getVerticesData(BABYLON.VertexBuffer.PositionKind)?.length) {
        mesh.metadata = { ...mesh.metadata, noduExportable: true };
      }
      imported.set(name, true);
      setStatus(`Modelo ${file.name} importado y guardado en el proyecto.`);
    } catch (error) { setStatus(error?.message || `No se pudo importar ${file.name}.`); }
  };
  const onResize = () => engine.resize();
  const onPick = event => { const pick = scene.pick(scene.pointerX, scene.pointerY); if (pick?.hit && pick.pickedMesh) chooseMesh(pick.pickedMesh); };
  panel.addEventListener('click', onClick); panel.addEventListener('input', onInput); panel.addEventListener('change', onChange);
  scene.onPointerObservable.add(onPick, BABYLON.PointerEventTypes.POINTERPICK);
  window.addEventListener('resize', onResize);
  await restore();
  if (!allMeshes().length) { addMesh('ground', 'Suelo'); addMesh('box', 'Cubo'); }
  engine.runRenderLoop(() => { if (!disposed) scene.render(); });
  const shutdown = () => {
    disposed = true; engine.stopRenderLoop(); panel.removeEventListener('click', onClick); panel.removeEventListener('input', onInput); panel.removeEventListener('change', onChange);
    scene.onPointerObservable.clear(); window.removeEventListener('resize', onResize);
    if (rapierObserver) scene.onBeforeRenderObservable.remove(rapierObserver);
    scene.dispose(); engine.dispose(); panel.remove();
  };
  return shutdown;
}
