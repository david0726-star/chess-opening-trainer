// Reads PGN, the standard text format for chess moves, including variations in
// brackets and comments in braces, e.g. "1. e4 e5 2. Nf3 (2. Bc4 Nf6) Nc6 {develops}".
import { addMove, newRoot, treeToLines, variationName, type FoundLine, type TreeNode } from "./moveTree";

export type PgnGame = { headers: Record<string, string>; root: TreeNode };

/** Splits a PGN file into games and reads each one. */
export function parsePgn(text: string): PgnGame[] {
  const games: PgnGame[] = [];
  const chunks = text.replace(/\r/g, "").split(/\n\s*\n(?=\[)/);
  for (const chunk of chunks) {
    const headers: Record<string, string> = {};
    for (const m of chunk.matchAll(/^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm)) headers[m[1]] = m[2];
    const movetext = chunk.replace(/^\[.*\]\s*$/gm, "").trim();
    if (!movetext) continue;
    const root = newRoot(headers.FEN || undefined);
    readMoves(movetext, root);
    if (root.children.length) games.push({ headers, root });
  }
  return games;
}

function readMoves(movetext: string, root: TreeNode) {
  const tokens = movetext.match(/\{[^}]*\}|\(|\)|\$\d+|[^\s(){}]+/g) ?? [];
  // Each stack entry: the node a new move attaches to, and the node before the last move (for variations).
  const stack: { current: TreeNode; previous: TreeNode }[] = [];
  let current = root;
  let previous = root;
  let broken = false;

  for (const tok of tokens) {
    if (tok.startsWith("{")) {
      const note = tok.slice(1, -1).replace(/\[%[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
      if (note && current !== root) current.note = current.note ? `${current.note} ${note}` : note;
      continue;
    }
    if (tok === "(") {
      stack.push({ current, previous });
      current = previous; // a variation replaces the last move
      broken = false;
      continue;
    }
    if (tok === ")") {
      const top = stack.pop();
      if (top) ({ current, previous } = top);
      broken = false;
      continue;
    }
    if (broken || tok.startsWith("$") || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) continue;
    const san = tok.replace(/^\d+\.+/, "").replace(/[!?]+$/, "");
    if (!san || /^\d+\.*$/.test(san)) continue;
    const next = addMove(current, san.replace(/0-0-0/g, "O-O-O").replace(/0-0/g, "O-O"));
    if (!next) {
      broken = true; // skip the rest of this (sub)line rather than guessing
      continue;
    }
    previous = current;
    current = next;
  }
}

/** All the playable lines in a PGN, named after the study chapter where possible. */
export function linesFromPgn(text: string): FoundLine[] {
  const out: FoundLine[] = [];
  for (const game of parsePgn(text)) {
    const chapter = game.headers.ChapterName || chapterFromEvent(game.headers.Event);
    const orientation = game.headers.Orientation?.toLowerCase();
    treeToLines(game.root).forEach((line, i) => {
      out.push({
        ...line,
        name: chapter ? (i === 0 ? chapter : `${chapter}: ${variationName(line.moves, line.branchPly)}`) : "",
        side: orientation === "black" || orientation === "white" ? orientation : undefined,
      });
    });
  }
  return out;
}

function chapterFromEvent(event?: string): string {
  if (!event || event === "?" || /^(casual|rated|live)/i.test(event)) return "";
  // Lichess study events look like "Study name: Chapter name"
  const parts = event.split(": ");
  return parts.length > 1 ? parts.slice(1).join(": ") : event;
}

/** Finds move text like "1. e4 e5 2. Nf3 Nc6" written in a video description. */
export function findMoveTextIn(description: string): string[] {
  const found: string[] = [];
  const re = /1\.\s*(?:[a-hNBRQKO][^\s]*)(?:[\s\S]*?)(?=\n\s*\n|$)/g;
  for (const m of description.matchAll(re)) {
    const text = m[0].trim();
    // Must contain at least a few move numbers to count as a move list.
    if ((text.match(/\d+\./g) ?? []).length >= 3) found.push(text);
  }
  return found;
}
