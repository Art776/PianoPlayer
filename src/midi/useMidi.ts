import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MIDI, MIN_MIDI, PC_KEY_TO_SEMITONE } from './pianoLayout';

export interface MidiInputDevice {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

interface UseMidiOptions {
  onNoteOn?: (midi: number, velocity: number) => void;
  onNoteOff?: (midi: number) => void;
}

export function useMidi(options: UseMidiOptions = {}) {
  const { onNoteOn, onNoteOff } = options;

  const [supported] = useState<boolean>(
    () => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
  );
  const [status, setStatus] = useState<'idle' | 'connected' | 'error'>(
    () => (typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator ? 'idle' : 'error')
  );
  const [error, setError] = useState<string | null>(
    () =>
      typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
        ? null
        : 'Браузер не поддерживает Web MIDI API. Используйте Chrome, Edge или Opera.'
  );
  const [devices, setDevices] = useState<MidiInputDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('all');
  const [pressedNotes, setPressedNotes] = useState<Set<number>>(() => new Set());
  const [pcBaseOctave, setPcBaseOctave] = useState<number>(4); // C4 = 60

  const midiAccessRef = useRef<MIDIAccess | null>(null);
  const selectedDeviceRef = useRef<string>(selectedDeviceId);
  const onNoteOnRef = useRef(onNoteOn);
  const onNoteOffRef = useRef(onNoteOff);
  const midiNotesRef = useRef<Set<number>>(new Set());
  const virtualNotesRef = useRef<Set<number>>(new Set());
  const pcKeysDownRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    selectedDeviceRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  useEffect(() => {
    onNoteOnRef.current = onNoteOn;
    onNoteOffRef.current = onNoteOff;
  }, [onNoteOn, onNoteOff]);

  const emitPressedSet = useCallback(() => {
    const merged = new Set<number>();
    midiNotesRef.current.forEach((n) => merged.add(n));
    virtualNotesRef.current.forEach((n) => merged.add(n));
    setPressedNotes(merged);
  }, []);

  const triggerVirtualNoteOn = useCallback(
    (midi: number, velocity = 0.8) => {
      if (midi < MIN_MIDI || midi > MAX_MIDI) return;
      if (!virtualNotesRef.current.has(midi)) {
        virtualNotesRef.current.add(midi);
        emitPressedSet();
        onNoteOnRef.current?.(midi, velocity);
      }
    },
    [emitPressedSet]
  );

  const triggerVirtualNoteOff = useCallback(
    (midi: number) => {
      if (virtualNotesRef.current.has(midi)) {
        virtualNotesRef.current.delete(midi);
        emitPressedSet();
        onNoteOffRef.current?.(midi);
      }
    },
    [emitPressedSet]
  );

  const handleMidiMessage = useCallback(
    (event: MIDIMessageEvent, deviceId: string) => {
      const selected = selectedDeviceRef.current;
      if (selected !== 'all' && selected !== deviceId) return;

      const data = event.data;
      if (!data || data.length < 2) return;

      const command = data[0] & 0xf0;
      const note = data[1];
      const velocityByte = data.length > 2 ? data[2] : 0;

      if (command === 0x90 && velocityByte > 0) {
        midiNotesRef.current.add(note);
        emitPressedSet();
        onNoteOnRef.current?.(note, velocityByte / 127);
      } else if (command === 0x80 || (command === 0x90 && velocityByte === 0)) {
        midiNotesRef.current.delete(note);
        emitPressedSet();
        onNoteOffRef.current?.(note);
      }
    },
    [emitPressedSet]
  );

  const attachAccess = useCallback(
    (access: MIDIAccess) => {
      if (midiAccessRef.current && midiAccessRef.current !== access) {
        midiAccessRef.current.inputs.forEach((input) => {
          input.onmidimessage = null;
        });
        midiAccessRef.current.onstatechange = null;
      }

      midiAccessRef.current = access;

      const sync = () => {
        const list: MidiInputDevice[] = [];
        access.inputs.forEach((input) => {
          list.push({
            id: input.id,
            name: input.name || 'MIDI-устройство',
            manufacturer: input.manufacturer || '—',
            state: input.state,
          });
          input.onmidimessage = (event) => handleMidiMessage(event, input.id);
        });
        setDevices(list);
      };

      sync();
      access.onstatechange = sync;
    },
    [handleMidiMessage]
  );

  const refreshDevices = useCallback(async () => {
    if (!supported) return;
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      setStatus('connected');
      setError(null);
      attachAccess(access);
    } catch (err) {
      setStatus('error');
      setError(
        err instanceof Error
          ? `Ошибка доступа к MIDI: ${err.message}`
          : 'Не удалось получить доступ к MIDI.'
      );
    }
  }, [supported, attachAccess]);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;

    navigator
      .requestMIDIAccess({ sysex: false })
      .then((access) => {
        if (cancelled) return;
        setStatus('connected');
        setError(null);
        attachAccess(access);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setStatus('error');
        setError(
          err instanceof Error
            ? `Ошибка доступа к MIDI: ${err.message}`
            : 'Не удалось получить доступ к MIDI.'
        );
      });

    return () => {
      cancelled = true;
      const current = midiAccessRef.current;
      if (current) {
        current.inputs.forEach((input) => {
          input.onmidimessage = null;
        });
        current.onstatechange = null;
      }
    };
  }, [supported, attachAccess]);

  // Резервный ввод с компьютерной клавиатуры
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.code === 'Minus' || e.code === 'BracketLeft') {
        setPcBaseOctave((prev) => Math.max(2, prev - 1));
        return;
      }
      if (e.code === 'Equal' || e.code === 'BracketRight') {
        setPcBaseOctave((prev) => Math.min(6, prev + 1));
        return;
      }

      const semitone = PC_KEY_TO_SEMITONE[e.code];
      if (semitone === undefined) return;
      if (pcKeysDownRef.current.has(e.code)) return;

      const midi = (pcBaseOctave + 1) * 12 + semitone;
      if (midi < MIN_MIDI || midi > MAX_MIDI) return;

      pcKeysDownRef.current.set(e.code, midi);
      triggerVirtualNoteOn(midi, 0.75);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const midi = pcKeysDownRef.current.get(e.code);
      if (midi !== undefined) {
        pcKeysDownRef.current.delete(e.code);
        triggerVirtualNoteOff(midi);
      }
    };

    const handleBlur = () => {
      pcKeysDownRef.current.forEach((midi) => {
        triggerVirtualNoteOff(midi);
      });
      pcKeysDownRef.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [pcBaseOctave, triggerVirtualNoteOn, triggerVirtualNoteOff]);

  return {
    supported,
    status,
    error,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    pressedNotes,
    pcBaseOctave,
    setPcBaseOctave,
    refreshDevices,
    triggerVirtualNoteOn,
    triggerVirtualNoteOff,
  };
}
