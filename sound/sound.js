import { esc } from '../main.js';
import { SOUND_VERSION } from './metadata.js';

export function segundosTexto(segundos) {
  if (!Number.isFinite(segundos) || segundos < 0) return '0:00';
  const total = Math.floor(segundos);
  const minutos = Math.floor(total / 60);
  return `${minutos}:${String(total % 60).padStart(2, '0')}`;
}

export function limitarTramo(inicio, fin, duracion) {
  duracion = Number.isFinite(duracion) ? Math.max(0, duracion) : 0;
  inicio = Number.isFinite(inicio) ? Math.max(0, Math.min(duracion, inicio)) : 0;
  fin = Number.isFinite(fin) ? Math.max(inicio, Math.min(duracion, fin)) : duracion;
  return { inicio, fin };
}

function descargarBlob(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function wavEncode(buffer, inicio = 0, fin = buffer.duration) {
  const inicioFrame = Math.max(0, Math.floor(inicio * buffer.sampleRate));
  const finFrame = Math.min(buffer.length, Math.ceil(fin * buffer.sampleRate));
  const canales = buffer.numberOfChannels;
  const frames = Math.max(0, finFrame - inicioFrame);
  const bytesPorFrame = canales * 2;
  const result = new ArrayBuffer(44 + frames * bytesPorFrame);
  const view = new DataView(result);
  const text = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + frames * bytesPorFrame, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, canales, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * bytesPorFrame, true);
  view.setUint16(32, bytesPorFrame, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * bytesPorFrame, true);
  const canalesDatos = Array.from({ length: canales }, (_, canal) => buffer.getChannelData(canal));
  let offset = 44;
  for (let frame = inicioFrame; frame < finFrame; frame++) {
    for (let canal = 0; canal < canales; canal++) {
      const sample = Math.max(-1, Math.min(1, canalesDatos[canal][frame] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([result], { type: 'audio/wav' });
}

export function generarTono(ctx, frecuencia = 440, duracion = 2, forma = 'sine') {
  frecuencia = Math.max(20, Math.min(20000, Number(frecuencia) || 440));
  duracion = Math.max(.1, Math.min(30, Number(duracion) || 2));
  if (!ctx || typeof ctx.createBuffer !== 'function') throw new Error('El motor de audio no está disponible.');
  const sampleRate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.floor(sampleRate * duracion), sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const tiempo = i / sampleRate;
    const envolvente = Math.min(1, tiempo / .03, (duracion - tiempo) / .08);
    const fase = 2 * Math.PI * frecuencia * tiempo;
    const onda = forma === 'square' ? (Math.sin(fase) >= 0 ? 1 : -1)
      : forma === 'triangle' ? (2 / Math.PI) * Math.asin(Math.sin(fase))
      : forma === 'sawtooth' ? 2 * ((frecuencia * tiempo) % 1) - 1
      : Math.sin(fase);
    data[i] = onda * envolvente * .45;
  }
  return buffer;
}

export default {
  name: 'sound',
  deps: ['datos', 'idiomas'],
  init() {
    return {
      version: SOUND_VERSION,
      formatTime: segundosTexto,
      trimRange: limitarTramo
    };
  },
  routes: {
    async sound(el, ctx, app) {
      const t = key => app.use('idiomas').T(key);
      let audioCtx = null, buffer = null, source = null, gain = null, raf = 0;
      let reproduccionInicio = 0, desplazamiento = 0, duration = 0, seleccionInicio = 0, seleccionFin = 0;
      let volumen = .8, velocidad = 1, bucle = false, nombre = '';
      const ensureContext = () => {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        return audioCtx;
      };
      el.innerHTML = `<section class="sound-studio">
        <header class="sound-header"><div><p class="suite-kicker">NODUSTUDIO SOUND <span class="suite-card-version">${esc(SOUND_VERSION)}</span></p><h1>${esc(t('Estudio de sonido'))}</h1></div><a class="btn" href="#/launcher">${esc(t('Volver al Launcher'))}</a></header>
        <div class="sound-toolbar">
          <label class="btn sound-import">${esc(t('Importar audio'))}<input type="file" accept="audio/*" data-sound-file hidden></label>
          <button class="btn" type="button" data-sound-tone>${esc(t('Generar tono'))}</button>
          <button class="btn" type="button" data-sound-play disabled>▶ ${esc(t('Reproducir'))}</button>
          <button class="btn" type="button" data-sound-stop disabled>■ ${esc(t('Detener'))}</button>
          <button class="btn" type="button" data-sound-export disabled>${esc(t('Exportar WAV'))}</button>
        </div>
        <div class="sound-workspace">
          <canvas class="sound-waveform" width="1000" height="280" aria-label="${esc(t('Forma de onda'))}"></canvas>
          <div class="sound-empty" data-sound-empty>${esc(t('Importa un archivo de audio o genera un tono para comenzar.'))}</div>
          <div class="sound-selection" data-sound-selection hidden>
            <label>${esc(t('Inicio'))}<input type="range" min="0" max="0" step=".01" value="0" data-sound-start></label>
            <label>${esc(t('Fin'))}<input type="range" min="0" max="0" step=".01" value="0" data-sound-end></label>
          </div>
        </div>
        <div class="sound-controls">
          <label>${esc(t('Volumen'))}<input type="range" min="0" max="1" step=".01" value=".8" data-sound-volume></label>
          <label>${esc(t('Velocidad'))}<select data-sound-speed><option value=".5">0.5×</option><option value=".75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>
          <label><input type="checkbox" data-sound-loop> ${esc(t('Bucle'))}</label>
          <span class="sound-time" data-sound-time>0:00 / 0:00</span>
        </div>
        <div class="sound-tone" data-sound-tone-panel hidden>
          <label>${esc(t('Frecuencia'))}<input type="number" min="20" max="20000" value="440" data-sound-frequency></label>
          <label>${esc(t('Duración'))}<input type="number" min=".1" max="30" step=".1" value="2" data-sound-duration></label>
          <label>${esc(t('Forma'))}<select data-sound-shape><option value="sine">Sine</option><option value="triangle">Triangle</option><option value="square">Square</option><option value="sawtooth">Sawtooth</option></select></label>
          <button class="btn btn-primario" type="button" data-sound-create-tone>${esc(t('Crear tono'))}</button>
        </div>
      </section>`;

      const canvas = el.querySelector('.sound-waveform'), ctxCanvas = canvas.getContext('2d');
      const empty = el.querySelector('[data-sound-empty]');
      const selection = el.querySelector('[data-sound-selection]');
      const startRange = el.querySelector('[data-sound-start]');
      const endRange = el.querySelector('[data-sound-end]');
      const time = el.querySelector('[data-sound-time]');
      const btnPlay = el.querySelector('[data-sound-play]');
      const btnStop = el.querySelector('[data-sound-stop]');
      const btnExport = el.querySelector('[data-sound-export]');
      const setEnabled = () => { [btnPlay, btnStop, btnExport].forEach(btn => { if (btn) btn.disabled = !buffer; }); };
      const drawWave = (cursor = desplazamiento) => {
        if (!ctxCanvas || !buffer) return;
        const rect = canvas.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(320, Math.round(rect.width * ratio));
        canvas.height = Math.round(280 * ratio);
        ctxCanvas.setTransform(ratio, 0, 0, ratio, 0, 0);
        const width = canvas.width / ratio, height = canvas.height / ratio;
        ctxCanvas.clearRect(0, 0, width, height);
        ctxCanvas.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--panel') || '#171a24';
        ctxCanvas.fillRect(0, 0, width, height);
        ctxCanvas.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--borde') || '#343849';
        ctxCanvas.beginPath(); ctxCanvas.moveTo(0, height / 2); ctxCanvas.lineTo(width, height / 2); ctxCanvas.stroke();
        const data = buffer.getChannelData(0), step = Math.max(1, Math.floor(data.length / width));
        ctxCanvas.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--acento') || '#5b5bd6';
        ctxCanvas.beginPath();
        for (let x = 0; x < width; x++) {
          let min = 1, max = -1;
          const start = x * step;
          for (let i = 0; i < step && start + i < data.length; i++) { const value = data[start + i]; if (value < min) min = value; if (value > max) max = value; }
          ctxCanvas.moveTo(x, (1 + min) * height / 2);
          ctxCanvas.lineTo(x, (1 + max) * height / 2);
        }
        ctxCanvas.stroke();
        const inicioX = seleccionInicio / duration * width, finX = seleccionFin / duration * width;
        ctxCanvas.fillStyle = 'rgba(91,91,214,.16)';
        ctxCanvas.fillRect(inicioX, 0, Math.max(0, finX - inicioX), height);
        ctxCanvas.strokeStyle = '#f6c85f';
        ctxCanvas.beginPath(); ctxCanvas.moveTo(cursor / duration * width, 0); ctxCanvas.lineTo(cursor / duration * width, height); ctxCanvas.stroke();
      };
      const actualizarTiempo = () => {
        if (!buffer) return;
        if (source) {
          const elapsed = (audioCtx.currentTime - reproduccionInicio) * velocidad;
          desplazamiento = Math.min(seleccionFin, desplazamiento + elapsed - (audioCtx.currentTime - reproduccionInicio) * 0);
        }
        time.textContent = `${segundosTexto(desplazamiento)} / ${segundosTexto(duration)}`;
        drawWave(desplazamiento);
        raf = requestAnimationFrame(actualizarTiempo);
      };
      const detener = () => {
        if (source) { try { source.stop(); } catch {} source.disconnect(); source = null; }
        cancelAnimationFrame(raf);
      };
      const reproducir = () => {
        if (!buffer) return;
        const ctx = ensureContext();
        detener();
        if (!gain) gain = ctx.createGain();
        gain.gain.value = volumen;
        gain.connect(ctx.destination);
        const inicio = desplazamiento >= seleccionFin ? seleccionInicio : desplazamiento;
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = velocidad;
        source.loop = bucle;
        source.loopStart = seleccionInicio;
        source.loopEnd = seleccionFin;
        source.connect(gain);
        reproduccionInicio = ctx.currentTime;
        desplazamiento = inicio;
        source.start(0, inicio);
        source.onended = () => { if (!bucle) { source = null; desplazamiento = seleccionFin; time.textContent = `${segundosTexto(desplazamiento)} / ${segundosTexto(duration)}`; drawWave(desplazamiento); } };
        const tick = () => {
          if (!source) return;
          desplazamiento = inicio + (ctx.currentTime - reproduccionInicio) * velocidad;
          if (desplazamiento >= seleccionFin) { if (bucle) desplazamiento = seleccionInicio + (desplazamiento - seleccionInicio) % (seleccionFin - seleccionInicio); else detener(); }
          time.textContent = `${segundosTexto(desplazamiento)} / ${segundosTexto(duration)}`;
          drawWave(desplazamiento);
          if (source) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      };
      const cargarBuffer = (nuevoBuffer, nuevoNombre) => {
        buffer = nuevoBuffer;
        nombre = nuevoNombre;
        duration = buffer.duration;
        desplazamiento = 0;
        seleccionInicio = 0;
        seleccionFin = duration;
        empty.hidden = true;
        selection.hidden = false;
        startRange.max = String(duration); endRange.max = String(duration);
        startRange.value = '0'; endRange.value = String(duration);
        setEnabled();
        time.textContent = `${segundosTexto(desplazamiento)} / ${segundosTexto(duration)}`;
        drawWave();
      };
      el.querySelector('[data-sound-file]').addEventListener('change', async event => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (file.size > 50_000_000) { app.toast(t('El archivo supera el límite local de 50 MB.')); return; }
        try {
          const ctx = ensureContext();
          cargarBuffer(await ctx.decodeAudioData(await file.arrayBuffer()), file.name);
          app.toast(t('Audio cargado.'));
        } catch { app.toast(t('No se pudo decodificar el archivo de audio.')); }
      });
      el.querySelector('[data-sound-tone]').addEventListener('click', () => { el.querySelector('[data-sound-tone-panel]').hidden = !el.querySelector('[data-sound-tone-panel]').hidden; });
      el.querySelector('[data-sound-create-tone]').addEventListener('click', () => {
        try {
          const ctx = ensureContext();
          cargarBuffer(generarTono(ctx, el.querySelector('[data-sound-frequency]').value, el.querySelector('[data-sound-duration]').value, el.querySelector('[data-sound-shape]').value), 'tono-nodustudio.wav');
          app.toast(t('Tono generado.'));
        } catch (error) { app.toast(error.message); }
      });
      btnPlay.addEventListener('click', reproducir);
      btnStop.addEventListener('click', () => { detener(); desplazamiento = seleccionInicio; time.textContent = `${segundosTexto(desplazamiento)} / ${segundosTexto(duration)}`; drawWave(desplazamiento); });
      btnExport.addEventListener('click', () => {
        if (!buffer) return;
        const tramo = limitarTramo(seleccionInicio, seleccionFin, duration);
        descargarBlob(wavEncode(buffer, tramo.inicio, tramo.fin), (nombre.replace(/\.[^.]+$/, '') || 'audio') + '-recorte.wav');
        app.toast(t('WAV exportado.'));
      });
      el.querySelector('[data-sound-volume]').addEventListener('input', event => { volumen = Number(event.target.value); if (gain) gain.gain.value = volumen; });
      el.querySelector('[data-sound-speed]').addEventListener('change', event => { velocidad = Number(event.target.value); if (source) { detener(); reproducir(); } });
      el.querySelector('[data-sound-loop]').addEventListener('change', event => { bucle = event.target.checked; if (source) source.loop = bucle; });
      startRange.addEventListener('input', event => { seleccionInicio = Number(event.target.value); if (seleccionInicio > seleccionFin) seleccionFin = seleccionInicio; endRange.value = String(seleccionFin); desplazamiento = seleccionInicio; drawWave(desplazamiento); });
      endRange.addEventListener('input', event => { seleccionFin = Number(event.target.value); if (seleccionFin < seleccionInicio) seleccionInicio = seleccionFin; startRange.value = String(seleccionInicio); drawWave(desplazamiento); });
      addEventListener('resize', drawWave, { passive: true });
      setEnabled();
      return () => { detener(); removeEventListener('resize', drawWave); if (audioCtx) audioCtx.close().catch(() => {}); };
    }
  }
};
