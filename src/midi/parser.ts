import { Midi } from '@tonejs/midi';

export interface ParsedNote {
  id: string;
  midi: number;
  time: number;     // Время старта в секундах
  duration: number; // Длительность в секундах
  velocity: number; // 0..1
  trackIndex: number;
}

export interface ParsedTrack {
  index: number;
  name: string;
  instrument: string;
  noteCount: number;
  color: string;
}

export interface ParsedMidiSong {
  name: string;
  duration: number;
  bpm: number;
  tracks: ParsedTrack[];
  notes: ParsedNote[];
}

const TRACK_COLORS = [
  '#38bdf8', // Правая рука / основная мелодия (голубой)
  '#a78bfa', // Левая рука / аккомпанемент (фиолетовый)
  '#34d399', // Дополнительная дорожка (изумрудный)
  '#fbbf24', // Янтарный
  '#f472b6', // Розовый
];

export async function parseMidiFile(file: File): Promise<ParsedMidiSong> {
  const buffer = await file.arrayBuffer();
  const midi = new Midi(buffer);

  const bpm = midi.header.tempos.length > 0 ? Math.round(midi.header.tempos[0].bpm) : 120;
  const tracks: ParsedTrack[] = [];
  const notes: ParsedNote[] = [];

  midi.tracks.forEach((track, idx) => {
    if (track.notes.length === 0) return;

    // Пропускаем дорожки ударных (канал 9 в 0-based нумерации = 10-й MIDI-канал)
    if (track.channel === 9 || track.instrument?.percussion) return;

    const trackIndex = tracks.length;
    const color = TRACK_COLORS[trackIndex % TRACK_COLORS.length];

    // Убираем дубликаты и ноты вне полного диапазона фортепиано (A0–C8), чтобы не было наложений
    const seenKeys = new Set<string>();
    const validNotes = track.notes.filter((n) => {
      if (n.midi < 21 || n.midi > 108) return false;
      const dedupKey = `${n.midi}-${Math.round(n.time * 100)}`;
      if (seenKeys.has(dedupKey)) return false;
      seenKeys.add(dedupKey);
      return true;
    });

    if (validNotes.length === 0) return;

    tracks.push({
      index: trackIndex,
      name: track.name || `Дорожка ${idx + 1}`,
      instrument: track.instrument?.name || 'Фортепиано',
      noteCount: validNotes.length,
      color,
    });

    validNotes.forEach((n, noteIdx) => {
      notes.push({
        id: `${trackIndex}-${noteIdx}-${n.midi}-${n.time.toFixed(3)}`,
        midi: n.midi,
        time: n.time,
        duration: Math.max(0.08, n.duration),
        velocity: n.velocity,
        trackIndex,
      });
    });
  });

  notes.sort((a, b) => a.time - b.time);

  const maxNoteEnd = notes.reduce((max, n) => Math.max(max, n.time + n.duration), 0);

  return {
    name: midi.name || file.name.replace(/\.(mid|midi)$/i, ''),
    duration: Math.max(midi.duration, maxNoteEnd),
    bpm,
    tracks,
    notes,
  };
}

/**
 * Простая встроенная тестовая мелодия для мгновенной проверки
 * падающих нот и подсветки клавиш без загрузки внешнего файла.
 */
export function createDemoSong(): ParsedMidiSong {
  const melody: Array<[number, number, number, number]> = [
    // Правая рука (track 0): простая фраза в До мажоре
    [60, 0.5, 0.45, 0], // C4
    [64, 1.0, 0.45, 0], // E4
    [67, 1.5, 0.45, 0], // G4
    [72, 2.0, 0.9, 0],  // C5
    [71, 3.0, 0.45, 0], // B4
    [69, 3.5, 0.45, 0], // A4
    [67, 4.0, 0.9, 0],  // G4
    [65, 5.0, 0.45, 0], // F4
    [64, 5.5, 0.45, 0], // E4
    [62, 6.0, 0.45, 0], // D4
    [60, 6.5, 1.2, 0],  // C4
    // Левая рука (track 1): базовые квинты/аккорды
    [48, 0.5, 1.8, 1],  // C3
    [55, 0.5, 1.8, 1],  // G3
    [43, 3.0, 1.8, 1],  // G2
    [50, 3.0, 1.8, 1],  // D3
    [48, 5.0, 2.5, 1],  // C3
    [52, 5.0, 2.5, 1],  // E3
  ];

  const notes: ParsedNote[] = melody
    .map(([midi, time, duration, trackIndex], idx) => ({
      id: `demo-${idx}`,
      midi,
      time,
      duration,
      velocity: 0.75,
      trackIndex,
    }))
    .sort((a, b) => a.time - b.time);

  return {
    name: 'Демо: Разминка в До мажоре',
    duration: 8.0,
    bpm: 120,
    tracks: [
      { index: 0, name: 'Правая рука', instrument: 'Piano', noteCount: 11, color: TRACK_COLORS[0] },
      { index: 1, name: 'Левая рука', instrument: 'Piano', noteCount: 6, color: TRACK_COLORS[1] },
    ],
    notes,
  };
}
