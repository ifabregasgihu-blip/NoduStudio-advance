# NoduStudio Suite Launcher — cómo ejecutar y cómo está organizado

NoduStudio Suite Launcher integra el IDE completo dentro de una aplicación: acceso → tarjetas de productos → NoduStudio IDE, NoduStudio Graphics, NoduStudio Labs y NoduStudio AI. El IDE mantiene sus propias funciones y rutas; Graphics ofrece edición visual por capas y diseño web; Labs analiza, prueba y publica proyectos web; AI conecta modelos con BYOK. Graphics y AI conservan ajustes por producto y se conectan con otras áreas solo cuando corresponde. El Launcher centraliza notificaciones, idioma y tema; el foro y la biblioteca se comparten entre productos. Sound sigue como producto próximo. El inicio de sesión Firebase existente se usa desde el acceso central.

La versión pública anterior del IDE permanece en [NoduStudio Web](https://srshadowmaw.github.io/NoduStudio-web/); esta fuente integra el IDE y el Launcher.

**Versión del Launcher: 1.0.11 Beta.** El Launcher tiene versionado independiente del IDE y reúne las notificaciones del servicio Social y de los módulos que publiquen avisos. En **Sincronizador local**, los cambios pendientes de archivos se agrupan por proyecto. **Sincronizar todo** ejecuta la sincronización manual con Firestore y requiere sesión activa, conexión y modo nube; nunca se sube nada automáticamente. **Exportar todo (ZIP)** descarga los documentos de la biblioteca local del IDE, incluidos los cambios aún pendientes; no es una copia integral de Graphics, AI ni de las preferencias del navegador. Incluye un centro de más de 30 conectores con portales oficiales y requisitos documentados; el catálogo no autentica ni conecta cuentas por sí mismo. Google Drive es la primera conexión con OAuth real y se autoriza solo tras una acción explícita; el acceso normal con Google no pide permisos de Drive. Abre **Versiones y novedades** desde su cabecera para consultar los cambios, correcciones, incidencias conocidas y trabajo en curso de cada producto. Los productos que aún están en preparación no muestran una versión ni notas inventadas. Los selectores de idioma y tema usan iconos SVG compartidos desde el acceso y el Launcher.

### Novedades del Launcher 1.0.11
- IDE 1.1.9: arranque y almacenamiento local más coherentes; documentos de Firestore medidos por bytes serializados UTF-8.
- El límite diario de comentarios ahora se valida con una transacción atómica y reglas de Firestore, no con un contador local manipulable.
- Las importaciones de módulos se paralelizan sin cambiar el orden de inicialización. La expansión a inicialización paralela queda sujeta a mediciones y dependencias explícitas.

### Novedades del Launcher 1.0.10
- IDE 1.1.8: apertura de documentos serializada, salvaguarda de cambios pendientes y descarte de resultados obsoletos.
- Archivos mayores de 200.000 caracteres en modo de texto plano para evitar trabajo innecesario de resaltado y minimapa.
- Búsqueda global con índice ligero por palabras y líneas y límite de 200 resultados.
- Pestañas accesibles con navegación por teclado, estado seleccionado y cierre independiente.

### Novedades del Launcher 1.0.9
- La sesión entra directamente al Launcher, sin esperar una pantalla de bienvenida artificial.
- El historial sin archivo seleccionado presenta una lista para escoger el documento; el acceso rápido de IA abre NoduStudio AI.
- Los menús y diálogos compartidos contienen el foco, se cierran con `Escape`, bloquean el fondo y lo devuelven a su activador. Se mejora el tamaño de los controles táctiles principales.
- Los selectores de color de Ajustes tienen un tamaño táctil visible en pantallas móviles.
- En móvil, el IDE conserva sus barras desplazables dentro de la pantalla; el cambio de caché del service worker entrega la interfaz actualizada.
- Si falla el envío del correo de verificación, el mensaje indica que la cuenta existe y cómo volver a solicitar el correo. La confirmación de borrado incorrecta ya no termina sin explicación.
- Estas mejoras están disponibles en español, inglés, francés, alemán, italiano, japonés, portugués y chino.

### Novedades del Launcher 1.0.8
- NoduStudio Labs: análisis de proyectos web, vista previa aislada, informe opcional para NoduStudio AI y publicación confirmada a Netlify o GitHub Pages.
- El menú de acciones del IDE permite abrir en Labs el proyecto del archivo actual.
- Interfaz y mensajes de Labs disponibles en los ocho idiomas de la Suite (español y siete diccionarios de traducción).

### Novedades del Launcher 1.0.7
- El Launcher identifica archivos locales pendientes de sincronización, los agrupa por proyecto y ofrece sincronización manual o exportación completa a ZIP.

### Novedades del Launcher 1.0.6
- El editor Fabric.js de Graphics permite deshacer y rehacer hasta 30 cambios, mediante botones o `Ctrl/Cmd+Z`, `Ctrl/Cmd+Y` y `Ctrl/Cmd+Shift+Z`.

### Novedades del Launcher 1.0.5
- Graphics incorpora un modo de edición avanzada local con Fabric.js 7.4.0 (paquete de navegador MIT): texto, formas, dibujo libre, imágenes, selección, transformación, guardado independiente y exportación/importación como capa.
- Photopea se integra como editor web opcional. Solo se carga al abrir su modo; al elegir una imagen se transfiere al servicio externo y se puede devolver el resultado como capa PNG. Requiere conexión a Internet.

### Novedades del Launcher 1.0.4
- Google Drive se autoriza a demanda mediante el proveedor Google de Firebase Auth y el permiso mínimo `drive.file`; Graphics permite subir una exportación PNG. El token vive solo en memoria y caduca en esta pestaña; no se implementan sincronización ni lectura/listado de Drive.
- Graphics añade degradados lineales con color final persistente y exportación JPEG/WebP además de PNG/SVG/ZIP. JPEG usa fondo blanco; SVG conserva las capas rasterizadas.
- Para habilitar Drive, activa Google Drive API en el proyecto Google Cloud vinculado a Firebase y autoriza el dominio de la app en Firebase Authentication y OAuth. La autorización puede requerir que la cuenta reconsienta; en la PWA instalada de iOS debe abrirse la app en el navegador.

**Versión del IDE: 1.1.9 Beta.** Mantiene las funciones del planificador, las notas locales y el creador de presentaciones de la versión anterior. Refuerza la inicialización de módulos, fija el backend local elegido tras un timeout, mide los documentos Firestore por tamaño serializado UTF-8 y reemplaza el límite de comentarios cliente por validación atómica en reglas de servidor. Las importaciones de módulos se hacen en paralelo, manteniendo el orden de inicialización existente.

### Novedades del IDE 1.1.9
- El watchdog de la página ya no presenta como fallo terminal una inicialización que sigue en curso; el timeout por módulo aborta su señal y no registra API o rutas cuando vence.
- IndexedDB que responde tarde se cierra si la sesión ya cambió al respaldo en memoria; no se mezclan escrituras entre backends.
- El límite de subida a Firestore considera los bytes UTF-8 del documento serializado y deja margen bajo el máximo del servicio.
- Las reglas requieren que comentario y contador diario se creen/actualicen en la misma transacción. Publica `servidor/firestore.rules` en Firebase para aplicar el límite en producción.
- El test de humo importa las versiones actuales del Launcher, en vez de fijar una versión antigua.

### Novedades del IDE 1.1.8
- Corrige la concurrencia al cambiar de archivo: guarda una instantánea del texto activo, serializa las solicitudes y descarta la respuesta antigua.
- Añade comparación del texto persistido antes de marcar el archivo como Guardado.
- Omite resaltado, números de línea y minimapa por encima de 200.000 caracteres.
- Añade indexación ligera de líneas y palabras para búsquedas globales literales; las expresiones regulares usan el recorrido directo.
- Convierte las pestañas en controles accesibles con navegación por flechas, Home, End y botón de cierre independiente.
- Separa búsqueda, coordinación de documentos y navegación de pestañas en módulos independientes.

### Novedades del IDE 1.1.7
La navegación resalta la categoría que contiene las rutas secundarias (proyectos, papelera, historial, planificador, fragmentos y publicaciones) y los diálogos compartidos administran el foco para teclado y lectores de pantalla. El acceso autenticado abre el Launcher sin una espera de progreso fija. El historial sin identificador muestra una lista de archivos; al abrirlo desde el IDE con un archivo activo, se conserva la vista comparativa de ese archivo. En móviles, la barra de herramientas del editor se desplaza dentro de sus límites sin provocar desplazamiento horizontal de toda la aplicación.

### Robustez del editor
El cambio de archivo guarda una instantánea del texto actual antes de leer otro documento, serializa las aperturas y descarta resultados de solicitudes antiguas. Si falla el guardado, el editor conserva el documento abierto y avisa en pantalla. Las pestañas son botones accesibles con estado seleccionado y navegación por flechas, `Home` y `End`; cerrar una pestaña tiene un botón independiente.

Los documentos de más de 200.000 caracteres siguen siendo editables, pero el editor cambia a texto plano y omite el cálculo de números de línea y del minimapa para reducir trabajo en cada edición. La búsqueda global mantiene un índice ligero por palabras y líneas. Las consultas literales reutilizan candidatos del índice y las expresiones regulares conservan el recorrido completo como respaldo. El índice se actualiza con el texto activo y al cargar las búsquedas, y conserva el límite de 200 resultados. La búsqueda, la coordinación de aperturas y la navegación de pestañas viven en módulos independientes para facilitar pruebas y evolución.

**Versión de Graphics: 0.8.1 Alpha.** En móvil, el lienzo aparece antes que los controles y las capas; la barra de modos se desplaza independientemente, sin ensanchar la página, y los controles principales tienen objetivos táctiles mayores. En el panel de herramientas, **Crear punto de recuperación** guarda una versión del lienzo por capas y del editor web; **Versiones guardadas** permite revisarlas y restaurar una tras confirmar. Se conservan hasta cinco versiones (con un límite interno de almacenamiento); al restaurar, Graphics guarda primero el estado actual. También crea puntos antes de reemplazar el lienzo al crear uno nuevo, cargar un ejemplo o importar un proyecto ZIP. Los puntos se guardan localmente en este navegador: no se sincronizan con Firestore ni se incluyen en **Exportar todo (ZIP)** del Launcher. El documento independiente de Fabric.js tampoco forma parte de estos puntos. El guardado automático del lienzo y del editor web sigue activo e indica la hora del último guardado. Graphics también incluye edición por capas, selección y movimiento de píxeles, opacidad, tipografías, formas rellenas, modos de fusión, filtros, zoom y ajustes propios. Las imágenes PNG generadas en NoduStudio AI se pueden abrir como capas editables. La biblioteca contiene ejemplos visuales importables; el editor web incluye HTML/CSS, vista previa aislada y Tailwind CSS opcional. Se puede importar/exportar PNG, JPEG, WebP, SVG y proyectos ZIP; también guardar exportaciones PNG nuevas en Google Drive después de autorizarlo expresamente. Los degradados lineales tienen color final configurable. El modo Fabric.js ofrece edición de objetos local y conserva su documento separado del lienzo por capas; puede añadir su imagen final como una capa. El modo Photopea envía la imagen elegida al editor externo y vuelve a Graphics como capa PNG. Las creaciones se guardan en proyectos del IDE mediante `engine/apis/graphics.js`. La exportación SVG conserva las capas como imágenes rasterizadas; no se importan archivos PSD en el editor integrado. `Ctrl/Cmd+Z` deshace y `Ctrl/Cmd+Y` rehace las acciones recientes.

### Novedades de Graphics 0.8.1
- En pantallas móviles, se puede empezar directamente en el lienzo; herramientas, exportación y capas quedan después.
- La barra de modos se desplaza dentro de sí misma y los controles de dibujo y los selectores de color tienen un área táctil mayor.
- El cambio está disponible en los ocho idiomas y no altera los ajustes ni documentos guardados.

**Versión de NoduStudio Labs: 0.5.0 Alpha.** Además de las capacidades de análisis y publicación descritas abajo, Labs puede exportar e importar las comprobaciones literales de un proyecto como JSON versionado. La importación valida estructura, límites y rutas existentes, y las reglas continúan ejecutándose al analizar y al revisar una publicación; no se ejecuta código de suite arbitraria. El inventario de cada proyecto web muestra archivos, tamaños y estado de escena, y permite abrir Engine, duplicar el proyecto o exportarlo como ZIP. La pestaña **Proyectos locales** de `/#admin` ofrece estas mismas acciones sobre los proyectos locales visibles en este dispositivo; no consulta proyectos de otras cuentas ni administra infraestructura de NoduStudio.

**NoduStudio Engine 0.3.0 Alpha:** crea juegos 2D con importación Tiled/LDtk, SAT, easing y reglas tipadas; añade un estudio Babylon.js 3D con **57 herramientas/addons** para modelado, materiales, texturas procedurales, cámaras, iluminación, postprocesado, GUI, animación y física Cannon/Havok/Rapier. Las categorías se pueden plegar y buscar; los controles táctiles tienen objetivos amplios. Importa GLB/glTF/OBJ/STL y exporta GLB. Las librerías se distribuyen en un bundle local Apache-2.0/MIT, sin descargas desde CDN durante el uso. Cada modelo ocupa hasta 50 MB y un proyecto admite hasta 200 MB; la exportación ZIP admite hasta 256 MB e incluye el runtime WebGL y avisos de licencias. Las escenas 3D se guardan por proyecto en este dispositivo. Consulta [`engine/3d/README.md`](engine/3d/README.md) para reconstrucción, límites y licencias.

**Canales y entrega controlada:** cada proyecto puede conservar hasta 20 perfiles locales con nombre, proveedor, destino, entorno (`production`, `staging` o `preview`), canal (`stable`, `beta` o `preview`) y versión SemVer. Los perfiles no guardan credenciales. Las etiquetas no crean por sí mismas aislamiento en Netlify o GitHub Pages: configura destinos distintos (por ejemplo, Site IDs de Netlify separados o repositorios GitHub separados) para separar entornos. Una publicación con versión se bloquea si el proveedor del perfil no coincide con el proveedor de destino elegido o si se intenta publicar el canal `preview` en `production`.

**Confianza e integridad:** el verificador clasifica el firmante de un paquete como desconocido, confiable, revocado o inválido. Para confiar en una huella SHA-256, compárala por un canal independiente y confirma esa comprobación; la clave pública que viene dentro del paquete solo sirve para verificar la firma y no prueba identidad. Revocar una huella bloquea la importación; eliminarla borra el estado local de confianza y revocación. Esta lista reside solo en el dispositivo y no representa una autoridad central.

Cuando un ZIP tenga firma e integridad válidas y el firmante esté confiado localmente, **Importar al proyecto seleccionado** permite distribuir sus archivos a otro proyecto web. La operación exige confirmación, revisa de nuevo la huella, restringe la importación a hasta 500 archivos / 8 MB de texto UTF-8 sin NUL y rechaza el paquete entero si alguna ruta ya existe; no sobrescribe ni añade parcialmente archivos. Los binarios no son compatibles con el almacenamiento textual del IDE.

**Operaciones:** el historial de publicaciones conserva hasta tres copias por proyecto. **Consultar estado** vuelve a pedir una credencial temporal, consulta el proveedor y registra localmente solo el estado resumido, un detalle breve y, si corresponde, un enlace HTTPS sin credenciales, parámetros de consulta ni fragmentos. No hay sondeo en segundo plano, credenciales persistentes ni modificación automática de configuración del proveedor.

**Versión de NoduStudio Labs 0.3.0 Alpha (base de esta entrega):** selecciona un proyecto web creado en el IDE para revisar referencias locales HTML/CSS/JS, páginas HTML que no se alcanzan desde `index.html`, fragmentos de URL rotos, ids repetidos, controles sin etiqueta, título, idioma, viewport, rutas, tamaños y posibles secretos. La revisión sigue siendo estática: no ejecuta compiladores, código del servidor ni servicios de backend; las comprobaciones de accesibilidad son básicas, no una certificación. En **Pruebas guardadas del proyecto** se pueden guardar hasta 20 reglas de texto por proyecto: requieren que un archivo contenga una cadena literal o que no contenga otra. Se ejecutan al analizar y al revisar una publicación; no ejecutan scripts ni suites arbitrarias.

La vista previa usa el ejecutor aislado existente del IDE y sus restricciones de red/enlaces. Los controles **Móvil**, **Tablet** y **Escritorio** ajustan el ancho real del iframe. Labs informa el desbordamiento horizontal medido y los errores/avisos de su consola. Es una señal dinámica útil para encontrar problemas de layout, no reemplaza pruebas en dispositivos reales ni garantiza accesibilidad. La prueba se realiza dentro del iframe aislado; los archivos del proyecto no se envían a un servicio externo por estas mediciones.

Antes de cada publicación, el **preflight** vuelve a analizar el proyecto y presenta proveedor, destino, tamaño, inventario completo de archivos y avisos. Requiere confirmar que se revisó el contenido/destino y que se entiende que la publicación puede ser pública y sustituir contenido existente. Justo antes de subir, Labs vuelve a analizarlo y bloquea la operación si los archivos o hallazgos cambiaron desde esa revisión. Se permite publicar solo si no hay errores bloqueantes. Labs admite hasta 500 archivos y 8 MB de contenido en el análisis y Netlify; la integración directa con GitHub Pages limita cada publicación a 6 MB. Los límites de la plataforma también pueden aplicar.

Para Netlify se requiere un Personal access token con acceso al sitio o permiso para crear uno. La creación del sitio no publica los archivos; conserva su Site ID y confirma por separado la publicación. Para GitHub Pages se necesita un token con acceso de escritura al repositorio y permisos para leer/configurar Pages. Labs crea o actualiza una rama `gh-pages` reemplazando el árbol de archivos de esa rama y luego configura Pages para servirla cuando sea posible. Esto no modifica otras ramas; sin embargo, reemplaza el contenido existente de `gh-pages`. Si el repositorio ya publica Pages con GitHub Actions, Labs no cambia esa configuración y muestra un aviso: la rama puede quedar actualizada pero el flujo de Pages requiere configuración manual.

Los dos proveedores publican sitios que pueden ser accesibles públicamente: revisa los archivos y el destino antes de confirmar. Los tokens solo viven en memoria mientras se usan, no se guardan ni se envían a NoduStudio; se recomienda crear tokens de alcance mínimo y revocarlos después. La publicación directa depende del acceso desde el navegador y puede fallar por permisos, límites de API, CORS o políticas del proveedor.

En cada proveedor, **Consultar estado y ajustes** vuelve a pedir un token y consulta el último despliegue, dominio y estado disponibles por API. Netlify muestra el enlace de despliegue/previsualización y el sitio de producción; GitHub Pages muestra el estado, la rama y si HTTPS está forzado. Los enlaces a dominios/DNS, variables de entorno y secretos llevan al panel oficial: Labs no lee, configura ni guarda esos valores. Netlify requiere SHA-1 como identificador de contenido en su API de despliegue; ese uso de protocolo no es una función de seguridad de Labs. En GitHub Actions, un run `action_required` sin jobs puede necesitar aprobación manual desde Actions; Labs no aprueba workflows.

**Integridad, firmas y licencias:** **Firmar y descargar paquete ZIP** crea un manifiesto con rutas, tamaños y SHA-256 de los archivos de texto del proyecto web seleccionado, lo firma con ECDSA P-256 y añade el manifiesto firmado al ZIP. **Verificar paquete** vuelve a calcular cada hash y verifica la firma, detectando cambios, archivos omitidos y archivos añadidos. SHA-256 comprueba integridad; la firma vincula el manifiesto a una clave pública. La huella que se muestra debe compararse con una fuente confiable independiente: una clave incluida en el propio ZIP no demuestra la identidad del firmante.

La clave privada se genera localmente, se cifra al exportarla con AES-GCM y una contraseña de al menos 12 caracteres (derivada con PBKDF2-SHA-256), y solo se desbloquea en memoria mientras Labs está abierto. NoduStudio no recibe ni almacena esa clave; quien la crea debe guardar una copia segura del archivo `.nskey` y recordar su contraseña. Perderlos impide firmar con esa identidad. Usa la app en un origen HTTPS con Web Crypto disponible.

El panel **Licencia firmada** genera y verifica un JSON firmado con producto, titular, permisos y fecha de expiración opcional. Es un documento portátil que puede verificarse con la clave pública incluida y su huella; Labs no lo conecta a un servidor de licencias ni lo impone dentro de otros productos. No evita por sí mismo la copia ni la modificación de una app que no implemente su verificación. La fecha de expiración depende del reloj del verificador, por lo que no equivale a una autorización en línea.

El **Historial de publicaciones** guarda en el almacenamiento local de este navegador hasta tres snapshots recientes por proyecto (con un máximo conjunto de 12 MB por proyecto). No se sincronizan, no forman parte del ZIP del Launcher y pueden desaparecer si se borran los datos del sitio o el navegador aplica límites de almacenamiento. Si el navegador no puede guardar el snapshot, Labs indica que la publicación sí se completó pero que no se pudo guardar la copia. **Redesplegar esta versión** primero vuelve a revisar archivos y destino, pide confirmación y solicita un token nuevo; nunca conserva credenciales. La restauración vuelve a publicar la copia en el destino de origen, no elimina el historial de GitHub ni deshace commits. El botón **Revisar informe con NoduStudio AI** comparte únicamente el nombre del proyecto y las incidencias del análisis, no el código fuente; la consulta queda preparada en AI y solo se envía cuando el usuario la revisa y la confirma. Desde el menú ⋯ del IDE se puede abrir Labs para el proyecto del archivo actual.

### Novedades de NoduStudio Labs 0.4.0
- La confianza en firmantes ahora es local y explícita: comparación independiente de huellas, revocación y bloqueo de paquetes revocados/desconocidos.
- Los paquetes firmados se pueden importar entre proyectos web después de verificar firma e integridad y confiar en el firmante; se rechazan binarios, rutas existentes y paquetes fuera de límites.
- Las comprobaciones literales se exportan e importan como suites JSON validadas para reutilizarlas entre proyectos.
- Los perfiles guardan proveedor, destino, entorno, canal y versión SemVer sin tokens; la metadata de release se integra en la verificación criptográfica de paquetes.
- Las consultas de estado de despliegue son explícitas, vuelven a pedir credenciales y guardan una nota de estado redactada en el historial local.

### Novedades de NoduStudio Labs 0.3.0
- El estado de Netlify y GitHub Pages ahora incluye el último estado de despliegue y accesos al panel oficial de previews, dominio/DNS y variables/secrets.
- Los paquetes del proyecto pueden llevar un manifiesto firmado con hashes SHA-256 y verificarse después; el firmante ECDSA P-256 descarga su clave cifrada y conserva el control de la contraseña.
- Se pueden crear y verificar licencias firmadas independientes. No se presenta la firma como prueba de identidad ni como DRM.
- Los textos nuevos están traducidos en español, inglés, francés, alemán, italiano, portugués, japonés y chino.

### Novedades de NoduStudio Labs 0.2.0
- El grafo multipágina señala páginas sin acceso desde `index.html`, fragmentos locales inexistentes, ids duplicados y controles de formulario sin etiqueta.
- Las reglas de proyecto guardadas buscan texto literal en archivos y se aplican cada vez que se analiza; un fallo bloquea la publicación.
- La vista previa se ejecuta a 375, 768 px o el ancho disponible y muestra la medición de desbordamiento horizontal y avisos/errores de consola.
- El preflight enumera archivos y tamaño y verifica que el contenido no haya cambiado antes de publicar.
- El historial local conserva hasta tres snapshots (12 MB conjuntos por proyecto), vuelve a analizar antes de restaurar y pide un token nuevo. Las credenciales nunca se guardan.
- Las nuevas vistas y mensajes están traducidos en los ocho idiomas.

**Versión de NoduStudio AI: 0.2.0 Alpha.** BYOK conecta directamente con OpenAI, Anthropic (Claude) o Google (Gemini); el proveedor y el modelo se configuran por producto. La clave se mantiene en memoria de la pestaña. La generación de imágenes usa OpenAI Images y la clave de OpenAI; las imágenes se guardan como PNG en el catálogo local por módulo y el catálogo global, y se pueden abrir en Graphics como una nueva capa. Los catálogos reúnen las creaciones del IDE, Graphics y AI de este dispositivo. Las consultas completadas se guardan localmente en el historial y el catálogo; cada petición puede incluir contexto del IDE o Graphics solo tras elegir ese módulo. Una respuesta del catálogo solo se convierte en archivo del IDE mediante una acción explícita.

**Conectores y capacidades:** el Launcher enlaza a más de 30 servicios de código, diseño, comunicación, productividad, nube, datos, pagos, publicación, audio e IA. Las fichas dirigen a documentación y portales oficiales e indican si requieren OAuth, tokens o backend. Esta versión estática no autentica servicios ni guarda credenciales externas; no se deben introducir tokens en la app.

### Novedades de 1.1.3 Beta
- **Inicio renovado como panel de trabajo:** continuar con el archivo abierto más reciente, crear o importar proyectos y acceder a Mis proyectos. Se excluye `.nodustudio.json` de la lista de archivos recientes.
- **Acceso rediseñado y adaptable** para móvil y escritorio. Se mantienen los flujos existentes de Google, correo, registro, recuperación de contraseña y modo sin cuenta.
- **Preferencias respetadas:** temas, modo Simple, Zen y movimiento reducido.
- **Novedades de versión:** el IDE mantiene su panel en Inicio y el Launcher muestra las fichas de cada producto en `#/novedades`. La versión del IDE está en `main.js` (`VERSION`) y sus notas en `interfaz/ui.js` (`TABLERO_VERSION`); la versión y notas del Launcher están en `lanzador.js` (`LAUNCHER_VERSION` y `LAUNCHER_CHANGES`).
- **Verificación de esta entrega:** pruebas de base, IDE, ejecución, SQL y creador (294 comprobaciones); auditoría de 7 diccionarios de traducción y 20 módulos activos, sin errores ni avisos.

### Novedades de 1.1.4 Beta
La app incorpora transiciones breves al cambiar de sección y entre las vistas del acceso, y mantiene el correo al alternar entrar/crear cuenta. La preparación tras el login ahora es propia de Suite, dura **1,4 segundos** y no carga ni simula la preparación del IDE; el modo sin cuenta entra directamente. Se respeta el ajuste de movimiento reducido y `prefers-reduced-motion`.

### Novedades de 1.1.5 Beta
El asistente de IA permite conectar las API de OpenAI, Anthropic (Claude) y Google (Gemini) con una clave elegida por el usuario. La clave y la conversación reciente viven en memoria de la pestaña; el historial de consultas y el catálogo se guardan localmente en este dispositivo. Las peticiones se envían directamente al proveedor y nunca a Firebase/Firestore. El código del IDE o Graphics solo se comparte cuando se selecciona explícitamente el módulo para una consulta. El código de la app puede acceder a la clave mientras esté activa, así que se recomienda restringirla y revocarla si se expone. La API se factura por separado de las suscripciones web y a la cuenta del usuario; el acceso directo desde navegador también depende de las políticas CORS del proveedor.

## 1. Ejecutar la app (IMPORTANTE)
La app usa módulos de JavaScript (`import`). **Los navegadores no los cargan con doble clic (`file://`)**: la pantalla se queda en
"Cargando…" o muestra "La app no ha arrancado". Hay que servirla por HTTP:
- **Versión publicada anterior del IDE:** https://srshadowmaw.github.io/NoduStudio-web/ (no incluye el Launcher).
- **En local:** dentro de la carpeta ejecuta `python3 -m http.server 8000` (o `npx serve`) y abre http://localhost:8000
- **Alojamiento alternativo:** Netlify también puede servir la app; despliega los archivos estáticos y configura Firebase para autorizar el dominio correspondiente.
- **Dentro de otro editor con vista previa (srcdoc/iframe):** tampoco funciona: los archivos relativos no se encuentran.

## 2. Si algo falla
1. Abre la consola del navegador (F12). El arranque explica el problema en pantalla y en la consola.
2. Desde la consola puedes inspeccionar la app: `__app.use('datos').status()`, `__app.use('idiomas').faltan()` (textos sin traducir), `__app.routes`.
3. Antes de subir cambios, ejecuta la verificación documentada en `herramientas/pruebas/LEEME.md` (instalación reproducible, auditoría y todas las pruebas Node).

## 3. Estructura (27 módulos activos y la librería ZIP)
- Raíz: `index.html` · `styles.css` · `main.js` (arranque, rutas, bus) · `lanzador.js` (Launcher y tarjetas) · `sw.js` (sin conexión) · `manifest.json` · `_redirects` · `_headers`
- `plataforma/` datos (local + nube) · notificaciones (panel global y avisos de módulos) · zip (crear y leer ZIP, sin dependencias)
- `cuenta/` cuenta (acceso y perfil) · legal (privacidad, términos, cookies, FAQ)
- `ia/` asistente BYOK para APIs de OpenAI, Claude y Gemini; claves solo en memoria
- `interfaz/` ui (navegación, menús, diálogos) · temas · idiomas (+ `i18n/` 7 diccionarios; español base) · movil
- `editor/` ide · lenguajes · insertar · minimapa (librería)     `graphics/` editor visual, Fabric.js local, Photopea web y editor web     `labs/` diagnóstico, vista previa, publicación web y utilidades locales por proyecto     `engine/` editor/runtime 2D y APIs de proyectos, Graphics y Labs
- `ejecucion/` ejecutar     `proyectos/` archivos · versiones · plazos · planificador local
- `comunidad/` muro-foro     `biblioteca/` recursos (+ `datos/ejemplos.js`)     `negocio/` admin-moderacion (panel de administradores)     `ayuda/` comentarios (comentarios y reportes de problemas)
- `servidor/` reglas e índices de Firestore (se publican en Firebase, no en Netlify)
- `herramientas/` auditar.mjs · firestore-falso.js · pruebas/ (ver su LEEME)
- `MODULES` en `main.js` = lo que se carga. `PROXIMOS` = planificado (fase 2: equipo, publicar, chat, marketplace, IA, pagos…).

### Graphics, Engine y notificaciones
- En Graphics, la vista **Diseño gráfico** edita imágenes en capas; **Diseño web** ofrece HTML/CSS en vivo. Tailwind se carga desde CDN solo si se activa y requiere conexión. La vista previa usa un `iframe sandbox` sin acceso al origen de la app.
- **Exportar proyecto ZIP** empaqueta las capas PNG y el espacio web; **Importar archivo ZIP** restaura ese formato con límites de tamaño y validación de rutas e imágenes. PNG/SVG siguen disponibles como exportaciones planas.
- Los recursos SVG y las páginas web se guardan en el proyecto activo. `engine/engine.js` registra APIs separadas para Graphics, Labs y proyectos; Engine guarda `scene.json`, `assets.json` y sus metadatos en el proyecto web local.
- Engine genera una vista previa aislada y un `index.html` autónomo al exportar un proyecto Engine; la Content Security Policy bloquea conexiones de red. El editor y runtime comparten el esquema de escena validado.
- Un módulo puede publicar una notificación local compartida mediante `app.bus.emit('notif:publish', { modulo, texto, ruta })`; el Launcher agrega esos avisos y las notificaciones existentes de Social.
- El foro y la biblioteca de ejemplos son los módulos compartidos `muroforo` y `recursos`, enlazados desde Graphics; no se duplican ni crean comunidades separadas por producto.

## 4. Añadir un módulo
1. Crear el archivo con `export default { name, deps, init(app){ return api }, routes:{ ruta(el,ctx,app){} } }`.
2. Mover su línea de `PROXIMOS` a `MODULES` en `main.js` y añadir su ruta a `ARCHIVOS` en `sw.js` (y subir `V`).
3. Textos nuevos: escribirlos en español dentro de `t('...')` y añadirlos a los siete diccionarios de `interfaz/i18n/*.js`; cubrirlos en la prueba de traducciones.
4. Ejecutar `npm ci`, `npm run audit` y `npm run test:node`.

## 5. Pasos pendientes en Firebase / alojamiento
- Firebase > Authentication: activar Google y Correo/contraseña; para el alojamiento oficial, añadir `srshadowmaw.github.io` en "Dominios autorizados". Si se usa otro alojamiento, añadir también su dominio.
- Firestore: reglas de `servidor/firestore.rules` (cuando exista esa carpeta).
- **Login con Google en iPhone con la app instalada:** requiere `authDomain` propio. Pasos: (1) en `plataforma/datos.js` cambiar `authDomain` por tu dominio de Netlify;
  (2) añadir esa URL como URI de redirección autorizada en Google Cloud (credenciales OAuth del proyecto); (3) mantener `_redirects`. Hasta entonces, no tocar.

## 6. Antes de publicar (lista)
1. `cuenta/legal.js`: rellena el objeto `LEGAL` (responsable, correo, país, edad mínima) y pide que un abogado revise los textos.
2. Firebase: activa Google y Correo/contraseña, añade tu dominio de Netlify, pega `servidor/firestore.rules` y crea los 2 índices (ver `servidor/LEEME.md`). Para ver el panel de Moderación, hazte administrador con `servidor/set-admin.js`.
3. Iconos: `assets/iconos/` son provisionales; cámbialos por los tuyos (mismos nombres y tamaños).
4. Ejecuta las pruebas: `npm ci`, `npm run audit`, `npm run test:node` y el recorrido Playwright descrito en `herramientas/pruebas/LEEME.md`.
5. Para publicar el Launcher, despliega este repositorio con el workflow de GitHub Pages. Si Pages aún no está activado, selecciónalo en **Settings → Pages → GitHub Actions**. Configura el dominio de publicación en Firebase Authentication. Después prueba el sitio en móvil y escritorio; en iPhone, también instalado con Compartir → Añadir a pantalla de inicio.

## 7. Importar, exportar y carpetas
- Los nombres de archivo pueden llevar carpetas (`css/estilos.css`); la vista previa respeta los enlaces relativos.
- **Mis proyectos:** botones Importar (archivos de texto o un ZIP; también se pueden soltar encima) y Exportar todo (ZIP). En el editor: menú ⋯ → Importar archivos… / Exportar este archivo. En el Perfil: Copia de seguridad (ZIP).
- Al importar un ZIP se quita la carpeta raíz si todo viene dentro de una, no se pisa nada (se añade «(2)») y se informa de lo que se omite: binarios (imágenes…), archivos de más de 2 MB y rutas peligrosas.
- En iPhone el ZIP se entrega con la hoja de compartir del sistema (Guardar en Archivos); en el resto, descarga normal.

### Sincronizador local del Launcher

En la pantalla del Launcher, el panel **Sincronizador local** enumera los documentos con cambios locales pendientes y los agrupa bajo su proyecto cuando reconoce la carpeta del proyecto. Las eliminaciones pendientes se identifican en la lista. El estado se actualiza cuando cambian documentos.

- **Sincronizar todo** sincroniza la biblioteca de documentos con Firestore: primero obtiene cambios de nube y luego sube los locales. El botón queda desactivado sin sesión, sin conexión o con el modo solo local; los cambios permanecen en el dispositivo y se pueden respaldar como ZIP.
- **Exportar todo (ZIP)** empaqueta los documentos de texto de la biblioteca local, tanto los pendientes como los ya sincronizados. No los sube ni los borra y puede usarse sin conexión. Si no hay documentos, no hay ZIP que generar.
- Este respaldo general no equivale a exportar cada módulo: no incluye preferencias del navegador, claves de AI, historial/catálogos locales, puntos de recuperación de Graphics ni el documento Fabric.js separado. Exporta el lienzo o espacio web desde **Exportar proyecto ZIP** dentro de Graphics.

### Puntos de recuperación de Graphics

En Graphics, usa **Crear punto de recuperación** para guardar manualmente el lienzo por capas y el estado del editor web (HTML, CSS y opción Tailwind). **Versiones guardadas** abre la lista local con fecha, nombre y tamaño aproximado. Se almacenan hasta cinco versiones, dentro de un límite interno aproximado de 24 MB; si el punto nuevo excede el límite, Graphics avisa y no lo guarda. No se crea otro punto si el estado no cambió desde el más reciente.

Graphics crea además un punto antes de crear un lienzo nuevo, cargar un ejemplo o importar un ZIP de Graphics. Para restaurar, confirma el reemplazo: el estado actual se guarda primero como otro punto y luego se restaura la versión elegida. El historial de acciones **Deshacer/Rehacer** es diferente de estos puntos y solo cubre cambios recientes de la sesión.

Los puntos de recuperación y el documento normal de Graphics se guardan en el almacenamiento local del navegador. No se sincronizan con Firestore ni se incluyen en el ZIP general del Launcher. Estos puntos no contienen el documento separado del editor Fabric.js. Exporta el proyecto de Graphics de forma independiente para crear una copia transferible; conserva también el perfil del navegador si necesitas las versiones de recuperación locales.

## 8. Minimapa y colores del código
- **Minimapa:** el código en pequeño a la derecha del editor, con los mismos colores del resaltado; tocar o arrastrar sobre él desplaza el editor. Se activa en Ajustes > Editor o en el menú ⋯ del editor. Por defecto solo está activo en pantallas anchas (≥ 900 px).
- **Colores del código:** en Ajustes > Editor eliges el color de palabras clave, textos, números, comentarios y signos (se aplican por encima del tema), con vista previa. Avisa si algún color tiene poco contraste con el fondo (< 3:1). Con los temas de daltonismo y alto contraste, cambiarlos hace perder esa ayuda y la pantalla lo recuerda.

## 9. Temas, nombre y personalización
- **Nombre de la app:** `APP` en `main.js` (NoduStudio Suite Launcher). `index.html` y `manifest.json` no pueden leer ese archivo, así que hay que cambiarlos a mano también; la prueba `iconos.mjs` avisa si dejan de coincidir. Para cambiar el nombre bajo el icono hay que volver a añadir la app a la pantalla de inicio.
- **Temas de serie:** Automático, Oscuro, Claro, **Consola** (verde fosforito sobre negro y letra de terminal en toda la interfaz), **Dracula** (paleta oficial), Lectura, dos de daltonismo, Alto contraste y **Personalizado** (fondo, texto y acento a tu gusto).
- **Personalización** (Ajustes, sobre cualquier tema): fuente del código (5) y de la interfaz (3), todas del sistema (no se descargan); **tamaño del texto del código** (12–24 px, para todos por accesibilidad); **imagen de fondo** propia con velo y editor translúcido para que se lea (se reduce a 1600 px y se guarda solo en el dispositivo; no se sube a ningún sitio); y los colores del resaltado.
- **Premium más adelante:** fuentes, imagen, colores y tema Personalizado ya pasan por `puedePers()` en `interfaz/temas.js`; mientras no exista el módulo de planes, son para todos.

## 10. Lenguajes, ventana al abrir el IDE y plazos
- **22 lenguajes con resaltado** (+ texto plano): HTML, CSS, JavaScript, TypeScript, JSON, Markdown, Python, SQL, PHP, Java, C, C++, C#, Go, Rust, Ruby, Kotlin, Swift, Shell, YAML, XML y Lua. Se pueden **ejecutar** HTML/CSS/JavaScript, TypeScript (`.ts`), Python, SQL, PHP y C/C++; el resto se colorea y edita. «Formatear» solo toca los que usan llaves o etiquetas (en Python, YAML… la sangría ya es parte del código). Para añadir uno: una entrada en `LENGUAJES` de `editor/lenguajes.js` y su prueba en `resaltado.mjs`.
- **Ventana «¿Qué vas a programar?»:** al tocar IDE (menú inferior o tarjeta de Inicio) sale la lista de lenguajes; al elegir uno se crea un archivo nuevo con su plantilla («Hola mundo») y se abre. También ofrece «Continuar donde lo dejaste». Se desactiva con «No volver a preguntar» y se reactiva en Ajustes > Editor.
- **Plazos de proyecto:** menú del avatar > Plazos de proyectos. Nombre, fecha límite y nota; cuenta atrás («Faltan N días», «Vence hoy», «Vencido hace N días»); marcar como terminado; «Añadir al calendario» descarga un .ics con aviso un día antes (así el calendario del móvil te avisa); el próximo plazo sale en Inicio. **Se guardan solo en este dispositivo** (aún no se sincronizan).
- **17 temas de serie:** Automático, Oscuro, Claro, Consola, Dracula, Monokai, Nord, Solarized oscuro y claro, Gruvbox, Tokyo Night, Ámbar, Lectura, 2 de daltonismo, Alto contraste y Personalizado. Una prueba comprueba el contraste de todos.

## Planificador (1.1.6 Beta)
- La hoja de ruta admite hitos con fecha, etiqueta, color y estado completado/reabierto.
- El changelog registra altas, mejoras y correcciones; el timeline ordena hitos junto a los plazos guardados en la sección clásica de Plazos.
- Documentación y notas se guardan en IndexedDB local y se pueden exportar como archivos Markdown.
- El creador organiza pitches en presentaciones y diapositivas; «Exportar a PDF» abre la impresión del navegador para usar «Guardar como PDF».
- Los registros se validan y limitan en el almacenamiento local. No se envían a Firestore ni se incluyen automáticamente en las copias de seguridad existentes.
- Validación específica: `node herramientas/pruebas/planificador.mjs`; auditoría general: `node herramientas/auditar.mjs`.

## 10. Más temas, más lenguajes, ventana de lenguaje y plazos
- **Temas (17):** además de los anteriores, Monokai, Nord, Solarized oscuro y claro, Gruvbox, Tokyo Night y Ámbar (terminal de fósforo ámbar).
- **Lenguajes (22 + texto):** se colorean HTML, CSS, JavaScript, TypeScript, JSON, Markdown, Python, SQL, PHP, Java, C, C++, C#, Go, Rust, Ruby, Kotlin, Swift, Shell, YAML, XML y Lua, cada uno con su plantilla de «Hola mundo». Se ejecutan HTML/CSS/JavaScript, TypeScript (`.ts`), Python, SQL, PHP y C/C++. «Formatear» no toca Python, YAML, Ruby, Shell, Lua, SQL ni Markdown (la sangría ya es significativa).
- **Ventana «¿Qué vas a programar?»:** al tocar IDE aparece un selector de lenguaje que crea un archivo nuevo con su plantilla, o continúa donde lo dejaste. Se desactiva con «No volver a preguntar» y se reactiva en Ajustes > Editor.
- **Plazos de proyecto:** menú del avatar > Plazos de proyectos. Nombre, fecha límite y nota; cuenta atrás («Faltan N días», «Vence hoy», «Vencido hace N días»); marcar como terminado; y «Añadir al calendario» (archivo .ics con aviso un día antes). El próximo plazo sale en Inicio. Se guardan solo en este dispositivo (aún no se sincronizan con la nube).

## 11. Ejecución segura de proyectos (vista previa)
Detalle técnico en la cabecera de `ejecucion/sandbox.js`. Resumen:
- **Aislamiento:** iframe `sandbox="allow-scripts allow-modals allow-forms"` (sin `allow-same-origin`, sin popups ni descargas), sin permisos y sin referrer; se **recrea** en cada ejecución. El código no puede leer tus archivos, tu sesión, IndexedDB ni la ventana principal.
- **Política de seguridad (CSP) en el documento:** modo **seguro** (por defecto): sin `fetch`/XHR/WebSocket/beacon, sin formularios, sin marcos ni `<base>`; carga imágenes (https), estilos, fuentes y scripts de cdnjs, jsDelivr, unpkg, jQuery y Google Fonts. Modo **abierto** (botón «Red» de la barra, con confirmación; o Ajustes > Editor): además https y wss.
- **JavaScript sin interfaz** (sin `document`, `window`, `alert`…): corre en un **Web Worker** dentro del iframe; «Detener» lo mata de verdad.
- **TypeScript `.ts`:** el compilador oficial transpila el archivo en un Worker; ejecuta el resultado aislado y se puede detener. Es transpile-only (no comprueba tipos) y todavía no empaqueta imports entre archivos. `.tsx` no se ejecuta.
- **PHP `.php`:** PHP 8.4 WebAssembly en un Worker; los archivos del proyecto se escriben en `/project` para `require`/`include`. Es ejecución CLI (no levanta un servidor web) y el runtime se carga de CDN bajo demanda.
- **C/C++ `.c`, `.cpp`, `.cc`, `.cxx`:** Clang/LLVM WebAssembly compila localmente en el navegador y WASI ejecuta el resultado en un Worker. La entrada estándar se lee del cuadro «Entrada»; los archivos del proyecto pueden usarse como includes. El toolchain se descarga solo al ejecutar C/C++ (aprox. 95 MB la primera vez); no se envía el código a un servicio de compilación remoto.
- **Runtimes versionados y licencias:** TypeScript 5.8.3 (Apache-2.0), PHP.wasm de WordPress Playground 3.1.73 (GPL-2.0-or-later), browsercc 0.1.1 (MIT) y browser_wasi_shim 0.4.2 (MIT o Apache-2.0). Se cargan desde CDN bajo demanda; revisa estas licencias antes de redistribuir la app.
- **Progreso de carga:** las descargas de runtimes muestran bytes y porcentaje cuando el navegador expone el tamaño; las fases de módulos ESM muestran un indicador indeterminado hasta que se puede medir una descarga.
- **Guardián de bucles** para el JavaScript con interfaz: un `while`/`for`/`do-while` sin fin se corta con un error claro a los 4 s. **Vigilante:** si el iframe deja de latir se avisa a los 5 s y se elimina a los 12 s. **Consola:** máximo 300 mensajes por segundo, 1.000 en pantalla, con «archivo:línea» en los errores (un clic abre el archivo en esa línea).
- **Para que los proyectos reales funcionen:** `localStorage` (se conserva entre ejecuciones), cookies simuladas, `fetch('datos.json')` lee los archivos de tu proyecto, varias páginas HTML enlazadas con botón «volver», enlaces externos con confirmación.
- **Límites conocidos:** (1) un bloqueo sin bucles (una expresión regular catastrófica, `'x'.repeat(1e9)`) no lo corta el guardián, solo el vigilante, y solo si la página principal no se congela con él (no está garantizado en todos los navegadores, en especial Safari); (2) en modo seguro las imágenes de cualquier https sí se cargan (hace falta para fotos de ejemplo), así que un código malicioso podría «avisar» a un servidor pidiendo una imagen; (3) las CDN permitidas (jsDelivr, unpkg) pueden servir código de terceros: no son una garantía de confianza; (4) no hay módulos ES entre archivos, XHR a archivos del proyecto ni IndexedDB.

## 12. Python en el navegador (Pyodide)
- Un archivo `.py` se ejecuta con **Pyodide** (CPython compilado a WebAssembly) en un Web Worker dentro del mismo iframe aislado: un bucle infinito no congela la app y **Detener** lo mata. `print()` va a la consola; los errores indican **archivo y línea** (también los de módulos importados) y un clic abre esa línea.
- **Los archivos de tu proyecto están disponibles** para Python (con sus carpetas): `open('datos.csv')`, `import utilidades`. Los paquetes que Pyodide trae (numpy, pandas…) se instalan solos al detectar el `import`.
- **`input()`** lee del cuadro «Entrada» de la barra de la vista previa: una línea por cada `input()`. Si faltan líneas, el error lo explica (no hay entrada interactiva en medio de la ejecución).
- **Conexión:** la primera vez descarga Pyodide (unos 10 MB) de jsDelivr y queda en la caché del navegador. La política de seguridad abre las conexiones **solo** hacia esa dirección (y, en «Red: abierta», https para `micropip`).
- **Versión:** `PYODIDE_VERSION` en `ejecucion/sandbox.js` (hoy 0.26.4; compruébala y súbela si hace falta). **Alojarlo tú** (sin depender de jsDelivr, y con posibilidad de uso sin conexión): copia la carpeta `full` de Pyodide a tu sitio y pon el ajuste `py_url` (por ejemplo `__app.use('datos').setSetting('py_url','https://tu-dominio/pyodide/')`); debe terminar en «/» y contener `pyodide.js`. Solo se aceptan https (o http en localhost).
- **No incluido todavía:** gráficos de matplotlib, entrada interactiva de `input()`, instalación de paquetes de PyPI en modo seguro (en «Red: abierta» funciona `micropip`).
- **Qué está probado y qué no:** la tubería (worker, política, mensajes, entrada, errores con línea, Detener, carga fallida) se probó en Chromium con un Pyodide **simulado** (`herramientas/pruebas/fake-pyodide`), y el cliente en Node con otro. **No se ha probado con el Pyodide real** (mi entorno no tiene internet): probar en tu móvil un `print("hola")`, un `input()` con entrada, un error y un `import numpy`.

## 13. SQL y SQLite en el navegador
- Un archivo `.sql` se ejecuta con **sql.js** (SQLite compilado a WebAssembly, unos 600 KB) en un Web Worker dentro del iframe aislado, igual que Python. Cada sentencia del script se ejecuta en orden y **los resultados salen como tablas** (hasta 1.000 filas visibles; el recuento sigue hasta 100.000). El primer error se muestra con **archivo y línea** y detiene el script.
- **Base nueva o base del proyecto** (botón de la barra): «Base: nueva» empieza vacía en cada ejecución (ideal para aprender: el script siempre da lo mismo). «Base: del proyecto» **se guarda en este dispositivo** (hasta 50 MB) y cada ejecución continúa sobre ella (ideal para datos reales). «Reiniciar base» la borra.
- **Consola SQL** bajo la vista previa: SQL libre y comandos `.tables`, `.schema [tabla]`, `.columns tabla`, `.import archivo.csv tabla` (crea la tabla, detecta INTEGER/REAL/TEXT y sanea los nombres de columna; el CSV debe estar en tu proyecto y pesar menos de 1 MB entre todos los archivos), `.help`. Flecha arriba recupera el comando anterior.
- **Importar y exportar `.sqlite`:** botones de la barra. Se rechaza lo que no sea una base SQLite.
- **Seguridad:** igual que Python: la política abre las conexiones solo hacia la CDN de sql.js (jsDelivr, versión fijada en `SQLJS_VERSION` de `ejecucion/sandbox.js`; ajuste `sql_url` para alojarla tú). El contenido de las celdas se escribe como texto (nunca como HTML). El tamaño de la base está limitado (`max_page_count`).
- **Límites:** la base se carga entera en memoria; las bases grandes (cientos de MB) no son viables; las bases del proyecto **no se sincronizan con la nube** (solo viven en el dispositivo: exporta `.sqlite` para copias de seguridad); `PRAGMA foreign_keys` se conserva entre ejecuciones pero otros PRAGMA no; no hay extensiones; un CSV de más de 1 MB no se puede importar todavía.
- **Qué está probado y qué no:** el separador de sentencias, el importador de CSV, las tablas, la consola, los ejemplos de la biblioteca y el worker se probaron en Node contra un **SQLite real** (`node:sqlite`, necesita Node 22.5 o más); la tubería del navegador (worker, política, tablas, consola, base guardada, importar, exportar, fallo de carga) con un sql.js **simulado** en Chromium (`herramientas/pruebas/fake-sqljs`). **No se ha probado con el sql.js real** (mi entorno no tiene internet): probar en tu móvil la plantilla de SQL, una consulta, `.tables`, «Base: del proyecto» entre dos ejecuciones, y exportar/importar.

## 14. Proyectos: asistente de creación (modos simple, estándar y profesional)
- **Un proyecto es una carpeta** de primer nivel (`mi-tienda/…`) con un archivo de datos **`.nodustudio.json`** (nombre, descripción, modo, tipo, archivo principal). Como es un archivo más, **se sincroniza, viaja en el ZIP y se recupera al importarlo** (probado: exportar todo e importarlo en otra instalación recupera los proyectos). No se muestra en la lista de archivos.
- **Asistente «Nuevo proyecto»** (Mis proyectos, o la ventana «¿Qué vas a programar?» del IDE): nombre, descripción (opcional), **modo** y **tipo** (web, Python, SQL, JavaScript de consola), con la lista de los archivos que se van a crear.
  - **Simple:** un solo archivo, sin base de datos.
  - **Estándar:** archivos mínimos separados y una base inicial (`datos.json`, `datos.csv` o `esquema.sql` + `datos.sql`).
  - **Profesional:** carpetas, módulos, varios formatos y base de datos completa (esquema, índices, datos, vistas, consultas SQL; en Python, un paquete `app/` y la base cargada con `sqlite3`), más `README.md` y `docs/`.
  - **«Recomendar»** (modo inteligente): lee la descripción y propone modo y tipo **por reglas** (palabras como «usuarios», «base de datos», «varias páginas», «panel», «tienda»… suman; «sencillo», «ejemplo», «calculadora» restan) y explica qué ha detectado. No usa IA ni servidor.
- **Las plantillas se ejecutan de verdad en las pruebas:** los Python se ejecutan con CPython, los SQL con un SQLite real en su orden, los enlaces de las webs se comprueban uno a uno, y un nombre de proyecto con comillas triples no puede inyectar código. Las plantillas están en español.
- **Rutas relativas dentro de carpetas** (necesario para los proyectos): `<link>`, `<script src>`, `fetch('datos/datos.json')`, `open('datos.csv')` en Python y `.import archivo.csv` en SQL se resuelven desde la carpeta del archivo que se ejecuta; `../css/estilos.css` funciona desde subcarpetas.
- **Eliminar proyecto:** sus archivos van a la papelera (recuperables uno a uno).
- **Aún no:** mover archivos entre carpetas y los proyectos en la nube con propietario (privado/público). El IDE ya cuenta con un explorador en árbol para gestionar rutas y carpetas.

## Explorador y tablero de versión
- En el IDE, **Archivos** abre el árbol del proyecto: panel lateral en tablet/PC y hoja inferior en móvil. Desde cada archivo o carpeta se puede abrir, crear, renombrar, duplicar o enviar a la papelera; renombrar y borrar carpetas afecta sus rutas descendientes y la papelera permite restaurarlas agrupadas.
- Las carpetas vacías se guardan en el dispositivo; al añadir archivos, las rutas de esos archivos también representan la carpeta. Una carpeta con más de 1,5 millones de caracteres no se elimina en bloque para evitar perder datos: hay que borrar archivos por separado.
- **Arquitectura** resume las carpetas, archivos y extensiones del proyecto a partir del contenido actual.
- El tablero del IDE toma su versión de `main.js` (`VERSION`) y sus textos de `TABLERO_VERSION` en `interfaz/ui.js`. Las fichas del Launcher usan `LAUNCHER_VERSION` y `LAUNCHER_CHANGES` de `lanzador.js`; actualiza cada producto de forma independiente. No asignes versiones a productos no publicados ni presentes una prueba pendiente como una incidencia confirmada.

## Versionado, pruebas y publicación
- **Números visibles:** cambia `LAUNCHER_VERSION` en `lanzador.js` solo para el Launcher, y `VERSION` en `main.js` para el IDE. Cada pantalla de novedades muestra el dato de su producto sin mezclar ciclos de publicación.
- **Notas de versión:** actualiza `TABLERO_VERSION` en `interfaz/ui.js` con cambios verificables, correcciones, limitaciones conocidas y trabajo en curso. No presentes una prueba pendiente como una incidencia confirmada.
- **Documentación:** actualiza este archivo y el README del repositorio de publicación en cada entrega, incluyendo versión, cambios para usuarios, cómo probar y cómo desplegar. Mantén las notas técnicas históricas separadas de las instrucciones vigentes.
- **Comprobaciones mínimas:** `npm run audit` y `npm run test:node`; para el recorrido de navegador, prepara Playwright/Chromium y sigue `herramientas/pruebas/LEEME.md`.
- **Despliegue del Launcher:** publica el contenido completo de este repositorio desde `main` mediante el workflow `Deploy NoduStudio to GitHub Pages`. El código del IDE y el Launcher se sirven desde la misma aplicación.
- **ZIP completo:** incluye el contenido del proyecto con una carpeta raíz que indique la versión y excluye `.git/`. Antes de compartirlo, valida la integridad del ZIP y confirma que contiene todos los archivos del proyecto.
- **Roadmap de auditoría:** consulta [`ROADMAP.md`](ROADMAP.md) para el estado comprobado de los seis hallazgos recientes y los siguientes pasos. El tamaño Firestore usa una estimación conservadora de los bytes UTF-8 del JSON serializado más campos de documento; no equivale a una medición interna del SDK.
- **Reglas de comentarios:** después de publicar el sitio, publica también `servidor/firestore.rules` en Firebase. El envío usa una transacción de Firestore y el contador por usuario se valida por reglas; el modo sin conexión y los documentos locales no se sincronizan automáticamente por este cambio.
