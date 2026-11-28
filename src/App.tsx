import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Focus,
  FolderOpen,
  Gauge,
  Hand,
  Hourglass,
  Library,
  Mic,
  MicOff,
  Music,
  Pause,
  Piano,
  Play,
  Repeat,
  Settings,
  SlidersHorizontal,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { synth, type SoundPresetId } from './audio/synth';
import { useMicInput } from './audio/useMicInput';
import { LibraryModal } from './components/LibraryModal';
import { PianoKeyboard } from './components/PianoKeyboard';
import { PianoRollCanvas } from './components/PianoRollCanvas';
import { SettingsModal } from './components/SettingsModal';
import { SummaryModal, type PlayStats } from './components/SummaryModal';
import {
  buildDefaultTrackAssignments,
  findPendingWaitChord,
  isUserNote,
  type PracticeMode,
  type TrackAssignments,
  type TrackRole,
} from './engine/playback';
import { BUILTIN_LIBRARY, type LibrarySongMeta } from './midi/library';
import { parseMidiFile, type ParsedMidiSong } from './midi/parser';
import { KEYBOARD_PRESETS, type KeyboardSize, type NoteLabelMode } from './midi/pianoLayout';
import { useMidi } from './midi/useMidi';
import { loadSettings, saveSettings } from './utils/storage';
import { THEMES, type ThemeId } from './utils/themes';

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5];

const ROLE_LABELS: Record<TrackRole, string> = {
  right: 'Правая',
  left: 'Левая',
  off: 'Выкл',
};

const ROLE_COLORS: Record<TrackRole, string> = {
  right: '#38bdf8',
  left: '#a78bfa',
  off: '#64748b',
};

function nextRole(role: TrackRole): TrackRole {
  if (role === 'right') return 'left';
  if (role === 'left') return 'off';
  return 'right';
}

const INITIAL_STATS: PlayStats = {
  hits: 0,
  mistakes: 0,
  combo: 0,
  maxCombo: 0,
};

export function App() {
  const [initialSettings] = useState(() => loadSettings());

  const [lastSongId, setLastSongId] = useState<string>(initialSettings.lastSongId);
  const [song, setSong] = useState<ParsedMidiSong>(() => {
    const found = BUILTIN_LIBRARY.find((item) => item.id === initialSettings.lastSongId);
    return (found ?? BUILTIN_LIBRARY[0]).build();
  });
  const [trackAssignments, setTrackAssignments] = useState<TrackAssignments>(() =>
    buildDefaultTrackAssignments(song)
  );
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('both');
  const [waitMode, setWaitMode] = useState(initialSettings.waitMode);
  const [playbackSpeed, setPlaybackSpeed] = useState(initialSettings.playbackSpeed);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [waitingMidiSet, setWaitingMidiSet] = useState<Set<number>>(() => new Set());
  const [currentTime, setCurrentTime] = useState(0);

  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [countdownEnabled, setCountdownEnabled] = useState(false);
  const [countdownValue, setCountdownValue] = useState<number | null>(null);

  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);

  const [labelMode, setLabelMode] = useState<NoteLabelMode>(initialSettings.labelMode);
  const [keyboardSize, setKeyboardSize] = useState<KeyboardSize>(initialSettings.keyboardSize);
  const keyboardPreset = KEYBOARD_PRESETS[keyboardSize];
  const [themeId, setThemeId] = useState<ThemeId>(initialSettings.themeId);
  const [zoom, setZoom] = useState<number>(initialSettings.zoom);
  const [autoCamera, setAutoCamera] = useState<boolean>(initialSettings.autoCamera);
  const [isMuted, setIsMuted] = useState(initialSettings.isMuted);
  const [volume, setVolume] = useState(initialSettings.volume);
  const [soundPreset, setSoundPreset] = useState<SoundPresetId>(initialSettings.soundPreset);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const [stats, setStats] = useState<PlayStats>(INITIAL_STATS);
  const [showSummary, setShowSummary] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPracticeBar, setShowPracticeBar] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth > 960 && window.innerHeight > 560
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const manualScrollUntilRef = useRef<number>(0);
  const activePlaybackNotesRef = useRef<Set<string>>(new Set());
  const clearedNoteIdsRef = useRef<Set<string>>(new Set());
  const scoredNoteIdsRef = useRef<Set<string>>(new Set());
  const lastFrameRef = useRef<number | null>(null);
  const currentTimeRef = useRef(currentTime);
  const lastBeatIndexRef = useRef<number>(-1);
  const countdownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    if (el.scrollWidth > el.clientWidth) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    }
  }, [zoom]);

  // Плавная следящая камера с мёртвой зоной (deadzone), чтобы не укачивало
  useEffect(() => {
    if (!autoCamera || !isPlaying) return;

    let animId = 0;

    const updateCamera = () => {
      const el = stageScrollRef.current;
      if (el && el.scrollWidth > el.clientWidth + 4 && performance.now() > manualScrollUntilRef.current) {
        const nowTime = currentTimeRef.current;
        const notes = song.notes;
        const mode = practiceMode;
        const assignments = trackAssignments;

        let sumNorm = 0;
        let count = 0;

        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          if (n.time > nowTime + 0.9) break;
          if (n.time + n.duration < nowTime - 0.1) continue;
          if (!isUserNote(n, mode, assignments)) continue;

          const layout = keyboardPreset.keyByMidi.get(n.midi);
          if (!layout) continue;
          sumNorm += layout.xNorm + layout.widthNorm / 2;
          count++;
        }

        if (count > 0) {
          const avgNorm = sumNorm / count;
          const targetCenterPx = avgNorm * el.scrollWidth;
          const viewCenterPx = el.scrollLeft + el.clientWidth / 2;
          const deadzonePx = el.clientWidth * 0.18;
          const diff = targetCenterPx - viewCenterPx;

          if (Math.abs(diff) > deadzonePx) {
            const desiredCenterPx = targetCenterPx - Math.sign(diff) * deadzonePx;
            const maxScroll = el.scrollWidth - el.clientWidth;
            const targetScrollLeft = Math.max(0, Math.min(maxScroll, desiredCenterPx - el.clientWidth / 2));
            el.scrollLeft += (targetScrollLeft - el.scrollLeft) * 0.045;
          }
        }
      }

      animId = requestAnimationFrame(updateCamera);
    };

    animId = requestAnimationFrame(updateCamera);
    return () => cancelAnimationFrame(animId);
  }, [autoCamera, isPlaying, song.notes, practiceMode, trackAssignments, keyboardPreset]);

  const isPlayingRef = useRef(isPlaying);
  const isWaitingRef = useRef(isWaiting);
  const waitingMidiSetRef = useRef(waitingMidiSet);
  const songRef = useRef(song);
  const practiceModeRef = useRef(practiceMode);
  const trackAssignmentsRef = useRef(trackAssignments);
  const statsRef = useRef(stats);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    isWaitingRef.current = isWaiting;
    waitingMidiSetRef.current = waitingMidiSet;
    songRef.current = song;
    practiceModeRef.current = practiceMode;
    trackAssignmentsRef.current = trackAssignments;
    statsRef.current = stats;
  }, [isPlaying, isWaiting, waitingMidiSet, song, practiceMode, trackAssignments, stats]);

  const recordHit = useCallback(() => {
    setStats((prev) => {
      const nextCombo = prev.combo + 1;
      return {
        hits: prev.hits + 1,
        mistakes: prev.mistakes,
        combo: nextCombo,
        maxCombo: Math.max(prev.maxCombo, nextCombo),
      };
    });
  }, []);

  const recordMistake = useCallback(() => {
    setStats((prev) => ({
      hits: prev.hits,
      mistakes: prev.mistakes + 1,
      combo: 0,
      maxCombo: prev.maxCombo,
    }));
  }, []);

  const scoreUserNotePress = useCallback(
    (midiNote: number) => {
      if (!isPlayingRef.current) return;

      // Подсчёт попаданий/ошибок в Wait Mode
      if (isWaitingRef.current && waitingMidiSetRef.current.size > 0) {
        if (waitingMidiSetRef.current.has(midiNote)) {
          recordHit();
        } else {
          recordMistake();
        }
        return;
      }

      // Подсчёт в свободном темпе (окно ±0.28 сек)
      const now = currentTimeRef.current;
      const notes = songRef.current.notes;
      let matchedId: string | null = null;

      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n.time > now + 0.28) break;
        if (n.time + n.duration < now - 0.28) continue;
        if (n.midi !== midiNote) continue;
        if (scoredNoteIdsRef.current.has(n.id)) continue;
        if (!isUserNote(n, practiceModeRef.current, trackAssignmentsRef.current)) continue;

        matchedId = n.id;
        break;
      }

      if (matchedId) {
        scoredNoteIdsRef.current.add(matchedId);
        recordHit();
      } else {
        recordMistake();
      }
    },
    [recordHit, recordMistake]
  );

  const handleUserNoteOn = useCallback(
    (midiNote: number, velocity: number) => {
      synth.noteOn(midiNote, velocity);
      scoreUserNotePress(midiNote);
    },
    [scoreUserNotePress]
  );

  const handleUserNoteOff = useCallback((midiNote: number) => {
    synth.noteOff(midiNote);
  }, []);

  const midi = useMidi({
    onNoteOn: handleUserNoteOn,
    onNoteOff: handleUserNoteOff,
  });

  const mic = useMicInput({
    onNoteOn: scoreUserNotePress,
  });

  const combinedPressedNotes = useMemo(() => {
    if (mic.detectedNotes.length === 0) return midi.pressedNotes;
    const merged = new Set(midi.pressedNotes);
    for (const m of mic.detectedNotes) {
      merged.add(m);
    }
    return merged;
  }, [midi.pressedNotes, mic.detectedNotes]);

  // Восстановление выбранного MIDI-устройства из localStorage при первом рендере
  const didRestoreDeviceRef = useRef(false);
  useEffect(() => {
    if (!didRestoreDeviceRef.current) {
      didRestoreDeviceRef.current = true;
      if (initialSettings.selectedDeviceId !== 'all') {
        midi.setSelectedDeviceId(initialSettings.selectedDeviceId);
      }
    }
  }, [initialSettings.selectedDeviceId, midi]);

  // Сохранение настроек в localStorage
  useEffect(() => {
    saveSettings({
      labelMode,
      selectedDeviceId: midi.selectedDeviceId,
      volume,
      isMuted,
      waitMode,
      playbackSpeed,
      themeId,
      zoom,
      autoCamera,
      lastSongId,
      keyboardSize,
      soundPreset,
    });
  }, [labelMode, midi.selectedDeviceId, volume, isMuted, waitMode, playbackSpeed, themeId, zoom, autoCamera, lastSongId, keyboardSize, soundPreset]);

  const theme = THEMES[themeId];

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--bg', theme.bg);
    root.style.setProperty('--surface', theme.surface);
    root.style.setProperty('--surface-alt', theme.surfaceAlt);
    root.style.setProperty('--border', theme.border);
    root.style.setProperty('--text', theme.text);
    root.style.setProperty('--text-muted', theme.textMuted);
    root.style.setProperty('--accent', theme.accent);
    root.style.colorScheme = theme.id === 'light' ? 'light' : 'dark';
  }, [theme]);

  const pressedNotesRef = useRef<Set<number>>(combinedPressedNotes);
  useEffect(() => {
    pressedNotesRef.current = combinedPressedNotes;
  }, [combinedPressedNotes]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    synth.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    synth.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    synth.setPreset(soundPreset);
  }, [soundPreset]);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownValue(null);
  }, []);

  const resetClearedNotesAfter = useCallback(
    (time: number) => {
      const nextCleared = new Set<string>();
      for (const note of song.notes) {
        if (note.time < time - 0.02 && clearedNoteIdsRef.current.has(note.id)) {
          nextCleared.add(note.id);
        }
      }
      clearedNoteIdsRef.current = nextCleared;
    },
    [song.notes]
  );

  const stopPlayback = useCallback(() => {
    clearCountdown();
    setIsPlaying(false);
    setIsWaiting(false);
    setWaitingMidiSet(new Set());
    const startPos = loopStart !== null && loopEnd !== null && loopEnd > loopStart ? loopStart : 0;
    setCurrentTime(startPos);
    currentTimeRef.current = startPos;
    lastFrameRef.current = null;
    lastBeatIndexRef.current = -1;
    activePlaybackNotesRef.current.clear();
    clearedNoteIdsRef.current.clear();
    scoredNoteIdsRef.current.clear();
    setStats(INITIAL_STATS);
    synth.stopAll();
  }, [clearCountdown, loopStart, loopEnd]);

  const pausePlayback = useCallback(() => {
    clearCountdown();
    setIsPlaying(false);
    setIsWaiting(false);
    setWaitingMidiSet(new Set());
    lastFrameRef.current = null;
    activePlaybackNotesRef.current.clear();
    synth.stopAll();
  }, [clearCountdown]);

  const startPlayback = useCallback(() => {
    if (isPlaying || countdownValue !== null) return;
    setShowSummary(false);

    if (currentTimeRef.current === 0) {
      setStats(INITIAL_STATS);
      scoredNoteIdsRef.current.clear();
    }

    if (!countdownEnabled) {
      lastBeatIndexRef.current = -1;
      setIsPlaying(true);
      return;
    }

    const beatMs = Math.max(200, (60 / (song.bpm * playbackSpeed)) * 1000);
    let remaining = 4;
    setCountdownValue(remaining);
    synth.playClick(true);

    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdown();
        lastBeatIndexRef.current = -1;
        setIsPlaying(true);
      } else {
        setCountdownValue(remaining);
        synth.playClick(false);
      }
    }, beatMs);
  }, [isPlaying, countdownValue, countdownEnabled, song.bpm, playbackSpeed, clearCountdown]);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
      }
    };
  }, []);

  const applyNewSong = useCallback(
    (nextSong: ParsedMidiSong) => {
      clearCountdown();
      setIsPlaying(false);
      setIsWaiting(false);
      setWaitingMidiSet(new Set());
      setCurrentTime(0);
      currentTimeRef.current = 0;
      setLoopStart(null);
      setLoopEnd(null);
      activePlaybackNotesRef.current.clear();
      clearedNoteIdsRef.current.clear();
      scoredNoteIdsRef.current.clear();
      setStats(INITIAL_STATS);
      setShowSummary(false);
      synth.stopAll();
      setSong(nextSong);
      setTrackAssignments(buildDefaultTrackAssignments(nextSong));
    },
    [clearCountdown]
  );

  const handleLoadFile = useCallback(
    async (file: File) => {
      if (!/\.(mid|midi)$/i.test(file.name)) {
        setFileError('Выберите файл в формате .mid или .midi.');
        return;
      }

      try {
        setFileError(null);
        const parsed = await parseMidiFile(file);
        applyNewSong(parsed);
        setShowLibrary(false);
      } catch (err) {
        setFileError(
          err instanceof Error ? `Ошибка чтения MIDI: ${err.message}` : 'Не удалось прочитать MIDI-файл.'
        );
      }
    },
    [applyNewSong]
  );

  const handleSelectBuiltin = useCallback(
    (item: LibrarySongMeta) => {
      setFileError(null);
      setLastSongId(item.id);
      applyNewSong(item.build());
      setShowLibrary(false);
    },
    [applyNewSong]
  );

  // Основной цикл воспроизведения (60 FPS) + Wait Mode + A–B Loop + Метроном
  useEffect(() => {
    if (!isPlaying) return;

    let animId = 0;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const prev = lastFrameRef.current ?? now;
      const rawDt = Math.min(0.1, (now - prev) / 1000);
      lastFrameRef.current = now;

      let nextTime = currentTimeRef.current + rawDt * playbackSpeed;

      // Проверка A–B Loop
      if (loopStart !== null && loopEnd !== null && loopEnd > loopStart && nextTime >= loopEnd) {
        activePlaybackNotesRef.current.clear();
        synth.stopAll();
        nextTime = loopStart;
        resetClearedNotesAfter(loopStart);
        lastBeatIndexRef.current = -1;
      }

      // Проверка режима «Ожидание ноты» (Wait Mode)
      let waitingNow = false;
      if (waitMode) {
        const pending = findPendingWaitChord(
          song.notes,
          nextTime,
          clearedNoteIdsRef.current,
          practiceMode,
          trackAssignments
        );

        if (pending) {
          const allPressed = pending.chordNotes.every((n) => pressedNotesRef.current.has(n.midi));
          if (allPressed) {
            for (const n of pending.chordNotes) {
              clearedNoteIdsRef.current.add(n.id);
            }
            setIsWaiting(false);
            setWaitingMidiSet(new Set());
          } else {
            waitingNow = true;
            nextTime = pending.chordTime;
            setIsWaiting(true);
            setWaitingMidiSet(new Set(pending.chordNotes.map((n) => n.midi)));
          }
        } else {
          setIsWaiting(false);
          setWaitingMidiSet(new Set());
        }
      } else {
        setIsWaiting(false);
        setWaitingMidiSet(new Set());
      }

      // Метроном (тикает только когда прокрутка идёт)
      if (metronomeEnabled && !waitingNow) {
        const beatDuration = 60 / song.bpm;
        const beatIndex = Math.floor(nextTime / beatDuration);
        if (beatIndex > lastBeatIndexRef.current && nextTime >= 0) {
          lastBeatIndexRef.current = beatIndex;
          synth.playClick(beatIndex % 4 === 0);
        }
      }

      // Озвучивание нот компьютером
      const activeSet = activePlaybackNotesRef.current;
      for (let i = 0; i < song.notes.length; i++) {
        const note = song.notes[i];
        if (note.time > nextTime) break;

        const role = trackAssignments[note.trackIndex] ?? 'right';
        if (role === 'off') continue;

        const userPlaysThis = isUserNote(note, practiceMode, trackAssignments);
        const shouldSynthPlay = !waitMode || !userPlaysThis;
        const noteEnd = note.time + note.duration;

        if (shouldSynthPlay && note.time <= nextTime && noteEnd > nextTime) {
          if (!activeSet.has(note.id)) {
            activeSet.add(note.id);
            synth.noteOn(note.midi, note.velocity);
          }
        } else if (activeSet.has(note.id)) {
          activeSet.delete(note.id);
          synth.noteOff(note.midi);
        }
      }

      if (nextTime >= song.duration + 0.5) {
        setIsPlaying(false);
        setIsWaiting(false);
        setWaitingMidiSet(new Set());
        setCurrentTime(0);
        currentTimeRef.current = 0;
        activeSet.clear();
        clearedNoteIdsRef.current.clear();
        synth.stopAll();
        if (statsRef.current.hits + statsRef.current.mistakes > 0) {
          setShowSummary(true);
        }
        return;
      }

      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [
    isPlaying,
    song,
    playbackSpeed,
    waitMode,
    practiceMode,
    trackAssignments,
    metronomeEnabled,
    loopStart,
    loopEnd,
    resetClearedNotesAfter,
  ]);

  // Целевые клавиши на клавиатуре
  const targetNotes = useMemo(() => {
    if (isWaiting && waitingMidiSet.size > 0) {
      return waitingMidiSet;
    }

    const set = new Set<number>();
    if (currentTime === 0 && !isPlaying) return set;

    for (let i = 0; i < song.notes.length; i++) {
      const n = song.notes[i];
      if (n.time > currentTime + 0.04) break;
      if (!isUserNote(n, practiceMode, trackAssignments)) continue;
      if (n.time <= currentTime + 0.04 && n.time + n.duration >= currentTime) {
        set.add(n.midi);
      }
    }
    return set;
  }, [isWaiting, waitingMidiSet, song.notes, currentTime, isPlaying, practiceMode, trackAssignments]);

  const handleSeek = (newTime: number) => {
    activePlaybackNotesRef.current.clear();
    synth.stopAll();
    resetClearedNotesAfter(newTime);
    lastBeatIndexRef.current = Math.floor(newTime / (60 / song.bpm));
    currentTimeRef.current = newTime;
    setCurrentTime(newTime);
    setIsWaiting(false);
    setWaitingMidiSet(new Set());
  };

  const handleSetLoopA = () => {
    const t = Number(currentTime.toFixed(2));
    setLoopStart(t);
    if (loopEnd !== null && loopEnd <= t) {
      setLoopEnd(null);
    }
  };

  const handleSetLoopB = () => {
    const t = Number(currentTime.toFixed(2));
    if (loopStart === null) {
      setLoopStart(0);
      setLoopEnd(Math.max(0.5, t));
    } else if (t > loopStart) {
      setLoopEnd(t);
    }
  };

  const clearLoop = () => {
    setLoopStart(null);
    setLoopEnd(null);
  };

  const durationSafe = Math.max(1, song.duration);
  const loopAPercent = loopStart !== null ? (loopStart / durationSafe) * 100 : null;
  const loopBPercent = loopEnd !== null ? (loopEnd / durationSafe) * 100 : null;

  const totalAttempts = stats.hits + stats.mistakes;
  const accuracy = totalAttempts === 0 ? 100 : Math.round((stats.hits / totalAttempts) * 100);

  return (
    <div
      className="piano-app"
      style={{ backgroundColor: theme.bg, color: theme.text }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDraggingFile(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleLoadFile(file);
      }}
    >
      {/* Верхняя панель управления (время и транспорт по центру) */}
      <header
        className="piano-toolbar"
        style={{
          backgroundColor: theme.surface,
          borderBottomColor: theme.border,
        }}
      >
        <div className="piano-brand-group" style={styles.brandGroup}>
          <Piano size={22} color={theme.rightHandColor} style={{ flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={styles.songTitle}>{song.name}</div>
            <div style={{ ...styles.songMeta, color: theme.textMuted }}>
              {Math.round(song.bpm * playbackSpeed)} BPM ({playbackSpeed}x) · {song.notes.length} нот
            </div>
          </div>
        </div>

        {/* Транспорт и таймлайн по центру */}
        <div className="piano-transport-group" style={styles.transportGroup}>
          <button
            type="button"
            onClick={() => (isPlaying || countdownValue !== null ? pausePlayback() : startPlayback())}
            style={{ ...styles.primaryBtn, backgroundColor: theme.accent }}
            title={isPlaying ? 'Пауза' : 'Воспроизвести'}
          >
            {isPlaying || countdownValue !== null ? <Pause size={16} /> : <Play size={16} />}
            <span className="piano-btn-label">
              {isPlaying || countdownValue !== null ? 'Пауза' : 'Старт'}
            </span>
          </button>

          <button
            type="button"
            onClick={stopPlayback}
            style={styles.iconBtn}
            title="Стоп и в начало"
          >
            <Square size={15} />
          </button>

          <div style={styles.timelineWrap}>
            <span style={styles.timeText}>{formatSeconds(currentTime)}</span>
            <div style={styles.sliderTrackWrap}>
              {loopAPercent !== null && loopBPercent !== null && (
                <div
                  style={{
                    ...styles.loopHighlight,
                    left: `${loopAPercent}%`,
                    width: `${Math.max(0, loopBPercent - loopAPercent)}%`,
                  }}
                />
              )}
              {loopAPercent !== null && (
                <div style={{ ...styles.loopMarkerA, left: `${loopAPercent}%` }} title="Точка A" />
              )}
              {loopBPercent !== null && (
                <div style={{ ...styles.loopMarkerB, left: `${loopBPercent}%` }} title="Точка B" />
              )}
              <input
                type="range"
                min={0}
                max={durationSafe}
                step={0.05}
                value={currentTime}
                onChange={(e) => handleSeek(parseFloat(e.target.value))}
                style={styles.rangeInput}
                aria-label="Позиция воспроизведения"
              />
            </div>
            <span style={styles.timeText}>{formatSeconds(song.duration)}</span>
          </div>
        </div>

        {/* Библиотека, файл, Mute и Настройки справа */}
        <div className="piano-controls-group" style={styles.controlsGroup}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mid,.midi"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleLoadFile(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => setShowLibrary(true)}
            style={styles.secondaryBtn}
            title="Открыть библиотеку мелодий и упражнений"
          >
            <Library size={15} />
            <span className="piano-btn-label">Библиотека</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={styles.secondaryBtn}
            title="Загрузить MIDI-файл (.mid / .midi)"
          >
            <FolderOpen size={15} />
            <span className="piano-btn-label">Файл</span>
          </button>

          <button
            type="button"
            onClick={() => mic.setEnabled((v) => !v)}
            style={{
              ...styles.iconBtn,
              borderColor: mic.enabled ? '#6bc48d' : 'var(--border)',
              color: mic.enabled ? '#6bc48d' : theme.textMuted,
            }}
            title={mic.enabled ? 'Выключить распознавание с микрофона' : 'Включить распознавание нот с микрофона'}
          >
            {mic.enabled ? <Mic size={16} /> : <MicOff size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            style={{
              ...styles.iconBtn,
              color: isMuted ? '#d97777' : theme.text,
            }}
            title={isMuted ? 'Включить звук браузера' : 'Отключить звук браузера (Mute)'}
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setShowPracticeBar((v) => !v)}
            className="piano-mobile-only"
            style={{
              ...styles.iconBtn,
              borderColor: showPracticeBar ? theme.accent : 'var(--border)',
              color: showPracticeBar ? theme.rightHandColor : theme.text,
            }}
            title="Режимы обучения и дорожки"
          >
            <SlidersHorizontal size={15} />
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            style={styles.secondaryBtn}
            title="Открыть настройки"
          >
            <Settings size={15} />
            <span className="piano-btn-label">Настройки</span>
          </button>
        </div>
      </header>

      {/* Вторая панель: режимы обучения, темп, метроном, A–B Loop и статистика */}
      {showPracticeBar && (
        <>
          <div
            className="piano-practice-bar"
            style={{
              backgroundColor: theme.surfaceSub,
              borderBottomColor: theme.border,
            }}
          >
        <div style={styles.practiceGroup}>
          <button
            type="button"
            onClick={() => setWaitMode((v) => !v)}
            style={waitMode ? styles.toggleActiveAmber : styles.toggleBtn}
            title="Останавливать ноты у клавиш и ждать нажатия"
          >
            <Hourglass size={14} />
            <span>Ожидание ноты</span>
          </button>

          <div style={styles.segmented}>
            <Hand size={13} color="#94a3b8" style={{ marginLeft: 4 }} />
            {(
              [
                ['both', 'Обе руки'],
                ['right', 'Правая'],
                ['left', 'Левая'],
              ] as Array<[PracticeMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPracticeMode(mode)}
                style={practiceMode === mode ? styles.segBtnActive : styles.segBtn}
              >
                {label}
              </button>
            ))}
          </div>

          <div style={styles.speedWrap} title="Скорость воспроизведения">
            <Gauge size={14} color="#94a3b8" />
            <select
              value={playbackSpeed}
              onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
              style={styles.select}
              aria-label="Скорость воспроизведения"
            >
              {SPEED_OPTIONS.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}x
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setMetronomeEnabled((v) => !v)}
            style={metronomeEnabled ? styles.toggleActiveBlue : styles.toggleBtn}
            title="Встроенный метроном"
          >
            <Timer size={14} />
            <span>Метроном</span>
          </button>

          <button
            type="button"
            onClick={() => setCountdownEnabled((v) => !v)}
            style={countdownEnabled ? styles.toggleActiveBlue : styles.toggleBtn}
            title="Обратный отсчёт 4 удара перед стартом"
          >
            <span>Отсчёт 4</span>
          </button>

          <div style={styles.loopWrap}>
            <Repeat size={13} color={loopStart !== null && loopEnd !== null ? '#22c55e' : '#94a3b8'} />
            <button
              type="button"
              onClick={handleSetLoopA}
              style={loopStart !== null ? styles.loopBtnSetA : styles.loopBtn}
              title="Поставить точку A на текущем времени"
            >
              A {loopStart !== null ? formatSeconds(loopStart) : ''}
            </button>
            <button
              type="button"
              onClick={handleSetLoopB}
              style={loopEnd !== null ? styles.loopBtnSetB : styles.loopBtn}
              title="Поставить точку B на текущем времени"
            >
              B {loopEnd !== null ? formatSeconds(loopEnd) : ''}
            </button>
            {(loopStart !== null || loopEnd !== null) && (
              <button
                type="button"
                onClick={clearLoop}
                style={styles.iconBtnSmall}
                title="Сбросить цикл A–B"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Масштаб и следящая камера */}
          <div style={styles.loopWrap}>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              style={styles.iconBtnSmall}
              title="Отдалить клавиши"
            >
              <ZoomOut size={13} />
            </button>
            <span style={{ fontSize: 11, fontWeight: 600, minWidth: 26, textAlign: 'center' }}>
              {zoom}x
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
              style={styles.iconBtnSmall}
              title="Приблизить клавиши"
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              onClick={() => setAutoCamera((v) => !v)}
              style={autoCamera ? styles.toggleActiveBlue : styles.toggleBtn}
              title="Плавное слежение камеры за нотами"
            >
              <Focus size={13} />
              <span>Камера</span>
            </button>
          </div>
        </div>

        {/* Статистика в реальном времени */}
        <div style={styles.statsGroup} title="Точность, попадания, ошибки и текущая серия">
          <span style={styles.statBadge}>
            Точность: <strong>{accuracy}%</strong>
          </span>
          <span style={{ ...styles.statBadge, color: '#4ade80' }}>
            ✓ {stats.hits}
          </span>
          <span style={{ ...styles.statBadge, color: '#f87171' }}>
            ✕ {stats.mistakes}
          </span>
          <span style={{ ...styles.statBadge, color: '#38bdf8' }}>
            Серия: <strong>{stats.combo}</strong>
          </span>
        </div>
      </div>

      {/* Полоса дорожек и подсказка ПК-клавиатуры */}
      <div
        className="piano-sub-bar"
        style={{
          backgroundColor: theme.surfaceSub,
          borderBottomColor: theme.border,
          color: theme.textMuted,
        }}
      >
        <div style={styles.trackLegend}>
          <Music size={13} color="#94a3b8" />
          <span style={{ color: '#64748b' }}>Дорожки:</span>
          {song.tracks.map((track) => {
            const role = trackAssignments[track.index] ?? 'right';
            return (
              <button
                key={track.index}
                type="button"
                onClick={() =>
                  setTrackAssignments((prev) => ({
                    ...prev,
                    [track.index]: nextRole(prev[track.index] ?? 'right'),
                  }))
                }
                style={{
                  ...styles.trackChipBtn,
                  opacity: role === 'off' ? 0.5 : 1,
                }}
                title="Нажмите, чтобы переключить: Правая → Левая → Выкл"
              >
                <span
                  style={{
                    ...styles.trackDot,
                    backgroundColor: ROLE_COLORS[role],
                  }}
                />
                <span>{track.name}</span>
                <span style={{ color: ROLE_COLORS[role], fontWeight: 600 }}>
                  · {ROLE_LABELS[role]}
                </span>
              </button>
            );
          })}
        </div>

        <div style={styles.pcHint} className="piano-subbar-hint">
          ПК: <code>Z–M</code>, <code>Q–I</code> · Октава:{' '}
          <button
            type="button"
            onClick={() => midi.setPcBaseOctave((o) => Math.max(2, o - 1))}
            style={styles.miniBtn}
          >
            −
          </button>
          <strong>C{midi.pcBaseOctave}</strong>
          <button
            type="button"
            onClick={() => midi.setPcBaseOctave((o) => Math.min(6, o + 1))}
            style={styles.miniBtn}
          >
            +
          </button>
        </div>
      </div>
        </>
      )}

      {fileError && <div style={styles.errorBanner}>{fileError}</div>}

      {/* Общий скролл-контейнер для холста и клавиатуры (на мобильных сохраняет выравнивание 1:1) */}
      <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex' }}>
        {!showPracticeBar && (
          <div style={styles.floatingStats}>
            <span>{accuracy}%</span>
            <span style={{ color: '#6bc48d' }}>✓ {stats.hits}</span>
            <span style={{ color: '#d97777' }}>✕ {stats.mistakes}</span>
          </div>
        )}
        <div
          ref={stageScrollRef}
          className="piano-stage-scroll"
          style={{ '--stage-zoom': zoom } as CSSProperties}
          onWheel={() => {
            manualScrollUntilRef.current = performance.now() + 2000;
          }}
          onTouchStart={() => {
            manualScrollUntilRef.current = performance.now() + 2000;
          }}
        >
        <div className="piano-stage-inner">
          <PianoRollCanvas
            notes={song.notes}
            tracks={song.tracks}
            trackAssignments={trackAssignments}
            practiceMode={practiceMode}
            keyboardPreset={keyboardPreset}
            currentTime={currentTime}
            isWaiting={isWaiting}
            countdown={countdownValue}
            loopStart={loopStart}
            loopEnd={loopEnd}
            theme={theme}
          />

          <PianoKeyboard
            keys={keyboardPreset.keys}
            pressedNotes={combinedPressedNotes}
            targetNotes={targetNotes}
            labelMode={labelMode}
            keyboardBg={theme.keyboardBg}
            onNoteOn={(n) => midi.triggerVirtualNoteOn(n)}
            onNoteOff={(n) => midi.triggerVirtualNoteOff(n)}
          />
        </div>
      </div>
      </div>

      {showLibrary && (
        <LibraryModal
          currentSongName={song.name}
          onSelectBuiltin={handleSelectBuiltin}
          onUploadClick={() => fileInputRef.current?.click()}
          onClose={() => setShowLibrary(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          theme={theme}
          themeId={themeId}
          onThemeChange={setThemeId}
          labelMode={labelMode}
          onLabelModeChange={setLabelMode}
          keyboardSize={keyboardSize}
          onKeyboardSizeChange={setKeyboardSize}
          devices={midi.devices}
          selectedDeviceId={midi.selectedDeviceId}
          onDeviceChange={midi.setSelectedDeviceId}
          onRefreshDevices={() => void midi.refreshDevices()}
          midiError={midi.error}
          isMuted={isMuted}
          onToggleMute={() => setIsMuted((prev) => !prev)}
          volume={volume}
          onVolumeChange={setVolume}
          soundPreset={soundPreset}
          onSoundPresetChange={setSoundPreset}
          pcBaseOctave={midi.pcBaseOctave}
          onPcOctaveChange={midi.setPcBaseOctave}
          zoom={zoom}
          onZoomChange={setZoom}
          autoCamera={autoCamera}
          onToggleAutoCamera={() => setAutoCamera((v) => !v)}
          micEnabled={mic.enabled}
          onToggleMic={() => mic.setEnabled((v) => !v)}
          micMode={mic.mode}
          onMicModeChange={mic.setMode}
          micLevel={mic.level}
          micDetectedNotes={mic.detectedNotes}
          micError={mic.error}
          micThreshold={mic.noiseThreshold}
          onMicThresholdChange={mic.setNoiseThreshold}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showSummary && (
        <SummaryModal
          songName={song.name}
          stats={stats}
          onReplay={() => {
            setShowSummary(false);
            stopPlayback();
            setTimeout(() => startPlayback(), 50);
          }}
          onOpenLibrary={() => {
            setShowSummary(false);
            setShowLibrary(true);
          }}
          onClose={() => setShowSummary(false)}
        />
      )}

      {isDraggingFile && (
        <div style={styles.dropOverlay}>
          <div style={styles.dropBox}>Отпустите файл `.mid` или `.midi`, чтобы загрузить мелодию</div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  app: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    width: '100vw',
    overflow: 'hidden',
    backgroundColor: '#0b0e14',
    color: '#eef1f7',
    position: 'relative',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    padding: '8px 14px',
    backgroundColor: '#131722',
    borderBottom: '1px solid #242b3d',
  },
  brandGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
    justifySelf: 'start',
  },
  songTitle: {
    fontSize: 14,
    fontWeight: 600,
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  songMeta: {
    fontSize: 11,
    color: '#94a3b8',
  },
  transportGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    justifySelf: 'center',
  },
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 12px',
    borderRadius: 7,
    border: 'none',
    backgroundColor: '#2563eb',
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 600,
  },
  secondaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 10px',
    borderRadius: 7,
    border: '1px solid var(--border)',
    backgroundColor: 'var(--surface-alt)',
    color: 'var(--text)',
    fontSize: 12,
    fontWeight: 500,
  },
  iconBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 30,
    height: 30,
    borderRadius: 7,
    border: '1px solid var(--border)',
    backgroundColor: 'var(--surface-alt)',
    color: 'var(--text)',
  },
  iconBtnSmall: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
    borderRadius: 5,
    border: '1px solid var(--border)',
    backgroundColor: 'var(--surface-alt)',
    color: 'var(--text-muted)',
  },
  timelineWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  sliderTrackWrap: {
    position: 'relative',
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    minWidth: 80,
  },
  loopHighlight: {
    position: 'absolute',
    height: 6,
    backgroundColor: 'rgba(34, 197, 94, 0.35)',
    borderRadius: 3,
    pointerEvents: 'none',
  },
  loopMarkerA: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: 2,
    backgroundColor: '#22c55e',
    pointerEvents: 'none',
  },
  loopMarkerB: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: 2,
    backgroundColor: '#f59e0b',
    pointerEvents: 'none',
  },
  rangeInput: {
    width: '100%',
    position: 'relative',
    zIndex: 1,
  },
  timeText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#94a3b8',
    minWidth: 34,
  },
  controlsGroup: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    justifySelf: 'end',
  },
  select: {
    padding: '5px 8px',
    borderRadius: 7,
    border: '1px solid #2c354b',
    backgroundColor: '#1b2130',
    color: '#e2e8f0',
    fontSize: 12,
  },
  midiSelectWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
  },
  audioGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  practiceBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    padding: '6px 14px',
    backgroundColor: '#10141f',
    borderBottom: '1px solid #1e2436',
  },
  practiceGroup: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: 8,
    flexShrink: 0,
  },
  toggleBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid var(--border)',
    backgroundColor: 'var(--surface-alt)',
    color: 'var(--text-muted)',
    fontSize: 12,
    fontWeight: 500,
  },
  toggleActiveAmber: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid rgba(245, 158, 11, 0.55)',
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    color: '#fcd34d',
    fontSize: 12,
    fontWeight: 600,
  },
  toggleActiveBlue: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid rgba(56, 189, 248, 0.55)',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    color: '#7dd3fc',
    fontSize: 12,
    fontWeight: 600,
  },
  segmented: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 2,
    padding: 2,
    borderRadius: 7,
    border: '1px solid var(--border)',
    backgroundColor: 'var(--surface-alt)',
  },
  segBtn: {
    padding: '3px 9px',
    borderRadius: 5,
    border: 'none',
    backgroundColor: 'transparent',
    color: 'var(--text-muted)',
    fontSize: 12,
  },
  segBtnActive: {
    padding: '3px 9px',
    borderRadius: 5,
    border: 'none',
    backgroundColor: '#2563eb',
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 600,
  },
  speedWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
  },
  loopWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
  },
  loopBtn: {
    padding: '4px 8px',
    borderRadius: 6,
    border: '1px solid #2c354b',
    backgroundColor: '#181d2b',
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: 600,
  },
  loopBtnSetA: {
    padding: '4px 8px',
    borderRadius: 6,
    border: '1px solid rgba(34, 197, 94, 0.55)',
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    color: '#86efac',
    fontSize: 11,
    fontWeight: 600,
  },
  loopBtnSetB: {
    padding: '4px 8px',
    borderRadius: 6,
    border: '1px solid rgba(245, 158, 11, 0.55)',
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    color: '#fcd34d',
    fontSize: 11,
    fontWeight: 600,
  },
  statsGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 12,
    color: 'var(--text)',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  statBadge: {
    padding: '2px 7px',
    borderRadius: 6,
    backgroundColor: 'var(--surface-alt)',
    border: '1px solid var(--border)',
  },
  floatingStats: {
    position: 'absolute',
    top: 8,
    right: 10,
    zIndex: 10,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '3px 9px',
    borderRadius: 999,
    backgroundColor: 'rgba(20, 24, 33, 0.72)',
    border: '1px solid var(--border)',
    fontSize: 11,
    fontWeight: 600,
    pointerEvents: 'none',
    backdropFilter: 'blur(4px)',
  },
  subBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    padding: '5px 14px',
    backgroundColor: '#0f131c',
    borderBottom: '1px solid #1e2436',
    fontSize: 12,
    color: '#94a3b8',
  },
  trackLegend: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: 8,
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  trackChipBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '2px 8px',
    borderRadius: 999,
    border: '1px solid var(--border)',
    backgroundColor: 'var(--surface-alt)',
    color: 'var(--text)',
    fontSize: 11,
  },
  trackDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
  },
  pcHint: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  miniBtn: {
    padding: '0 6px',
    borderRadius: 4,
    border: '1px solid #2c354b',
    backgroundColor: '#1b2130',
    color: '#e2e8f0',
    fontSize: 12,
    lineHeight: '18px',
  },
  errorBanner: {
    padding: '6px 14px',
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderBottom: '1px solid rgba(239, 68, 68, 0.4)',
    color: '#fca5a5',
    fontSize: 12,
  },
  dropOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(11, 14, 20, 0.82)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    pointerEvents: 'none',
  },
  dropBox: {
    padding: '24px 36px',
    borderRadius: 14,
    border: '2px dashed #38bdf8',
    backgroundColor: '#131722',
    fontSize: 16,
    fontWeight: 600,
    color: '#e0f2fe',
  },
};

export default App;
