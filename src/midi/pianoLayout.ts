export const MIN_MIDI = 36; // C2 (До большой октавы)
export const MAX_MIDI = 96; // C7 (До третьей октавы)
export const TOTAL_KEYS = MAX_MIDI - MIN_MIDI + 1; // 61
export const TOTAL_WHITE_KEYS = 36;

export type NoteLabelMode = 'russian' | 'latin' | 'none';

export interface KeyLayout {
  midi: number;
  isBlack: boolean;
  noteIndex: number; // 0..11
  octave: number;
  latinName: string;
  russianName: string;
  russianOctave: string;
  /** Нормализованная координата X (0..1) */
  xNorm: number;
  /** Нормализованная ширина (0..1) */
  widthNorm: number;
}

const LATIN_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const RUSSIAN_NOTES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];
const BLACK_SEMITONES = new Set([1, 3, 6, 8, 10]);

const RUSSIAN_OCTAVES: Record<number, string> = {
  2: 'Бол.',
  3: 'Мал.',
  4: '1-я',
  5: '2-я',
  6: '3-я',
  7: '4-я',
};

const BLACK_OFFSETS: Record<number, number> = {
  1: -0.05, // C# чуть левее границы C-D
  3: 0.05,  // D# чуть правее границы D-E
  6: -0.06, // F# чуть левее
  8: 0,     // G# по центру
  10: 0.06, // A# чуть правее
};

const WHITE_WIDTH_NORM = 1 / TOTAL_WHITE_KEYS;
const BLACK_WIDTH_NORM = WHITE_WIDTH_NORM * 0.62;

function buildPianoLayout(): KeyLayout[] {
  const keys: KeyLayout[] = [];
  let whiteCounter = 0;

  for (let midi = MIN_MIDI; midi <= MAX_MIDI; midi++) {
    const noteIndex = midi % 12;
    const octave = Math.floor(midi / 12) - 1;
    const isBlack = BLACK_SEMITONES.has(noteIndex);

    let xNorm: number;
    let widthNorm: number;

    if (!isBlack) {
      xNorm = whiteCounter * WHITE_WIDTH_NORM;
      widthNorm = WHITE_WIDTH_NORM;
      whiteCounter++;
    } else {
      const boundaryX = whiteCounter * WHITE_WIDTH_NORM;
      const offset = (BLACK_OFFSETS[noteIndex] ?? 0) * WHITE_WIDTH_NORM;
      xNorm = boundaryX - BLACK_WIDTH_NORM / 2 + offset;
      widthNorm = BLACK_WIDTH_NORM;
    }

    keys.push({
      midi,
      isBlack,
      noteIndex,
      octave,
      latinName: `${LATIN_NOTES[noteIndex]}${octave}`,
      russianName: RUSSIAN_NOTES[noteIndex],
      russianOctave: RUSSIAN_OCTAVES[octave] ?? `${octave}`,
      xNorm,
      widthNorm,
    });
  }

  return keys;
}

export const PIANO_KEYS: KeyLayout[] = buildPianoLayout();

export const KEY_BY_MIDI: Map<number, KeyLayout> = new Map(
  PIANO_KEYS.map((key) => [key.midi, key])
);

/**
 * Раскладка компьютерной клавиатуры для тестирования без синтезатора.
 * Нижний ряд (Z..M) = базовая октава, верхний ряд (Q..P) = на октаву выше.
 */
export const PC_KEY_TO_SEMITONE: Record<string, number> = {
  KeyZ: 0,  // C
  KeyS: 1,  // C#
  KeyX: 2,  // D
  KeyD: 3,  // D#
  KeyC: 4,  // E
  KeyV: 5,  // F
  KeyG: 6,  // F#
  KeyB: 7,  // G
  KeyH: 8,  // G#
  KeyN: 9,  // A
  KeyJ: 10, // A#
  KeyM: 11, // B
  KeyQ: 12, // C (+1 октава)
  Digit2: 13,
  KeyW: 14,
  Digit3: 15,
  KeyE: 16,
  KeyR: 17,
  Digit5: 18,
  KeyT: 19,
  Digit6: 20,
  KeyY: 21,
  Digit7: 22,
  KeyU: 23,
  KeyI: 24,
};
