// The built-in coach: explains a move by looking at what it actually does on the
// board (develops, attacks, defends, pins, castles...). No AI and no internet needed.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

const NAME: Record<PieceSymbol, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const CENTRE: Square[] = ["d4", "e4", "d5", "e5"];
const FILES = "abcdefgh";

const other = (c: Color): Color => (c === "w" ? "b" : "w");
const sideName = (c: Color) => (c === "w" ? "White" : "Black");

/** The part of a FEN that identifies a position (used to look up opening names). */
export const positionKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

/** A copy of the position with the other side to move, so we can ask what its pieces could do. */
function withTurn(fen: string, turn: Color): Chess | null {
  const parts = fen.split(" ");
  if (parts[1] === turn) return new Chess(fen);
  parts[1] = turn;
  parts[3] = "-";
  try {
    return new Chess(parts.join(" "));
  } catch {
    return null;
  }
}

function pieceSquares(game: Chess, color: Color): { sq: Square; type: PieceSymbol }[] {
  const out: { sq: Square; type: PieceSymbol }[] = [];
  game.board().forEach((row) =>
    row.forEach((p) => {
      if (p && p.color === color) out.push({ sq: p.square, type: p.type });
    }),
  );
  return out;
}

function mobility(game: Chess | null, sq: Square): number {
  if (!game) return 0;
  return game.moves({ square: sq, verbose: true }).length;
}

const list = (items: string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Finds an enemy piece pinned by a bishop, rook or queen standing on `from`. */
function findPin(game: Chess, from: Square, type: PieceSymbol, color: Color): string | null {
  const dirs: [number, number][] = [];
  if (type === "b" || type === "q") dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (type === "r" || type === "q") dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  const f0 = FILES.indexOf(from[0]);
  const r0 = Number(from[1]);
  for (const [df, dr] of dirs) {
    let first: { sq: Square; type: PieceSymbol } | null = null;
    for (let i = 1; i < 8; i++) {
      const f = f0 + df * i;
      const r = r0 + dr * i;
      if (f < 0 || f > 7 || r < 1 || r > 8) break;
      const sq = `${FILES[f]}${r}` as Square;
      const p = game.get(sq);
      if (!p) continue;
      if (p.color === color) break;
      if (!first) {
        first = { sq, type: p.type };
        continue;
      }
      if ((p.type === "k" || (p.type === "q" && first.type !== "q")) && VALUE[first.type] < VALUE[p.type]) {
        return p.type === "k"
          ? `Pins the ${NAME[first.type]} on ${first.sq} to the king, so it isn't allowed to move.`
          : `Pins the ${NAME[first.type]} on ${first.sq} to the queen behind it. If it moves, the queen is exposed.`;
      }
      break;
    }
  }
  return null;
}

export type Coaching = {
  /** Up to three short explanations, most important first. */
  ideas: string[];
  /** The opening's name if this move reaches a named position. */
  openingName: string | null;
};

export function coachMove(moves: string[], ply: number, openings?: Record<string, string> | null): Coaching {
  const game = new Chess();
  let prevMove: Move | null = null;
  for (let i = 0; i < ply; i++) prevMove = game.move(moves[i]);
  const before = new Chess(game.fen());
  const mv = game.move(moves[ply]);
  const after = game;
  const me = mv.color;
  const them = other(me);
  const piece = NAME[mv.piece];
  const ideas: string[] = [];

  if (after.isCheckmate()) {
    return { ideas: ["Checkmate! The game is over."], openingName: null };
  }

  // Castling
  if (mv.isKingsideCastle() || mv.isQueensideCastle()) {
    ideas.push(
      `Castles ${mv.isKingsideCastle() ? "kingside" : "queenside"}: the king tucks away to safety and the rook comes towards the centre.`,
    );
  }

  // Captures
  if (mv.captured) {
    const cap = NAME[mv.captured];
    const defended = after.attackers(mv.to, them).length > 0;
    if (prevMove?.captured && prevMove.to === mv.to) {
      ideas.push(`Recaptures on ${mv.to}, winning the material back.`);
    } else if (mv.isEnPassant()) {
      ideas.push(`Captures the pawn en passant: a special pawn capture that's only allowed right after the pawn moved two squares.`);
    } else if (!defended) {
      ideas.push(`Wins the ${cap} on ${mv.to}. Nothing can take back.`);
    } else if (VALUE[mv.piece] > VALUE[mv.captured]) {
      ideas.push(
        `Takes the ${cap} on ${mv.to} even though the ${piece} can be captured back. That gives up material, so it's a sacrifice with a follow-up in mind.`,
      );
    } else if (VALUE[mv.piece] === VALUE[mv.captured]) {
      ideas.push(`Trades on ${mv.to}: ${piece} for ${cap}.`);
    } else {
      ideas.push(`Captures the ${cap} on ${mv.to} with a cheaper piece, coming out ahead even if it's taken back.`);
    }
  }
  if (mv.isPromotion()) ideas.push(`Promotes the pawn to a ${NAME[mv.promotion ?? "q"]}.`);

  // Check
  if (after.isCheck()) ideas.push(`Gives check, so ${sideName(them)} must deal with the king before anything else.`);

  // Attacks on enemy pieces from the moved piece
  const targets: { sq: Square; type: PieceSymbol; why: string }[] = [];
  for (const t of pieceSquares(after, them)) {
    if (t.type === "k") continue;
    if (!after.attackers(t.sq, me).includes(mv.to)) continue;
    if (before.attackers(t.sq, me).includes(mv.from) && mv.piece !== "p") continue; // already attacked it
    const defended = after.attackers(t.sq, them).length > 0;
    if (VALUE[t.type] > VALUE[mv.piece]) targets.push({ sq: t.sq, type: t.type, why: "worth more than the attacker" });
    else if (!defended) targets.push({ sq: t.sq, type: t.type, why: "not defended" });
  }
  if (targets.length >= 2) {
    targets.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
    ideas.push(
      `Attacks two targets at once (a fork): ${list(targets.map((t) => `the ${NAME[t.type]} on ${t.sq}`))}.`,
    );
  } else if (targets.length === 1) {
    const t = targets[0];
    ideas.push(
      mv.piece === "p"
        ? `Attacks the ${NAME[t.type]} on ${t.sq} with a pawn, so it has to move away.`
        : `Attacks the ${NAME[t.type]} on ${t.sq}, which is ${t.why}.`,
    );
  }

  // The classic weak f7 / f2 pawn
  const weak = me === "w" ? "f7" : "f2";
  const weakPiece = after.get(weak);
  if (
    weakPiece?.type === "p" &&
    weakPiece.color === them &&
    after.attackers(weak, me).includes(mv.to) &&
    !before.attackers(weak, me).includes(mv.from)
  ) {
    const defenders = after.attackers(weak, them);
    if (defenders.length === 1 && after.get(defenders[0])?.type === "k") {
      ideas.push(`Aims at the ${weak} pawn, which only the king defends. It's a classic weak spot early in the game.`);
    }
  }

  // Pins
  if (mv.piece === "b" || mv.piece === "r" || mv.piece === "q") {
    const pin = findPin(after, mv.to, mv.piece, me);
    if (pin) ideas.push(pin);
  }

  // Getting out of danger
  if (!mv.captured && mv.piece !== "k" && before.attackers(mv.from, them).length > 0) {
    const attackers = before.attackers(mv.from, them).map((s) => before.get(s)!.type);
    const wasDefended = withTurn(before.fen(), them)?.attackers(mv.from, me).length ?? 0;
    const threatened = !wasDefended || attackers.some((a) => VALUE[a] < VALUE[mv.piece]);
    if (threatened && after.attackers(mv.to, them).length === 0) {
      ideas.push(`Moves the ${piece} out of danger: it was being attacked on ${mv.from}.`);
    }
  }

  // Defending a piece that was hanging
  for (const own of pieceSquares(after, me)) {
    if (own.sq === mv.to || own.type === "k") continue;
    if (after.attackers(own.sq, them).length === 0) continue;
    const nowDefenders = after.attackers(own.sq, me);
    if (nowDefenders.includes(mv.to) && before.attackers(own.sq, me).length === 0) {
      ideas.push(`Defends the ${NAME[own.type]} on ${own.sq}, which was under attack.`);
      break;
    }
  }

  // Opening principles
  const homeRank = me === "w" ? "1" : "8";
  if ((mv.piece === "n" || mv.piece === "b") && mv.from[1] === homeRank && !mv.captured) {
    ideas.push(`Develops the ${piece}: gets it off the back rank and into the game.`);
  }
  if (mv.piece === "p" && !mv.captured && CENTRE.includes(mv.to)) {
    ideas.push(`Puts a pawn in the centre, grabbing space and giving the pieces room to come out.`);
  } else if (mv.piece === "p" && !mv.captured && ["c4", "c5", "f4", "f5"].includes(mv.to)) {
    ideas.push(`Pushes the ${mv.to[0]}-pawn to fight for the centre from the side.`);
  }
  const controls = CENTRE.filter((sq) => sq !== mv.to && after.attackers(sq, me).includes(mv.to));
  if (controls.length && mv.piece !== "p" && mv.piece !== "k") {
    ideas.push(`From ${mv.to} the ${piece} controls ${list(controls)} in the centre.`);
  }

  // Supporting own centre pawns
  if (mv.piece === "p") {
    const supported = CENTRE.filter((sq) => {
      const p = after.get(sq);
      return (
        p?.type === "p" &&
        p.color === me &&
        sq !== mv.to &&
        after.attackers(sq, me).includes(mv.to)
      );
    });
    if (supported.length) ideas.push(`Supports the pawn on ${list(supported)}, making the centre more solid.`);
  }

  // Opening lines for other pieces (e.g. a pawn move that frees a bishop)
  if (mv.piece === "p") {
    const beforeMe = withTurn(before.fen(), me);
    const afterMe = withTurn(after.fen(), me);
    const freed = pieceSquares(after, me)
      .filter((p) => (p.type === "b" || p.type === "q") && p.sq !== mv.to)
      .filter((p) => mobility(afterMe, p.sq) - mobility(beforeMe, p.sq) >= 2)
      .map((p) => `the ${NAME[p.type]} on ${p.sq}`);
    if (freed.length) ideas.push(`Opens a path for ${list(freed)}.`);
  }

  // Fianchetto
  if (mv.piece === "b" && ["g2", "b2", "g7", "b7"].includes(mv.to) && mv.from[1] === homeRank) {
    ideas.push(`Fianchettoes the bishop: from ${mv.to} it aims down the long diagonal at the centre.`);
  }

  // Preparing to castle
  const kingHome = me === "w" ? "e1" : "e8";
  if (before.get(kingHome as Square)?.type === "k" && !mv.isKingsideCastle() && !mv.isQueensideCastle()) {
    const r = homeRank;
    const kingsideClear = (g: Chess) => !g.get(`f${r}` as Square) && !g.get(`g${r}` as Square);
    const rights = after.fen().split(" ")[2];
    const hasRight = rights.includes(me === "w" ? "K" : "k");
    if (hasRight && kingsideClear(after) && !kingsideClear(before)) {
      ideas.push(`Clears the way to castle kingside soon.`);
    }
  }

  // Warnings
  if (mv.piece === "q" && !mv.captured && ply < 10 && !after.isCheck()) {
    ideas.push(`Brings the queen out early. She's active, but the opponent may gain time by attacking her.`);
  }
  if (mv.piece === "k" && !mv.isKingsideCastle() && !mv.isQueensideCastle() && ply < 30) {
    ideas.push(`Moves the king, which gives up the right to castle.`);
  }

  if (!ideas.length) {
    ideas.push(
      mv.piece === "p"
        ? `A pawn move that gains space and changes which squares each side controls.`
        : `Improves the ${piece}, moving it to a more useful square.`,
    );
  }

  // Opening name, if this move reaches a named position with a new name
  let openingName: string | null = null;
  if (openings) {
    const name = openings[positionKey(after.fen())];
    const prevName = openings[positionKey(before.fen())];
    if (name && name !== prevName) openingName = name;
  }

  return { ideas: ideas.slice(0, 3), openingName };
}

/** The most specific opening name reached anywhere in a list of moves. */
export function detectOpening(moves: string[], openings: Record<string, string> | null): string | null {
  if (!openings) return null;
  const game = new Chess();
  let found: string | null = null;
  for (const m of moves) {
    try {
      game.move(m);
    } catch {
      break;
    }
    found = openings[positionKey(game.fen())] ?? found;
  }
  return found;
}
