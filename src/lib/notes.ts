// Reads a notes file made from a video's sound track (see the chess-video-notes folder).
// Every move is replayed on a board, so an illegal move is reported instead of saved.
import { Chess } from "chess.js";
import { bookId } from "./book";
import type { OpeningData, OpeningLine } from "./types";
import { parseVideoId } from "./youtube";

type RawMove = { san?: unknown; note?: unknown; time?: unknown };
type RawLine = { name?: unknown; side?: unknown; moves?: unknown };

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Throws an Error with a readable message if the notes can't be used. */
export function parseNotes(input: string): OpeningData {
  let raw: { video?: unknown; title?: unknown; openingName?: unknown; category?: unknown; lines?: unknown };
  try {
    raw = JSON.parse(input);
  } catch {
    throw new Error("These notes aren't complete. Copy the whole notes file and try again.");
  }
  const openingName = text(raw?.openingName);
  if (!openingName || !Array.isArray(raw.lines) || !raw.lines.length) {
    throw new Error("These notes don't have an opening name and at least one line.");
  }
  const stamp = Date.now().toString(36);
  const lines = (raw.lines as RawLine[]).map((line, i): OpeningLine => {
    const name = text(line?.name) || (i === 0 ? "Main line" : `Variation ${i}`);
    if (!Array.isArray(line?.moves) || line.moves.length < 2) throw new Error(`"${name}" needs at least two moves.`);
    const board = new Chess();
    const moves: string[] = [];
    const moveNotes: string[] = [];
    const moveTimes: (number | null)[] = [];
    for (const m of line.moves as RawMove[]) {
      const san = text(m?.san);
      try {
        moves.push(board.move(san).san);
      } catch {
        throw new Error(`"${name}": move ${Math.floor(moves.length / 2) + 1} (${san || "blank"}) isn't legal.`);
      }
      moveNotes.push(text(m.note));
      moveTimes.push(typeof m.time === "number" && m.time >= 0 ? m.time : null);
    }
    return { id: `n${stamp}${i}`, name, side: line.side === "black" ? "black" : "white", moves, moveNotes, moveTimes };
  });
  const title = text(raw.title) || openingName;
  // Videos from other sites can't play inside the app, so they're saved like book openings.
  const videoId = parseVideoId(text(raw.video)) ?? bookId(`notes ${openingName} ${text(raw.video)}`);
  const category = text(raw.category);
  // Firestore refuses undefined values, so leave the field out when there's no category.
  return { videoId, title, openingName, lines, ...(category ? { category } : {}) };
}
