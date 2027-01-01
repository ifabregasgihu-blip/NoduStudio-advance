export const SOUND_VERSION = '0.3.0 Alpha';
export const SOUND_CHANGES = {
  added: [
    'Proyectos multipista locales con importación y exportación .nodusound.',
    'Controles por pista para recorte no destructivo, posición, ganancia, panorama, mute, solo y filtros.',
    'Mezcla y exportación WAV estéreo con normalización opcional.',
    'Composición guiada por NoduStudio AI, convertida en pistas sintetizadas en el navegador.',
    'Fundidos de entrada/salida, ajuste a la cuadrícula de tempo y edición agrupada de pistas.',
    'Duplicar, reordenar y exportar pistas individuales o selecciones como WAV.',
    'Atajos de teclado para transporte, guardado y exportación; BPM y preferencias se conservan en el proyecto.'
  ],
  fixed: [],
  issues: ['La IA genera arreglos de notas y usa sintetizadores locales; no genera ni descarga grabaciones de audio.', 'La exportación de mezcla está limitada a cinco minutos y 100 MB por proyecto.'],
  progress: ['Grabación por micrófono, MIDI import/export, efectos avanzados y modelos dedicados de generación de audio.']
};
