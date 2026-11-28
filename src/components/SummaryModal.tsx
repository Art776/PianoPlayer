import type { CSSProperties } from 'react';
import { Award, RotateCcw, X } from 'lucide-react';

export interface PlayStats {
  hits: number;
  mistakes: number;
  combo: number;
  maxCombo: number;
}

interface SummaryModalProps {
  songName: string;
  stats: PlayStats;
  onReplay: () => void;
  onOpenLibrary: () => void;
  onClose: () => void;
}

export function SummaryModal({
  songName,
  stats,
  onReplay,
  onOpenLibrary,
  onClose,
}: SummaryModalProps) {
  const total = stats.hits + stats.mistakes;
  const accuracy = total === 0 ? 100 : Math.round((stats.hits / total) * 100);

  let gradeLabel = 'Отличное исполнение!';
  let gradeColor = '#4ade80';
  if (accuracy < 60) {
    gradeLabel = 'Стоит потренироваться ещё';
    gradeColor = '#f87171';
  } else if (accuracy < 85) {
    gradeLabel = 'Хороший результат!';
    gradeColor = '#fbbf24';
  }

  return (
    <div style={styles.backdrop} role="dialog" aria-modal="true" aria-label="Итоги тренировки">
      <div style={styles.modal}>
        <div style={styles.header}>
          <div style={styles.titleRow}>
            <Award size={22} color={gradeColor} />
            <h2 style={styles.title}>Тренировка завершена</h2>
          </div>
          <button type="button" onClick={onClose} style={styles.closeBtn} aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>

        <p style={styles.songName}>{songName}</p>
        <div style={{ ...styles.gradeBanner, color: gradeColor }}>{gradeLabel}</div>

        <div style={styles.grid}>
          <div style={styles.statCard}>
            <div style={styles.statValue}>{accuracy}%</div>
            <div style={styles.statLabel}>Точность</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValue, color: '#4ade80' }}>{stats.hits}</div>
            <div style={styles.statLabel}>Попаданий</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValue, color: '#f87171' }}>{stats.mistakes}</div>
            <div style={styles.statLabel}>Ошибок</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValue, color: '#38bdf8' }}>{stats.maxCombo}</div>
            <div style={styles.statLabel}>Лучшая серия</div>
          </div>
        </div>

        <div style={styles.actions}>
          <button type="button" onClick={onReplay} style={styles.primaryBtn}>
            <RotateCcw size={15} />
            <span>Сыграть ещё раз</span>
          </button>
          <button type="button" onClick={onOpenLibrary} style={styles.secondaryBtn}>
            Выбрать мелодию
          </button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  backdrop: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(6, 8, 13, 0.78)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'center',
    overflowY: 'auto',
    padding: 12,
    zIndex: 100,
  },
  modal: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '90dvh',
    overflowY: 'auto',
    margin: 'auto',
    backgroundColor: '#131722',
    border: '1px solid #2c354b',
    borderRadius: 14,
    padding: 18,
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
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
    border: '1px solid #2c354b',
    backgroundColor: '#1b2130',
    color: '#94a3b8',
  },
  songName: {
    margin: '0 0 8px',
    fontSize: 14,
    color: '#cbd5e1',
  },
  gradeBanner: {
    fontSize: 15,
    fontWeight: 600,
    marginBottom: 16,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    backgroundColor: '#181d2b',
    border: '1px solid #242b3d',
    borderRadius: 10,
    padding: '12px 10px',
    textAlign: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 700,
    lineHeight: 1.1,
  },
  statLabel: {
    marginTop: 4,
    fontSize: 12,
    color: '#94a3b8',
  },
  actions: {
    display: 'flex',
    gap: 10,
    justifyContent: 'flex-end',
  },
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 14px',
    borderRadius: 8,
    border: 'none',
    backgroundColor: '#2563eb',
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 600,
  },
  secondaryBtn: {
    padding: '8px 14px',
    borderRadius: 8,
    border: '1px solid #2c354b',
    backgroundColor: '#1b2130',
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: 500,
  },
};
