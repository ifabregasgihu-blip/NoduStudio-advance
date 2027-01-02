# Instalación y comandos útiles

## Requisitos

- Node.js **22.5 o superior** y npm.
- Python 3 solo para la prueba completa de navegador.
- Chromium/Chrome solo para la prueba de navegador. No hace falta Docker.

Las versiones de Babylon.js, Rapier, Cannon.js y esbuild están fijadas en `package-lock.json`. No instales versiones sueltas: `npm ci` restaura las versiones exactas.

El ZIP de entrega también incluye `node_modules` para que el proyecto llegue con sus dependencias presentes. Ese directorio se generó en Linux; al usar otro sistema operativo, ejecuta `npm ci` para restaurar los binarios adecuados a tu equipo.

## Preparar el proyecto

Abre una terminal en la carpeta raíz de NoduStudio y ejecuta:

```bash
npm ci
npm run build:engine3d
```

`npm ci` instala las herramientas de compilación. `npm run build:engine3d` crea el bundle autónomo de Babylon y copia sus archivos WASM y avisos de licencias a `vendor/engine3d`.

## Comprobar cambios

```bash
npm run audit
npm run test:node
npm audit --audit-level=low
```

Ejecuta también `npm run build:engine3d` si cambias `engine/3d/` o actualizas una dependencia Babylon. El bundle generado se sirve desde `vendor/engine3d`.

## Prueba de navegador

Prepara un entorno Python local e instala Playwright:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright
playwright install chromium
```

En Windows, activa el entorno con `.venv\Scripts\activate` en lugar de `source .venv/bin/activate`.

En una primera terminal, desde la raíz del proyecto:

```bash
python3 -m http.server 8765
```

En una segunda terminal, con el entorno Python activado:

```bash
python herramientas/pruebas/humo.py
```

Si Chromium está instalado en una ruta del sistema, se puede indicar explícitamente:

```bash
CHROME_BIN=/ruta/a/chrome python herramientas/pruebas/humo.py
```

La prueba usa `http://127.0.0.1:8765/index.html` de forma predeterminada. Para otro servidor, configura la variable `URL`, por ejemplo:

```bash
URL=http://127.0.0.1:8080/index.html python herramientas/pruebas/humo.py
```

## Orden recomendado para validar y publicar

```bash
npm ci
npm run build:engine3d
npm run audit
npm run test:node
npm audit --audit-level=low
python herramientas/pruebas/humo.py
```

El flujo de GitHub Pages reproduce la instalación, compilación, auditoría y pruebas Node. Tras subir cambios, revisa la ejecución de Actions y confirma que Pages quedó publicado.

## Solución rápida de problemas

- **`EBADENGINE`:** usa Node.js 22.5 o posterior.
- **Falta `esbuild` o Babylon:** ejecuta `npm ci` desde la raíz.
- **Cambios 3D que no aparecen:** vuelve a ejecutar `npm run build:engine3d` y recarga sin caché.
- **Playwright no encuentra Chromium:** ejecuta `playwright install chromium`; si usas Chrome del sistema, configura `CHROME_BIN`.
- **La prueba no conecta:** comprueba que el servidor esté activo en el puerto 8765 o define `URL`.
