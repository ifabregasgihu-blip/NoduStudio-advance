import { esc } from '../main.js';
import { importarLdtk, importarTiled } from './compat.js';
import { ENGINE_VERSION, MAX_ENTITIES, escenaNueva } from './runtime.js';

const PRESETS = {
  rect: { kind: 'rect', width: 70, height: 48, color: '#50e3c2', behaviors: [] },
  player: { kind: 'rect', width: 36, height: 48, color: '#50e3c2', behaviors: ['player'] },
  solid: { kind: 'rect', width: 150, height: 24, color: '#536987', behaviors: ['solid'] },
  collectible: { kind: 'circle', width: 28, height: 28, color: '#ffd166', behaviors: ['collectible'] },
  hazard: { kind: 'rect', width: 48, height: 48, color: '#ff6b6b', behaviors: ['hazard'] },
  text: { kind: 'text', width: 180, height: 36, color: '#ffffff', text: 'Texto de la escena', behaviors: [] },
  image: { kind: 'image', width: 64, height: 64, color: '#50e3c2', behaviors: [] }
};
const behaviorLabels = { player: 'Jugador (teclas y salto)', solid: 'Sólido (plataforma)', collectible: 'Coleccionable (marcador)', hazard: 'Peligro (reinicia)', moving: 'Movimiento automático' };

export default async function pintarStudio(engine, el, ctx, app) {
  const t = key => app.has('idiomas') ? app.use('idiomas').T(key) : key;
  let projects = [], project = null, scene = escenaNueva(), assets = [], imageAssets = new Map(), selectedId = null, busy = false, alive = true;
  let drawFrame = 0, resizeObserver = null, threeDStop = null;
  el.innerHTML = `<main class="engine-page">
    <header class="engine-head"><div><p class="engine-kicker">NODUSTUDIO ENGINE · ${esc(ENGINE_VERSION)}</p><h1>Escenas y juegos 2D/3D</h1><p>Editor 2D ligero y estudio 3D profesional basado en Babylon.js, con bibliotecas locales extensibles.</p></div><div class="engine-head-actions"><button class="btn btn-primario" type="button" data-engine-3d-open disabled>Abrir estudio 3D · 57 addons</button><a class="btn btn-ghost" href="#/launcher">${esc(t('Volver al Launcher'))}</a></div></header>
    <section class="engine-project-bar">
      <label>Proyecto local<select class="campo" data-engine-project disabled><option>Cargando proyectos…</option></select></label>
      <label>Nuevo proyecto<input class="campo" maxlength="60" data-engine-new-name placeholder="Mi juego"></label>
      <button class="btn btn-primario" type="button" data-engine-create>Crear proyecto</button>
      <button class="btn" type="button" data-engine-save disabled>Guardar escena</button>
      <button class="btn" type="button" data-engine-preview disabled>Probar escena</button>
      <button class="btn" type="button" data-engine-export disabled>Exportar proyecto ZIP</button>
      <button class="btn btn-ghost" type="button" data-engine-duplicate disabled>Duplicar</button>
      <span class="engine-status" data-engine-status role="status" aria-live="polite"></span>
    </section>
    <section class="engine-workspace">
      <div class="engine-scene-panel"><div class="engine-section-head"><div><p class="engine-kicker">ESCENA 2D</p><h2 data-engine-scene-title>Sin proyecto seleccionado</h2></div><div class="engine-actions"><label class="engine-add-select">Añadir entidad<select class="campo" data-engine-add><option value="">Selecciona…</option><option value="player">Jugador</option><option value="solid">Plataforma</option><option value="collectible">Coleccionable</option><option value="hazard">Peligro</option><option value="rect">Rectángulo</option><option value="circle">Círculo</option><option value="text">Texto</option><option value="image">Imagen</option></select></label><button class="btn btn-ghost" type="button" data-engine-remove disabled>Eliminar entidad</button></div></div>
        <div class="engine-stage"><canvas data-engine-canvas aria-label="Editor visual de escena"></canvas></div>
        <div class="engine-scene-settings"><label>Nombre de escena<input class="campo" maxlength="80" data-scene-field="title"></label><label>Fondo<input type="color" data-scene-field="background"></label><label>Ancho<input class="campo" type="number" min="320" max="8192" step="10" data-scene-field="width"></label><label>Alto<input class="campo" type="number" min="240" max="8192" step="10" data-scene-field="height"></label><label>Gravedad<input class="campo" type="number" min="0" max="2400" step="50" data-scene-field="gravity"></label><label class="btn engine-file-button">Importar mapa Tiled/LDtk<input type="file" data-engine-map accept=".json,.ldtk,application/json" hidden></label></div>
      </div>
      <aside class="engine-inspector"><p class="engine-kicker">ENTIDADES Y COMPONENTES</p><h2>Inspector</h2><label>Entidad<select class="campo" data-engine-entity disabled><option>Sin entidades</option></select></label><form data-engine-entity-form hidden>
        <label>Nombre<input class="campo" maxlength="60" data-entity-field="name"></label>
        <div class="engine-number-grid"><label>X<input class="campo" type="number" min="-2000" max="4000" data-entity-field="x"></label><label>Y<input class="campo" type="number" min="-2000" max="4000" data-entity-field="y"></label><label>Ancho<input class="campo" type="number" min="1" max="2000" data-entity-field="width"></label><label>Alto<input class="campo" type="number" min="1" max="2000" data-entity-field="height"></label></div>
        <label>Forma<select class="campo" data-entity-field="kind"><option value="rect">Rectángulo</option><option value="circle">Círculo</option><option value="text">Texto</option><option value="image">Imagen de Graphics</option></select></label>
        <label>Color<input type="color" data-entity-field="color"></label><label>Texto (forma texto)<input class="campo" maxlength="300" data-entity-field="text"></label>
        <label>Imagen SVG del proyecto<select class="campo" data-entity-field="asset"><option value="">Sin imagen</option></select></label>
        <label>Audio al recoger<select class="campo" data-entity-field="sound"><option value="">Sin sonido</option></select></label>
        <label>Velocidad<input class="campo" type="number" min="0" max="1000" step="10" data-entity-field="speed"></label>
        <label>Suavizado del movimiento<select class="campo" data-entity-field="easing"><option value="linear">Lineal</option><option value="ease-in">Acelerar</option><option value="ease-out">Frenar</option><option value="ease-in-out">Acelerar y frenar</option></select></label>
        <label>Polígono de colisión local (JSON)<textarea class="campo" rows="3" data-entity-field="collisionPoints" placeholder="[{&quot;x&quot;:0,&quot;y&quot;:0},{&quot;x&quot;:36,&quot;y&quot;:0},{&quot;x&quot;:18,&quot;y&quot;:48}]"></textarea></label>
        <fieldset class="engine-behaviors"><legend>Componentes de comportamiento</legend>${Object.entries(behaviorLabels).map(([id, label]) => `<label><input type="checkbox" data-entity-behavior="${id}"> ${esc(label)}</label>`).join('')}</fieldset>
      </form><p class="engine-inspector-hint" data-engine-inspector-hint>Elige un proyecto y selecciona una entidad de la escena.</p>
      <section class="engine-logic"><h3>Reglas visuales (nodos seguros)</h3><p>Evento → acción; no ejecuta JavaScript del proyecto.</p><div class="engine-rule-form"><label>Evento<select class="campo" data-rule-trigger><option value="collect">Al recoger</option><option value="hazard">Al tocar peligro</option><option value="start">Al iniciar</option></select></label><label>Acción<select class="campo" data-rule-action><option value="score">Sumar punto</option><option value="sound">Reproducir sonido de entidad</option><option value="hide">Ocultar entidad</option></select></label><label>Entidad<select class="campo" data-rule-target></select></label><button class="btn" type="button" data-rule-add>Añadir regla</button></div><ol data-engine-rules></ol></section>
      <section class="engine-assets"><h3>Recursos del proyecto</h3><p data-engine-assets-empty>Aún no hay recursos importados.</p><ul data-engine-assets></ul><label class="btn engine-file-button">Importar imagen o audio<input type="file" data-engine-asset-file accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,audio/mpeg,audio/wav,audio/ogg,audio/webm" multiple hidden></label><label>Catálogo local de Sound<select class="campo" data-engine-audio-catalog><option value="">Cargando catálogo…</option></select></label><button class="btn" type="button" data-engine-import-audio disabled>Importar audio seleccionado</button></section>
      </aside>
    </section>
    <section class="engine3d-mount" data-engine-3d hidden></section>
    <section class="engine-preview-panel" data-engine-preview-panel hidden><div class="engine-section-head"><div><p class="engine-kicker">PRUEBA AISLADA</p><h2>Vista previa jugable</h2></div><button class="btn" type="button" data-engine-close-preview>Cerrar vista previa</button></div><iframe title="Vista previa aislada de la escena" sandbox="allow-scripts" referrerpolicy="no-referrer" data-engine-frame></iframe></section>
    <p class="engine-disclosure">Los proyectos, escenas y recursos permanecen en este dispositivo hasta que los sincronices o exportes. El runtime bloquea conexiones y scripts externos; no ejecuta código arbitrario.</p>
  </main>`;
  const $ = selector => el.querySelector(selector), status = $('[data-engine-status]');
  const root = $('.engine-page');
  const canvas = $('[data-engine-canvas]');
  const stage = $('.engine-stage');
  const entitySelect = $('[data-engine-entity]'), entityForm = $('[data-engine-entity-form]');
  const setStatus = message => { if (status) status.textContent = t(message); };
  const entity = () => scene.entities.find(item => item.id === selectedId);
  const enableActions = enabled => {
    for (const selector of ['[data-engine-save]', '[data-engine-preview]', '[data-engine-export]', '[data-engine-duplicate]', '[data-engine-3d-open]']) $(selector).disabled = !enabled || busy;
  };
  const close3D = () => {
    threeDStop?.(); threeDStop = null;
    $('[data-engine-3d]').hidden = true;
  };
  const open3D = async () => {
    if (!project || busy || threeDStop) return;
    const host = $('[data-engine-3d-open]'); host.disabled = true;
    const panel = $('[data-engine-3d]'); panel.hidden = false;
    setStatus('Cargando Babylon.js y los addons 3D locales…');
    try {
      const { mountBabylonStudio } = await import('../vendor/engine3d/studio.js');
      threeDStop = await mountBabylonStudio(panel, engine, project.id, setStatus, close3D);
      if (threeDStop) setStatus('Estudio 3D listo; las bibliotecas se ejecutan localmente.');
    } catch (error) {
      close3D(); setStatus(error.message || 'No se pudo iniciar el estudio 3D.');
    } finally { host.disabled = !project || busy; }
  };
  const draw = () => {
    cancelAnimationFrame(drawFrame);
    drawFrame = requestAnimationFrame(() => {
      if (!canvas?.isConnected) return;
      const rect = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      if (!rect.width || !rect.height) return;
      stage.style.aspectRatio = `${scene.width} / ${scene.height}`;
      canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
      const context = canvas.getContext('2d'), scale = Math.min(canvas.width / scene.width, canvas.height / scene.height);
      context.setTransform(scale, 0, 0, scale, (canvas.width - scene.width * scale) / 2, (canvas.height - scene.height * scale) / 2);
      context.fillStyle = scene.background; context.fillRect(0, 0, scene.width, scene.height);
      context.strokeStyle = 'rgba(255,255,255,.09)'; context.lineWidth = 1 / scale;
      for (let x = 0; x < scene.width; x += 40) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, scene.height); context.stroke(); }
      for (let y = 0; y < scene.height; y += 40) { context.beginPath(); context.moveTo(0, y); context.lineTo(scene.width, y); context.stroke(); }
      for (const layer of scene.tilemaps || []) {
        const image = layer.tileset?.asset && imageAssets.get(layer.tileset.asset);
        for (let index = 0; index < layer.tiles.length; index++) {
          const tile = layer.tiles[index]; if (!tile) continue;
          const x = layer.x + index % layer.width * layer.tileWidth, y = layer.y + Math.floor(index / layer.width) * layer.tileHeight;
          let painted = false;
          if (image?.complete && image.naturalWidth && layer.tileset && tile - 1 < layer.tileset.tileCount) {
            const tileIndex = tile - 1;
            const sx = layer.tileset.margin + tileIndex % layer.tileset.columns * (layer.tileset.tileWidth + layer.tileset.spacing);
            const sy = layer.tileset.margin + Math.floor(tileIndex / layer.tileset.columns) * (layer.tileset.tileHeight + layer.tileset.spacing);
            if (sx + layer.tileset.tileWidth <= image.naturalWidth && sy + layer.tileset.tileHeight <= image.naturalHeight) {
              context.drawImage(image, sx, sy, layer.tileset.tileWidth, layer.tileset.tileHeight, x, y, layer.tileWidth, layer.tileHeight); painted = true;
            }
          }
          if (!painted) {
            context.fillStyle = layer.solid ? layer.color : `hsl(${tile * 47 % 360} 34% 42%)`;
            context.fillRect(x, y, layer.tileWidth, layer.tileHeight); context.strokeStyle = '#ffffff33'; context.strokeRect(x, y, layer.tileWidth, layer.tileHeight);
          }
        }
      }
      for (const item of scene.entities) {
        context.fillStyle = item.color;
        if (item.kind === 'circle') { context.beginPath(); context.ellipse(item.x + item.width / 2, item.y + item.height / 2, item.width / 2, item.height / 2, 0, 0, Math.PI * 2); context.fill(); }
        else if (item.kind === 'text') { context.font = 'bold 20px system-ui'; context.fillText(item.text || item.name, item.x, item.y + 20); }
        else if (item.kind === 'image' && imageAssets.has(item.asset)) context.drawImage(imageAssets.get(item.asset), item.x, item.y, item.width, item.height);
        else context.fillRect(item.x, item.y, item.width, item.height);
        if (item.behaviors.includes('player')) { context.strokeStyle = '#50e3c2'; context.lineWidth = 2 / scale; context.strokeRect(item.x - 3, item.y - 3, item.width + 6, item.height + 6); }
        if (item.id === selectedId) { context.strokeStyle = '#fff'; context.lineWidth = 2 / scale; context.setLineDash([7 / scale, 4 / scale]); context.strokeRect(item.x - 5, item.y - 5, item.width + 10, item.height + 10); context.setLineDash([]); }
        context.fillStyle = '#fff'; context.font = `${12 / scale}px system-ui`; context.fillText(item.name, item.x, Math.max(12, item.y - 8));
      }
    });
  };
  const renderEntities = () => {
    entitySelect.innerHTML = scene.entities.map(item => `<option value="${esc(item.id)}" ${item.id === selectedId ? 'selected' : ''}>${esc(item.name)}</option>`).join('');
    entitySelect.disabled = !scene.entities.length;
    $('[data-engine-remove]').disabled = !entity();
    const current = entity();
    entityForm.hidden = !current;
    $('[data-engine-inspector-hint]').hidden = !!current;
    if (current) {
      for (const input of entityForm.querySelectorAll('[data-entity-field]')) {
        const key = input.dataset.entityField;
        if (key === 'asset' || key === 'sound') { input.value = current[key] || ''; continue; }
        input.value = key === 'collisionPoints' ? JSON.stringify(current[key] || []) : current[key] ?? '';
      }
      for (const checkbox of entityForm.querySelectorAll('[data-entity-behavior]')) checkbox.checked = current.behaviors.includes(checkbox.dataset.entityBehavior);
    }
    draw();
  };
  const renderRules = () => {
    const target = $('[data-rule-target]');
    target.innerHTML = `<option value="*">Cualquier entidad</option>${scene.entities.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}`;
    $('[data-engine-rules]').innerHTML = (scene.logic || []).map(rule =>
      `<li><span>${esc({ collect: 'Al recoger', hazard: 'Al tocar peligro', start: 'Al iniciar' }[rule.trigger])}</span> → <b>${esc({ score: 'Sumar punto', sound: 'Reproducir sonido', hide: 'Ocultar entidad' }[rule.action])}</b><small>${esc(rule.target === '*' ? 'Cualquier entidad' : scene.entities.find(item => item.id === rule.target)?.name || rule.target)}</small><button type="button" class="btn btn-ghost" data-rule-remove="${esc(rule.id)}" aria-label="Eliminar regla">Eliminar</button></li>`
    ).join('') || '<li>No hay reglas conectadas.</li>';
  };
  const renderAssetSelectors = () => {
    const image = $('[data-entity-field="asset"]'), sound = $('[data-entity-field="sound"]'), catalog = $('[data-engine-audio-catalog]');
    const imageAssets = assets.filter(item => item.type === 'image/svg+xml' || item.type.startsWith('image/'));
    const audioAssets = assets.filter(item => item.type.startsWith('audio/'));
    image.innerHTML = `<option value="">Sin imagen</option>${imageAssets.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}`;
    sound.innerHTML = `<option value="">Sin sonido</option>${audioAssets.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}`;
    const list = $('[data-engine-assets]');
    list.innerHTML = assets.map(item => `<li><span>${esc(item.name)} · ${esc(item.type)}</span><small>${(item.size / 1024).toFixed(1)} KB</small></li>`).join('');
    $('[data-engine-assets-empty]').hidden = !!assets.length;
    engine.audioCatalog().then(items => {
      if (!alive) return;
      catalog.innerHTML = items.length ? `<option value="">Selecciona audio local…</option>${items.map(item => `<option value="${esc(item.id)}">${esc(item.title)} · ${(item.size / 1024).toFixed(1)} KB</option>`).join('')}` : '<option value="">Catálogo de Sound vacío</option>';
      $('[data-engine-import-audio]').disabled = !items.length || !project;
    }).catch(error => { if (alive) setStatus(error.message || 'No se pudo leer el catálogo local de Sound.'); });
  };
  const renderProjectOptions = selected => {
    $('[data-engine-project]').innerHTML = projects.length
      ? projects.map(item => `<option value="${esc(item.id)}" ${item.id === selected ? 'selected' : ''}>${esc(item.name)} · ${item.engineReady ? 'Engine' : 'Proyecto web'} · ${item.files} archivos</option>`).join('')
      : '<option value="">Crea un proyecto para comenzar</option>';
    $('[data-engine-project]').disabled = !projects.length;
  };
  const loadProject = async id => {
    close3D();
    busy = true; enableActions(false);
    try {
      const loaded = await engine.load(id);
      project = loaded; scene = loaded.scene; assets = loaded.assets; selectedId = scene.entities[0]?.id || null;
      imageAssets = new Map();
      for (const asset of assets.filter(item => item.type.startsWith('image/'))) {
        const image = new Image();
        image.onload = draw; image.src = asset.data; imageAssets.set(asset.id, image);
      }
      $('[data-engine-scene-title]').textContent = loaded.name;
      for (const field of el.querySelectorAll('[data-scene-field]')) field.value = scene[field.dataset.sceneField];
      renderProjectOptions(id); renderAssetSelectors(); renderEntities();
      renderRules();
      $('[data-engine-create]').disabled = false; enableActions(true); setStatus('Proyecto local cargado.');
    } catch (error) { setStatus(error.message || 'No se pudo abrir el proyecto.'); }
    finally { busy = false; enableActions(!!project); }
  };
  const createProject = async () => {
    const input = $('[data-engine-new-name]'), button = $('[data-engine-create]');
    busy = true; button.disabled = true; setStatus('Creando proyecto…');
    try {
      const id = await engine.create(input.value);
      input.value = ''; projects = await engine.list(); renderProjectOptions(id); await loadProject(id);
    } catch (error) { setStatus(error.message || 'No se pudo crear el proyecto.'); }
    finally { busy = false; button.disabled = false; }
  };
  const saveScene = async () => {
    if (!project || busy) return;
    busy = true; enableActions(false); setStatus('Guardando escena en este dispositivo…');
    try {
      scene = await engine.save(project.id, scene);
      projects = await engine.list(); renderProjectOptions(project.id); setStatus('Escena guardada en este dispositivo.');
      app.toast(t('Escena guardada en este dispositivo.'));
    } catch (error) { setStatus(error.message || 'No se pudo guardar la escena.'); }
    finally { busy = false; enableActions(!!project); }
  };
  const openPreview = async () => {
    if (!project || busy) return;
    await saveScene();
    try {
      const documentHtml = await engine.runtime(project.id);
      const frame = $('[data-engine-frame]');
      frame.srcdoc = documentHtml;
      $('[data-engine-preview-panel]').hidden = false;
      $('[data-engine-preview-panel]').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setStatus('Vista previa aislada lista.');
    } catch (error) { setStatus(error.message || 'No se pudo preparar la vista previa.'); }
  };
  const exportProject = async () => {
    if (!project || busy) return;
    try {
      await saveScene();
      const result = await engine.exportProject(project.id);
      await app.use('archivos').entregar(result.name, result.bytes);
      setStatus('Proyecto exportado como ZIP.');
    } catch (error) { setStatus(error.message || 'No se pudo exportar el proyecto.'); }
  };
  const createEntity = kind => {
    if (!PRESETS[kind] || scene.entities.length >= MAX_ENTITIES) { setStatus('La escena admite hasta 64 entidades.'); return; }
    const count = scene.entities.length + 1;
    const id = `${kind}-${Date.now().toString(36)}-${count}`;
    const preset = PRESETS[kind];
    const item = { id, name: `${kind === 'player' ? 'Jugador' : kind === 'solid' ? 'Plataforma' : kind === 'collectible' ? 'Coleccionable' : kind === 'hazard' ? 'Peligro' : kind === 'image' ? 'Imagen' : 'Entidad'} ${count}`, x: 100 + (count % 5) * 70, y: 100 + (count % 4) * 55, speed: 120, easing: 'ease-in-out', collisionPoints: [], text: '', asset: '', sound: '', ...preset };
    scene.entities.push(item); selectedId = item.id; renderEntities(); renderRules(); $('[data-engine-add]').value = '';
  };
  const pointerScenePosition = event => {
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(bounds.width / scene.width, bounds.height / scene.height);
    const offsetX = (bounds.width - scene.width * scale) / 2, offsetY = (bounds.height - scene.height * scale) / 2;
    return { x: (event.clientX - bounds.left - offsetX) / scale, y: (event.clientY - bounds.top - offsetY) / scale };
  };
  let dragging = null;
  const pointerDown = event => {
    const point = pointerScenePosition(event);
    const found = [...scene.entities].reverse().find(item => point.x >= item.x && point.x <= item.x + item.width && point.y >= item.y && point.y <= item.y + item.height);
    if (!found) return;
    selectedId = found.id; dragging = { id: found.id, dx: point.x - found.x, dy: point.y - found.y };
    canvas.setPointerCapture(event.pointerId); renderEntities();
  };
  const pointerMove = event => {
    if (!dragging) return;
    const point = pointerScenePosition(event), item = scene.entities.find(value => value.id === dragging.id);
    if (item) { item.x = Math.round(point.x - dragging.dx); item.y = Math.round(point.y - dragging.dy); renderEntities(); }
  };
  const pointerUp = () => { dragging = null; };
  const click = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-engine-create]')) createProject();
    else if (button.matches('[data-engine-save]')) saveScene();
    else if (button.matches('[data-engine-preview]')) openPreview();
    else if (button.matches('[data-engine-close-preview]')) { $('[data-engine-preview-panel]').hidden = true; $('[data-engine-frame]').srcdoc = ''; }
    else if (button.matches('[data-engine-export]')) exportProject();
    else if (button.matches('[data-engine-duplicate]') && project) {
      engine.duplicate(project.id).then(async id => { projects = await engine.list(); renderProjectOptions(id); await loadProject(id); })
        .catch(error => setStatus(error.message || 'No se pudo duplicar el proyecto.'));
    } else if (button.matches('[data-engine-remove]')) {
      if (scene.entities.length <= 1) { setStatus('La escena necesita al menos una entidad.'); return; }
      scene.entities = scene.entities.filter(item => item.id !== selectedId); scene.logic = (scene.logic || []).filter(rule => rule.target === '*' || rule.target !== selectedId); selectedId = scene.entities[0]?.id || null; renderEntities(); renderRules();
    } else if (button.matches('[data-rule-add]')) {
      scene.logic ||= [];
      if (scene.logic.length >= 16) { setStatus('Las reglas admiten hasta 16 conexiones.'); return; }
      if ($('[data-rule-trigger]').value === 'start' && $('[data-rule-action]').value !== 'score') {
        setStatus('El evento Al iniciar solo admite la acción Sumar punto.'); return;
      }
      scene.logic.push({
        id: `rule-${Date.now().toString(36)}-${scene.logic.length}`,
        trigger: $('[data-rule-trigger]').value, action: $('[data-rule-action]').value, target: $('[data-rule-target]').value
      });
      renderRules();
    } else if (button.matches('[data-rule-remove]')) {
      scene.logic = (scene.logic || []).filter(rule => rule.id !== button.dataset.ruleRemove); renderRules();
    } else if (button.matches('[data-engine-import-audio]')) {
      const catalogId = $('[data-engine-audio-catalog]').value;
      if (!project || !catalogId) return;
      button.disabled = true; engine.importCatalogAudio(project.id, catalogId).then(async () => loadProject(project.id))
        .catch(error => setStatus(error.message || 'No se pudo importar el audio.')).finally(() => { if (alive) button.disabled = false; });
    }
  };
  const change = event => {
    if (event.target.matches('[data-engine-project]')) { if (event.target.value) loadProject(event.target.value); return; }
    if (event.target.matches('[data-engine-add]')) { if (event.target.value) createEntity(event.target.value); return; }
    if (event.target.matches('[data-scene-field]')) {
      const key = event.target.dataset.sceneField;
      scene[key] = ['width', 'height', 'gravity'].includes(key) ? Number(event.target.value) : event.target.value;
      $('[data-engine-scene-title]').textContent = scene.title; draw(); return;
    }
    if (event.target.matches('[data-engine-entity]')) { selectedId = event.target.value; renderEntities(); return; }
    if (event.target.matches('[data-entity-field]')) {
      const current = entity(); if (!current) return;
      const key = event.target.dataset.entityField;
      if (key === 'collisionPoints') {
        try {
          const points = JSON.parse(event.target.value || '[]');
          if (!Array.isArray(points) || points.length > 12 || points.some(point => !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y)))) throw new Error();
          current[key] = points.map(point => ({ x: Number(point.x), y: Number(point.y) }));
        } catch { setStatus('El polígono debe ser JSON válido con hasta 12 puntos x/y.'); return; }
      } else current[key] = ['x', 'y', 'width', 'height', 'speed'].includes(key) ? Number(event.target.value) : event.target.value;
      draw(); return;
    }
    if (event.target.matches('[data-entity-behavior]')) {
      const current = entity(); if (!current) return;
      const behavior = event.target.dataset.entityBehavior;
      current.behaviors = event.target.checked ? [...new Set([...current.behaviors, behavior])] : current.behaviors.filter(item => item !== behavior);
      draw(); return;
    }
    if (event.target.matches('[data-engine-asset-file]')) {
      const chosen = [...(event.target.files || [])]; event.target.value = '';
      if (!project || !chosen.length) return;
      Promise.all(chosen.map(async file => {
        if (file.size > 1_500_000 || !/^(?:image\/(?:png|jpeg|webp|gif|svg\+xml)|audio\/(?:mpeg|wav|ogg|webm))$/i.test(file.type)) throw new Error(`"${file.name}" supera el tamaño o formato permitido.`);
        return { name: file.name, data: await new Promise((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error || new Error('No se pudo leer el archivo.')); reader.readAsDataURL(file);
        }) };
      })).then(async input => {
        for (const asset of input) await engine.saveAsset(project.id, asset);
        await loadProject(project.id);
      }).catch(error => setStatus(error.message || 'No se pudo importar el recurso.'));
      return;
    }
    if (event.target.matches('[data-engine-map]')) {
      const file = event.target.files?.[0]; event.target.value = '';
      if (!file || !project) return;
      if (file.size > 500_000) { setStatus('El archivo JSON de mapa no puede superar 500 KB.'); return; }
      file.text().then(text => {
        const data = JSON.parse(text);
        scene = Array.isArray(data.levels) ? importarLdtk(data, Object.fromEntries(assets.map(asset => [asset.id, asset])), scene)
          : importarTiled(data, Object.fromEntries(assets.map(asset => [asset.id, asset])), scene);
        selectedId = scene.entities[0]?.id || null;
        for (const field of el.querySelectorAll('[data-scene-field]')) field.value = scene[field.dataset.sceneField];
        $('[data-engine-scene-title]').textContent = scene.title;
        renderEntities(); renderRules();
        setStatus(`Mapa importado: ${scene.tilemaps.length} capas y ${scene.entities.length} entidades. Guarda la escena para conservarlo.`);
      }).catch(error => setStatus(error.message || 'No se pudo importar el JSON de mapa.'));
      return;
    }
    if (event.target.matches('[data-engine-audio-catalog]')) $('[data-engine-import-audio]').disabled = !event.target.value || !project;
  };
  root.addEventListener('click', click); $('[data-engine-3d-open]').addEventListener('click', open3D); el.addEventListener('change', change);
  canvas.addEventListener('pointerdown', pointerDown); canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp); canvas.addEventListener('pointercancel', pointerUp);
  resizeObserver = new ResizeObserver(draw); resizeObserver.observe(canvas);
  try {
    projects = await engine.list();
    const requested = ctx.q?.project;
    renderProjectOptions(projects.some(item => item.id === requested) ? requested : projects[0]?.id || '');
    if (projects.length) await loadProject(projects.some(item => item.id === requested) ? requested : projects[0].id);
    else { renderAssetSelectors(); renderEntities(); renderRules(); setStatus('Crea un proyecto para empezar a diseñar.'); }
  } catch (error) { setStatus(error.message || 'No se pudieron cargar los proyectos locales.'); }
  return () => {
    alive = false; cancelAnimationFrame(drawFrame); resizeObserver?.disconnect();
    root.removeEventListener('click', click); $('[data-engine-3d-open]').removeEventListener('click', open3D); el.removeEventListener('change', change);
    canvas.removeEventListener('pointerdown', pointerDown); canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', pointerUp); canvas.removeEventListener('pointercancel', pointerUp);
    $('[data-engine-frame]')?.removeAttribute('srcdoc');
  };
}
