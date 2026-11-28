export type ThemeId = 'studio' | 'midnight' | 'warm' | 'light';

export interface AppTheme {
  id: ThemeId;
  name: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  surfaceSub: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  rightHandColor: string;
  leftHandColor: string;
  canvasBg: string;
  canvasGrid: string;
  canvasOctaveLine: string;
  keyboardBg: string;
}

export const THEMES: Record<ThemeId, AppTheme> = {
  studio: {
    id: 'studio',
    name: 'Тёмная студия',
    bg: '#141821',
    surface: '#1b212e',
    surfaceAlt: '#232b3b',
    surfaceSub: '#171c27',
    border: '#2e374a',
    text: '#e2e8f0',
    textMuted: '#94a3b8',
    accent: '#4a7cc7',
    rightHandColor: '#67a4d8',
    leftHandColor: '#9b8cd6',
    canvasBg: '#141821',
    canvasGrid: 'rgba(148, 163, 184, 0.05)',
    canvasOctaveLine: 'rgba(148, 163, 184, 0.11)',
    keyboardBg: '#11151d',
  },
  midnight: {
    id: 'midnight',
    name: 'Мягкая ночь',
    bg: '#0d1017',
    surface: '#141822',
    surfaceAlt: '#1c2230',
    surfaceSub: '#10141c',
    border: '#252d3d',
    text: '#dce3ee',
    textMuted: '#8895a8',
    accent: '#3b82a6',
    rightHandColor: '#58b3a8',
    leftHandColor: '#a68fd4',
    canvasBg: '#0d1017',
    canvasGrid: 'rgba(148, 163, 184, 0.04)',
    canvasOctaveLine: 'rgba(148, 163, 184, 0.1)',
    keyboardBg: '#0a0d12',
  },
  warm: {
    id: 'warm',
    name: 'Тёплый рояль',
    bg: '#1c1715',
    surface: '#241d1a',
    surfaceAlt: '#2e2521',
    surfaceSub: '#1f1916',
    border: '#3d312b',
    text: '#ebe2d8',
    textMuted: '#a8968a',
    accent: '#b87d4b',
    rightHandColor: '#d1a263',
    leftHandColor: '#c97b7b',
    canvasBg: '#1c1715',
    canvasGrid: 'rgba(235, 210, 185, 0.045)',
    canvasOctaveLine: 'rgba(235, 210, 185, 0.11)',
    keyboardBg: '#161210',
  },
  light: {
    id: 'light',
    name: 'Светлая классика',
    bg: '#e9edf2',
    surface: '#f4f6f9',
    surfaceAlt: '#e4e9f0',
    surfaceSub: '#edf1f6',
    border: '#cfd7e3',
    text: '#2d3748',
    textMuted: '#64748b',
    accent: '#4a7cc7',
    rightHandColor: '#5592c9',
    leftHandColor: '#8d7cc4',
    canvasBg: '#e4e9f0',
    canvasGrid: 'rgba(45, 55, 72, 0.05)',
    canvasOctaveLine: 'rgba(45, 55, 72, 0.11)',
    keyboardBg: '#cfd7e3',
  },
};

export const THEME_LIST: AppTheme[] = [
  THEMES.studio,
  THEMES.midnight,
  THEMES.warm,
  THEMES.light,
];
