import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MIDI, MIN_MIDI } from '../midi/pianoLayout';
import { detectChordPolyphonic, detectPitchYin } from './pitchDetector';

export type MicMode = 'chord' | 'single';

interface UseMicInputOptions {
  onNoteOn?: (midi: number) => void;
  onNoteOff?: (midi: number) => void;
}

export function useMicInput(options: UseMicInputOptions = {}) {
  const { onNoteOn, onNoteOff } = options;

  const [supported] = useState<boolean>(
    () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
  );
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<MicMode>('chord');
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [detectedNotes, setDetectedNotes] = useState<number[]>([]);
  const [noiseThreshold, setNoiseThreshold] = useState(0.015);

  const onNoteOnRef = useRef(onNoteOn);
  const onNoteOffRef = useRef(onNoteOff);
  const noiseThresholdRef = useRef(noiseThreshold);
  const modeRef = useRef<MicMode>(mode);

  useEffect(() => {
    onNoteOnRef.current = onNoteOn;
    onNoteOffRef.current = onNoteOff;
  }, [onNoteOn, onNoteOff]);

  useEffect(() => {
    noiseThresholdRef.current = noiseThreshold;
  }, [noiseThreshold]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const stopMic = useCallback(() => {
    setEnabled(false);
    setLevel(0);
    setDetectedNotes([]);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let animId = 0;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    let activeSet = new Set<number>();
    let candidateKey = '';
    let candidateFrames = 0;
    let silenceFrames = 0;

    const applyActiveNotes = (nextNotes: number[]) => {
      const nextSet = new Set(nextNotes);
      for (const prevMidi of activeSet) {
        if (!nextSet.has(prevMidi)) {
          onNoteOffRef.current?.(prevMidi);
        }
      }
      for (const nextMidi of nextSet) {
        if (!activeSet.has(nextMidi)) {
          onNoteOnRef.current?.(nextMidi);
        }
      }
      activeSet = nextSet;
      setDetectedNotes(nextNotes);
    };

    const start = async () => {
      try {
        if (!supported) {
          throw new Error('Браузер не поддерживает доступ к микрофону (требуется HTTPS или localhost).');
        }
        setError(null);
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) {
          throw new Error('Web Audio API не поддерживается.');
        }

        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        // 8192 для точного разделения аккордов по частотам
        analyser.fftSize = 8192;
        analyser.smoothingTimeConstant = 0.55;
        source.connect(analyser);

        const timeBuffer = new Float32Array(2048);
        const freqBuffer = new Float32Array(analyser.frequencyBinCount);

        const loop = () => {
          if (cancelled || !audioCtx) return;

          analyser.getFloatTimeDomainData(timeBuffer);

          let sumSq = 0;
          for (let i = 0; i < timeBuffer.length; i++) {
            sumSq += timeBuffer[i] * timeBuffer[i];
          }
          const rms = Math.sqrt(sumSq / timeBuffer.length);
          setLevel(Math.min(1, rms * 10));

          let nextNotes: number[] = [];

          if (modeRef.current === 'single') {
            const result = detectPitchYin(
              timeBuffer,
              audioCtx.sampleRate,
              noiseThresholdRef.current
            );
            if (
              result &&
              result.midi >= MIN_MIDI &&
              result.midi <= MAX_MIDI &&
              result.confidence > 0.78
            ) {
              nextNotes = [result.midi];
            }
          } else {
            analyser.getFloatFrequencyData(freqBuffer);
            nextNotes = detectChordPolyphonic(
              freqBuffer,
              audioCtx.sampleRate,
              analyser.fftSize,
              noiseThresholdRef.current,
              rms
            );
          }

          if (nextNotes.length > 0) {
            silenceFrames = 0;
            const key = nextNotes.join(',');
            if (key === candidateKey) {
              candidateFrames++;
            } else {
              candidateKey = key;
              candidateFrames = 1;
            }

            if (candidateFrames >= 2) {
              const currentKey = Array.from(activeSet)
                .sort((a, b) => a - b)
                .join(',');
              if (currentKey !== key) {
                applyActiveNotes(nextNotes);
              }
            }
          } else {
            silenceFrames++;
            candidateFrames = 0;
            if (silenceFrames >= 4 && activeSet.size > 0) {
              applyActiveNotes([]);
            }
          }

          animId = requestAnimationFrame(loop);
        };

        animId = requestAnimationFrame(loop);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? `Нет доступа к микрофону: ${err.message}`
            : 'Не удалось включить микрофон.'
        );
        setEnabled(false);
      }
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(animId);
      applyActiveNotes([]);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (audioCtx) {
        void audioCtx.close();
      }
    };
  }, [enabled, supported]);

  return {
    supported,
    enabled,
    setEnabled,
    mode,
    setMode,
    stopMic,
    error,
    level,
    detectedNotes,
    noiseThreshold,
    setNoiseThreshold,
  };
}
