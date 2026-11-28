import type { SoundPresetId } from '../audio/synth';
import type { KeyboardSize, NoteLabelMode } from '../midi/pianoLayout';
import type { ThemeId } from './themes';

export interface StoredSettings {
  labelMode: NoteLabelMode;
  selectedDeviceId: string;
  volume: number;
  isMuted: boolean;
  waitMode: boolean;
  playbackSpeed: number;
  themeId: ThemeId;
  zoom: number;
  autoCamera: boolean;
  lastSongId: string;
  keyboardSize: KeyboardSize;
  soundPreset: SoundPresetId;
}

const STORAGE_KEY = 'piano_player_settings_v1';

const DEFAULT_SETTINGS: StoredSettings = {
  labelMode: 'russian',
  selectedDeviceId: 'all',
  volume: 0.7,
  isMuted: false,
  waitMode: true,
  playbackSpeed: 1,
  themeId: 'studio',
  zoom: 1,
  autoCamera: true,
  lastSongId: 'c-major-scale',
  keyboardSize: 61,
  soundPreset: 'grand',
};

export function loadSettings(): StoredSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StoredSettings>;
    return {
      labelMode:
        parsed.labelMode === 'russian' || parsed.labelMode === 'latin' || parsed.labelMode === 'none'
          ? parsed.labelMode
          : DEFAULT_SETTINGS.labelMode,
      selectedDeviceId:
        typeof parsed.selectedDeviceId === 'string'
          ? parsed.selectedDeviceId
          : DEFAULT_SETTINGS.selectedDeviceId,
      volume:
        typeof parsed.volume === 'number' && parsed.volume >= 0 && parsed.volume <= 1
          ? parsed.volume
          : DEFAULT_SETTINGS.volume,
      isMuted: typeof parsed.isMuted === 'boolean' ? parsed.isMuted : DEFAULT_SETTINGS.isMuted,
      waitMode: typeof parsed.waitMode === 'boolean' ? parsed.waitMode : DEFAULT_SETTINGS.waitMode,
      playbackSpeed:
        typeof parsed.playbackSpeed === 'number' &&
        parsed.playbackSpeed >= 0.25 &&
        parsed.playbackSpeed <= 1.5
          ? parsed.playbackSpeed
          : DEFAULT_SETTINGS.playbackSpeed,
      themeId:
        parsed.themeId === 'studio' ||
        parsed.themeId === 'midnight' ||
        parsed.themeId === 'warm' ||
        parsed.themeId === 'light'
          ? parsed.themeId
          : DEFAULT_SETTINGS.themeId,
      zoom:
        typeof parsed.zoom === 'number' && parsed.zoom >= 1 && parsed.zoom <= 3
          ? parsed.zoom
          : DEFAULT_SETTINGS.zoom,
      autoCamera:
        typeof parsed.autoCamera === 'boolean' ? parsed.autoCamera : DEFAULT_SETTINGS.autoCamera,
      lastSongId:
        typeof parsed.lastSongId === 'string' ? parsed.lastSongId : DEFAULT_SETTINGS.lastSongId,
      keyboardSize:
        parsed.keyboardSize === 25 ||
        parsed.keyboardSize === 37 ||
        parsed.keyboardSize === 49 ||
        parsed.keyboardSize === 61 ||
        parsed.keyboardSize === 76 ||
        parsed.keyboardSize === 88
          ? parsed.keyboardSize
          : DEFAULT_SETTINGS.keyboardSize,
      soundPreset:
        parsed.soundPreset === 'grand' ||
        parsed.soundPreset === 'bright' ||
        parsed.soundPreset === 'felt' ||
        parsed.soundPreset === 'epiano'
          ? parsed.soundPreset
          : DEFAULT_SETTINGS.soundPreset,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: StoredSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Игнорируем ошибки квоты или приватного режима
  }
}
