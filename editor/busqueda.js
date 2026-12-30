/** Busca en todos los documentos y devuelve coincidencias con archivo, línea y fragmento. */
export function buscarEnTodos(docs, re, max = 200) {
  const resultados = [];
  for (const doc of docs) {
    const lineas = String(doc.text || '').split('\n');
    for (let linea = 0; linea < lineas.length; linea++) {
      re.lastIndex = 0;
      if (re.test(lineas[linea])) {
        resultados.push({ id: doc.id, name: doc.name, linea, txt: lineas[linea].trim().slice(0, 90) });
        if (resultados.length >= max) return resultados;
      }
    }
  }
  return resultados;
}
