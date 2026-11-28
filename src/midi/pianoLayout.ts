export const MIN_MIDI = 21; // A0
export const MAX_MIDI = 108; // C8

export type KeyboardSize = 25 | 37 | 49 | 61 | 76 | 88;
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

export interface KeyboardPreset {
  size: KeyboardSize;
  label: string;
  minMidi: number;
  maxMidi: number;
  keys: KeyLayout[];
  keyByMidi: Map<number, KeyLayout>;
  octaveMarkers: KeyLayout[];
}

const LATIN_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const RUSSIAN_NOTES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];
const BLACK_SEMITONES = new Set([1, 3, 6, 8, 10]);

const RUSSIAN_OCTAVES: Record<number, string> = {
  0: 'Суб.',
  1: 'Кон.',
  2: 'Бол.',
  3: 'Мал.',
  4: '1-я',
  5: '2-я',
  6: '3-я',
  7: '4-я',
  8: '5-я',
};

const BLACK_OFFSETS: Record<number, number> = {
  1: -0.05, // C#
  3: 0.05,  // D#
  6: -0.06, // F#
  8: 0,     // G#
  10: 0.06, // A#
};

function buildPianoPreset(size: KeyboardSize, label: string, minMidi: number, maxMidi: number): KeyboardPreset {
  let totalWhiteKeys = 0;
  for (let midi = minMidi; midi <= maxMidi; midi++) {
    if (!BLACK_SEMITONES.has(midi % 12)) {
      totalWhiteKeys++;
    }
  }

  const whiteWidthNorm = 1 / totalWhiteKeys;
  const blackWidthNorm = whiteWidthNorm * 0.62;
  const keys: KeyLayout[] = [];
  let whiteCounter = 0;

  for (let midi = minMidi; midi <= maxMidi; midi++) {
    const noteIndex = midi % 12;
    const octave = Math.floor(midi / 12) - 1;
    const isBlack = BLACK_SEMITONES.has(noteIndex);

    let xNorm: number;
    let widthNorm: number;

    if (!isBlack) {
      xNorm = whiteCounter * whiteWidthNorm;
      widthNorm = whiteWidthNorm;
      whiteCounter++;
    } else {
      const boundaryX = whiteCounter * whiteWidthNorm;
      const offset = (BLACK_OFFSETS[noteIndex] ?? 0) * whiteWidthNorm;
      xNorm = boundaryX - blackWidthNorm / 2 + offset;
      widthNorm = blackWidthNorm;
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

  return {
    size,
    label,
    minMidi,
    maxMidi,
    keys,
    keyByMidi: new Map(keys.map((k) => [k.midi, k])),
    octaveMarkers: keys.filter((k) => !k.isBlack && k.noteIndex === 0),
  };
}

export const KEYBOARD_PRESETS: Record<KeyboardSize, KeyboardPreset> = {
  25: buildPianoPreset(25, '25 клавиш (C3–C5, 2 октавы)', 48, 72),
  37: buildPianoPreset(37, '37 клавиш (C3–C6, 3 октавы)', 48, 84),
  49: buildPianoPreset(49, '49 клавиш (C2–C6, 4 октавы)', 36, 84),
  61: buildPianoPreset(61, '61 клавиша (C2–C7, 5 октав)', 36, 96),
  76: buildPianoPreset(76, '76 клавиш (E1–G7)', 28, 103),
  88: buildPianoPreset(88, '88 клавиш (A0–C8, рояль)', 21, 108),
};

export const KEYBOARD_SIZE_LIST: KeyboardPreset[] = [
  KEYBOARD_PRESETS[25],
  KEYBOARD_PRESETS[37],
  KEYBOARD_PRESETS[49],
  KEYBOARD_PRESETS[61],
  KEYBOARD_PRESETS[76],
  KEYBOARD_PRESETS[88],
];

/**
 * Раскладка компьютерной клавиатуры для тестирования без синтезатора.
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
