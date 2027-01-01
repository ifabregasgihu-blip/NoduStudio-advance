# NoduStudio Suite

NoduStudio Suite reúne el Launcher, NoduStudio IDE, Graphics, Labs, AI y Sound en una aplicación web estática. Desde el Launcher se abren los productos disponibles, se revisan las novedades y se gestionan los archivos locales.

## Ejecutar

La app usa módulos JavaScript y debe servirse por HTTP (no funciona abriendo `index.html` con `file://`):

```sh
python3 -m http.server 8000
```

Abre <http://localhost:8000>. Para la configuración de Firebase, publicación y pruebas, consulta [`LEEME.md`](LEEME.md).

## Productos

- **Launcher:** catálogo, notificaciones, idioma y tema globales, preferencias, conectores informativos, sincronización manual y exportación ZIP.
- **IDE:** editor de código, ejecución, proyectos, importación/exportación, historial de versiones y herramientas de planificación. Al editar archivos de más de 200.000 caracteres, usa texto plano para evitar el coste del resaltado y del minimapa. La guía funcional y de desarrollo está en [`LEEME.md`](LEEME.md).
- **Graphics:** lienzo por capas, editor web aislado, herramientas visuales, importación/exportación, editor Fabric.js y conexión opcional con Photopea. Los puntos de recuperación incluyen el lienzo por capas y el editor web; son locales y no incluyen el documento separado de Fabric.js.
- **Labs:** auditoría multipágina, comprobaciones exportables, preflight, perfiles de release, estado de despliegues, paquetes firmados entre proyectos y herramientas locales de inventario, validación, duplicado y exportación por proyecto. Labs es **0.5.0 Alpha**; consulta [`LEEME.md`](LEEME.md) antes de publicar, importar o firmar paquetes.
- **AI:** consultas a OpenAI, Anthropic y Google con una clave API propia. Las peticiones se envían directamente al proveedor; consulta la guía para conocer el tratamiento de claves, contexto y costes.
- **Sound:** estudio multipista local en Alpha para importar, recortar, grabar y mezclar audio; ajustar volumen, panorama, filtros, reverb, eco, distorsión y fundidos; alinear clips al tempo; seleccionar, duplicar y reordenar pistas; guardar proyectos `.nodusound` localmente o como ZIP; e importar/exportar MIDI Standard (formatos 0/1, hasta cuatro pistas musicales, 64 notas por pista y 32 beats). Exporta mezclas, selecciones o pistas a WAV. Atajos: espacio reproduce/pausa, Ctrl/Cmd+S guarda localmente y Ctrl/Cmd+E exporta la mezcla. NoduStudio AI puede crear arreglos MIDI sintetizados localmente y catalogarlos; también se puede generar música con ElevenLabs Music (`music_v1`/`music_v2`), añadir el MP3 al proyecto y guardarlo en el catálogo local de AI. Para esta generación se requiere una clave de ElevenLabs guardada solo en memoria de la pestaña; el prompt y las solicitudes se envían a ElevenLabs y pueden tener coste. Las pistas grabadas y el catálogo de audio se conservan localmente en el navegador.
- **Engine:** editor y runtime local de escenas 2D con entidades, colisiones y comportamientos básicos; importa recursos gráficos y audio, obtiene audio del catálogo local de Sound, permite previsualizar en un `iframe` aislado y exporta proyectos web autónomos en ZIP. Los proyectos y recursos permanecen en el almacenamiento local.

El foro y la biblioteca son compartidos. Las conexiones externas que no estén implementadas se muestran como información y enlaces; la app no simula su autenticación.

El acceso admite Google, correo y modo sin cuenta. El Launcher ofrece selectores globales de idioma y tema; Ajustes también mantiene preferencias generales y opciones independientes del IDE y Graphics. Google Drive solo se autoriza desde Graphics tras una acción explícita para guardar una exportación PNG; iniciar sesión con Google no concede permisos de Drive.

## Experiencia y versiones actuales

El Launcher está en **1.0.17 Beta**, el IDE en **1.1.9 Beta**, Graphics en **0.8.1 Alpha**, Labs en **0.5.0 Alpha** y Engine en **0.1.0 Alpha**; cada producto conserva su ciclo de versión. La Suite conserva el principio **offline-first**: los datos de trabajo se mantienen localmente y toda sincronización de documentos sigue siendo explícita y optativa. Esta entrega añade Engine y herramientas project-scoped de Labs y Admin; el acceso administrativo no amplía permisos sobre proyectos de otros usuarios ni gestiona servicios internos. La carga de módulos se importa en paralelo pero conserva el orden secuencial de inicialización. Tras autenticarse, la aplicación abre el Launcher de inmediato, sin una pantalla de bienvenida temporizada. Desde ahí se elige un producto; los accesos del Inicio muestran el contexto correcto y las secciones internas mantienen activa la categoría correspondiente en la navegación.

El roadmap y el estado verificado de los seis hallazgos de auditoría están en [`ROADMAP.md`](ROADMAP.md). Para que el límite de comentarios funcione en producción, publica también las reglas actualizadas desde `servidor/firestore.rules` en Firebase; alojar el sitio por sí solo no actualiza las reglas remotas.
El despliegue de GitHub Pages ejecuta antes del artefacto la auditoría, los tests Node y el recorrido Chromium completo. El entorno local ya pasó ese recorrido completo sin errores de consola.

Los menús y diálogos compartidos usan semántica modal, limitan el foco al contenido abierto, admiten `Escape`, bloquean la interacción de fondo y devuelven el foco al control que los abrió. En móvil, las barras de herramientas pueden desplazarse dentro de su área sin ensanchar la página y los selectores de color de Ajustes tienen un área táctil visible. Graphics prioriza el lienzo en móvil, deja los controles y capas a continuación y permite desplazar su barra de modos sin ampliar la página. El historial de versiones ofrece una lista seleccionable cuando aún no se ha indicado un archivo. Estas mejoras y sus límites se documentan en `LEEME.md` y en **Versiones y novedades** dentro de la app; la interfaz está disponible en ocho idiomas (español y siete diccionarios de traducción).

## Sincronización y copias

En el Launcher, el panel **Sincronizador local** muestra los archivos de texto pendientes y los agrupa por proyecto. **Sincronizar todo** es una acción manual: requiere sesión, conexión y que no esté activo el modo solo local. No se suben cambios automáticamente.

**Exportar todo (ZIP)** descarga los documentos de la biblioteca de archivos del IDE, incluso si hay cambios locales pendientes. No es una copia de toda la aplicación: no incluye preferencias, credenciales, historiales/catálogos locales de AI ni el lienzo, los puntos de recuperación o el documento Fabric.js de Graphics. Para llevar un proyecto de Graphics usa **Exportar proyecto ZIP** dentro de Graphics.

Los puntos de recuperación de Graphics se guardan en este dispositivo. Conservan hasta cinco versiones del lienzo por capas y del editor web; restaurar una versión guarda primero el estado actual. No se sincronizan con Firestore ni forman parte del ZIP general del Launcher. Evita borrar los datos del sitio en el navegador si necesitas conservarlos.

## Documentación dentro de la app

- En la cabecera del Launcher, **Versiones y novedades** presenta la versión, novedades, correcciones, incidencias y trabajo en curso de cada producto disponible.
- En el acceso, **Versiones y novedades de esta versión** también resume los cambios relevantes de la experiencia compartida.
- En la pantalla principal del Launcher, **Sincronizador local** explica y ejecuta la sincronización o exportación de los archivos del IDE.
- En cualquier producto, los menús y diálogos compartidos devuelven el foco al control que los abrió al cerrarse.
- En Graphics, los controles **Crear punto de recuperación** y **Versiones guardadas** están en el panel de herramientas; el diálogo confirma antes de restaurar.
- **NoduStudio Labs** documenta la auditoría multipágina, las pruebas guardadas, la medición responsive aislada, el preflight y el historial local; exige confirmar los archivos y el destino antes de publicar.
- **Labs 0.4** amplía la calidad con suites JSON portables de comprobaciones literales; permite fijar canales, versiones SemVer, entornos y destinos en perfiles locales; guarda consultas manuales de estado y admite verificar e importar paquetes firmados en otro proyecto sin sobrescribir rutas. La confianza de firmantes requiere comparar explícitamente la huella SHA-256 por un canal independiente; las claves embebidas en ZIP no se confían automáticamente.
- Esta guía describe el alcance general. [`LEEME.md`](LEEME.md) documenta configuración, almacenamiento, desarrollo, publicación y funciones detalladas.

## Licencia y seguridad

Revisa las licencias de dependencias incluidas (por ejemplo, `vendor/Fabric-LICENSE.txt`). No publiques claves de Firebase Admin ni otras credenciales. Configura los dominios autorizados y reglas de Firestore antes de habilitar servicios de nube. Las claves BYOK de AI y las transferencias a servicios externos se describen en la ayuda de privacidad de la app y en [`LEEME.md`](LEEME.md).
