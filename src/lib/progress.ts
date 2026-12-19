import { emptyProgress, type LineProgress, type SavedOpening } from "./types";

export function getProgress(opening: SavedOpening, lineId: string): LineProgress {
  return opening.progress?.[lineId] ?? emptyProgress();
}

/** Updates a line's progress after one practice run. */
export function recordRun(prev: LineProgress, mistakes: number, withArrows = false): LineProgress {
  // A run with the moves shown as arrows counts as seen, but doesn't raise mastery.
  if (withArrows) return { ...prev, attempts: prev.attempts + 1, lastPracticed: Date.now() };
  const perfect = mistakes === 0;
  return {
    attempts: prev.attempts + 1,
    perfectRuns: prev.perfectRuns + (perfect ? 1 : 0),
    mastery: perfect ? Math.min(5, prev.mastery + 1) : Math.max(0, prev.mastery - (mistakes > 2 ? 2 : 1)),
    lastPracticed: Date.now(),
  };
}

/** Picks the line most in need of practice: lowest mastery, then least recently practiced. */
export function pickNextLine(opening: SavedOpening, excludeId?: string): string | null {
  const candidates = opening.lines.filter((l) => l.id !== excludeId);
  const pool = candidates.length ? candidates : opening.lines;
  if (!pool.length) return null;
  const sorted = [...pool].sort((a, b) => {
    const pa = getProgress(opening, a.id);
    const pb = getProgress(opening, b.id);
    if (pa.mastery !== pb.mastery) return pa.mastery - pb.mastery;
    return (pa.lastPracticed ?? 0) - (pb.lastPracticed ?? 0);
  });
  return sorted[0].id;
}

export function openingMastery(opening: SavedOpening): number {
  if (!opening.lines.length) return 0;
  const total = opening.lines.reduce((sum, l) => sum + getProgress(opening, l.id).mastery, 0);
  return Math.round((total / (opening.lines.length * 5)) * 100);
}

/** "1. e4 e5 2. Nf3" style text. */
/** "1. e4 e5 2. Nf3". `startPly` numbers moves that don't start from the beginning ("3... Nf6"). */
export function formatMoves(moves: string[], startPly = 0): string {
  return moves
    .map((m, j) => {
      const i = j + startPly;
      if (i % 2 === 0) return `${i / 2 + 1}. ${m}`;
      return j === 0 ? `${(i + 1) / 2}... ${m}` : m;
    })
    .join(" ");
}
