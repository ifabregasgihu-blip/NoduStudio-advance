# Estudio 3D de Engine

El estudio 3D se ejecuta dentro de NoduStudio Engine y usa Babylon.js 9.40.0. El bundle se sirve desde `vendor/engine3d/`, no desde un CDN; el estudio y los proyectos exportados funcionan sin descargar librerías durante su uso.

## Herramientas

El catálogo contiene 57 acciones agrupadas en modelado, materiales, texturas procedurales, cámaras, iluminación, postprocesado, interfaz y lógica, física, e importación/exportación. Incluye geometrías básicas, once materiales, nueve texturas, cámaras orbital/libre/de seguimiento, luces y sombras, efectos visuales, GUI, partículas, gizmos, animación, estadísticas y captura PNG. Para física se incluyen Cannon.js, Havok y Rapier. Busca por nombre, categoría o identificador; las categorías se pueden plegar y solo Modelado comienza abierto para mantener el panel manejable. Los botones y controles táctiles tienen al menos 44 px de altura. Los cambios de escena se guardan en el proyecto local; los modelos importados quedan en `3d-assets/`.

## Formatos y límites

- Importa GLB, glTF, OBJ y STL. Los glTF con recursos externos deben convertirse a GLB o incorporar los recursos en el propio archivo; la importación admite un archivo por operación.
- Cada modelo puede ocupar hasta 50 MB y un proyecto admite hasta 200 MB de modelos. Una escena guarda hasta 512 mallas, 64 modelos y 100 ajustes/addons.
- Exporta la escena visible como GLB. El exportador excluye las mallas auxiliares de controles, gizmos e interfaz que no representan geometría del proyecto.
- La descarga ZIP de un proyecto Engine admite hasta 256 MB e incluye escena 2D/3D, archivos del proyecto, runtime WebGL, Havok WASM y avisos de terceros. El ZIP independiente conserva también los modelos importados.

## Reconstruir el bundle

Se requiere Node.js compatible con las dependencias del proyecto:

```sh
npm ci
npm run build:engine3d
```

Las versiones exactas de Babylon.js, Havok, Rapier, Cannon.js y esbuild están fijadas en `package-lock.json`. El bundle generado y `HavokPhysics.wasm` se versionan para que GitHub Pages y la ejecución offline no necesiten construir ni acceder a un CDN. `THIRD-PARTY-NOTICES.txt` distribuye las licencias y avisos incluidos en los paquetes.

Babylon.js, sus paquetes de loaders/materiales/GUI y esbuild se distribuyen bajo Apache-2.0 o MIT según el paquete; Havok y Cannon.js usan MIT y Rapier usa Apache-2.0. Consulta el archivo de avisos incluido con el bundle para los textos completos y las dependencias exactas.

## Extender el catálogo

Añade una fila con ID único a `engine/3d/addons.js`, implementa su acción en `engine/3d/studio.js` y amplía la exportación/persistencia solo si el estado debe sobrevivir al cierre del estudio. Si se importa un loader nuevo, impórtalo explícitamente en `studio.js`, añádelo a la entrada de `accept` y a la validación del proyecto, verifica las licencias y reconstruye el bundle. Actualiza también las rutas offline de `sw.js`.
