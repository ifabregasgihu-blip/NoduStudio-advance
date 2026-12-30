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

const PALABRA = /[\p{L}\p{N}_]+/gu;

export function crearIndiceBusqueda() {
  let documentos = new Map(), firmas = new Map();
  const clave = doc => `${doc.id}\u0000${doc.name}`;
  const lineasClave = doc => String(doc.text || '').split('\n');

  function actualizar(doc) {
    const k = clave(doc), texto = String(doc.text || ''), firma = `${texto.length}:${texto}`;
    if (firmas.get(k) === firma) return;
    firmas.set(k, firma);
    const lineas = lineasClave(doc), palabras = new Map();
    lineas.forEach((linea, numero) => {
      for (const coincidencia of linea.toLocaleLowerCase().matchAll(PALABRA)) {
        const palabra = coincidencia[0];
        let ubicaciones = palabras.get(palabra);
        if (!ubicaciones) { ubicaciones = new Set(); palabras.set(palabra, ubicaciones); }
        ubicaciones.add(numero);
      }
    });
    documentos.set(k, { doc, palabras });
  }

  function reconstruir(docs) {
    const ids = new Set(docs.map(clave));
    for (const k of [...documentos.keys(), ...firmas.keys()]) {
      if (!ids.has(k)) { documentos.delete(k); firmas.delete(k); }
    }
    docs.forEach(actualizar);
  }

  function buscar(docs, re, max = 200) {
    reconstruir(docs);
    const fuente = re.source, literal = !re.source.includes('\\') && !/[.^$*+?()[\]{}|]/.test(fuente);
    if (!literal) return buscarEnTodos(docs, re, max);
    const consulta = fuente.toLocaleLowerCase(), palabras = [...consulta.matchAll(PALABRA)].map(m => m[0]);
    if (!palabras.length) return buscarEnTodos(docs, re, max);
    const palabra = palabras.sort((a, b) => b.length - a.length)[0];
    const candidatos = new Map();
    for (const { doc, palabras: indice } of documentos.values()) {
      if (!indice.has(palabra)) continue;
      candidatos.set(clave(doc), { doc, lineas: indice.get(palabra) });
    }
    const resultados = [];
    for (const { doc, lineas } of candidatos.values()) {
      const contenido = String(doc.text || '').split('\n');
      for (const linea of lineas) {
        re.lastIndex = 0;
        if (re.test(contenido[linea])) {
          resultados.push({ id: doc.id, name: doc.name, linea, txt: contenido[linea].trim().slice(0, 90) });
          if (resultados.length >= max) return resultados;
        }
      }
    }
    return resultados;
  }

  return { actualizar, reconstruir, buscar };
}
