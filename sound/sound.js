import { esc } from '../main.js';
import { SOUND_VERSION } from './metadata.js';
import { crearZip, leerZip } from '../plataforma/zip.js';
import { exportarMidi, importarMidi } from './midi.js';

const MAX_TRACKS = 16;
const MAX_TRACK_BYTES = 50_000_000;
const MAX_PROJECT_BYTES = 100_000_000;
const MAX_DURATION = 600;
const MAX_RENDER_DURATION = 300;
const SAMPLE_RATE = 44100;
const STORAGE_KEY = 'sound_project_v1';

export function segundosTexto(segundos) {
  if (!Number.isFinite(segundos) || segundos < 0) return '0:00';
  const total = Math.floor(segundos);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function segundosPreciso(segundos) {
  return Number.isFinite(segundos) && segundos >= 0 ? `${segundos.toFixed(2)} s` : '0.00 s';
}

export function limitarTramo(inicio, fin, duracion) {
  duracion = Number.isFinite(duracion) ? Math.max(0, duracion) : 0;
  inicio = Number.isFinite(inicio) ? Math.max(0, Math.min(duracion, inicio)) : 0;
  fin = Number.isFinite(fin) ? Math.max(inicio, Math.min(duracion, fin)) : duracion;
  return { inicio, fin };
}

export function validarComposicionMusical(project) {
  if (!project || typeof project !== 'object' || !Array.isArray(project.tracks) ||
      project.tracks.length < 1 || project.tracks.length > 4 ||
      !Number.isFinite(project.tempo) || project.tempo < 50 || project.tempo > 180) {
    throw new Error('La IA devolvió una composición fuera de los límites permitidos.');
  }
  let totalNotes = 0;
  const tracks = project.tracks.map((track, index) => {
    if (!track || typeof track.name !== 'string' || !Array.isArray(track.notes) ||
        track.notes.length < 1 || track.notes.length > 64 ||
        !['sine', 'triangle', 'square', 'sawtooth'].includes(track.wave)) {
      throw new Error(`La pista ${index + 1} de la composición no es válida.`);
    }
    totalNotes += track.notes.length;
    const notes = track.notes.map(note => {
      if (!Number.isInteger(note.pitch) || note.pitch < 36 || note.pitch > 84 ||
          !Number.isFinite(note.start) || note.start < 0 || note.start > 31 || note.start + note.duration > 32 ||
          !Number.isFinite(note.duration) || note.duration < .125 || note.duration > 8 ||
          !Number.isFinite(note.velocity) || note.velocity < .05 || note.velocity > 1) {
        throw new Error('La IA devolvió una nota fuera de los límites permitidos.');
      }
      return { pitch: note.pitch, start: note.start, duration: note.duration, velocity: note.velocity };
    });
    return { name: track.name.slice(0, 60), wave: track.wave, notes };
  });
  if (totalNotes > 256) throw new Error('La composición supera el límite de 256 notas.');
  return { title: String(project.title || 'Composición IA').slice(0, 80), tempo: project.tempo, tracks };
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
    const envolvente = Math.max(0, Math.min(1, tiempo / .03, (duracion - tiempo) / .08));
    const fase = 2 * Math.PI * frecuencia * tiempo;
    const onda = forma === 'square' ? (Math.sin(fase) >= 0 ? 1 : -1)
      : forma === 'triangle' ? (2 / Math.PI) * Math.asin(Math.sin(fase))
      : forma === 'sawtooth' ? 2 * ((frecuencia * tiempo) % 1) - 1
      : Math.sin(fase);
    data[i] = onda * envolvente * .45;
  }
  return buffer;
}

export function codificarWav(buffer, inicio = 0, fin = buffer.duration, { normalizar = false } = {}) {
  const inicioFrame = Math.max(0, Math.floor(inicio * buffer.sampleRate));
  const finFrame = Math.min(buffer.length, Math.ceil(fin * buffer.sampleRate));
  const canales = Math.max(1, Math.min(2, buffer.numberOfChannels));
  const frames = Math.max(0, finFrame - inicioFrame);
  const bytesPorFrame = canales * 2;
  if (frames * bytesPorFrame > 0xffffffff - 36) throw new Error('El WAV supera el tamaño máximo compatible.');
  const result = new ArrayBuffer(44 + frames * bytesPorFrame);
  const view = new DataView(result);
  const text = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + frames * bytesPorFrame, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, canales, true); view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * bytesPorFrame, true); view.setUint16(32, bytesPorFrame, true);
  view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, frames * bytesPorFrame, true);
  const data = Array.from({ length: canales }, (_, channel) => buffer.getChannelData(channel));
  let escala = 1;
  if (normalizar) {
    let pico = 0;
    for (const channel of data) {
      for (let frame = inicioFrame; frame < finFrame; frame++) pico = Math.max(pico, Math.abs(channel[frame] || 0));
    }
    if (pico > 0) escala = .999 / pico;
  }
  let offset = 44;
  for (let frame = inicioFrame; frame < finFrame; frame++) {
    for (let channel = 0; channel < canales; channel++) {
      const sample = Math.max(-1, Math.min(1, (data[channel][frame] || 0) * escala));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(result);
}

function descargar(bytes, nombre, tipo = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = nombre;
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function nombreSeguro(value, fallback) {
  const name = String(value || fallback).trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 80);
  return name || fallback;
}

export function programarFundido(parametro, { ganancia, fundidoEntrada = 0, fundidoSalida = 0, duracionClip, transcurrido = 0, cuando = 0, duracion } = {}) {
  const final = Math.max(0, transcurrido + duracion);
  const nivelEn = posicion => {
    const entrada = fundidoEntrada > 0 ? Math.min(1, posicion / fundidoEntrada) : 1;
    const salida = fundidoSalida > 0 ? Math.min(1, Math.max(0, duracionClip - posicion) / fundidoSalida) : 1;
    return Math.max(.0001, ganancia * Math.min(entrada, salida));
  };
  parametro.cancelScheduledValues(cuando);
  parametro.setValueAtTime(nivelEn(transcurrido), cuando);
  const puntos = [fundidoEntrada, duracionClip - fundidoSalida].filter(posicion => posicion > transcurrido && posicion < final);
  for (const posicion of puntos) parametro.linearRampToValueAtTime(nivelEn(posicion), cuando + posicion - transcurrido);
  parametro.linearRampToValueAtTime(nivelEn(final), cuando + duracion);
}

const impulseBuffers = new WeakMap();

function respuestaImpulso(ctx) {
  if (impulseBuffers.has(ctx)) return impulseBuffers.get(ctx);
  const duration = 1.8, length = Math.ceil(ctx.sampleRate * duration), impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const decay = (1 - i / length) ** 2.5;
      data[i] = (Math.sin(i * 12.9898 + channel * 78.233) * 43758.5453 % 1) * decay;
    }
  }
  impulseBuffers.set(ctx, impulse);
  return impulse;
}

function curvaDistorsion(amount) {
  const size = 2048, curve = new Float32Array(size), drive = 1 + amount * 40;
  for (let i = 0; i < size; i++) {
    const x = i * 2 / (size - 1) - 1;
    curve[i] = Math.tanh(drive * x) / Math.tanh(drive);
  }
  return curve;
}

function conectarEfectos(ctx, track, input, destination) {
  const nodes = [];
  input.connect(destination);
  if (track.reverb > 0) {
    const convolver = ctx.createConvolver(), wet = ctx.createGain();
    convolver.buffer = respuestaImpulso(ctx); wet.gain.value = track.reverb;
    input.connect(convolver); convolver.connect(wet).connect(destination); nodes.push(convolver, wet);
  }
  if (track.delay > 0) {
    const delay = ctx.createDelay(2), feedback = ctx.createGain(), wet = ctx.createGain();
    delay.delayTime.value = .32; feedback.gain.value = .32; wet.gain.value = track.delay;
    input.connect(delay); delay.connect(feedback).connect(delay); delay.connect(wet).connect(destination);
    nodes.push(delay, feedback, wet);
  }
  if (track.distortion > 0) {
    const shaper = ctx.createWaveShaper(), wet = ctx.createGain();
    shaper.curve = curvaDistorsion(track.distortion); shaper.oversample = '2x'; wet.gain.value = track.distortion * .5;
    input.connect(shaper); shaper.connect(wet).connect(destination); nodes.push(shaper, wet);
  }
  return nodes;
}

function synthesizeNoteTracks(ctx, composition) {
  const score = validarComposicionMusical(composition);
  const beat = 60 / score.tempo;
  const duration = Math.max(...score.tracks.flatMap(track => track.notes.map(note => (note.start + note.duration) * beat)));
  if (!(duration > 0) || duration > 40) throw new Error('La composición supera los 40 segundos de audio.');
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) throw new Error('Este navegador no permite sintetizar la composición.');
  return Promise.all(score.tracks.map(async track => {
    const length = Math.ceil(duration * SAMPLE_RATE);
    const offline = new Offline(2, length, SAMPLE_RATE);
    for (const note of track.notes) {
      const start = note.start * beat, noteDuration = note.duration * beat;
      const oscillator = offline.createOscillator(), envelope = offline.createGain();
      oscillator.type = track.wave;
      oscillator.frequency.value = 440 * 2 ** ((note.pitch - 69) / 12);
      const peak = Math.max(.01, Math.min(.8, note.velocity * .55));
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.linearRampToValueAtTime(peak, start + Math.min(.02, noteDuration / 4));
      envelope.gain.setValueAtTime(peak, Math.max(start + .02, start + noteDuration * .72));
      envelope.gain.exponentialRampToValueAtTime(.0001, start + noteDuration);
      oscillator.connect(envelope).connect(offline.destination);
      oscillator.start(start); oscillator.stop(start + noteDuration + .015);
    }
    return {
      name: track.name, buffer: await offline.startRendering(), start: 0, trimStart: 0,
      gain: .8, pan: 0, muted: false, solo: false, filter: 'none', cutoff: 12000,
      reverb: 0, delay: 0, distortion: 0, wave: track.wave,
      midi: { wave: track.wave, notes: track.notes.map(note => ({ ...note })) }
    };
  })).then(tracks => ({ title: score.title, tempo: score.tempo, tracks }));
}

function manifestFor(project, tracks) {
  return {
    format: 'nodustudio.sound',
    version: 1,
    title: project.title,
    tempo: project.tempo,
    createdAt: project.createdAt || new Date().toISOString(),
    master: project.master,
    normalize: project.normalize,
    snapToBeat: project.snapToBeat,
    tracks: tracks.map((track, index) => ({
      file: `audio/track-${index + 1}.wav`,
      name: track.name,
      start: track.start,
      trimStart: track.trimStart,
      trimEnd: track.trimEnd,
      gain: track.gain,
      pan: track.pan,
      muted: track.muted,
      solo: track.solo,
      filter: track.filter,
      cutoff: track.cutoff,
      reverb: track.reverb,
      delay: track.delay,
      distortion: track.distortion,
      fadeIn: track.fadeIn,
      fadeOut: track.fadeOut,
      midi: track.midi || null,
      ai: track.ai || null
    }))
  };
}

export default {
  name: 'sound',
  deps: ['datos', 'idiomas'],
  init() {
    return { version: SOUND_VERSION, formatTime: segundosTexto, formatPreciseTime: segundosPreciso, trimRange: limitarTramo, validateComposition: validarComposicionMusical, scheduleFade: programarFundido };
  },
  routes: {
    async sound(el, ctx, app) {
      const t = key => app.use('idiomas').T(key);
      const datos = app.use('datos');
      let audioCtx = null, tracks = [], projectTitle = 'Mi proyecto de audio', tempo = 120, createdAt = new Date().toISOString();
      const selectedTracks = new Set();
      let playing = false, playhead = 0, startedAt = 0, raf = 0, nextId = 1, loadGeneration = 0, projectLoadGeneration = 0, aiGeneration = 0, aiController = null, activeMaster = null, resumeAfterEdit = false, recorder = null, recordingStream = null, recordingTimeout = 0, routeActive = true;
      const liveSources = new Set();
      const ensureContext = () => {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) throw new Error('Este navegador no incluye Web Audio.');
        if (!audioCtx) audioCtx = new AudioContextClass();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        return audioCtx;
      };
      const durationOf = () => tracks.reduce((end, track) => Math.max(end, track.start + Math.max(0, track.trimEnd - track.trimStart)), 0);
      const isAudible = track => !track.muted && (!tracks.some(item => item.solo) || track.solo);
      const updateTransport = () => {
        if (!playing) return;
        playhead = Math.min(durationOf(), startedAt + audioCtx.currentTime - playStartContext);
        time.textContent = `${segundosTexto(playhead)} / ${segundosTexto(durationOf())}`;
        playheadRange.value = String(playhead);
        if (playhead >= durationOf()) { stopTransport(false); return; }
        raf = requestAnimationFrame(updateTransport);
      };
      let playStartContext = 0;

      el.innerHTML = `<section class="sound-studio">
        <header class="sound-header">
          <div><p class="suite-kicker">NODUSTUDIO SOUND <span class="suite-card-version">${esc(SOUND_VERSION)}</span></p><h1>${esc(t('Estudio de sonido'))}</h1><p class="sound-tagline">${esc(t('Crea y mezcla audio localmente. Tus pistas no se suben.'))}</p></div>
          <a class="btn" href="#/launcher">${esc(t('Volver al Launcher'))}</a>
        </header>
        <section class="sound-project-bar" aria-label="${esc(t('Proyecto de audio'))}">
          <label>${esc(t('Proyecto'))}<input class="campo" maxlength="80" value="${esc(projectTitle)}" data-sound-title></label>
          <label>${esc(t('Tempo'))}<input class="campo" type="number" min="40" max="240" value="120" data-sound-tempo></label>
          <button class="btn" type="button" data-sound-save-local>${esc(t('Guardar local'))}</button>
          <button class="btn" type="button" data-sound-open-local>${esc(t('Abrir guardado'))}</button>
          <button class="btn" type="button" data-sound-export-project>${esc(t('Exportar proyecto'))}</button>
          <label class="btn sound-import">${esc(t('Abrir proyecto'))}<input type="file" accept=".nodusound,.zip,application/zip" data-sound-file hidden></label>
        </section>
        <div class="sound-toolbar">
          <label class="btn sound-import">${esc(t('Añadir pistas'))}<input type="file" accept="audio/*" multiple data-sound-audio hidden></label>
          <button class="btn" type="button" data-sound-record>${esc(t('Grabar micrófono'))}</button>
          <span class="sound-record-status" data-sound-record-status role="status" aria-live="polite"></span>
          <label class="btn sound-import">${esc(t('Importar MIDI'))}<input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" data-sound-midi hidden></label>
          <button class="btn" type="button" data-sound-midi-export disabled>${esc(t('Exportar MIDI'))}</button>
          <button class="btn" type="button" data-sound-tone>${esc(t('Crear tono'))}</button>
          <button class="btn btn-primario" type="button" data-sound-play disabled>▶ ${esc(t('Reproducir'))}</button>
          <button class="btn" type="button" data-sound-stop disabled>■ ${esc(t('Detener'))}</button>
          <button class="btn" type="button" data-sound-export disabled>${esc(t('Exportar mezcla WAV'))}</button>
          <button class="btn" type="button" data-sound-selection-export disabled>${esc(t('Exportar selección WAV'))}</button>
          <button class="btn btn-ghost" type="button" data-sound-selection-mute disabled>${esc(t('Silenciar selección'))}</button>
          <button class="btn btn-ghost" type="button" data-sound-selection-delete disabled>${esc(t('Eliminar selección'))}</button>
          <button class="btn" type="button" data-sound-ai>${esc(t('Crear música con IA'))}</button>
          <button class="btn btn-ghost" type="button" data-sound-ai-config>${esc(t('Configurar IA'))}</button>
          <button class="btn btn-ghost" type="button" data-sound-ai-catalog>${esc(t('Catálogo musical IA'))}</button>
          <small class="sound-shortcuts">${esc(t('Atajos: espacio reproduce/pausa, Ctrl/Cmd+S guarda y Ctrl/Cmd+E exporta.'))}</small>
        </div>
        <section class="sound-ai-panel" data-sound-ai-panel hidden>
          <label>${esc(t('Describe el estilo, instrumentos y ambiente'))}<textarea class="campo" rows="2" maxlength="2000" data-sound-ai-prompt placeholder="${esc(t('Ejemplo: una intro tranquila de 8 compases, piano cálido y bajo suave'))}"></textarea></label>
          <div class="sound-ai-options">
            <label>${esc(t('Duración del audio'))}<select class="campo" data-sound-ai-duration><option value="15000">15 s</option><option value="30000" selected>30 s</option><option value="60000">60 s</option><option value="120000">120 s</option><option value="300000">300 s</option></select></label>
            <label class="sound-normalize"><input type="checkbox" data-sound-ai-instrumental checked> ${esc(t('Solo instrumental'))}</label>
          </div>
          <div class="sound-ai-actions">
            <button class="btn" type="button" data-sound-ai-submit>${esc(t('Crear arreglo de notas'))}</button>
            <button class="btn btn-primario" type="button" data-sound-ai-audio>${esc(t('Generar audio real con ElevenLabs'))}</button>
          </div>
          <span data-sound-ai-status role="status" aria-live="polite"></span>
        </section>
        <section class="sound-transport">
          <label>${esc(t('Posición'))}<input type="range" min="0" max="0" step=".01" value="0" data-sound-playhead></label>
          <span class="sound-time" data-sound-time>0:00 / 0:00</span>
          <label class="sound-master">${esc(t('Volumen maestro'))}<input type="range" min="0" max="1" step=".01" value=".85" data-sound-master></label>
          <label class="sound-normalize"><input type="checkbox" data-sound-normalize checked> ${esc(t('Normalizar mezcla al exportar'))}</label>
          <label class="sound-normalize"><input type="checkbox" data-sound-snap checked> ${esc(t('Ajustar inicios a la cuadrícula de tempo'))}</label>
        </section>
        <section class="sound-track-list" data-sound-tracks aria-label="${esc(t('Pistas de audio'))}"></section>
        <p class="sound-empty" data-sound-empty>${esc(t('Añade archivos de audio o crea un arreglo con IA para comenzar.'))}</p>
        <div class="sound-tone" data-sound-tone-panel hidden>
          <label>${esc(t('Frecuencia'))}<input type="number" min="20" max="20000" value="440" data-sound-frequency></label>
          <label>${esc(t('Duración'))}<input type="number" min=".1" max="30" step=".1" value="2" data-sound-duration></label>
          <label>${esc(t('Forma de onda'))}<select data-sound-shape><option value="sine">Sine</option><option value="triangle">Triangle</option><option value="square">Square</option><option value="sawtooth">Sawtooth</option></select></label>
          <button class="btn btn-primario" type="button" data-sound-create-tone>${esc(t('Añadir tono como pista'))}</button>
        </div>
      </section>`;

      const q = selector => el.querySelector(selector);
      const trackList = q('[data-sound-tracks]');
      const empty = q('[data-sound-empty]');
      const playButton = q('[data-sound-play]');
      const stopButton = q('[data-sound-stop]');
      const exportButton = q('[data-sound-export]');
      const selectionExportButton = q('[data-sound-selection-export]');
      const selectionMuteButton = q('[data-sound-selection-mute]');
      const selectionDeleteButton = q('[data-sound-selection-delete]');
      const midiExportButton = q('[data-sound-midi-export]');
      const recordButton = q('[data-sound-record]');
      const recordStatus = q('[data-sound-record-status]');
      const time = q('[data-sound-time]');
      const playheadRange = q('[data-sound-playhead]');
      const aiStatus = q('[data-sound-ai-status]');
      const setButtonState = () => {
        playButton.disabled = !tracks.length || playing;
        stopButton.disabled = !playing;
        exportButton.disabled = !tracks.length;
        selectionExportButton.disabled = !selectedTracks.size;
        selectionMuteButton.disabled = !selectedTracks.size;
        selectionDeleteButton.disabled = !selectedTracks.size;
        midiExportButton.disabled = !tracks.some(track => track.midi?.notes?.length);
        empty.hidden = !!tracks.length;
        playheadRange.max = String(Math.max(0, durationOf()));
        playheadRange.value = String(Math.min(playhead, durationOf()));
        time.textContent = `${segundosTexto(playhead)} / ${segundosTexto(durationOf())}`;
      };
      const drawTrack = (canvas, track) => {
        const context = canvas.getContext('2d');
        if (!context) return;
        const rect = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2);
        const width = Math.max(320, Math.round(rect.width * ratio)), height = Math.round(86 * ratio);
        canvas.width = width; canvas.height = height;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        const w = width / ratio, h = height / ratio, total = Math.max(1, durationOf());
        context.clearRect(0, 0, w, h);
        context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg') || '#11131b';
        context.fillRect(0, 0, w, h);
        const trimDuration = Math.max(.001, track.trimEnd - track.trimStart);
        const left = track.start / total * w, right = (track.start + trimDuration) / total * w;
        context.fillStyle = track.muted ? 'rgba(130,140,160,.18)' : 'rgba(91,140,255,.18)';
        context.fillRect(left, 0, Math.max(1, right - left), h);
        context.strokeStyle = track.muted ? '#778096' : getComputedStyle(document.documentElement).getPropertyValue('--acento') || '#5b5bd6';
        context.beginPath();
        const data = track.buffer.getChannelData(0), step = Math.max(1, Math.floor(data.length * (trimDuration / track.buffer.duration) / Math.max(1, right - left)));
        const first = Math.floor(track.trimStart * track.buffer.sampleRate);
        const pixels = Math.max(1, Math.ceil(right - left));
        for (let x = 0; x < pixels; x++) {
          let min = 1, max = -1, offset = first + x * step;
          for (let i = 0; i < step && offset + i < data.length; i++) { min = Math.min(min, data[offset + i]); max = Math.max(max, data[offset + i]); }
          const drawX = left + x;
          context.moveTo(drawX, (1 + min) * h / 2); context.lineTo(drawX, (1 + max) * h / 2);
        }
        context.stroke();
        const position = playhead / total * w;
        context.strokeStyle = '#f6c85f'; context.beginPath(); context.moveTo(position, 0); context.lineTo(position, h); context.stroke();
      };
      const renderTracks = () => {
        trackList.innerHTML = tracks.map((track, index) => `<article class="sound-track ${track.muted ? 'is-muted' : ''}" data-sound-track="${esc(track.id)}">
          <header><label class="sound-track-select"><input type="checkbox" data-track-select ${selectedTracks.has(track.id) ? 'checked' : ''} aria-label="${esc(t('Seleccionar pista'))} ${index + 1}"><span>${esc(t('Seleccionar pista'))}</span></label><label class="sound-track-name">${esc(t('Pista'))} ${index + 1}<input class="campo" maxlength="80" value="${esc(track.name)}" data-track-name></label><span class="sound-track-duration">${esc(segundosTexto(track.trimEnd - track.trimStart))}</span>
            ${track.ai ? `<span class="sound-ai-tag">${esc(t('Generada con IA'))} · ${esc(track.ai.provider)}</span>` : ''}
            ${track.midi ? `<span class="sound-ai-tag">${esc(t('Arreglo MIDI'))}</span>` : ''}
            <button class="btn btn-ghost" type="button" data-track-mute aria-pressed="${track.muted}">${esc(t(track.muted ? 'Activar' : 'Silenciar'))}</button>
            <button class="btn btn-ghost" type="button" data-track-solo aria-pressed="${track.solo}">${esc(t(track.solo ? 'Quitar solo' : 'Solo'))}</button>
            <button class="btn btn-ghost" type="button" data-track-up ${index === 0 ? 'disabled' : ''} aria-label="${esc(t('Subir pista'))}">↑</button>
            <button class="btn btn-ghost" type="button" data-track-down ${index === tracks.length - 1 ? 'disabled' : ''} aria-label="${esc(t('Bajar pista'))}">↓</button>
            <button class="btn btn-ghost" type="button" data-track-duplicate>${esc(t('Duplicar'))}</button>
            <button class="btn btn-ghost" type="button" data-track-export>${esc(t('Exportar pista WAV'))}</button>
            <button class="btn btn-ghost" type="button" data-track-remove>${esc(t('Eliminar'))}</button>
          </header>
          <canvas class="sound-track-wave" width="1000" height="86" aria-label="${esc(t('Forma de onda'))} · ${esc(track.name)}"></canvas>
          <div class="sound-track-controls">
            <label>${esc(t('Inicio en mezcla'))}<input type="range" min="0" max="${Math.max(0, MAX_DURATION - (track.trimEnd - track.trimStart))}" step=".001" value="${track.start}" data-track-position><output>${segundosPreciso(track.start)}</output></label>
            <label>${esc(t('Volumen de pista'))}<input type="range" min="0" max="1.5" step=".01" value="${track.gain}" data-track-gain></label>
            <label>${esc(t('Panorama'))}<input type="range" min="-1" max="1" step=".01" value="${track.pan}" data-track-pan><output>${track.pan < 0 ? 'L ' + Math.round(-track.pan * 100) : track.pan > 0 ? 'R ' + Math.round(track.pan * 100) : 'C'}</output></label>
            <label>${esc(t('Filtro'))}<select data-track-filter><option value="none" ${track.filter === 'none' ? 'selected' : ''}>${esc(t('Ninguno'))}</option><option value="lowpass" ${track.filter === 'lowpass' ? 'selected' : ''}>${esc(t('Pasa bajos'))}</option><option value="highpass" ${track.filter === 'highpass' ? 'selected' : ''}>${esc(t('Pasa altos'))}</option></select></label>
            <label>${esc(t('Frecuencia del filtro'))}<input type="range" min="100" max="16000" step="10" value="${track.cutoff}" data-track-cutoff><output>${Math.round(track.cutoff)} Hz</output></label>
            <label>${esc(t('Reverberación'))}<input type="range" min="0" max="1" step=".01" value="${track.reverb}" data-track-reverb><output>${Math.round(track.reverb * 100)}%</output></label>
            <label>${esc(t('Eco'))}<input type="range" min="0" max="1" step=".01" value="${track.delay}" data-track-delay><output>${Math.round(track.delay * 100)}%</output></label>
            <label>${esc(t('Distorsión'))}<input type="range" min="0" max="1" step=".01" value="${track.distortion}" data-track-distortion><output>${Math.round(track.distortion * 100)}%</output></label>
            <label>${esc(t('Fundido de entrada'))}<input type="range" min="0" max="${Math.min(10, track.trimEnd - track.trimStart)}" step=".01" value="${track.fadeIn}" data-track-fade-in><output>${segundosPreciso(track.fadeIn)}</output></label>
            <label>${esc(t('Fundido de salida'))}<input type="range" min="0" max="${Math.min(10, track.trimEnd - track.trimStart)}" step=".01" value="${track.fadeOut}" data-track-fade-out><output>${segundosPreciso(track.fadeOut)}</output></label>
            <label>${esc(t('Recorte inicial'))}<input type="range" min="0" max="${Math.max(.01, track.buffer.duration)}" step=".01" value="${track.trimStart}" data-track-trim-start><output>${segundosPreciso(track.trimStart)}</output></label>
            <label>${esc(t('Recorte final'))}<input type="range" min="0" max="${Math.max(.01, track.buffer.duration)}" step=".01" value="${track.trimEnd}" data-track-trim-end><output>${segundosPreciso(track.trimEnd)}</output></label>
          </div>
        </article>`).join('');
        for (const canvas of trackList.querySelectorAll('.sound-track-wave')) {
          const track = tracks.find(item => item.id === canvas.closest('[data-sound-track]')?.dataset.soundTrack);
          if (track) drawTrack(canvas, track);
        }
        setButtonState();
      };
      const stopTransport = (reset = true, shouldRender = true) => {
        playing = false;
        cancelAnimationFrame(raf);
        for (const source of liveSources) { source.onended = null; try { source.stop(); } catch {} try { source.disconnect(); } catch {} }
        liveSources.clear();
        if (activeMaster) { try { activeMaster.disconnect(); } catch {} activeMaster = null; }
        for (const track of tracks) {
          for (const node of [track.activeGain, track.activePanner, track.activeFilter, ...(track.activeEffects || [])]) { try { node?.disconnect(); } catch {} }
          track.activeGain = null; track.activePanner = null; track.activeFilter = null; track.activeFade = null; track.activeEffects = [];
        }
        if (reset) playhead = 0;
        if (shouldRender) renderTracks();
      };
      const pauseAtCursor = () => {
        if (!playing) return false;
        playhead = Math.min(durationOf(), startedAt + audioCtx.currentTime - playStartContext);
        stopTransport(false, false);
        return true;
      };
      const connectTrack = (ctx, track, when, offset, duration, destination = ctx.destination) => {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = track.buffer;
        const clipDuration = track.trimEnd - track.trimStart, elapsed = offset - track.trimStart;
        programarFundido(gain.gain, {
          ganancia: track.gain, fundidoEntrada: track.fadeIn, fundidoSalida: track.fadeOut,
          duracionClip: clipDuration, transcurrido: elapsed, cuando: when, duracion
        });
        let tail = source;
        if (track.filter !== 'none') {
          const filter = ctx.createBiquadFilter(); filter.type = track.filter; filter.frequency.value = track.cutoff;
          source.connect(filter); tail = filter; track.activeFilter = filter;
        }
        let panner = null;
        if (typeof ctx.createStereoPanner === 'function') { panner = ctx.createStereoPanner(); panner.pan.value = track.pan; tail.connect(panner); tail = panner; }
        else tail.connect(gain);
        if (panner) panner.connect(gain);
        track.activeEffects = conectarEfectos(ctx, track, gain, destination);
        track.activeGain = gain; track.activePanner = panner;
        track.activeFade = { cuando: when, transcurrido: elapsed, duracion, duracionClip: clipDuration };
        source.onended = () => {
          liveSources.delete(source);
          try { source.disconnect(); gain.disconnect(); panner?.disconnect(); track.activeFilter?.disconnect(); for (const node of track.activeEffects || []) node.disconnect(); } catch {}
        };
        source.start(when, offset, duration);
        liveSources.add(source);
      };
      const startTransport = () => {
        if (!tracks.length) return;
        stopTransport(false);
        const ctx = ensureContext(), master = Number(q('[data-sound-master]').value);
        const audible = tracks.filter(isAudible);
        if (!audible.length) { app.toast(t('Activa al menos una pista para reproducir.')); return; }
        const startAt = Math.min(playhead, durationOf());
        activeMaster = ctx.createGain(); activeMaster.gain.value = master; activeMaster.connect(ctx.destination);
        for (const track of audible) {
          const clipEnd = track.start + track.trimEnd - track.trimStart;
          if (clipEnd <= startAt || startAt >= durationOf()) continue;
          const elapsed = Math.max(0, startAt - track.start);
          const offset = track.trimStart + elapsed;
          const remaining = Math.max(0, track.trimEnd - offset);
          if (!remaining) continue;
          track.gain = Math.max(0, Math.min(1.5, track.gain));
          connectTrack(ctx, track, ctx.currentTime + Math.max(0, track.start - startAt), offset, remaining, activeMaster);
        }
        playhead = startAt; startedAt = startAt; playStartContext = ctx.currentTime; playing = true;
        playButton.disabled = true; stopButton.disabled = false;
        raf = requestAnimationFrame(updateTransport);
      };
      const addTrack = (track, { render = true } = {}) => {
        if (tracks.length >= MAX_TRACKS) throw new Error(`El proyecto admite hasta ${MAX_TRACKS} pistas.`);
        if (!track?.buffer || !(track.buffer.duration > 0) || track.buffer.duration > MAX_DURATION) throw new Error('La duración del audio no es compatible.');
        track.id = `track-${nextId++}`;
        track.name = nombreSeguro(track.name, `Pista ${tracks.length + 1}`);
        if (track.buffer.duration < .01) throw new Error('La pista debe durar al menos 0,01 segundos.');
        track.trimStart = Number.isFinite(track.trimStart) ? Math.max(0, Math.min(track.buffer.duration - .01, track.trimStart)) : 0;
        track.trimEnd = Number.isFinite(track.trimEnd) ? Math.max(track.trimStart + .01, Math.min(track.buffer.duration, track.trimEnd ?? track.buffer.duration)) : track.buffer.duration;
        const maxStart = Math.max(0, MAX_DURATION - (track.trimEnd - track.trimStart));
        track.start = Number.isFinite(track.start) ? Math.max(0, Math.min(maxStart, track.start)) : 0;
        track.gain = Number.isFinite(track.gain) ? Math.max(0, Math.min(1.5, track.gain)) : .8;
        track.pan = Number.isFinite(track.pan) ? Math.max(-1, Math.min(1, track.pan)) : 0;
        track.filter = ['none', 'lowpass', 'highpass'].includes(track.filter) ? track.filter : 'none';
        track.cutoff = Number.isFinite(track.cutoff) ? Math.max(100, Math.min(16000, track.cutoff)) : 12000;
          track.reverb = Number.isFinite(track.reverb) ? Math.max(0, Math.min(1, track.reverb)) : 0;
          track.delay = Number.isFinite(track.delay) ? Math.max(0, Math.min(1, track.delay)) : 0;
          track.distortion = Number.isFinite(track.distortion) ? Math.max(0, Math.min(1, track.distortion)) : 0;
          track.activeEffects = [];
        const clipDuration = track.trimEnd - track.trimStart;
        track.fadeIn = Number.isFinite(track.fadeIn) ? Math.max(0, Math.min(clipDuration, track.fadeIn)) : 0;
        track.fadeOut = Number.isFinite(track.fadeOut) ? Math.max(0, Math.min(clipDuration, track.fadeOut)) : 0;
        track.muted = !!track.muted; track.solo = !!track.solo;
        tracks.push(track);
        if (render) renderTracks();
        return track;
      };
      const addComposition = async (rawComposition, { proveedor = '', modelo = '', prompt = '', current = () => true } = {}) => {
        const composition = validarComposicionMusical(rawComposition);
        if (tracks.length + composition.tracks.length > MAX_TRACKS) throw new Error(`La composición necesita ${composition.tracks.length} espacios de pista; elimina alguna pista antes.`);
        const rendered = await synthesizeNoteTracks(ensureContext(), composition);
        if (!current()) return null;
        rendered.tracks.forEach(track => {
          if (proveedor) track.ai = { provider: proveedor, model: modelo, prompt: prompt.slice(0, 500) };
          addTrack(track, { render: false });
        });
        projectTitle = nombreSeguro(composition.title, 'Composición IA');
        q('[data-sound-title]').value = projectTitle; tempo = composition.tempo; q('[data-sound-tempo]').value = String(tempo);
        renderTracks();
        return composition;
      };
      const addGeneratedAudio = async (audioBlob, title, ai = {}) => {
        if (!(audioBlob instanceof Blob) || !audioBlob.size || audioBlob.size > MAX_TRACK_BYTES || !audioBlob.type.startsWith('audio/')) {
          throw new Error('El audio del catálogo está vacío o no es compatible.');
        }
        if (tracks.length >= MAX_TRACKS) throw new Error(`El proyecto admite hasta ${MAX_TRACKS} pistas.`);
        const ctx = ensureContext(), buffer = await ctx.decodeAudioData(await audioBlob.arrayBuffer());
        if (buffer.duration > MAX_DURATION) throw new Error('El audio supera el máximo de 10 minutos.');
        addTrack({ name: nombreSeguro(title, 'Audio IA'), buffer, ai });
      };
      const replaceProject = (manifest, newTracks) => {
        stopTransport();
        tracks = []; selectedTracks.clear(); nextId = 1;
        projectTitle = nombreSeguro(manifest.title, 'Mi proyecto de audio');
        tempo = Number.isFinite(manifest.tempo) ? Math.max(40, Math.min(240, manifest.tempo)) : 120;
        q('[data-sound-master]').value = String(Number.isFinite(manifest.master) ? Math.max(0, Math.min(1, manifest.master)) : .85);
        q('[data-sound-normalize]').checked = manifest.normalize !== false;
        q('[data-sound-snap]').checked = manifest.snapToBeat !== false;
        createdAt = typeof manifest.createdAt === 'string' && Number.isFinite(Date.parse(manifest.createdAt)) ? manifest.createdAt : new Date().toISOString();
        q('[data-sound-title]').value = projectTitle; q('[data-sound-tempo]').value = String(tempo);
        for (const track of newTracks) addTrack(track, { render: false });
        playhead = 0; renderTracks();
      };
      const buildArchive = () => {
        if (!tracks.length) throw new Error('Añade pistas antes de guardar el proyecto.');
        const manifest = manifestFor({
          title: projectTitle, tempo, createdAt,
          master: Number(q('[data-sound-master]').value),
          normalize: q('[data-sound-normalize]').checked,
          snapToBeat: q('[data-sound-snap]').checked
        }, tracks);
        const entries = [{ ruta: 'project.json', datos: JSON.stringify(manifest) }];
        tracks.forEach((track, index) => entries.push({ ruta: `audio/track-${index + 1}.wav`, datos: codificarWav(track.buffer) }));
        return crearZip(entries, { maxTotal: MAX_PROJECT_BYTES });
      };
      const readArchive = async bytes => {
        const archive = await leerZip(bytes, { maxArchivos: MAX_TRACKS + 2, maxArchivo: MAX_TRACK_BYTES + 4096, maxTotal: MAX_PROJECT_BYTES });
        if (archive.omitidos.length) throw new Error('El proyecto ZIP contiene archivos dañados o no compatibles.');
        const manifestEntry = archive.entradas.find(entry => entry.ruta === 'project.json');
        if (!manifestEntry) throw new Error('El proyecto no contiene project.json.');
        let manifest;
        try { manifest = JSON.parse(new TextDecoder().decode(manifestEntry.datos)); }
        catch { throw new Error('El manifiesto del proyecto no es JSON válido.'); }
        if (manifest?.format !== 'nodustudio.sound' || manifest.version !== 1 || !Array.isArray(manifest.tracks) ||
            manifest.tracks.length < 1 || manifest.tracks.length > MAX_TRACKS ||
            !Number.isFinite(manifest.tempo) || manifest.tempo < 40 || manifest.tempo > 240 ||
            typeof manifest.title !== 'string' || manifest.title.length > 80 ||
            (manifest.master !== undefined && (!Number.isFinite(manifest.master) || manifest.master < 0 || manifest.master > 1)) ||
            (manifest.normalize !== undefined && typeof manifest.normalize !== 'boolean') ||
            (manifest.snapToBeat !== undefined && typeof manifest.snapToBeat !== 'boolean') ||
            (manifest.createdAt !== undefined && (typeof manifest.createdAt !== 'string' || !Number.isFinite(Date.parse(manifest.createdAt))))) {
          throw new Error('El manifiesto del proyecto NoduStudio Sound no es válido.');
        }
        const decoded = await ensureContext(), entryMap = new Map(archive.entradas.map(entry => [entry.ruta, entry.datos]));
        const newTracks = await Promise.all(manifest.tracks.map(async (item, index) => {
          const expectedFile = `audio/track-${index + 1}.wav`, bytes = entryMap.get(expectedFile);
          if (item.file !== expectedFile || !bytes || bytes.length > MAX_TRACK_BYTES ||
              typeof item.name !== 'string' || item.name.length > 80 ||
              !Number.isFinite(item.start) || item.start < 0 || item.start > MAX_DURATION ||
              !Number.isFinite(item.trimStart) || !Number.isFinite(item.trimEnd) || item.trimStart < 0 ||
              item.trimEnd <= item.trimStart || !Number.isFinite(item.gain) || item.gain < 0 || item.gain > 1.5 ||
              item.start + item.trimEnd - item.trimStart > MAX_DURATION ||
              !Number.isFinite(item.pan) || item.pan < -1 || item.pan > 1 ||
              !['none', 'lowpass', 'highpass'].includes(item.filter) ||
              !Number.isFinite(item.cutoff) || item.cutoff < 100 || item.cutoff > 16000 ||
              (item.reverb !== undefined && (!Number.isFinite(item.reverb) || item.reverb < 0 || item.reverb > 1)) ||
              (item.delay !== undefined && (!Number.isFinite(item.delay) || item.delay < 0 || item.delay > 1)) ||
              (item.distortion !== undefined && (!Number.isFinite(item.distortion) || item.distortion < 0 || item.distortion > 1)) ||
              (item.midi != null && (() => {
                try { validarComposicionMusical({ tempo: manifest.tempo, tracks: [{ name: item.name, wave: item.midi.wave, notes: item.midi.notes }] }); return false; }
                catch { return true; }
              })()) ||
              (item.fadeIn !== undefined && (!Number.isFinite(item.fadeIn) || item.fadeIn < 0 || item.fadeIn > 10)) ||
              (item.fadeOut !== undefined && (!Number.isFinite(item.fadeOut) || item.fadeOut < 0 || item.fadeOut > 10))) {
            throw new Error(`Los metadatos de la pista ${index + 1} no son válidos.`);
          }
          const buffer = await decoded.decodeAudioData(bytes.slice().buffer);
          if (buffer.duration > MAX_DURATION || item.trimEnd > buffer.duration + .05) throw new Error(`La duración de la pista ${index + 1} no coincide con su archivo.`);
          return {
            ...item, buffer, reverb: item.reverb || 0, delay: item.delay || 0, distortion: item.distortion || 0,
            midi: item.midi || null, fadeIn: item.fadeIn || 0, fadeOut: item.fadeOut || 0,
            muted: !!item.muted, solo: !!item.solo
          };
        }));
        if (archive.entradas.some(entry => entry.ruta !== 'project.json' && !/^audio\/track-\d+\.wav$/.test(entry.ruta)) ||
            archive.entradas.filter(entry => /^audio\/track-\d+\.wav$/.test(entry.ruta)).length !== newTracks.length) {
          throw new Error('El proyecto contiene archivos de audio inesperados.');
        }
        return { manifest, tracks: newTracks };
      };
      const saveLocal = async () => {
        const archive = buildArchive();
        await datos.kvSet(STORAGE_KEY, archive);
        app.toast(t('Proyecto guardado en este dispositivo.'));
      };
      const loadLocal = async () => {
        const generation = ++projectLoadGeneration;
        loadGeneration++; aiGeneration++; aiController?.abort();
        try {
          const archive = await datos.kvGet(STORAGE_KEY, null);
          if (!(archive instanceof Uint8Array) && !(archive instanceof ArrayBuffer)) throw new Error('No hay un proyecto local guardado en este dispositivo.');
          const loaded = await readArchive(archive);
          if (generation !== projectLoadGeneration) return;
          replaceProject(loaded.manifest, loaded.tracks);
          app.toast(t('Proyecto local abierto.'));
        } catch (error) {
          if (generation !== projectLoadGeneration) return;
          throw error;
        }
      };
      const programarGananciaActiva = track => {
        if (!track.activeGain || !track.activeFade || !playing) return;
        const transcurrido = Math.max(0, playhead - track.start);
        const duracion = Math.max(0, track.activeFade.duracionClip - transcurrido);
        if (!duracion) return;
        programarFundido(track.activeGain.gain, {
          ganancia: track.gain,
          fundidoEntrada: track.fadeIn,
          fundidoSalida: track.fadeOut,
          duracionClip: track.activeFade.duracionClip,
          transcurrido,
          cuando: audioCtx.currentTime,
          duracion
        });
      };
      const renderAudio = async (selectedTracks, { mix = false } = {}) => {
        const duration = selectedTracks.reduce((max, track) => Math.max(max, (mix ? track.start : 0) + track.trimEnd - track.trimStart), 0);
        if (duration > MAX_RENDER_DURATION) throw new Error(t('La mezcla supera el límite de exportación de 5 minutos.'));
        const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!Offline) throw new Error('Este navegador no permite renderizar audio sin conexión.');
        const offline = new Offline(2, Math.max(1, Math.ceil(duration * SAMPLE_RATE)), SAMPLE_RATE);
        const master = offline.createGain();
        master.gain.value = mix ? Number(q('[data-sound-master]').value) : 1;
        const compressor = offline.createDynamicsCompressor();
        compressor.threshold.value = -1; compressor.knee.value = 2; compressor.ratio.value = 8;
        compressor.attack.value = .003; compressor.release.value = .15;
        master.connect(compressor).connect(offline.destination);
        for (const track of selectedTracks) {
          const source = offline.createBufferSource(), gain = offline.createGain();
          const clipDuration = track.trimEnd - track.trimStart, when = mix ? track.start : 0;
          source.buffer = track.buffer;
          programarFundido(gain.gain, {
            ganancia: track.gain, fundidoEntrada: track.fadeIn, fundidoSalida: track.fadeOut,
            duracionClip: clipDuration, cuando: when, duracion: clipDuration
          });
          let tail = source;
          if (track.filter !== 'none') {
            const filter = offline.createBiquadFilter(); filter.type = track.filter; filter.frequency.value = track.cutoff;
            source.connect(filter); tail = filter;
          }
          if (typeof offline.createStereoPanner === 'function') {
            const panner = offline.createStereoPanner(); panner.pan.value = track.pan; tail.connect(panner); tail = panner;
          }
          tail.connect(gain);
          conectarEfectos(offline, track, gain, master);
          source.start(when, track.trimStart, clipDuration);
        }
        const rendered = await offline.startRendering();
        return codificarWav(rendered, 0, rendered.duration, { normalizar: q('[data-sound-normalize]').checked });
      };

      q('[data-sound-audio]').addEventListener('change', async event => {
        const files = [...(event.target.files || [])];
        event.target.value = '';
        if (!files.length) return;
        if (tracks.length + files.length > MAX_TRACKS) { app.toast(t(`El proyecto admite hasta ${MAX_TRACKS} pistas.`)); return; }
        const generation = ++loadGeneration;
        projectLoadGeneration++; aiGeneration++; aiController?.abort();
        try {
          const ctx = ensureContext();
          const loaded = [];
          for (const file of files) {
            if (file.size > MAX_TRACK_BYTES) throw new Error(`"${file.name}" supera el límite de 50 MB.`);
            const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
            if (buffer.duration > MAX_DURATION) throw new Error(`"${file.name}" supera el máximo de 10 minutos.`);
            loaded.push({ name: file.name.replace(/\.[^.]+$/, ''), buffer });
          }
          if (generation !== loadGeneration) return;
          loaded.forEach(track => addTrack(track, { render: false }));
          renderTracks(); app.toast(t('Pistas de audio añadidas.'));
        } catch (error) { if (generation === loadGeneration) app.toast(error.message || t('No se pudieron importar las pistas.')); }
      });
      const finishRecording = async () => {
        clearTimeout(recordingTimeout); recordingTimeout = 0;
        const stream = recordingStream; recordingStream = null;
        stream?.getTracks().forEach(track => track.stop());
        recordButton.textContent = t('Grabar micrófono');
        if (!routeActive) return;
        try {
          if (recordingOverflow) throw new Error('La grabación superó el límite de 50 MB.');
          const blob = new Blob(recordingChunks, { type: recorder?.mimeType || 'audio/webm' });
          recordingChunks = [];
          if (!blob.size || blob.size > MAX_TRACK_BYTES) throw new Error('La grabación está vacía o supera el límite de 50 MB.');
          const buffer = await ensureContext().decodeAudioData(await blob.arrayBuffer());
          if (buffer.duration > MAX_DURATION) throw new Error('La grabación supera el máximo de 10 minutos.');
          addTrack({ name: `Grabación ${new Date().toLocaleTimeString()}`, buffer });
          recordStatus.textContent = t('Grabación añadida como pista.');
        } catch (error) { recordStatus.textContent = error.message || t('No se pudo importar la grabación.'); }
        finally { recordingChunks = []; recordingByteCount = 0; recordingOverflow = false; recorder = null; }
      };
      let recordingChunks = [], recordingByteCount = 0, recordingOverflow = false;
      recordButton.addEventListener('click', async () => {
        if (recorder?.state === 'recording') { recorder.stop(); return; }
        if (tracks.length >= MAX_TRACKS) { app.toast(t(`El proyecto admite hasta ${MAX_TRACKS} pistas.`)); return; }
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
          recordStatus.textContent = t('Este navegador no permite grabar audio desde el micrófono.');
          return;
        }
        recordButton.disabled = true; recordStatus.textContent = t('Solicitando permiso para el micrófono…');
        try {
          recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported?.(type));
          recorder = new MediaRecorder(recordingStream, mimeType ? { mimeType } : undefined);
          recordingChunks = []; recordingByteCount = 0; recordingOverflow = false;
          recorder.addEventListener('dataavailable', event => {
            if (!event.data?.size) return;
            recordingByteCount += event.data.size;
            if (recordingByteCount > MAX_TRACK_BYTES) {
              recordingOverflow = true; recordStatus.textContent = t('La grabación superó el límite de 50 MB; se detendrá.');
              if (recorder?.state === 'recording') recorder.stop();
              return;
            }
            recordingChunks.push(event.data);
          });
          recorder.addEventListener('stop', finishRecording, { once: true });
          recorder.addEventListener('error', event => { recordStatus.textContent = event.error?.message || t('Error al grabar audio.'); });
          recorder.start(250);
          recordButton.textContent = t('Detener grabación');
          recordStatus.textContent = t('Grabando desde el micrófono…');
          recordingTimeout = setTimeout(() => { if (recorder?.state === 'recording') recorder.stop(); }, MAX_DURATION * 1000);
        } catch (error) {
          recordingStream?.getTracks().forEach(track => track.stop()); recordingStream = null; recorder = null;
          recordStatus.textContent = error.message || t('No se pudo acceder al micrófono.');
        } finally { recordButton.disabled = false; }
      });
      q('[data-sound-midi]').addEventListener('change', async event => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (!file) return;
        const generation = ++loadGeneration; projectLoadGeneration++; aiGeneration++; aiController?.abort();
        try {
          if (file.size > 2_000_000) throw new Error('El archivo MIDI supera el límite de 2 MB.');
          const composition = importarMidi(new Uint8Array(await file.arrayBuffer()));
          const added = await addComposition(composition, { current: () => generation === loadGeneration });
          if (added) app.toast(t('MIDI importado y sintetizado como pistas.'));
        } catch (error) { if (generation === loadGeneration) app.toast(error.message || t('No se pudo importar el MIDI.')); }
      });
      midiExportButton.addEventListener('click', () => {
        try {
          const composition = {
            title: projectTitle, tempo,
            tracks: tracks.filter(track => track.midi?.notes?.length).map(track => ({ name: track.name, wave: track.midi.wave, notes: track.midi.notes }))
          };
          descargar(exportarMidi(composition), `${nombreSeguro(projectTitle, 'composicion').replace(/\s+/g, '-')}.mid`, 'audio/midi');
        } catch (error) { app.toast(error.message || t('No se pudo exportar el MIDI.')); }
      });
      q('[data-sound-file]').addEventListener('change', async event => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (!file) return;
        const generation = ++projectLoadGeneration;
        loadGeneration++; aiGeneration++; aiController?.abort();
        try {
          if (file.size > MAX_PROJECT_BYTES) throw new Error('El proyecto supera el límite de 100 MB.');
          if (!/\.nodusound$|\.zip$/i.test(file.name)) throw new Error('Abre un proyecto .nodusound o un ZIP compatible.');
          const loaded = await readArchive(new Uint8Array(await file.arrayBuffer()));
          if (generation !== projectLoadGeneration) return;
          replaceProject(loaded.manifest, loaded.tracks);
          app.toast(t('Proyecto abierto.'));
        } catch (error) { if (generation === projectLoadGeneration) app.toast(error.message || t('No se pudo abrir el proyecto.')); }
      });
      q('[data-sound-save-local]').addEventListener('click', () => saveLocal().catch(error => app.toast(error.message || t('No se pudo guardar el proyecto local.'))));
      q('[data-sound-open-local]').addEventListener('click', () => loadLocal().catch(error => app.toast(error.message || t('No se pudo abrir el proyecto local.'))));
      q('[data-sound-export-project]').addEventListener('click', () => {
        try { descargar(buildArchive(), `${nombreSeguro(projectTitle, 'proyecto').replace(/\s+/g, '-')}.nodusound`, 'application/zip'); app.toast(t('Proyecto exportado.')); }
        catch (error) { app.toast(error.message || t('No se pudo exportar el proyecto.')); }
      });
      q('[data-sound-title]').addEventListener('input', event => { projectTitle = nombreSeguro(event.target.value, 'Mi proyecto de audio'); });
      q('[data-sound-tempo]').addEventListener('change', event => { tempo = Math.max(40, Math.min(240, Number(event.target.value) || 120)); event.target.value = String(tempo); });
      q('[data-sound-tone]').addEventListener('click', () => { q('[data-sound-tone-panel]').hidden = !q('[data-sound-tone-panel]').hidden; });
      q('[data-sound-create-tone]').addEventListener('click', () => {
        try {
          const ctx = ensureContext(), shape = q('[data-sound-shape]').value;
          addTrack({ name: `Tono ${q('[data-sound-frequency]').value} Hz`, buffer: generarTono(ctx, q('[data-sound-frequency]').value, q('[data-sound-duration]').value, shape), wave: shape });
        } catch (error) { app.toast(error.message || t('No se pudo crear el tono.')); }
      });
      playButton.addEventListener('click', () => { try { startTransport(); } catch (error) { app.toast(error.message); } });
      stopButton.addEventListener('click', () => stopTransport());
      playheadRange.addEventListener('input', event => {
        if (playing) stopTransport(false);
        playhead = Math.max(0, Math.min(durationOf(), Number(event.target.value) || 0));
        renderTracks();
      });
      q('[data-sound-ai-config]').addEventListener('click', () => {
        if (app.has('ia')) app.use('ia').abrirProducto('sound');
        else app.toast(t('NoduStudio AI no está disponible en este momento.'));
      });
      q('[data-sound-ai]').addEventListener('click', () => { q('[data-sound-ai-panel]').hidden = !q('[data-sound-ai-panel]').hidden; });
      q('[data-sound-ai-catalog]').addEventListener('click', () => app.navigate('ia?scope=sound&tab=catalog'));
      const arrangementButton = q('[data-sound-ai-submit]'), audioButton = q('[data-sound-ai-audio]');
      const generationButtons = [arrangementButton, audioButton];
      const mostrarErrorIA = error => {
        const rawMessage = error?.name === 'AbortError' || /tardó demasiado/.test(error?.message || '')
          ? 'La generación de IA tardó demasiado.'
          : error.message || 'No se pudo generar la composición.';
        aiStatus.textContent = t(rawMessage);
        if (/Configura una clave/.test(rawMessage) && app.has('ia')) {
          aiStatus.append(document.createTextNode(' '));
          const configure = document.createElement('button');
          configure.type = 'button'; configure.className = 'btn btn-ghost'; configure.textContent = t('Configurar IA');
          configure.addEventListener('click', () => app.use('ia').abrirProducto('sound'), { once: true });
          aiStatus.append(configure);
        }
      };
      const generateAI = async event => {
        event.preventDefault();
        const prompt = q('[data-sound-ai-prompt]').value.trim();
        if (!prompt) { aiStatus.textContent = t('Describe la composición que quieres generar.'); return; }
        if (!app.has('ia')) { aiStatus.textContent = t('NoduStudio AI no está disponible en este momento.'); return; }
        aiController?.abort();
        const generation = ++aiGeneration;
        generationButtons.forEach(button => { button.disabled = true; });
        aiStatus.textContent = t('La IA está componiendo; la síntesis se realizará en tu navegador.');
        const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 90_000);
        aiController = controller;
        try {
          const result = await app.use('ia').generarComposicionSound(prompt, { signal: controller.signal, validar: validarComposicionMusical });
          if (generation !== aiGeneration) return;
          const composition = await addComposition(result.project, { proveedor: result.proveedor, modelo: result.modelo, prompt, current: () => generation === aiGeneration });
          if (!composition) return;
          aiStatus.textContent = t('Arreglo guardado en el catálogo IA y sintetizado como pistas.');
          q('[data-sound-ai-prompt]').value = '';
        } catch (error) {
          if (generation !== aiGeneration) return;
          mostrarErrorIA(error);
        } finally {
          clearTimeout(timeout);
          if (aiController === controller) aiController = null;
          if (generation === aiGeneration) generationButtons.forEach(button => { button.disabled = false; });
        }
      };
      const generateAudioAI = async event => {
        event.preventDefault();
        const prompt = q('[data-sound-ai-prompt]').value.trim();
        if (!prompt) { aiStatus.textContent = t('Describe la composición que quieres generar.'); return; }
        if (!app.has('ia')) { aiStatus.textContent = t('NoduStudio AI no está disponible en este momento.'); return; }
        aiController?.abort();
        const generation = ++aiGeneration;
        generationButtons.forEach(button => { button.disabled = true; });
        aiStatus.textContent = t('Generando audio musical real; puede tardar y consumir saldo del proveedor…');
        const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 180_000);
        aiController = controller;
        try {
          const result = await app.use('ia').generarAudioSound(prompt, {
            signal: controller.signal,
            duracionMs: Number(q('[data-sound-ai-duration]').value),
            instrumental: q('[data-sound-ai-instrumental]').checked
          });
          if (generation !== aiGeneration) return;
          await addGeneratedAudio(result.audioBlob, prompt.slice(0, 80), {
            provider: result.proveedor, model: result.modelo, prompt: prompt.slice(0, 500)
          });
          if (generation !== aiGeneration) return;
          aiStatus.textContent = t('Audio real guardado en el catálogo IA y añadido al proyecto.');
          q('[data-sound-ai-prompt]').value = '';
        } catch (error) {
          if (generation !== aiGeneration) return;
          mostrarErrorIA(error);
        } finally {
          clearTimeout(timeout);
          if (aiController === controller) aiController = null;
          if (generation === aiGeneration) generationButtons.forEach(button => { button.disabled = false; });
        }
      };
      q('[data-sound-ai-prompt]').addEventListener('keydown', event => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) generateAI(event);
      });
      q('[data-sound-ai-panel]').addEventListener('click', event => {
        if (event.target.closest('[data-sound-ai-submit]')) generateAI(event);
        if (event.target.closest('[data-sound-ai-audio]')) generateAudioAI(event);
      });
      el.addEventListener('click', event => {
        if (event.target.closest('[data-sound-selection-delete]')) {
          if (playing) stopTransport(false);
          tracks = tracks.filter(track => !selectedTracks.has(track.id));
          selectedTracks.clear(); renderTracks();
          return;
        }
        if (event.target.closest('[data-sound-selection-mute]')) {
          const selected = tracks.filter(track => selectedTracks.has(track.id));
          const shouldMute = selected.some(track => !track.muted);
          const resume = pauseAtCursor();
          selected.forEach(track => { track.muted = shouldMute; });
          renderTracks();
          if (resume) startTransport();
          return;
        }
        if (event.target.closest('[data-sound-selection-export]')) {
          const button = event.target.closest('[data-sound-selection-export]');
          button.disabled = true;
          renderAudio(tracks.filter(track => selectedTracks.has(track.id)), { mix: true })
            .then(wav => descargar(wav, `${nombreSeguro(projectTitle, 'proyecto').replace(/\s+/g, '-')}-seleccion.wav`, 'audio/wav'))
            .catch(error => app.toast(error.message || t('No se pudo exportar la selección WAV.')))
            .finally(() => { button.disabled = !selectedTracks.size; });
          return;
        }
        const card = event.target.closest('[data-sound-track]');
        if (!card) return;
        const track = tracks.find(item => item.id === card.dataset.soundTrack);
        if (!track) return;
        if (event.target.closest('[data-track-export]')) {
          const button = event.target.closest('[data-track-export]');
          button.disabled = true;
          renderAudio([track]).then(wav => descargar(wav, `${nombreSeguro(track.name, 'pista').replace(/\s+/g, '-')}.wav`, 'audio/wav'))
            .catch(error => app.toast(error.message || t('No se pudo exportar la pista WAV.')))
            .finally(() => { button.disabled = false; });
        } else if (event.target.closest('[data-track-duplicate]')) {
          if (tracks.length >= MAX_TRACKS) { app.toast(t(`El proyecto admite hasta ${MAX_TRACKS} pistas.`)); return; }
          if (playing) stopTransport(false);
          const clone = { ...track, id: undefined, name: `${track.name} (${t('Copia')})`, activeGain: null, activePanner: null, activeFilter: null, activeFade: null };
          const copy = addTrack(clone, { render: false });
          tracks.splice(tracks.indexOf(copy), 1);
          tracks.splice(tracks.indexOf(track) + 1, 0, copy);
          if (selectedTracks.has(track.id)) selectedTracks.add(copy.id);
          renderTracks();
        } else if (event.target.closest('[data-track-up], [data-track-down]')) {
          const delta = event.target.closest('[data-track-up]') ? -1 : 1, index = tracks.indexOf(track), target = index + delta;
          if (target < 0 || target >= tracks.length) return;
          const resume = pauseAtCursor();
          tracks.splice(index, 1); tracks.splice(target, 0, track);
          renderTracks();
          if (resume) startTransport();
        } else if (event.target.closest('[data-track-remove]')) {
          if (playing) stopTransport(false);
          tracks = tracks.filter(item => item !== track);
          selectedTracks.delete(track.id);
          renderTracks();
        } else if (event.target.closest('[data-track-mute]')) {
          const resume = pauseAtCursor();
          track.muted = !track.muted; renderTracks();
          if (resume) startTransport();
        } else if (event.target.closest('[data-track-solo]')) {
          const resume = pauseAtCursor();
          track.solo = !track.solo; renderTracks();
          if (resume) startTransport();
        }
      });
      el.addEventListener('input', event => {
        if (event.target.matches('[data-track-select]')) return;
        const card = event.target.closest('[data-sound-track]');
        if (!card) return;
        const track = tracks.find(item => item.id === card.dataset.soundTrack);
        if (!track) return;
        const control = event.target;
        if (control.matches('[data-track-position], [data-track-trim-start], [data-track-trim-end], [data-track-reverb], [data-track-delay], [data-track-distortion]') && playing) {
          resumeAfterEdit = pauseAtCursor() || resumeAfterEdit;
        }
        if (control.matches('[data-track-name]')) track.name = nombreSeguro(control.value, 'Pista');
        else if (control.matches('[data-track-position]')) {
          const value = Number(control.value), beat = 60 / tempo, grid = beat / 4;
          track.start = q('[data-sound-snap]').checked ? Math.round(value / grid) * grid : value;
          control.value = String(track.start);
        }
        else if (control.matches('[data-track-gain]')) { track.gain = Number(control.value); programarGananciaActiva(track); }
        else if (control.matches('[data-track-pan]')) { track.pan = Number(control.value); if (track.activePanner) track.activePanner.pan.value = track.pan; }
        else if (control.matches('[data-track-cutoff]')) { track.cutoff = Number(control.value); if (track.activeFilter) track.activeFilter.frequency.value = track.cutoff; }
        else if (control.matches('[data-track-reverb]')) track.reverb = Number(control.value);
        else if (control.matches('[data-track-delay]')) track.delay = Number(control.value);
        else if (control.matches('[data-track-distortion]')) track.distortion = Number(control.value);
        else if (control.matches('[data-track-fade-in]')) { track.fadeIn = Number(control.value); programarGananciaActiva(track); }
        else if (control.matches('[data-track-fade-out]')) { track.fadeOut = Number(control.value); programarGananciaActiva(track); }
        else if (control.matches('[data-track-trim-start]')) track.trimStart = Math.min(Number(control.value), track.trimEnd - .01);
        else if (control.matches('[data-track-trim-end]')) track.trimEnd = Math.max(Number(control.value), track.trimStart + .01);
        const output = control.parentElement.querySelector('output');
        if (output) output.textContent = control.matches('[data-track-cutoff]') ? `${Math.round(track.cutoff)} Hz`
          : control.matches('[data-track-pan]') ? track.pan < 0 ? `L ${Math.round(-track.pan * 100)}` : track.pan > 0 ? `R ${Math.round(track.pan * 100)}` : 'C'
          : control.matches('[data-track-position]') ? segundosPreciso(track.start)
          : control.matches('[data-track-reverb]') ? `${Math.round(track.reverb * 100)}%`
          : control.matches('[data-track-delay]') ? `${Math.round(track.delay * 100)}%`
          : control.matches('[data-track-distortion]') ? `${Math.round(track.distortion * 100)}%`
          : control.matches('[data-track-trim-start], [data-track-trim-end], [data-track-fade-in], [data-track-fade-out]') ? segundosPreciso(Number(control.value)) : output.textContent;
        if (control.matches('[data-track-trim-start]')) control.value = String(track.trimStart);
        if (control.matches('[data-track-trim-end]')) control.value = String(track.trimEnd);
        if (control.matches('[data-track-trim-start], [data-track-trim-end]')) {
          track.start = Math.min(track.start, Math.max(0, MAX_DURATION - (track.trimEnd - track.trimStart)));
          const position = card.querySelector('[data-track-position]');
          position.max = String(Math.max(0, MAX_DURATION - (track.trimEnd - track.trimStart)));
          position.value = String(track.start);
          const positionOutput = position.parentElement.querySelector('output');
          if (positionOutput) positionOutput.textContent = segundosPreciso(track.start);
        }
        if (control.matches('[data-track-name]')) card.querySelector('.sound-track-wave')?.setAttribute('aria-label', `${t('Forma de onda')} · ${track.name}`);
        for (const canvas of trackList.querySelectorAll('.sound-track-wave')) {
          const row = tracks.find(item => item.id === canvas.closest('[data-sound-track]')?.dataset.soundTrack);
          if (row) drawTrack(canvas, row);
        }
        setButtonState();
      });
      el.addEventListener('change', event => {
        if (event.target.matches('[data-track-select]')) {
          const id = event.target.closest('[data-sound-track]')?.dataset.soundTrack;
          if (id) {
            if (event.target.checked) selectedTracks.add(id);
            else selectedTracks.delete(id);
            setButtonState();
          }
          return;
        }
        const card = event.target.closest('[data-sound-track]');
        if (!card) return;
        const track = tracks.find(item => item.id === card.dataset.soundTrack);
        if (track && event.target.matches('[data-track-filter]')) {
          const resume = pauseAtCursor();
          track.filter = event.target.value;
          if (track.activeFilter) track.activeFilter.type = track.filter;
          if (resume) startTransport();
        } else if (resumeAfterEdit && track && event.target.matches('[data-track-position], [data-track-trim-start], [data-track-trim-end], [data-track-reverb], [data-track-delay], [data-track-distortion]')) {
          resumeAfterEdit = false;
          startTransport();
        }
      });
      q('[data-sound-export]').addEventListener('click', async () => {
        if (!tracks.length) return;
        exportButton.disabled = true; app.toast(t('Renderizando mezcla WAV…'), 4000);
        try {
          const wav = await renderAudio(tracks.filter(isAudible), { mix: true });
          descargar(wav, `${nombreSeguro(projectTitle, 'mezcla').replace(/\s+/g, '-')}-mix.wav`, 'audio/wav');
        } catch (error) { app.toast(error.message || t('No se pudo exportar la mezcla.')); }
        finally { exportButton.disabled = !tracks.length; }
      });
      const shortcutHandler = event => {
        const target = event.target;
        if (target instanceof Element && target.closest('input, textarea, select, button, [contenteditable="true"]')) return;
        if (event.code === 'Space' && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          if (playing) stopTransport(false);
          else { try { startTransport(); } catch (error) { app.toast(error.message); } }
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          saveLocal().catch(error => app.toast(error.message || t('No se pudo guardar el proyecto local.')));
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'e' && tracks.length) {
          event.preventDefault(); exportButton.click();
        }
      };
      document.addEventListener('keydown', shortcutHandler);
      q('[data-sound-master]').addEventListener('input', event => {
        if (activeMaster) activeMaster.gain.value = Number(event.target.value);
      });
      addEventListener('resize', renderTracks, { passive: true });
      renderTracks();
      const loadAICreation = async () => {
        const audioId = ctx?.q?.audioId, compositionId = ctx?.q?.compositionId, id = audioId || compositionId;
        if (!id) return;
        try {
          const records = await datos.kvGet('ai_catalog_sound_v1', []);
          const record = Array.isArray(records) ? records.find(item => item?.id === id && item?.scope === 'sound') : null;
          if (!record) throw new Error('No se encontró esa creación musical en el catálogo local.');
          if (audioId && record.type === 'audio' && record.audioBlob instanceof Blob) {
            await addGeneratedAudio(record.audioBlob, record.title, { provider: record.provider, model: record.model, prompt: record.prompt });
          } else if (compositionId && record.type === 'composition') {
            await addComposition(record.composition, { proveedor: record.provider, modelo: record.model, prompt: record.prompt });
          } else throw new Error('La creación del catálogo no tiene un formato compatible.');
          app.toast(t('Creación musical añadida a Sound.'));
        } catch (error) { app.toast(error.message || t('No se pudo cargar la creación del catálogo.')); }
      };
      await loadAICreation();
      return () => {
        routeActive = false;
        loadGeneration++; projectLoadGeneration++; aiGeneration++; aiController?.abort();
        if (recorder?.state === 'recording') recorder.stop();
        clearTimeout(recordingTimeout);
        recordingStream?.getTracks().forEach(track => track.stop()); recordingStream = null;
        stopTransport();
        selectedTracks.clear();
        document.removeEventListener('keydown', shortcutHandler);
        removeEventListener('resize', renderTracks);
        if (audioCtx) audioCtx.close().catch(() => {});
      };
    }
  }
};
