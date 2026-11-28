import type { ParsedMidiSong, ParsedNote } from './parser';

export interface LibrarySongMeta {
  id: string;
  title: string;
  level: 'Новичок' | 'Базовый' | 'Средний';
  bpm: number;
  build: () => ParsedMidiSong;
}

type RawNoteTuple = [midi: number, beatStart: number, beatDuration: number, trackIndex: number];

function buildSongFromBeats(
  title: string,
  bpm: number,
  rawNotes: RawNoteTuple[],
  hasLeftHand = true
): ParsedMidiSong {
  const secPerBeat = 60 / bpm;
  const notes: ParsedNote[] = rawNotes
    .map(([midi, beatStart, beatDuration, trackIndex], idx) => ({
      id: `${title}-${idx}`,
      midi,
      time: 0.6 + beatStart * secPerBeat,
      duration: Math.max(0.08, beatDuration * secPerBeat * 0.92),
      velocity: trackIndex === 0 ? 0.82 : 0.65,
      trackIndex,
    }))
    .sort((a, b) => a.time - b.time);

  const duration = notes.reduce((max, n) => Math.max(max, n.time + n.duration), 0);
  const rightCount = notes.filter((n) => n.trackIndex === 0).length;
  const leftCount = notes.filter((n) => n.trackIndex === 1).length;

  const tracks = [
    { index: 0, name: 'Правая рука', instrument: 'Piano', noteCount: rightCount, color: '#38bdf8' },
  ];
  if (hasLeftHand && leftCount > 0) {
    tracks.push({
      index: 1,
      name: 'Левая рука',
      instrument: 'Piano',
      noteCount: leftCount,
      color: '#a78bfa',
    });
  }

  return {
    name: title,
    duration,
    bpm,
    tracks,
    notes,
  };
}

export const BUILTIN_LIBRARY: LibrarySongMeta[] = [
  {
    id: 'c-major-scale',
    title: 'Разминка: Гамма До мажор',
    level: 'Новичок',
    bpm: 100,
    build: () => {
      const scale = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60];
      const raw: RawNoteTuple[] = [];
      scale.forEach((midi, i) => {
        raw.push([midi, i, 0.9, 0]);
        raw.push([midi - 12, i, 0.9, 1]);
      });
      return buildSongFromBeats('Разминка: Гамма До мажор', 100, raw);
    },
  },
  {
    id: 'chords-pop',
    title: 'Этюд: Аккорды C – G – Am – F',
    level: 'Новичок',
    bpm: 95,
    build: () => {
      const raw: RawNoteTuple[] = [
        // C (0..4)
        [48, 0, 3.8, 1], [55, 0, 3.8, 1],
        [60, 0, 0.9, 0], [64, 1, 0.9, 0], [67, 2, 0.9, 0], [64, 3, 0.9, 0],
        // G (4..8)
        [43, 4, 3.8, 1], [50, 4, 3.8, 1],
        [59, 4, 0.9, 0], [62, 5, 0.9, 0], [67, 6, 0.9, 0], [62, 7, 0.9, 0],
        // Am (8..12)
        [45, 8, 3.8, 1], [52, 8, 3.8, 1],
        [60, 8, 0.9, 0], [64, 9, 0.9, 0], [69, 10, 0.9, 0], [64, 11, 0.9, 0],
        // F (12..16)
        [41, 12, 3.8, 1], [48, 12, 3.8, 1],
        [60, 12, 0.9, 0], [65, 13, 0.9, 0], [69, 14, 0.9, 0], [60, 15, 0.9, 0],
        // Финал C
        [48, 16, 2.0, 1], [52, 16, 2.0, 1], [55, 16, 2.0, 1],
        [60, 16, 2.0, 0], [64, 16, 2.0, 0], [67, 16, 2.0, 0],
      ];
      return buildSongFromBeats('Этюд: Аккорды C – G – Am – F', 95, raw);
    },
  },
  {
    id: 'ode-to-joy',
    title: 'Л. Бетховен — Ода к радости',
    level: 'Базовый',
    bpm: 112,
    build: () => {
      const raw: RawNoteTuple[] = [
        // Такт 1-2
        [64, 0, 1, 0], [64, 1, 1, 0], [65, 2, 1, 0], [67, 3, 1, 0],
        [67, 4, 1, 0], [65, 5, 1, 0], [64, 6, 1, 0], [62, 7, 1, 0],
        // Такт 3-4
        [60, 8, 1, 0], [60, 9, 1, 0], [62, 10, 1, 0], [64, 11, 1, 0],
        [64, 12, 1.5, 0], [62, 13.5, 0.5, 0], [62, 14, 2, 0],
        // Такт 5-6
        [64, 16, 1, 0], [64, 17, 1, 0], [65, 18, 1, 0], [67, 19, 1, 0],
        [67, 20, 1, 0], [65, 21, 1, 0], [64, 22, 1, 0], [62, 23, 1, 0],
        // Такт 7-8
        [60, 24, 1, 0], [60, 25, 1, 0], [62, 26, 1, 0], [64, 27, 1, 0],
        [62, 28, 1.5, 0], [60, 29.5, 0.5, 0], [60, 30, 2, 0],
        // Левая рука
        [48, 0, 4, 1], [43, 4, 4, 1], [48, 8, 4, 1], [43, 12, 4, 1],
        [48, 16, 4, 1], [43, 20, 4, 1], [48, 24, 4, 1], [43, 28, 2, 1], [48, 30, 2, 1],
      ];
      return buildSongFromBeats('Л. Бетховен — Ода к радости', 112, raw);
    },
  },
  {
    id: 'kuznechik',
    title: 'В траве сидел кузнечик',
    level: 'Базовый',
    bpm: 116,
    build: () => {
      const raw: RawNoteTuple[] = [
        [65, 0, 0.5, 0], [60, 0.5, 0.5, 0], [65, 1, 0.5, 0], [60, 1.5, 0.5, 0],
        [65, 2, 0.5, 0], [64, 2.5, 0.5, 0], [64, 3, 1, 0],
        [64, 4, 0.5, 0], [60, 4.5, 0.5, 0], [64, 5, 0.5, 0], [60, 5.5, 0.5, 0],
        [64, 6, 0.5, 0], [65, 6.5, 0.5, 0], [65, 7, 1, 0],
        [65, 8, 0.5, 0], [60, 8.5, 0.5, 0], [65, 9, 0.5, 0], [60, 9.5, 0.5, 0],
        [65, 10, 0.5, 0], [64, 10.5, 0.5, 0], [64, 11, 1, 0],
        [64, 12, 0.5, 0], [60, 12.5, 0.5, 0], [64, 13, 0.5, 0], [60, 13.5, 0.5, 0],
        [65, 14, 2, 0],
        // Левая рука
        [41, 0, 2, 1], [48, 2, 2, 1], [48, 4, 2, 1], [41, 6, 2, 1],
        [41, 8, 2, 1], [48, 10, 2, 1], [48, 12, 2, 1], [41, 14, 2, 1],
      ];
      return buildSongFromBeats('В траве сидел кузнечик', 116, raw);
    },
  },
  {
    id: 'fur-elise-intro',
    title: 'Л. Бетховен — К Элизе (тема)',
    level: 'Средний',
    bpm: 110,
    build: () => {
      const raw: RawNoteTuple[] = [
        [76, 0, 0.5, 0], [75, 0.5, 0.5, 0], [76, 1, 0.5, 0], [75, 1.5, 0.5, 0],
        [76, 2, 0.5, 0], [71, 2.5, 0.5, 0], [74, 3, 0.5, 0], [72, 3.5, 0.5, 0],
        [69, 4, 1.5, 0],
        [60, 5.5, 0.5, 0], [64, 6, 0.5, 0], [69, 6.5, 0.5, 0], [71, 7, 1.5, 0],
        [64, 8.5, 0.5, 0], [68, 9, 0.5, 0], [71, 9.5, 0.5, 0], [72, 10, 1.5, 0],
        [64, 11.5, 0.5, 0], [76, 12, 0.5, 0], [75, 12.5, 0.5, 0], [76, 13, 0.5, 0],
        [75, 13.5, 0.5, 0], [76, 14, 0.5, 0], [71, 14.5, 0.5, 0], [74, 15, 0.5, 0],
        [72, 15.5, 0.5, 0], [69, 16, 2, 0],
        // Левая рука
        [45, 4, 0.5, 1], [52, 4.5, 0.5, 1], [57, 5, 0.5, 1],
        [40, 7, 0.5, 1], [52, 7.5, 0.5, 1], [56, 8, 0.5, 1],
        [45, 10, 0.5, 1], [52, 10.5, 0.5, 1], [57, 11, 0.5, 1],
        [45, 16, 2, 1],
      ];
      return buildSongFromBeats('Л. Бетховен — К Элизе (тема)', 110, raw);
    },
  },
];
