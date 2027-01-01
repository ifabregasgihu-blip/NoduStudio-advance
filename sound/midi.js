const MAX_FILE_BYTES = 2_000_000;
const MAX_EVENTS = 100_000;
const MAX_TRACKS = 4;
const MAX_NOTES_PER_TRACK = 64;
const MAX_NOTES = 256;

function texto(bytes, inicio, longitud) {
  return String.fromCharCode(...bytes.subarray(inicio, inicio + longitud));
}

function escribir32(value) {
  return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
}

function escribir16(value) {
  return [(value >>> 8) & 255, value & 255];
}

function vlq(value) {
  let buffer = value & 0x7f;
  while ((value >>= 7)) buffer = (buffer << 8) | ((value & 0x7f) | 0x80);
  const bytes = [];
  while (true) {
    bytes.push(buffer & 255);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
  return bytes;
}

function chunk(tag, data) {
  return [...textoEncoder.encode(tag), ...escribir32(data.length), ...data];
}

const textoEncoder = new TextEncoder();

export function exportarMidi(composition) {
  if (!composition || !Array.isArray(composition.tracks) || !composition.tracks.length ||
      composition.tracks.length > MAX_TRACKS || !Number.isFinite(composition.tempo) ||
      composition.tempo < 40 || composition.tempo > 240) {
    throw new Error('La composición MIDI no es válida.');
  }
  const tempo = Math.round(60_000_000 / composition.tempo);
  const meta = [0, 0xff, 0x51, 3, (tempo >>> 16) & 255, (tempo >>> 8) & 255, tempo & 255, 0, 0xff, 0x2f, 0];
  const tracks = [chunk('MTrk', meta)];
  let totalNotes = 0;
  for (const [index, track] of composition.tracks.entries()) {
    if (!track || typeof track.name !== 'string' || !Array.isArray(track.notes) ||
        !track.notes.length || track.notes.length > MAX_NOTES_PER_TRACK) {
      throw new Error(`La pista MIDI ${index + 1} no es válida.`);
    }
    totalNotes += track.notes.length;
    const events = [];
    track.notes.forEach(note => {
      if (!Number.isInteger(note.pitch) || note.pitch < 0 || note.pitch > 127 ||
          !Number.isFinite(note.start) || note.start < 0 ||
          !Number.isFinite(note.duration) || note.duration <= 0 ||
          !Number.isFinite(note.velocity) || note.velocity < 0 || note.velocity > 1) {
        throw new Error('La composición contiene una nota MIDI no válida.');
      }
      const start = Math.round(note.start * 480), end = Math.max(start + 1, Math.round((note.start + note.duration) * 480));
      const velocity = Math.max(1, Math.min(127, Math.round(note.velocity * 127)));
      events.push({ tick: start, order: 1, data: [0x90, note.pitch, velocity] });
      events.push({ tick: end, order: 0, data: [0x80, note.pitch, 0] });
    });
    if (track.notes.length > MAX_NOTES_PER_TRACK || totalNotes > MAX_NOTES) throw new Error('La composición supera el límite MIDI permitido.');
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);
    let lastTick = 0;
    const data = [0, 0xff, 0x03, ...vlq(Math.min(255, textoEncoder.encode(track.name).length)), ...textoEncoder.encode(track.name).slice(0, 255)];
    for (const event of events) {
      data.push(...vlq(event.tick - lastTick), ...event.data);
      lastTick = event.tick;
    }
    data.push(0, 0xff, 0x2f, 0);
    tracks.push(chunk('MTrk', data));
  }
  return new Uint8Array([...chunk('MThd', [...escribir16(1), ...escribir16(tracks.length), ...escribir16(480)]), ...tracks.flat()]);
}

export function importarMidi(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 14 || bytes.length > MAX_FILE_BYTES || texto(bytes, 0, 4) !== 'MThd') {
    throw new Error('El archivo MIDI está vacío, dañado o supera 2 MB.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLength = view.getUint32(4), format = view.getUint16(8), trackCount = view.getUint16(10), division = view.getUint16(12);
  if (headerLength < 6 || 8 + headerLength > bytes.length || format > 1 || trackCount < 1 || trackCount > 64 ||
      division & 0x8000 || division === 0) throw new Error('El formato o la resolución de tiempo del MIDI no es compatible.');
  const ppq = division, notesByTrack = [], names = [];
  let tempo = 120, tempoSeen = false, position = 8 + headerLength, eventsRead = 0;
  for (let t = 0; t < trackCount; t++) {
    if (position + 8 > bytes.length || texto(bytes, position, 4) !== 'MTrk') throw new Error('Falta una pista MIDI válida.');
    const length = view.getUint32(position + 4), start = position + 8, end = start + length;
    if (end > bytes.length) throw new Error('La pista MIDI está incompleta.');
    position = start;
    let tick = 0, running = 0, trackName = '';
    const pending = new Map(), notes = [];
    while (position < end) {
      if (++eventsRead > MAX_EVENTS) throw new Error('El MIDI supera el límite de eventos.');
      const readVlq = () => {
        let result = 0;
        for (let i = 0; i < 4; i++) {
          if (position >= end) throw new Error('El MIDI contiene un evento truncado.');
          const byte = bytes[position++]; result = (result << 7) | (byte & 0x7f);
          if (!(byte & 0x80)) return result;
        }
        throw new Error('El MIDI contiene un número variable no válido.');
      };
      tick += readVlq();
      if (position >= end) break;
      let status = bytes[position++];
      if (status < 0x80) {
        if (!running) throw new Error('El MIDI contiene datos sin estado.');
        position--; status = running;
      } else if (status < 0xf0) running = status;
      else if (status !== 0xff) running = 0;

      if (status === 0xff) {
        if (position >= end) throw new Error('El MIDI contiene un evento incompleto.');
        const type = bytes[position++], size = readVlq();
        if (position + size > end) throw new Error('Los metadatos MIDI están truncados.');
        if (type === 0x03) trackName = new TextDecoder().decode(bytes.subarray(position, position + size)).slice(0, 60);
        if (type === 0x51 && size === 3 && !tempoSeen) {
          const micros = (bytes[position] << 16) | (bytes[position + 1] << 8) | bytes[position + 2];
          if (micros > 0) { tempo = Math.max(40, Math.min(240, 60_000_000 / micros)); tempoSeen = true; }
        }
        position += size;
        if (type === 0x2f) break;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) { position += readVlq(); if (position > end) throw new Error('El MIDI contiene datos SysEx truncados.'); continue; }
      if (status >= 0xf0) throw new Error('El MIDI contiene un evento no compatible.');
      const kind = status & 0xf0, channel = status & 0x0f, count = kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      if (![0x80, 0x90, 0xa0, 0xb0, 0xc0, 0xd0, 0xe0].includes(kind) || position + count > end) throw new Error('El MIDI contiene un evento inválido.');
      const a = bytes[position++], b = count === 2 ? bytes[position++] : 0;
      if (kind === 0x90 && b > 0) {
        const key = `${channel}:${a}`, queue = pending.get(key) || [];
        queue.push({ tick, velocity: b }); pending.set(key, queue);
      } else if (kind === 0x80 || (kind === 0x90 && b === 0)) {
        const key = `${channel}:${a}`, queue = pending.get(key), note = queue?.shift();
        if (note && tick > note.tick) notes.push({ pitch: a, start: note.tick / ppq, duration: (tick - note.tick) / ppq, velocity: note.velocity / 127 });
      }
    }
    position = end;
    if (notes.length) { notesByTrack.push(notes); names.push(trackName || `MIDI ${t + 1}`); }
  }
  const tracks = notesByTrack.slice(0, MAX_TRACKS).map((notes, index) => ({
    name: names[index],
    wave: 'triangle',
    notes: notes.filter(note => note.pitch >= 36 && note.pitch <= 84 && note.start <= 31 && note.duration <= 8 && note.start + note.duration <= 32).slice(0, MAX_NOTES_PER_TRACK)
  })).filter(track => track.notes.length);
  if (!tracks.length) throw new Error('El MIDI no contiene notas compatibles entre C2 y C6 en los primeros 32 beats.');
  if (tracks.reduce((total, track) => total + track.notes.length, 0) > MAX_NOTES) throw new Error('El MIDI supera el límite de 256 notas.');
  return { title: 'Importación MIDI', tempo: Math.round(tempo), tracks };
}
