import { useEffect, useRef } from 'react';
import type { PracticeMode, TrackAssignments } from '../engine/playback';
import type { KeyboardPreset } from '../midi/pianoLayout';
import type { ParsedNote, ParsedTrack } from '../midi/parser';
import type { AppTheme } from '../utils/themes';

interface PianoRollCanvasProps {
  notes: ParsedNote[];
  tracks: ParsedTrack[];
  trackAssignments: TrackAssignments;
  practiceMode: PracticeMode;
  keyboardPreset: KeyboardPreset;
  currentTime: number;
  isWaiting: boolean;
  countdown: number | null;
  loopStart: number | null;
  loopEnd: number | null;
  theme: AppTheme;
  lookAheadSeconds?: number;
}

function darkenHex(hex: string, factor = 0.72): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.round(parseInt(clean.slice(0, 2), 16) * factor);
  const g = Math.round(parseInt(clean.slice(2, 4), 16) * factor);
  const b = Math.round(parseInt(clean.slice(4, 6), 16) * factor);
  return `rgb(${r}, ${g}, ${b})`;
}

export function PianoRollCanvas({
  notes,
  tracks,
  trackAssignments,
  practiceMode,
  keyboardPreset,
  currentTime,
  isWaiting,
  countdown,
  loopStart,
  loopEnd,
  theme,
  lookAheadSeconds = 3.0,
}: PianoRollCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({
    notes,
    tracks,
    trackAssignments,
    practiceMode,
    keyboardPreset,
    currentTime,
    isWaiting,
    loopStart,
    loopEnd,
    theme,
    lookAheadSeconds,
  });

  useEffect(() => {
    propsRef.current = {
      notes,
      tracks,
      trackAssignments,
      practiceMode,
      keyboardPreset,
      currentTime,
      isWaiting,
      loopStart,
      loopEnd,
      theme,
      lookAheadSeconds,
    };
  }, [
    notes,
    tracks,
    trackAssignments,
    practiceMode,
    keyboardPreset,
    currentTime,
    isWaiting,
    loopStart,
    loopEnd,
    theme,
    lookAheadSeconds,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = container.clientWidth;
    let height = container.clientHeight;

    const updateSize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = container.clientWidth;
      height = container.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    const draw = () => {
      const {
        notes: curNotes,
        tracks: curTracks,
        trackAssignments: assignments,
        practiceMode: mode,
        keyboardPreset: curPreset,
        currentTime: nowTime,
        isWaiting: waiting,
        loopStart: lStart,
        loopEnd: lEnd,
        theme: curTheme,
        lookAheadSeconds: lookAhead,
      } = propsRef.current;

      ctx.fillStyle = curTheme.canvasBg;
      ctx.fillRect(0, 0, width, height);

      // Вертикальные направляющие по октавам (границы клавиш До)
      ctx.strokeStyle = curTheme.canvasOctaveLine;
      ctx.lineWidth = 1;
      for (const cKey of curPreset.octaveMarkers) {
        const x = Math.round(cKey.xNorm * width) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Горизонтальная сетка (каждую секунду)
      const firstGridSec = Math.floor(nowTime);
      const lastGridSec = Math.ceil(nowTime + lookAhead);
      ctx.strokeStyle = curTheme.canvasGrid;
      for (let sec = firstGridSec; sec <= lastGridSec; sec++) {
        const dt = sec - nowTime;
        const y = height - (dt / lookAhead) * height;
        if (y >= 0 && y <= height) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      }

      // Границы A–B Loop на холсте
      if (lStart !== null && lStart >= nowTime && lStart <= nowTime + lookAhead) {
        const yA = height - ((lStart - nowTime) / lookAhead) * height;
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.6)';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(0, yA);
        ctx.lineTo(width, yA);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (lEnd !== null && lEnd >= nowTime && lEnd <= nowTime + lookAhead) {
        const yB = height - ((lEnd - nowTime) / lookAhead) * height;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(0, yB);
        ctx.lineTo(width, yB);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Падающие ноты
      const windowEnd = nowTime + lookAhead;
      for (let i = 0; i < curNotes.length; i++) {
        const note = curNotes[i];
        if (note.time > windowEnd) break;
        const noteEnd = note.time + note.duration;
        if (noteEnd < nowTime) continue;

        const role = assignments[note.trackIndex] ?? 'right';
        if (role === 'off') continue;

        const keyLayout = curPreset.keyByMidi.get(note.midi);
        if (!keyLayout) continue;

        const x = keyLayout.xNorm * width + 1;
        const w = Math.max(4, keyLayout.widthNorm * width - 2);

        const yBottom = height - ((note.time - nowTime) / lookAhead) * height;
        const yTop = height - ((noteEnd - nowTime) / lookAhead) * height;
        const rectHeight = Math.max(6, yBottom - yTop);

        const baseColor =
          role === 'right'
            ? curTheme.rightHandColor
            : role === 'left'
              ? curTheme.leftHandColor
              : curTracks[note.trackIndex]?.color ?? curTheme.rightHandColor;

        const isUserHand = mode === 'both' || role === mode;
        const isActive = note.time <= nowTime && noteEnd >= nowTime;

        ctx.globalAlpha = isUserHand ? 1 : 0.38;
        ctx.fillStyle = keyLayout.isBlack ? darkenHex(baseColor, 0.72) : baseColor;

        if (isActive && isUserHand) {
          ctx.shadowColor = baseColor;
          ctx.shadowBlur = 6;
        } else {
          ctx.shadowBlur = 0;
        }

        const radius = Math.min(5, w / 3, rectHeight / 2);
        ctx.beginPath();
        ctx.roundRect(x, yTop, w, rectHeight, radius);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.globalAlpha = 1;

      // Линия удара у самой клавиатуры
      ctx.fillStyle = waiting ? 'rgba(245, 158, 11, 0.85)' : 'rgba(56, 189, 248, 0.45)';
      ctx.fillRect(0, height - 2, width, 2);

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 0,
        width: '100%',
        overflow: 'hidden',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
        }}
      />

      {isWaiting && (
        <div style={waitBadgeStyle}>
          Ожидание ноты — нажмите подсвеченные клавиши
        </div>
      )}

      {countdown !== null && (
        <div style={countdownOverlayStyle}>
          <div style={countdownCircleStyle}>{countdown}</div>
        </div>
      )}
    </div>
  );
}

const waitBadgeStyle: React.CSSProperties = {
  position: 'absolute',
  top: 12,
  left: '50%',
  transform: 'translateX(-50%)',
  padding: '6px 14px',
  borderRadius: 999,
  backgroundColor: 'rgba(245, 158, 11, 0.18)',
  border: '1px solid rgba(245, 158, 11, 0.55)',
  color: '#fcd34d',
  fontSize: 12,
  fontWeight: 600,
  pointerEvents: 'none',
  backdropFilter: 'blur(4px)',
};

const countdownOverlayStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: 'rgba(11, 14, 20, 0.45)',
  pointerEvents: 'none',
};

const countdownCircleStyle: React.CSSProperties = {
  width: 88,
  height: 88,
  borderRadius: '50%',
  border: '3px solid #38bdf8',
  backgroundColor: 'rgba(19, 23, 34, 0.9)',
  color: '#f8fafc',
  fontSize: 42,
  fontWeight: 700,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxShadow: '0 0 28px rgba(56, 189, 248, 0.4)',
};
