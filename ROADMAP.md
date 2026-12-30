# Roadmap de robustez de NoduStudio Suite

## Invariantes

- **Offline-first:** el trabajo y los documentos permanecen en el dispositivo. La sincronización de documentos con Firestore sigue siendo manual y optativa.
- Las capacidades sociales que requieren el servicio remoto solo se ejecutan cuando la persona las solicita y hay conexión; esto no habilita la sincronización automática de datos locales.
- No se cambia arquitectura ni se repite una función que ya exista sin una medición o un fallo reproducible que lo justifique.

## Hallazgos de la auditoría

| ID | Hallazgo | Resultado |
| --- | --- | --- |
| 1 | Watchdog global de 7 s frente al timeout de módulo de 8 s; una promesa de init no se cancela al vencer. | **Corregido:** el watchdog es una advertencia no terminal posterior al timeout de módulo. El timeout aborta un `AbortSignal` cooperativo; el resultado tardío no registra API ni rutas. La inicialización ya existente no se puede detener a la fuerza si ignora la señal. |
| 2 | IndexedDB puede activarse después del fallback a memoria y separar escrituras entre backends. | **Corregido:** se fija el backend tras la primera resolución. Si IndexedDB responde tarde, se cierra y la sesión continúa en memoria; no se intenta migrar datos a mitad de sesión. |
| 3 | El máximo de Firestore se medía en caracteres en lugar de bytes. | **Corregido:** se mide el payload JSON del documento en bytes UTF-8 con umbral conservador de 900.000 bytes, dejando margen para el límite del servicio y su estructura. |
| 4 | El máximo de cinco comentarios diarios solo se aplicaba en el navegador. | **Corregido en código:** una transacción enlaza el comentario y el contador por cuenta; las reglas rechazan escrituras directas y limitan el contador. **Operación pendiente:** publicar `servidor/firestore.rules` en Firebase para activar la protección remota. |
| 5 | El test de humo fijaba una versión antigua del Launcher. | **Corregido:** el navegador importa `LAUNCHER_VERSION` desde `lanzador.js`; las pruebas locales usan constantes centrales. |
| 6 | Los 26 módulos se importaban e inicializaban secuencialmente. | **Evaluado:** los imports ESM se hacen en paralelo y conservan el orden de la lista. La inicialización sigue secuencial porque hay accesos `app.use()` y efectos de bus que no están todos declarados en `deps`. No se paraleliza init sin medir y completar ese mapa. |

## Siguientes pasos

1. Publicar y verificar las reglas actualizadas con Firebase Rules Emulator o el simulador oficial; el test local replica las reglas, pero no sustituye la validación del emulador.
2. Mantener el job `tests` de Pages como bloqueo obligatorio; verifica auditoría, todos los tests Node y el smoke Chromium antes de subir el artefacto.
3. Medir arranque en frío/caliente y perfil de rendimiento de archivos grandes antes de cambiar la inicialización, el resaltado o la búsqueda. La comprobación Chromium completa ya pasó en este entorno en móvil y escritorio.
4. Mantener un inventario explícito de dependencias y efectos de init antes de considerar inicialización concurrente.
5. Auditar los límites de almacenamiento, exportación y recuperación por producto (IDE, Graphics, Labs y AI) sin activar sincronización de datos locales por defecto.

## Comprobaciones de esta entrega

- `node herramientas/auditar.mjs`
- `node herramientas/pruebas/base.mjs`
- `node herramientas/pruebas/comentarios.mjs`
- `python3 herramientas/pruebas/humo.py` con Chromium y Playwright instalados.

