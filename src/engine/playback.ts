import type { ParsedMidiSong, ParsedNote } from '../midi/parser';

export type PracticeMode = 'both' | 'right' | 'left';
export type TrackRole = 'right' | 'left' | 'off';

export type TrackAssignments = Record<number, TrackRole>;

/**
 * Автоматически распределяет дорожки MIDI-файла на правую и левую руки.
 * Если дорожек 2 и больше, первая — правая рука, вторая — левая (остальные — правая/аккомпанемент).
 */
export function buildDefaultTrackAssignments(song: ParsedMidiSong): TrackAssignments {
  const assignments: TrackAssignments = {};
  song.tracks.forEach((track, idx) => {
    if (song.tracks.length === 1) {
      assignments[track.index] = 'right';
    } else if (idx === 0) {
      assignments[track.index] = 'right';
    } else if (idx === 1) {
      assignments[track.index] = 'left';
    } else {
      // В многодорожечных MIDI-файлах лишние инструменты по умолчанию отключаем,
      // чтобы не создавать кашу на клавиатуре (их можно включить кликом в панели дорожек)
      assignments[track.index] = 'off';
    }
  });
  return assignments;
}

/**
 * Возвращает true, если эту ноту сейчас должен играть сам пользователь.
 */
export function isUserNote(
  note: ParsedNote,
  practiceMode: PracticeMode,
  assignments: TrackAssignments
): boolean {
  const role = assignments[note.trackIndex] ?? 'right';
  if (role === 'off') return false;
  if (practiceMode === 'both') return true;
  return role === practiceMode;
}

/**
 * Возвращает ноты ближайшего несыгранного аккорда для режима Wait Mode,
 * если время воспроизведения достигло старта этого аккорда.
 */
export function findPendingWaitChord(
  notes: ParsedNote[],
  nextTime: number,
  clearedNoteIds: Set<string>,
  practiceMode: PracticeMode,
  assignments: TrackAssignments
): { chordTime: number; chordNotes: ParsedNote[] } | null {
  let firstPending: ParsedNote | null = null;

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    if (note.time > nextTime + 0.015) break;
    if (clearedNoteIds.has(note.id)) continue;
    if (!isUserNote(note, practiceMode, assignments)) continue;

    firstPending = note;
    break;
  }

  if (!firstPending) return null;

  const chordNotes: ParsedNote[] = [];
  const windowEnd = firstPending.time + 0.04;

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    if (note.time > windowEnd) break;
    if (note.time < firstPending.time) continue;
    if (clearedNoteIds.has(note.id)) continue;
    if (!isUserNote(note, practiceMode, assignments)) continue;

    chordNotes.push(note);
  }

  return {
    chordTime: firstPending.time,
    chordNotes,
  };
}
