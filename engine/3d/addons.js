const rows = [
  ['box', 'Modelado', 'Caja 3D'], ['sphere', 'Modelado', 'Esfera UV'], ['cylinder', 'Modelado', 'Cilindro'],
  ['plane', 'Modelado', 'Plano'], ['torus', 'Modelado', 'Toroide'], ['capsule', 'Modelado', 'Cápsula'],
  ['cone', 'Modelado', 'Cono'], ['ground', 'Modelado', 'Terreno'], ['polyhedron', 'Modelado', 'Poliedro'],
  ['knot', 'Modelado', 'Nudo toroidal'], ['pbr', 'Materiales', 'Material PBR'], ['grid', 'Materiales', 'Material de rejilla'],
  ['fire', 'Materiales', 'Material de fuego'], ['water', 'Materiales', 'Material de agua'], ['lava', 'Materiales', 'Material de lava'],
  ['sky', 'Materiales', 'Cielo procedural'], ['terrain', 'Materiales', 'Material de terreno'], ['triplanar', 'Materiales', 'Textura triplanar'],
  ['gradient', 'Materiales', 'Material degradado'], ['fur', 'Materiales', 'Material de pelo'], ['cell', 'Materiales', 'Material celular'],
  ['brick-texture', 'Texturas', 'Textura de ladrillo'], ['cloud-texture', 'Texturas', 'Textura de nubes'],
  ['fire-texture', 'Texturas', 'Textura de fuego'], ['grass-texture', 'Texturas', 'Textura de hierba'],
  ['marble-texture', 'Texturas', 'Textura de mármol'], ['noise-texture', 'Texturas', 'Ruido Perlin'],
  ['road-texture', 'Texturas', 'Textura de carretera'], ['stars-texture', 'Texturas', 'Campo de estrellas'],
  ['wood-texture', 'Texturas', 'Textura de madera'], ['orbit-camera', 'Cámaras', 'Cámara orbital'],
  ['free-camera', 'Cámaras', 'Cámara libre'], ['follow-camera', 'Cámaras', 'Cámara de seguimiento'],
  ['zoom-camera', 'Cámaras', 'Encuadrar escena'], ['hemi-light', 'Iluminación', 'Luz hemisférica'],
  ['direction-light', 'Iluminación', 'Luz direccional'], ['point-light', 'Iluminación', 'Luz puntual'],
  ['spot-light', 'Iluminación', 'Foco'], ['shadows', 'Iluminación', 'Sombras dinámicas'],
  ['environment', 'Iluminación', 'Entorno y cielo'], ['bloom', 'Postprocesado', 'Bloom cinematográfico'],
  ['fxaa', 'Postprocesado', 'Antialiasing FXAA'], ['ssao', 'Postprocesado', 'Oclusión ambiental'],
  ['grain', 'Postprocesado', 'Grano de película'], ['highlight', 'Postprocesado', 'Contorno resaltado'],
  ['gui', 'Interfaz y lógica', 'Interfaz 2D'], ['particles', 'Interfaz y lógica', 'Sistema de partículas'],
  ['gizmo', 'Interfaz y lógica', 'Gizmos de transformación'], ['animation', 'Interfaz y lógica', 'Animación de malla'],
  ['physics-cannon', 'Física', 'Física Cannon.js'], ['physics-havok', 'Física', 'Física Havok WASM'],
  ['import-model', 'Archivos y exportación', 'Importar GLB / glTF / OBJ / STL'],
  ['export-glb', 'Archivos y exportación', 'Exportar escena GLB'], ['screenshot', 'Archivos y exportación', 'Captura PNG'],
  ['stats', 'Archivos y exportación', 'Estadísticas de escena'],
  ['html-mesh', 'Interfaz y lógica', 'HTML en el espacio 3D'],
  ['physics-rapier', 'Física', 'Física Rapier WASM']
];

export const ENGINE3D_ADDONS = Object.freeze(rows.map(([id, category, name]) => Object.freeze({ id, category, name })));
export const ENGINE3D_ADDON_COUNT = ENGINE3D_ADDONS.length;
