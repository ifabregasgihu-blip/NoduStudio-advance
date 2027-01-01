export const SOUND_VERSION = '0.4.0 Alpha';
export const SOUND_CHANGES = {
  added: [
    'Proyectos multipista locales con importación y exportación .nodusound.',
    'Controles por pista para recorte no destructivo, posición, ganancia, panorama, mute, solo y filtros.',
    'Mezcla y exportación WAV estéreo con normalización opcional.',
    'Composición guiada por NoduStudio AI, convertida en pistas sintetizadas en el navegador.',
    'Fundidos de entrada/salida, ajuste a la cuadrícula de tempo y edición agrupada de pistas.',
    'Duplicar, reordenar y exportar pistas individuales o selecciones como WAV.',
    'Atajos de teclado para transporte, guardado y exportación; BPM y preferencias se conservan en el proyecto.',
    'Generación de arreglos MIDI y audio musical real con modelos de ElevenLabs; las creaciones se guardan en el catálogo IA local.',
    'Grabación de micrófono, importación/exportación MIDI, reverberación, eco y distorsión por pista.'
  ],
  fixed: ['La generación musical directa usa ElevenLabs Music con clave BYOK mantenida solo en la pestaña.'],
  issues: ['Las llamadas directas a proveedores pueden verse bloqueadas por CORS y la generación puede tener coste.', 'La exportación de mezcla está limitada a cinco minutos y 100 MB por proyecto.'],
  progress: []
};
