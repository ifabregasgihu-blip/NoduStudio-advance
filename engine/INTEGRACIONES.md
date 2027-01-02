# Engine: formatos y proyectos de referencia

Engine adapta formatos y patrones de seis proyectos públicos sin copiar ni empaquetar sus fuentes: conserva una implementación propia, JavaScript nativo y funcionamiento offline. Los enlaces permiten revisar los proyectos originales y sus licencias.

| Proyecto de referencia | Licencia upstream | Adaptación integrada |
| --- | --- | --- |
| [mapeditor/tiled](https://github.com/mapeditor/tiled) | El repositorio declara `NOASSERTION`; se usa solo el formato JSON público, no código de Tiled. | Capas de tiles ortogonales, objetos, colisiones por capas, imagen de tileset y comprobación de límites. |
| [deepnight/ldtk](https://github.com/deepnight/ldtk) | MIT | Importación del primer nivel JSON, máscaras IntGrid, tiles/auto-tiles y entidades tipadas. |
| [jriecken/sat-js](https://github.com/jriecken/sat-js) | MIT | Detección de colisiones poligonales con Separating Axis Theorem, implementada en el runtime de Engine. |
| [tweenjs/tween.js](https://github.com/tweenjs/tween.js) | MIT (`package.json`) | Interpolación de movimiento con easing lineal, entrada, salida y entrada/salida. |
| [goldfire/howler.js](https://github.com/goldfire/howler.js) | MIT | Mezclador local con volumen maestro, silencio y ruta Web Audio con fallback HTML audio. |
| [jagenjo/litegraph.js](https://github.com/jagenjo/litegraph.js) | MIT | Reglas de evento→acción tipadas, editables y serializadas con la escena; nunca evalúan JavaScript. |

## Compatibilidad y límites

- **Tiled:** importa `.json` ortogonal, finito, con datos de tiles en arrays JSON sin compresión y cero o un tileset embebido. Las capas `solid`, `collision` o `colision` son sólidas. Se conservan grupos de objetos rectangulares, sus tipos (`player`, `solid`, `collectible`, `hazard`, `moving`) y polígonos convexos. Los proyectos con múltiples tilesets, tilesets externos, capas infinitas, hexagonales/isométricas, datos Base64/comprimidos o flips de GID se rechazan o no se interpretan.
- **LDtk:** importa el primer nivel de un solo archivo de proyecto JSON; entiende IntGrid, tiles y auto-tiles, e identifica entidades por nombre/tipo (`PlayerStart`, `Enemy`, `Item`, etc.). El IntGrid se conserva como máscara de colisión y los auto-tiles como tiles renderizables; si un proyecto exporta niveles externos, expórtalos juntos antes de importar. Para dibujar tilesets, importa también su imagen al proyecto con el mismo nombre de archivo.
- El importador limita el archivo de mapa a 500 KB. El editor y el juego exportado limitan cada escena a 16 capas, 8.192 celdas, 64 entidades, 8 megapíxeles y 500 KB de JSON. Las imágenes de los tilesets deben estar disponibles entre los recursos locales (1,5 MB por recurso, 8 MB en total).
- Los polígonos de colisión deben ser convexos y tener entre 3 y 12 puntos relativos a la entidad. La simulación de plataformas conserva resolución de colisión descendente; el SAT se utiliza para probar el solapamiento de coleccionables, peligros y formas poligonales. Las máscaras de colisión de mapa actúan como suelo/plataformas al aterrizar, no resuelven paredes ni techos.
- Las reglas admiten hasta 16 conexiones entre eventos (`Al recoger`, `Al tocar peligro`, `Al iniciar`) y acciones (`Sumar punto`, `Reproducir sonido`, `Ocultar entidad`). No son scripts ni un editor de nodos de propósito general.
- No se descarga código ni se hacen llamadas de red durante la importación o la ejecución. La vista previa mantiene `sandbox="allow-scripts"` y Content Security Policy con `connect-src 'none'`.

Las adaptaciones son interoperabilidad y componentes acotados, no compatibilidad completa con los motores o editores upstream. Los proyectos Tiled/LDtk originales conservan su formato fuera de las funciones expresamente indicadas.

## Estudio 3D Babylon.js

El estudio 3D y los proyectos exportados usan un bundle local de Babylon.js 9.40.0 (paquetes `core`, `addons`, `gui`, `loaders`, `materials`, `post-processes`, `procedural-textures` y `serializers`). El catálogo de la app contiene 57 herramientas. La física integra `@babylonjs/havok` 1.3.14, Rapier 0.21.0 y Cannon.js 0.20.0; esbuild 0.28.2 genera el bundle. Las versiones exactas y sus avisos legales están en `package-lock.json` y `vendor/engine3d/THIRD-PARTY-NOTICES.txt`.

Los paquetes Babylon.js se publican bajo Apache-2.0; Havok y Cannon.js, bajo MIT; Rapier, bajo Apache-2.0; y esbuild, bajo MIT. La distribución incluye los textos de licencia disponibles en cada paquete, junto al runtime y el binario Havok WASM. El bundle no carga código desde CDN.

Se importan modelos GLB, glTF, OBJ y STL en archivos individuales de hasta 50 MB (200 MB de modelos por proyecto), y se exportan escenas como GLB. Los glTF que necesitan recursos externos deben convertirse a GLB o incorporar esos recursos en el propio archivo; se importa un archivo por operación. El ZIP de Engine admite hasta 256 MB y añade `game3d.html`, las escenas del proyecto, modelos, runtime y avisos. Límites, reconstrucción y extensión del catálogo se explican en [`3d/README.md`](3d/README.md).
