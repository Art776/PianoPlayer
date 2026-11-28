import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MIDI, MIN_MIDI } from '../midi/pianoLayout';
import { detectPitchYin } from './pitchDetector';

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
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [detectedMidi, setDetectedMidi] = useState<number | null>(null);
  const [noiseThreshold, setNoiseThreshold] = useState(0.015);

  const onNoteOnRef = useRef(onNoteOn);
  const onNoteOffRef = useRef(onNoteOff);
  const noiseThresholdRef = useRef(noiseThreshold);

  useEffect(() => {
    onNoteOnRef.current = onNoteOn;
    onNoteOffRef.current = onNoteOff;
  }, [onNoteOn, onNoteOff]);

  useEffect(() => {
    noiseThresholdRef.current = noiseThreshold;
  }, [noiseThreshold]);

  const stopMic = useCallback(() => {
    setEnabled(false);
    setLevel(0);
    setDetectedMidi(null);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let animId = 0;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    let activeMidi: number | null = null;
    let candidateMidi: number | null = null;
    let candidateFrames = 0;
    let silenceFrames = 0;

    const releaseActive = () => {
      if (activeMidi !== null) {
        onNoteOffRef.current?.(activeMidi);
        activeMidi = null;
        setDetectedMidi(null);
      }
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
        analyser.fftSize = 2048;
        source.connect(analyser);

        const buffer = new Float32Array(analyser.fftSize);

        const loop = () => {
          if (cancelled || !audioCtx) return;

          analyser.getFloatTimeDomainData(buffer);

          // Быстрый расчёт RMS для индикатора громкости
          let sumSq = 0;
          for (let i = 0; i < buffer.length; i++) {
            sumSq += buffer[i] * buffer[i];
          }
          const rms = Math.sqrt(sumSq / buffer.length);
          setLevel(Math.min(1, rms * 10));

          const result = detectPitchYin(buffer, audioCtx.sampleRate, noiseThresholdRef.current);

          if (result && result.midi >= MIN_MIDI && result.midi <= MAX_MIDI && result.confidence > 0.78) {
            silenceFrames = 0;
            if (result.midi === candidateMidi) {
              candidateFrames++;
            } else {
              candidateMidi = result.midi;
              candidateFrames = 1;
            }

            // Требуем 2 устойчивых кадра подряд (~32 мс), чтобы исключить случайные щелчки
            if (candidateFrames >= 2 && activeMidi !== candidateMidi) {
              releaseActive();
              activeMidi = candidateMidi;
              setDetectedMidi(activeMidi);
              onNoteOnRef.current?.(activeMidi);
            }
          } else {
            silenceFrames++;
            candidateFrames = 0;
            if (silenceFrames >= 4) {
              releaseActive();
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
      releaseActive();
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
    stopMic,
    error,
    level,
    detectedMidi,
    noiseThreshold,
    setNoiseThreshold,
  };
}
