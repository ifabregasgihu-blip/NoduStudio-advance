/** Serializa aperturas y permite descartar el resultado de cualquier petición que ya quedó obsoleta. */
export function crearCoordinadorAperturas() {
  let cola = Promise.resolve(), generacion = 0;
  return {
    ejecutar(fn) {
      const actual = ++generacion, vigente = () => actual === generacion;
      const operacion = cola.then(() => fn(vigente));
      cola = operacion.then(() => undefined, () => undefined);
      return operacion;
    },
    invalidar() { generacion++; }
  };
}
