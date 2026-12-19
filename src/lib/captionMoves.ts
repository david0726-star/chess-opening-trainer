// Reads chess moves out of a video's spoken captions ("knight to f3", "bishop takes
// c6", "castles") and builds the main line and variations. No AI: it finds move-like
// phrases, keeps only legal moves, and when a move only makes sense from an earlier
// position, treats it as a new variation branching off there.
import { Chess, type PieceSymbol, type Square } from "chess.js";
import { normalizeChinese } from "./chinese";
import { positionKey } from "./coach";
import { addMove, depth, newRoot, treeToLines, type FoundLine, type TreeNode } from "./moveTree";

export type Caption = { start: number; text: string };

type Word = { w: string; t: number };

const PIECE_WORDS: Record<string, PieceSymbol> = {
  king: "k", kings: "k", queen: "q", queens: "q", rook: "r", rooks: "r", bishop: "b", bishops: "b",
  knight: "n", knights: "n", night: "n", nights: "n", nite: "n", horse: "n", pawn: "p", pawns: "p",
};
const FILE_WORDS: Record<string, string> = {
  a: "a", b: "b", bee: "b", c: "c", see: "c", sea: "c", d: "d", dee: "d", e: "e",
  f: "f", ef: "f", eff: "f", g: "g", gee: "g", h: "h", aitch: "h",
};
const RANK_WORDS: Record<string, string> = {
  "1": "1", "2": "2", "3": "3", "4": "4", "5": "5", "6": "6", "7": "7", "8": "8",
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8",
  won: "1", for: "4", fore: "4", ate: "8",
};
// Words that are often ordinary English, so they only count with a clear move word nearby.
const RISKY = new Set(["a", "see", "sea", "bee", "won", "for", "fore", "ate"]);
const CAPTURE_WORDS = new Set(["takes", "take", "taking", "captures", "capture", "capturing", "x"]);
const MOVE_WORDS = new Set(["to", "plays", "play", "playing", "goes", "go", "push", "pushes", "pushing", "develops", "jumps", "comes", "responds", "replies", "answers", "with"]);
const NOT_A_MOVE = new Set([
  "on", "at", "square", "squares", "control", "controls", "controlling", "attack", "attacks", "attacking",
  "towards", "toward", "against", "defend", "defends", "defending", "protect", "protects", "protecting",
  "from", "of", "via", "pin", "pins", "pinning", "eyeing", "eyes", "targeting", "targets", "behind", "through",
]);
const FILLER = new Set(["the", "that", "this", "my", "your", "his", "her", "their", "our", "a"]);
// Plans and ideas rather than moves: "preparing a potential d5", "the d5 break".
const NOT_A_MOVE_BEFORE = new Set(["potential", "possible", "preparing", "prepare", "prepares", "threat", "threatens", "threatening", "idea", "ideas", "weak", "strong", "like"]);
const NOT_A_MOVE_AFTER = new Set(["break", "square", "squares", "pawn", "file", "diagonal", "is", "was", "point", "push"]);
// Mishearings of "knight" that only count right before a square ("nice c3").
const KNIGHT_SOUNDALIKES = new Set(["nice", "knife", "nights", "night's"]);
const CASTLE_SUBJECTS = new Set(["white", "black", "we", "he", "she", "they", "and", "then", "i", "you"]);
const BRANCH_CUES = new Set([
  "if", "instead", "alternatively", "otherwise", "option", "another", "suppose", "rather", "alternative",
  "variation", "other", "what", "about", "back", "original", "but", "prefer",
]);

type Mention = {
  t: number;
  square?: string;
  castle?: "k" | "q";
  piece?: PieceSymbol;
  fromFile?: string;
  capture: boolean;
  /** The piece taken, from "takes the knight on c6". */
  captured?: PieceSymbol;
  /** "with check" was said. */
  check: boolean;
  strong: boolean;
  side?: "w" | "b";
  cue: boolean;
  /** Said right after another move ("e4 e5 knight f3"), so a bare square is probably a move. */
  inSequence: boolean;
};

function toWords(captions: Caption[]): Word[] {
  const words: Word[] = [];
  for (const c of captions) {
    const clean = normalizeChinese(c.text)
      .toLowerCase()
      .replace(/[’`]/g, "'")
      .replace(/\b0-0-0\b/g, "o-o-o")
      .replace(/\b0-0\b/g, "o-o")
      .replace(/([a-h])\s*-\s*([1-8])\b/g, "$1$2"); // "e-4"
    for (const raw of clean.split(/\s+/)) {
      const w = raw.replace(/^[^a-z0-9]+|[^a-z0-9#+-]+$/g, "").replace(/[+#]+$/, "");
      if (w) words.push({ w, t: c.start });
    }
  }
  return words;
}

function findMentions(words: Word[]): Mention[] {
  const mentions: Mention[] = [];
  let lastEnd = 0;
  let lastSkip = -10;

  for (let i = 0; i < words.length; i++) {
    const w = words[i].w;
    let m: Partial<Mention> | null = null;
    let end = i;
    let risky = false;

    const san = w.match(/^([kqrbn])?([a-h])?(x)?([a-h][1-8])$/);
    if (san && !(san[1] === "b" && !san[2] && !san[3] && w.length === 2)) {
      m = { square: san[4], piece: san[1] as PieceSymbol | undefined, fromFile: san[2], capture: !!san[3] };
      if (san[1] || san[3]) m.strong = true;
    } else if (
      /^o-o(-o)?$/.test(w) ||
      w === "castles" ||
      (/^castl(e|ed|ing)$/.test(w) && i > 0 && CASTLE_SUBJECTS.has(words[i - 1].w))
    ) {
      // "looking to castle" is a plan, so only "castles" / "black castles" / "O-O" count.
      const around = words.slice(i + 1, i + 4).map((x) => x.w).concat(words.slice(Math.max(0, i - 3), i).map((x) => x.w));
      const long = w === "o-o-o" || around.some((x) => /^(long|queenside|queen-side|queen's)$/.test(x));
      m = { castle: long ? "q" : "k", strong: true };
    } else if (FILE_WORDS[w] && i + 1 < words.length && RANK_WORDS[words[i + 1].w]) {
      m = { square: FILE_WORDS[w] + RANK_WORDS[words[i + 1].w] };
      risky = RISKY.has(w) || RISKY.has(words[i + 1].w);
      end = i + 1;
    }
    if (!m) continue;

    // Look back over the words since the previous move for context.
    const from = Math.max(lastEnd, i - 5);
    let before = words.slice(from, i).map((x) => x.w);
    let k = before.length - 1;
    while (k >= 0 && FILLER.has(before[k])) k--;
    const after = words[end + 1]?.w;
    const isBare = !m.piece && !m.capture && !m.castle;

    // "takes the pawn on d4", "captures on f7": a capture, where the piece named is the one taken.
    let captured: PieceSymbol | undefined;
    let captureOn = false;
    if (!m.castle && k >= 0 && before[k] === "on") {
      let j = k - 1;
      while (j >= 0 && FILLER.has(before[j])) j--;
      if (j >= 0 && PIECE_WORDS[before[j]]) {
        captured = PIECE_WORDS[before[j]];
        j--;
        while (j >= 0 && FILLER.has(before[j])) j--;
      } else if (j >= 0 && before[j] === "back") j--; // "takes back on d5"
      if (j >= 0 && (CAPTURE_WORDS.has(before[j]) || /^(recaptures?|grabs?|wins?)$/.test(before[j]))) {
        captureOn = true;
        before = before.slice(0, j + 1); // the mover's name, if any, comes before "takes"
      }
    }
    const listOfSquares = words.slice(Math.max(0, i - 3), i).some((x) => x.w === "squares" || x.w === "square");
    if (
      !m.castle &&
      !captureOn &&
      ((k >= 0 && (NOT_A_MOVE.has(before[k]) || NOT_A_MOVE_BEFORE.has(before[k]))) ||
        (after && NOT_A_MOVE_AFTER.has(after)) ||
        (isBare && (listOfSquares || i - lastSkip <= 2)))
    ) {
      lastSkip = end + 1;
      i = end;
      continue; // "the pawn on e4", "controls d5", "the d5 break", "the squares d4 and d5"... not a move
    }
    let piece = m.piece;
    let capture = (m.capture ?? false) || captureOn;
    let strong = (m.strong ?? false) || captureOn;
    let fromFile = m.fromFile;
    let side: "w" | "b" | undefined;
    if (!piece && before.length && KNIGHT_SOUNDALIKES.has(before[before.length - 1])) {
      piece = "n";
      strong = true;
    }
    for (let j = before.length - 1; j >= 0; j--) {
      const b = before[j];
      const letterTakes = b.match(/^([kqrbn])(takes?|x)$/); // "btake c6"
      if (letterTakes) {
        piece ??= letterTakes[1] as PieceSymbol;
        capture = true;
        strong = true;
      } else if (PIECE_WORDS[b] && !piece) {
        piece = PIECE_WORDS[b];
        strong = true;
      } else if (CAPTURE_WORDS.has(b)) {
        capture = true;
        strong = true;
        // "e takes d5": a pawn capture from the e-file
        if (!fromFile && j > 0 && FILE_WORDS[before[j - 1]] && !RISKY.has(before[j - 1])) {
          fromFile = FILE_WORDS[before[j - 1]];
          piece ??= "p";
        }
      } else if (MOVE_WORDS.has(b)) {
        strong = true;
      } else if (b === "white" || b === "black") {
        side ??= b === "white" ? "w" : "b";
      }
    }
    if (risky && !strong) {
      i = end;
      continue;
    }
    const cueWords = words.slice(Math.max(lastEnd, i - 14), i).map((x) => x.w);
    mentions.push({
      t: words[i].t,
      square: m.square,
      castle: m.castle,
      piece,
      fromFile,
      capture,
      captured,
      check: words.slice(end + 1, end + 4).some((x) => /^(check|checks|checkmate|mate)$/.test(x.w)),
      strong,
      side,
      cue: cueWords.some((x) => BRANCH_CUES.has(x)),
      inSequence: mentions.length > 0 && i - lastEnd <= 5,
    });
    lastEnd = end + 1;
    i = end;
  }
  return mentions;
}

/** The legal move in this position that matches what was said, if there's exactly one. */
function matchMove(fen: string, m: Mention, square?: string): string | null {
  const game = new Chess(fen);
  if (m.side && game.turn() !== m.side) return null;
  let cands = game.moves({ verbose: true });
  if (m.castle) {
    const c = cands.find((x) => (m.castle === "k" ? x.isKingsideCastle() : x.isQueensideCastle()));
    return c ? c.san : null;
  }
  const sq = (square ?? m.square) as Square;
  cands = cands.filter((x) => x.to === sq);
  if (m.piece) cands = cands.filter((x) => x.piece === m.piece);
  // "c takes d4" may be a mishearing of "e takes d4", so only use the file if it fits.
  if (m.fromFile && cands.some((x) => x.from[0] === m.fromFile)) cands = cands.filter((x) => x.from[0] === m.fromFile);
  if (m.capture) cands = cands.filter((x) => x.captured);
  if (m.captured && cands.some((x) => x.captured === m.captured)) cands = cands.filter((x) => x.captured === m.captured);
  if (m.check && cands.some((x) => /[+#]$/.test(x.san))) cands = cands.filter((x) => /[+#]$/.test(x.san));
  if (!m.piece && cands.some((x) => x.piece === "p")) cands = cands.filter((x) => x.piece === "p");
  const unique = [...new Set(cands.map((x) => x.san))];
  if (unique.length === 1) return unique[0];
  // "b takes c6" often means "bishop takes c6".
  if (!unique.length && m.fromFile === "b" && m.piece === "p") {
    return matchMove(fen, { ...m, piece: "b", fromFile: undefined }, square);
  }
  return null;
}

// Letters captions commonly confuse with each other ("a5" heard for "e5").
const SOUNDALIKE: Record<string, string[]> = {
  a: ["e"], b: ["e", "d", "g"], c: ["e", "g"], d: ["b", "e", "g"], e: ["a", "b", "c", "d", "g"], g: ["b", "d", "e", "c"],
};

/** Picks the move for a mention, using the opening book to fix likely mishearings early on. */
function resolve(node: TreeNode, m: Mention, book: Record<string, string> | null): string | null {
  const literal = matchMove(node.fen, m);
  // Only pawn moves get corrected for mishearing: with a piece named, trust the square.
  if (!m.square || (m.piece && m.piece !== "p")) return literal;
  const soundalikes = (SOUNDALIKE[m.square[0]] ?? [])
    .map((f) => matchMove(node.fen, m, f + m.square![1]))
    .filter((s): s is string => !!s && s !== literal);

  // A move already in the tree here (e.g. from the description) beats a mishearing of it.
  if (literal && node.children.some((c) => c.san === literal)) return literal;
  // Piece moves are rarely misheard (the piece name helps), so only pawn moves get corrected.
  const isPawnMove = (san: string) => /^[a-h]/.test(san);
  const known = soundalikes.filter((s) => node.children.some((c) => c.san === s));
  if (known.length === 1 && (!literal || isPawnMove(literal))) return known[0];

  // Early in the game, prefer the version that's a known opening move.
  const inBookHere = depth(node) === 0 || (book && book[positionKey(node.fen)]);
  if (!book || depth(node) >= 16 || !inBookHere) return literal;
  const inBook = (san: string) => {
    const g = new Chess(node.fen);
    g.move(san);
    return !!book[positionKey(g.fen())];
  };
  const alternatives = soundalikes.filter(inBook);
  if (!literal) return alternatives.length === 1 ? alternatives[0] : null;
  if (!isPawnMove(literal) || alternatives.length !== 1) return literal;
  // Rare pawn moves like 1...a5 are usually mishearings of a common one (1...e5).
  if (!inBook(literal) || (RARE_FILES.has(literal[0]) && depth(node) < 4)) return alternatives[0];
  return literal;
}

const RARE_FILES = new Set(["a", "h", "b", "g"]);

export function linesFromCaptions(
  captions: Caption[],
  book: Record<string, string> | null,
  seedLines: string[][] = [],
  trace?: (message: string) => void,
): FoundLine[] {
  const root = newRoot();
  // Moves written in the description give a reliable starting main line.
  for (const seed of seedLines) {
    let n = root;
    for (const san of seed) {
      const next = addMove(n, san);
      if (!next) break;
      n = next;
    }
  }

  /** The position after `san`, reusing the tree's node if the move is already there. */
  const step = (node: TreeNode, san: string): TreeNode => {
    const existing = node.children.find((c) => c.san === san);
    if (existing) return existing;
    const g = new Chess(node.fen);
    g.move(san);
    return { san, fen: g.fen(), time: null, note: "", children: [], parent: node };
  };
  /** How many of the next few spoken moves carry on naturally from `start`. */
  const fit = (start: TreeNode, from: number): number => {
    let n = start;
    let count = 0;
    for (let j = from; j < Math.min(mentions.length, from + 4); j++) {
      const san = resolve(n, mentions[j], book);
      if (san) {
        n = step(n, san);
        count++;
      } else if (mentions[j].strong) break;
    }
    return count;
  };
  const inBook = (n: TreeNode) => depth(n) < 24 && !!book?.[positionKey(n.fen)];

  const mentions = findMentions(toWords(captions));
  let cursor = root;
  for (let i = 0; i < mentions.length; i++) {
    const m = mentions[i];
    // Ignore the narrator repeating the move that was just played.
    if (cursor.parent && resolve(cursor.parent, m, book) === cursor.san) continue;
    // A bare square ("d3") only counts in a run of moves or at the very start.
    if (!m.strong && !(m.inSequence || cursor === root)) continue;

    // Every place this move could go, with a score for how likely it is.
    const options: { from: TreeNode; san: string; score: number }[] = [];
    const consider = (from: TreeNode, san: string | null, base: number) => {
      if (!san) return;
      const to = step(from, san);
      const known = from.children.some((c) => c.san === san);
      options.push({ from, san, score: base + 1.5 * fit(to, i + 1) + (inBook(to) ? 1 : 0) + (known ? 1 : 0) });
    };

    const hereSan = resolve(cursor, m, book);
    consider(cursor, hereSan, m.cue ? 2 : 3); // carries on from here
    if (!hereSan && m.strong && book && depth(cursor) < 20) {
      // The narrator may have skipped an obvious move (often a recapture): try the book moves.
      const lastTo = cursor.san.includes("x") ? cursor.san.match(/([a-h][1-8])/)?.[1] : undefined;
      for (const mv of new Chess(cursor.fen).moves()) {
        const gap = step(cursor, mv);
        const recapture = !!lastTo && mv.includes(`x${lastTo}`);
        if (!recapture && !inBook(gap)) continue;
        const san = resolve(gap, m, book);
        if (san) consider(gap, san, recapture ? 2.5 : 0.5);
      }
    }
    if (m.strong) {
      // Skipping ahead along moves already known (e.g. from the description).
      for (let n = cursor.children[0], s = 1; n && s <= 6; n = n.children[0], s++) {
        const san = resolve(n, m, book);
        if (san && n.children.some((c) => c.san === san)) consider(n, san, 2 - 0.2 * s);
      }
      // Going back: recapping a known move, or a new variation.
      for (let a = cursor.parent, s = 1; a && s <= 30; a = a.parent, s++) {
        const san = resolve(a, m, book);
        if (!san) continue;
        const known = a.children.some((c) => c.san === san);
        consider(a, san, (known ? 1 : 0.5) + (m.cue ? 2 : 0) - 0.08 * s);
      }
    }
    if (!options.length) continue;
    const best = options.reduce((a, b) => (b.score > a.score ? b : a));
    if (best.score < 1.4) continue; // nothing fits well: probably a hypothetical or a misheard word
    trace?.(
      `[${Math.round(m.t)}] ${m.piece ?? ""}${m.capture ? "x" : ""}${m.square ?? m.castle}${m.cue ? " (cue)" : ""} -> ` +
        options.map((o) => `${o.from === cursor ? "here" : `@${depth(o.from)}`}:${o.san}=${o.score.toFixed(1)}`).join(" "),
    );
    // A skipped move isn't in the tree yet: add it first.
    let from = best.from;
    if (from.parent && !from.parent.children.includes(from)) from = addMove(from.parent, from.san, m.t)!;
    // Fill in video times for moves skipped over.
    for (let n: TreeNode | null = from; n && n !== cursor && n.time == null; n = n.parent) n.time = m.t;
    cursor = addMove(from, best.san, m.t)!;
    if (cursor.time == null) cursor.time = m.t;
  }

  return treeToLines(root, 2).filter((l) => l.moves.length >= 3);
}
