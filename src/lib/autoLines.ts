// Puts the move readers together: the YouTuber's own Lichess study first, then
// moves written in the description, then the spoken captions.
import { linesFromCaptions, type Caption } from "./captionMoves";
import { variationName, type FoundLine } from "./moveTree";
import { findMoveTextIn, linesFromPgn } from "./pgn";
import type { OpeningLine, Side } from "./types";

export type AutoSource = "lichess" | "description" | "captions" | "transcript" | "listening";

export type AutoResult = { lines: FoundLine[]; source: AutoSource | null };

export function findLines(
  input: { pgn?: string | null; description?: string; captions?: Caption[] | null; pasted?: boolean; listened?: boolean },
  book: Record<string, string> | null,
): AutoResult {
  if (input.pgn) {
    const lines = linesFromPgn(input.pgn).filter((l) => l.moves.length >= 2);
    if (lines.length) return { lines, source: "lichess" };
  }
  const written = findMoveTextIn(input.description ?? "").flatMap((t) => linesFromPgn(t));
  if (input.captions?.length) {
    const lines = linesFromCaptions(input.captions, book, written.map((l) => l.moves));
    if (lines.length) return { lines, source: input.listened ? "listening" : input.pasted ? "transcript" : "captions" };
  }
  if (written.length) return { lines: written, source: "description" };
  return { lines: [], source: null };
}

export { variationName };

export function toOpeningLines(found: FoundLine[], side: Side): OpeningLine[] {
  const stamp = Date.now().toString(36);
  return found.map((l, i) => ({
    id: `a${stamp}${i}`,
    name: l.name || (i === 0 ? "Main line" : variationName(l.moves, l.branchPly)),
    side: l.side ?? side,
    moves: l.moves,
    moveNotes: l.moveNotes.map((n) => n ?? ""),
    moveTimes: l.moveTimes,
  }));
}
