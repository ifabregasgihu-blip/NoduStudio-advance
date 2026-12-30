/** Devuelve el índice de pestaña al que debe moverse el foco con el teclado. */
export function siguienteIndicePestana(tecla, indice, cantidad) {
  if (!cantidad || indice < 0) return null;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return cantidad - 1;
  if (tecla === 'ArrowRight') return (indice + 1) % cantidad;
  if (tecla === 'ArrowLeft') return (indice - 1 + cantidad) % cantidad;
  return null;
}
