import { useCallback, useMemo, useRef, type CSSProperties } from 'react';
import { type KeyLayout, type NoteLabelMode } from '../midi/pianoLayout';

interface PianoKeyboardProps {
  keys: KeyLayout[];
  pressedNotes: Set<number>;
  targetNotes: Set<number>;
  labelMode: NoteLabelMode;
  keyboardBg?: string;
  onNoteOn: (midi: number) => void;
  onNoteOff: (midi: number) => void;
}

function getKeyVisualState(
  midi: number,
  pressedNotes: Set<number>,
  targetNotes: Set<number>
): 'hit' | 'wrong' | 'target' | 'free' | 'idle' {
  const isPressed = pressedNotes.has(midi);
  const isTarget = targetNotes.has(midi);

  if (isPressed && isTarget) return 'hit';
  if (isPressed && targetNotes.size > 0 && !isTarget) return 'wrong';
  if (isPressed) return 'free';
  if (isTarget) return 'target';
  return 'idle';
}

function renderLabel(key: KeyLayout, mode: NoteLabelMode) {
  if (mode === 'none') return null;

  if (mode === 'latin') {
    if (key.isBlack) {
      return (
        <span className="piano-black-label" style={styles.blackLabel}>
          {key.latinName.replace(/\d+$/, '')}
        </span>
      );
    }
    const isC = key.noteIndex === 0;
    return (
      <span style={{ ...styles.whiteLabel, fontWeight: isC ? 700 : 500 }}>
        {key.latinName}
      </span>
    );
  }

  // Русские подписи
  if (key.isBlack) {
    return (
      <span className="piano-black-label" style={styles.blackLabel}>
        {key.russianName}
      </span>
    );
  }

  const isC = key.noteIndex === 0;
  return (
    <span style={styles.whiteLabelWrap}>
      <span style={{ ...styles.whiteLabel, fontWeight: isC ? 700 : 500 }}>
        {key.russianName}
      </span>
      {isC && <span style={styles.octaveTag}>{key.russianOctave}</span>}
    </span>
  );
}

function getMidiFromPoint(clientX: number, clientY: number): number | null {
  const el = document.elementFromPoint(clientX, clientY);
  if (!el) return null;
  const keyEl = el.closest<HTMLElement>('[data-midi]');
  if (!keyEl) return null;
  const raw = keyEl.dataset.midi;
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function PianoKeyboard({
  keys,
  pressedNotes,
  targetNotes,
  labelMode,
  keyboardBg = '#090b10',
  onNoteOn,
  onNoteOff,
}: PianoKeyboardProps) {
  const whiteKeys = useMemo(() => keys.filter((k) => !k.isBlack), [keys]);
  const blackKeys = useMemo(() => keys.filter((k) => k.isBlack), [keys]);

  // Хранит соответствие pointerId -> midi для мультитача и скольжения (глиссандо)
  const activePointersRef = useRef<Map<number, number>>(new Map());

  const isMidiHeldByOtherPointer = useCallback((midi: number, excludePointerId: number) => {
    for (const [pid, m] of activePointersRef.current.entries()) {
      if (pid !== excludePointerId && m === midi) return true;
    }
    return false;
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Игнорируем, если браузер не поддерживает захват для данного события
      }

      const midi = getMidiFromPoint(e.clientX, e.clientY);
      if (midi === null) return;

      const alreadyHeld = isMidiHeldByOtherPointer(midi, e.pointerId);
      activePointersRef.current.set(e.pointerId, midi);
      if (!alreadyHeld) {
        onNoteOn(midi);
      }
    },
    [isMidiHeldByOtherPointer, onNoteOn]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!activePointersRef.current.has(e.pointerId)) return;

      const prevMidi = activePointersRef.current.get(e.pointerId);
      const nextMidi = getMidiFromPoint(e.clientX, e.clientY);

      if (prevMidi === nextMidi) return;

      if (prevMidi !== undefined) {
        activePointersRef.current.delete(e.pointerId);
        if (!isMidiHeldByOtherPointer(prevMidi, e.pointerId)) {
          onNoteOff(prevMidi);
        }
      }

      if (nextMidi !== null) {
        const alreadyHeld = isMidiHeldByOtherPointer(nextMidi, e.pointerId);
        activePointersRef.current.set(e.pointerId, nextMidi);
        if (!alreadyHeld) {
          onNoteOn(nextMidi);
        }
      }
    },
    [isMidiHeldByOtherPointer, onNoteOff, onNoteOn]
  );

  const handlePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const prevMidi = activePointersRef.current.get(e.pointerId);
      if (prevMidi === undefined) return;

      activePointersRef.current.delete(e.pointerId);
      if (!isMidiHeldByOtherPointer(prevMidi, e.pointerId)) {
        onNoteOff(prevMidi);
      }
    },
    [isMidiHeldByOtherPointer, onNoteOff]
  );

  return (
    <div
      className="piano-keyboard"
      style={{ ...styles.container, backgroundColor: keyboardBg }}
      role="group"
      aria-label={`Клавиатура синтезатора на ${keys.length} клавиш`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      {/* Белые клавиши */}
      {whiteKeys.map((key) => {
        const state = getKeyVisualState(key.midi, pressedNotes, targetNotes);
        let bg = 'linear-gradient(180deg, #edf1f5 0%, #dce2ea 100%)';
        let boxShadow = 'inset 0 -3px 0 rgba(15, 23, 42, 0.16)';

        if (state === 'hit') {
          bg = 'linear-gradient(180deg, #a7e3be 0%, #6bc48d 100%)';
          boxShadow = 'inset 0 2px 5px rgba(0,0,0,0.18)';
        } else if (state === 'wrong') {
          bg = 'linear-gradient(180deg, #f3b4b4 0%, #d97777 100%)';
          boxShadow = 'inset 0 2px 5px rgba(0,0,0,0.18)';
        } else if (state === 'free') {
          bg = 'linear-gradient(180deg, #a6d5f2 0%, #67a4d8 100%)';
          boxShadow = 'inset 0 2px 5px rgba(0,0,0,0.18)';
        } else if (state === 'target') {
          bg = 'linear-gradient(180deg, #cde5f7 0%, #86bae6 100%)';
          boxShadow = 'inset 0 -3px 0 #4a86b8';
        }

        return (
          <div
            key={key.midi}
            data-midi={key.midi}
            title={`${key.latinName} · ${key.russianName} (MIDI ${key.midi})`}
            style={{
              ...styles.whiteKey,
              left: `${key.xNorm * 100}%`,
              width: `${key.widthNorm * 100}%`,
              background: bg,
              boxShadow,
              color: state === 'idle' ? '#334155' : '#0f172a',
            }}
          >
            {renderLabel(key, labelMode)}
          </div>
        );
      })}

      {/* Чёрные клавиши */}
      {blackKeys.map((key) => {
        const state = getKeyVisualState(key.midi, pressedNotes, targetNotes);
        let bg = 'linear-gradient(180deg, #333c4d 0%, #191f2a 100%)';
        let border = '1px solid #0f131a';

        if (state === 'hit') {
          bg = 'linear-gradient(180deg, #74c794 0%, #489c68 100%)';
          border = '1px solid #2e6b46';
        } else if (state === 'wrong') {
          bg = 'linear-gradient(180deg, #df8585 0%, #b85656 100%)';
          border = '1px solid #7f3939';
        } else if (state === 'free') {
          bg = 'linear-gradient(180deg, #79b3e0 0%, #4b84b5 100%)';
          border = '1px solid #355e82';
        } else if (state === 'target') {
          bg = 'linear-gradient(180deg, #70aad8 0%, #41739e 100%)';
          border = '1px solid #96c7ed';
        }

        return (
          <div
            key={key.midi}
            data-midi={key.midi}
            title={`${key.latinName} · ${key.russianName} (MIDI ${key.midi})`}
            style={{
              ...styles.blackKey,
              left: `${key.xNorm * 100}%`,
              width: `${key.widthNorm * 100}%`,
              background: bg,
              border,
            }}
          >
            {renderLabel(key, labelMode)}
          </div>
        );
      })}
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  container: {
    position: 'relative',
    width: '100%',
    userSelect: 'none',
    touchAction: 'none',
    backgroundColor: '#090b10',
    borderTop: '2px solid #1e293b',
  },
  whiteKey: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    padding: '0 1px 6px',
    border: '1px solid #94a3b8',
    borderTop: 'none',
    borderRadius: '0 0 5px 5px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    alignItems: 'center',
    zIndex: 1,
    transition: 'background 40ms ease',
  },
  blackKey: {
    position: 'absolute',
    top: 0,
    height: '62%',
    padding: '0 1px 5px',
    borderRadius: '0 0 4px 4px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    alignItems: 'center',
    color: '#cbd5e1',
    zIndex: 2,
    boxShadow: '0 3px 6px rgba(0, 0, 0, 0.55)',
    transition: 'background 40ms ease',
  },
  whiteLabelWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    lineHeight: 1.05,
    pointerEvents: 'none',
  },
  whiteLabel: {
    fontSize: '10px',
    letterSpacing: '-0.02em',
    pointerEvents: 'none',
  },
  octaveTag: {
    fontSize: '8px',
    opacity: 0.72,
    marginTop: '1px',
    pointerEvents: 'none',
  },
  blackLabel: {
    fontSize: '8px',
    lineHeight: 1,
    opacity: 0.85,
    pointerEvents: 'none',
  },
};
