import type { CSSProperties } from 'react';
import { Mic, MicOff, Palette, RotateCcw, Settings, Usb, Volume2, VolumeX, X } from 'lucide-react';
import { SOUND_PRESETS, type SoundPresetId } from '../audio/synth';
import type { MicMode } from '../audio/useMicInput';
import { KEYBOARD_SIZE_LIST, KEYBOARD_PRESETS, type KeyboardSize, type NoteLabelMode } from '../midi/pianoLayout';
import type { MidiInputDevice } from '../midi/useMidi';
import { THEME_LIST, type AppTheme, type ThemeId } from '../utils/themes';

interface SettingsModalProps {
  theme: AppTheme;
  themeId: ThemeId;
  onThemeChange: (id: ThemeId) => void;
  labelMode: NoteLabelMode;
  onLabelModeChange: (mode: NoteLabelMode) => void;
  keyboardSize: KeyboardSize;
  onKeyboardSizeChange: (size: KeyboardSize) => void;
  devices: MidiInputDevice[];
  selectedDeviceId: string;
  onDeviceChange: (id: string) => void;
  onRefreshDevices: () => void;
  midiError: string | null;
  isMuted: boolean;
  onToggleMute: () => void;
  volume: number;
  onVolumeChange: (val: number) => void;
  soundPreset: SoundPresetId;
  onSoundPresetChange: (preset: SoundPresetId) => void;
  pcBaseOctave: number;
  onPcOctaveChange: (octave: number) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  autoCamera: boolean;
  onToggleAutoCamera: () => void;
  micEnabled: boolean;
  onToggleMic: () => void;
  micMode: MicMode;
  onMicModeChange: (mode: MicMode) => void;
  micLevel: number;
  micDetectedNotes: number[];
  micError: string | null;
  micThreshold: number;
  onMicThresholdChange: (val: number) => void;
  onClose: () => void;
}

export function SettingsModal({
  theme,
  themeId,
  onThemeChange,
  labelMode,
  onLabelModeChange,
  keyboardSize,
  onKeyboardSizeChange,
  devices,
  selectedDeviceId,
  onDeviceChange,
  onRefreshDevices,
  midiError,
  isMuted,
  onToggleMute,
  volume,
  onVolumeChange,
  soundPreset,
  onSoundPresetChange,
  pcBaseOctave,
  onPcOctaveChange,
  zoom,
  onZoomChange,
  autoCamera,
  onToggleAutoCamera,
  micEnabled,
  onToggleMic,
  micMode,
  onMicModeChange,
  micLevel,
  micDetectedNotes,
  micError,
  micThreshold,
  onMicThresholdChange,
  onClose,
}: SettingsModalProps) {
  const detectedLabel =
    micDetectedNotes.length > 0
      ? micDetectedNotes
          .map((m) => KEYBOARD_PRESETS[88].keyByMidi.get(m)?.latinName ?? String(m))
          .join(' ')
      : '—';
  return (
    <div style={styles.backdrop} role="dialog" aria-modal="true" aria-label="Настройки">
      <div
        style={{
          ...styles.modal,
          backgroundColor: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
      >
        <div style={styles.header}>
          <div style={styles.titleRow}>
            <Settings size={20} color={theme.rightHandColor} />
            <h2 style={styles.title}>Настройки</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              ...styles.closeBtn,
              backgroundColor: theme.surfaceAlt,
              borderColor: theme.border,
              color: theme.textMuted,
            }}
            aria-label="Закрыть"
          >
            <X size={18} />
          </button>
        </div>

        <div style={styles.sections}>
          {/* MIDI-устройство */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>
              <Usb size={14} color={devices.length > 0 ? '#6bc48d' : theme.textMuted} />
              <span>MIDI-устройство</span>
            </label>
            <div style={styles.row}>
              <select
                value={selectedDeviceId}
                onChange={(e) => onDeviceChange(e.target.value)}
                style={{
                  ...styles.select,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                <option value="all">
                  {devices.length > 0 ? `Все устройства (${devices.length})` : 'Устройства не найдены'}
                </option>
                {devices.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onRefreshDevices}
                style={{
                  ...styles.iconBtn,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text,
                }}
                title="Обновить список MIDI-устройств"
              >
                <RotateCcw size={15} />
              </button>
            </div>
            {midiError && <div style={styles.errorText}>{midiError}</div>}
          </div>

          {/* Количество клавиш */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>Количество клавиш</label>
            <select
              value={keyboardSize}
              onChange={(e) => onKeyboardSizeChange(Number(e.target.value) as KeyboardSize)}
              style={{
                ...styles.select,
                backgroundColor: theme.surfaceAlt,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              {KEYBOARD_SIZE_LIST.map((preset) => (
                <option key={preset.size} value={preset.size}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          {/* Подписи клавиш */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>Подписи клавиш</label>
            <select
              value={labelMode}
              onChange={(e) => onLabelModeChange(e.target.value as NoteLabelMode)}
              style={{
                ...styles.select,
                backgroundColor: theme.surfaceAlt,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <option value="russian">Русские (До, Ре, Ми…)</option>
              <option value="latin">Международные (C2–C7)</option>
              <option value="none">Без подписей</option>
            </select>
          </div>

          {/* Тема интерфейса */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>
              <Palette size={14} />
              <span>Тема интерфейса</span>
            </label>
            <div style={styles.themeGrid}>
              {THEME_LIST.map((item) => {
                const active = item.id === themeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onThemeChange(item.id)}
                    style={{
                      ...styles.themeCard,
                      backgroundColor: item.surface,
                      color: item.text,
                      borderColor: active ? theme.accent : item.border,
                      boxShadow: active ? `0 0 0 1px ${theme.accent}` : 'none',
                    }}
                  >
                    <span style={styles.themeSwatches}>
                      <span style={{ ...styles.swatch, backgroundColor: item.rightHandColor }} />
                      <span style={{ ...styles.swatch, backgroundColor: item.leftHandColor }} />
                    </span>
                    <span style={styles.themeName}>{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Звук браузера */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>
              {isMuted ? <VolumeX size={14} color="#d97777" /> : <Volume2 size={14} />}
              <span>Звук синтезатора браузера</span>
            </label>
            <select
              value={soundPreset}
              onChange={(e) => onSoundPresetChange(e.target.value as SoundPresetId)}
              style={{
                ...styles.select,
                backgroundColor: theme.surfaceAlt,
                borderColor: theme.border,
                color: theme.text,
              }}
              aria-label="Тембр инструмента"
            >
              {SOUND_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div style={styles.row}>
              <button
                type="button"
                onClick={onToggleMute}
                style={{
                  ...styles.muteBtn,
                  backgroundColor: isMuted ? 'rgba(217, 119, 119, 0.16)' : theme.surfaceAlt,
                  borderColor: isMuted ? '#d97777' : theme.border,
                  color: isMuted ? '#e58e8e' : theme.text,
                }}
              >
                {isMuted ? 'Звук выключен (Mute)' : 'Звук включён'}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                style={{ flex: 1 }}
                aria-label="Громкость"
              />
              <span style={{ ...styles.volText, color: theme.textMuted }}>
                {Math.round(volume * 100)}%
              </span>
            </div>
          </div>

          {/* Октава ПК-клавиатуры */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>
              Базовая октава ПК-клавиатуры (Z–M, Q–I)
            </label>
            <div style={styles.row}>
              <button
                type="button"
                onClick={() => onPcOctaveChange(Math.max(2, pcBaseOctave - 1))}
                style={{
                  ...styles.iconBtn,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                −
              </button>
              <strong style={{ minWidth: 36, textAlign: 'center' }}>C{pcBaseOctave}</strong>
              <button
                type="button"
                onClick={() => onPcOctaveChange(Math.min(6, pcBaseOctave + 1))}
                style={{
                  ...styles.iconBtn,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                +
              </button>
            </div>
          </div>

          {/* Ввод с микрофона */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>
              {micEnabled ? <Mic size={14} color="#6bc48d" /> : <MicOff size={14} />}
              <span>Ввод с микрофона (без USB-кабеля)</span>
            </label>
            <div style={styles.row}>
              <button
                type="button"
                onClick={onToggleMic}
                style={{
                  ...styles.muteBtn,
                  backgroundColor: micEnabled ? 'rgba(107, 196, 141, 0.18)' : theme.surfaceAlt,
                  borderColor: micEnabled ? '#6bc48d' : theme.border,
                  color: micEnabled ? '#a7e3be' : theme.text,
                }}
              >
                {micEnabled ? 'Микрофон: вкл' : 'Микрофон: выкл'}
              </button>
              <select
                value={micMode}
                onChange={(e) => onMicModeChange(e.target.value as MicMode)}
                style={{
                  ...styles.select,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text,
                }}
                aria-label="Режим микрофона"
              >
                <option value="chord">Аккорды (несколько нот)</option>
                <option value="single">Одиночные ноты</option>
              </select>
            </div>
            <div style={styles.row}>
              <div
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.surfaceAlt,
                  border: `1px solid ${theme.border}`,
                  overflow: 'hidden',
                }}
                title="Уровень сигнала микрофона"
              >
                <div
                  style={{
                    width: `${Math.round(micLevel * 100)}%`,
                    height: '100%',
                    backgroundColor: micDetectedNotes.length > 0 ? '#6bc48d' : theme.rightHandColor,
                    transition: 'width 50ms linear',
                  }}
                />
              </div>
              <span style={{ ...styles.volText, minWidth: 72, color: theme.text }}>
                {detectedLabel}
              </span>
            </div>
            {micEnabled && (
              <div style={styles.row}>
                <span style={{ fontSize: 11, color: theme.textMuted }}>Порог шума:</span>
                <input
                  type="range"
                  min={0.005}
                  max={0.06}
                  step={0.002}
                  value={micThreshold}
                  onChange={(e) => onMicThresholdChange(parseFloat(e.target.value))}
                  style={{ flex: 1 }}
                  aria-label="Порог чувствительности микрофона"
                />
              </div>
            )}
            {micError && <div style={styles.errorText}>{micError}</div>}
          </div>

          {/* Масштаб и следящая камера */}
          <div style={styles.field}>
            <label style={{ ...styles.label, color: theme.textMuted }}>
              Приближение клавиш и следящая камера
            </label>
            <div style={styles.row}>
              <button
                type="button"
                onClick={() => onZoomChange(Math.max(1, Number((zoom - 0.5).toFixed(1))))}
                style={{
                  ...styles.iconBtn,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                −
              </button>
              <strong style={{ minWidth: 38, textAlign: 'center' }}>{zoom}x</strong>
              <button
                type="button"
                onClick={() => onZoomChange(Math.min(3, Number((zoom + 0.5).toFixed(1))))}
                style={{
                  ...styles.iconBtn,
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                +
              </button>
              <button
                type="button"
                onClick={onToggleAutoCamera}
                style={{
                  ...styles.muteBtn,
                  flex: 1,
                  backgroundColor: autoCamera ? 'rgba(74, 124, 199, 0.18)' : theme.surfaceAlt,
                  borderColor: autoCamera ? theme.accent : theme.border,
                  color: autoCamera ? theme.rightHandColor : theme.textMuted,
                }}
              >
                {autoCamera ? 'Автокамера: вкл' : 'Автокамера: выкл'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  backdrop: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(6, 8, 13, 0.7)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-start',
    overflowY: 'auto',
    padding: 12,
    zIndex: 110,
  },
  modal: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90dvh',
    overflowY: 'auto',
    margin: 'auto',
    border: '1px solid',
    borderRadius: 14,
    padding: 18,
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    margin: 0,
    fontSize: 18,
    fontWeight: 700,
  },
  closeBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 30,
    height: 30,
    borderRadius: 8,
    border: '1px solid',
  },
  sections: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  label: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 12,
    fontWeight: 600,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  select: {
    flex: 1,
    padding: '7px 10px',
    borderRadius: 8,
    border: '1px solid',
    fontSize: 13,
  },
  iconBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 34,
    height: 34,
    borderRadius: 8,
    border: '1px solid',
    fontSize: 15,
    fontWeight: 600,
  },
  errorText: {
    fontSize: 12,
    color: '#d97777',
  },
  themeGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 8,
  },
  themeCard: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid',
    fontSize: 12,
    fontWeight: 600,
  },
  themeSwatches: {
    display: 'inline-flex',
    gap: 3,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: '50%',
  },
  themeName: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  muteBtn: {
    padding: '6px 10px',
    borderRadius: 8,
    border: '1px solid',
    fontSize: 12,
    fontWeight: 500,
    whiteSpace: 'nowrap',
  },
  volText: {
    fontSize: 12,
    fontFamily: 'monospace',
    minWidth: 36,
    textAlign: 'right',
  },
};
