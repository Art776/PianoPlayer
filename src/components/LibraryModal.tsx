import type { CSSProperties } from 'react';
import { FolderOpen, Library, Music, X } from 'lucide-react';
import { BUILTIN_LIBRARY, type LibrarySongMeta } from '../midi/library';

interface LibraryModalProps {
  currentSongName: string;
  onSelectBuiltin: (item: LibrarySongMeta) => void;
  onUploadClick: () => void;
  onClose: () => void;
}

const LEVEL_COLORS: Record<LibrarySongMeta['level'], string> = {
  Новичок: '#4ade80',
  Базовый: '#38bdf8',
  Средний: '#fbbf24',
};

export function LibraryModal({
  currentSongName,
  onSelectBuiltin,
  onUploadClick,
  onClose,
}: LibraryModalProps) {
  return (
    <div style={styles.backdrop} role="dialog" aria-modal="true" aria-label="Библиотека мелодий">
      <div style={styles.modal}>
        <div style={styles.header}>
          <div style={styles.titleRow}>
            <Library size={20} color="#38bdf8" />
            <h2 style={styles.title}>Библиотека мелодий и упражнений</h2>
          </div>
          <button type="button" onClick={onClose} style={styles.closeBtn} aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>

        <div style={styles.list}>
          {BUILTIN_LIBRARY.map((item) => {
            const isCurrent = item.title === currentSongName;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectBuiltin(item)}
                style={{
                  ...styles.itemBtn,
                  borderColor: isCurrent ? '#38bdf8' : '#242b3d',
                  backgroundColor: isCurrent ? 'rgba(56, 189, 248, 0.1)' : '#181d2b',
                }}
              >
                <div style={styles.itemLeft}>
                  <Music size={16} color={isCurrent ? '#38bdf8' : '#94a3b8'} />
                  <div style={{ textAlign: 'left' }}>
                    <div style={styles.itemTitle}>{item.title}</div>
                    <div style={styles.itemMeta}>{item.bpm} BPM</div>
                  </div>
                </div>
                <span
                  style={{
                    ...styles.levelBadge,
                    color: LEVEL_COLORS[item.level],
                    borderColor: `${LEVEL_COLORS[item.level]}55`,
                  }}
                >
                  {item.level}
                </span>
              </button>
            );
          })}
        </div>

        <div style={styles.footer}>
          <button type="button" onClick={onUploadClick} style={styles.uploadBtn}>
            <FolderOpen size={15} />
            <span>Загрузить свой файл .mid / .midi</span>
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
    maxWidth: 500,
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
    marginBottom: 14,
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    margin: 0,
    fontSize: 17,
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
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    maxHeight: '55vh',
    overflowY: 'auto',
    marginBottom: 16,
  },
  itemBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid #242b3d',
    color: '#eef1f7',
    width: '100%',
  },
  itemLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: 600,
  },
  itemMeta: {
    fontSize: 11,
    color: '#94a3b8',
  },
  levelBadge: {
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 999,
    border: '1px solid',
    whiteSpace: 'nowrap',
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
  },
  uploadBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 14px',
    borderRadius: 8,
    border: '1px solid #2c354b',
    backgroundColor: '#1b2130',
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: 500,
  },
};
