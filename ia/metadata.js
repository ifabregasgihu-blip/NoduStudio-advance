export const AI_VERSION = '0.3.0 Alpha';
export const AI_CHANGES = {
  added: [
    'Primera versión Alpha de NoduStudio AI, accesible desde el Launcher.',
    'Consultas directas a OpenAI, Anthropic (Claude) y Google (Gemini) con BYOK.',
    'Configuración de proveedor y modelo independiente por producto; las claves solo viven en la pestaña.',
    'Historial de consultas y catálogo local para guardar respuestas y convertirlas en archivos del IDE.',
    'Selector por consulta para compartir contexto del IDE o Graphics, solo cuando se elige expresamente.',
    'API de composición para Sound con el proveedor/modelo configurado y la clave temporal de esta pestaña.',
    'Generación de audio musical con ElevenLabs Music, archivado de arreglos y audio en el catálogo local de Sound.',
    'El catálogo global reconoce creaciones de Sound; audio y arreglos guardados pueden volver a cargarse en el estudio.',
    'Generación BYOK de imágenes con OpenAI Images y envío de resultados a Graphics.',
    'Catálogo global de creaciones y centro con más de 30 conectores documentados.'
  ],
  fixed: [],
  issues: [
    'El acceso a cada proveedor desde el navegador depende de su política CORS y la clave API puede generar costes.',
    'ElevenLabs Music requiere su propia clave API y puede cobrar por generación.'
  ],
  progress: [
    'Ampliar el catálogo de herramientas especializadas para IDE, Graphics y AI.'
  ]
};
