// The built-in coach: explains a move by looking at what it actually does on the
// board (develops, attacks, defends, pins, castles...). No AI and no internet needed.
// The explanations are in Traditional Chinese, with the same chess terms as the lesson notes.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

const NAME: Record<PieceSymbol, string> = { p: "兵", n: "馬", b: "象", r: "車", q: "后", k: "王" };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const CENTRE: Square[] = ["d4", "e4", "d5", "e5"];
const FILES = "abcdefgh";

const other = (c: Color): Color => (c === "w" ? "b" : "w");
const sideName = (c: Color) => (c === "w" ? "白方" : "黑方");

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
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join("、")} 和 ${items[items.length - 1]}`;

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
          ? `把 ${first.sq} 的${NAME[first.type]}牽制在王前面，不能離開這條線。`
          : `牽制 ${first.sq} 的${NAME[first.type]}，它的後面就是后。它一離開，后就會被攻擊。`;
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
    return { ideas: ["將死！對局結束。"], openingName: null };
  }

  // Castling
  if (mv.isKingsideCastle() || mv.isQueensideCastle()) {
    ideas.push(
      `${mv.isKingsideCastle() ? "短易位" : "長易位"}：王走到安全的地方，車也往中心靠近。`,
    );
  }

  // Captures
  if (mv.captured) {
    const cap = NAME[mv.captured];
    const defended = after.attackers(mv.to, them).length > 0;
    if (prevMove?.captured && prevMove.to === mv.to) {
      ideas.push(`在 ${mv.to} 吃回來，把子力拿回來。`);
    } else if (mv.isEnPassant()) {
      ideas.push(`吃過路兵：對方的兵剛走兩格時，才能用這種特殊的吃法。`);
    } else if (!defended) {
      ideas.push(`吃掉 ${mv.to} 的${cap}，對方沒有子可以吃回來。`);
    } else if (VALUE[mv.piece] > VALUE[mv.captured]) {
      ideas.push(
        `用${piece}吃 ${mv.to} 的${cap}，雖然會被吃回來。這是棄子，要靠後續的走法得到補償。`,
      );
    } else if (VALUE[mv.piece] === VALUE[mv.captured]) {
      ideas.push(`在 ${mv.to} 兌換：用${piece}換${cap}。`);
    } else {
      ideas.push(`用價值較低的${piece}吃掉 ${mv.to} 的${cap}，就算被吃回來也划算。`);
    }
  }
  if (mv.isPromotion()) ideas.push(`兵升變成${NAME[mv.promotion ?? "q"]}。`);

  // Check
  if (after.isCheck()) ideas.push(`將軍，${sideName(them)}必須先處理王的安全。`);

  // Attacks on enemy pieces from the moved piece
  const targets: { sq: Square; type: PieceSymbol; why: string }[] = [];
  for (const t of pieceSquares(after, them)) {
    if (t.type === "k") continue;
    if (!after.attackers(t.sq, me).includes(mv.to)) continue;
    if (before.attackers(t.sq, me).includes(mv.from) && mv.piece !== "p") continue; // already attacked it
    const defended = after.attackers(t.sq, them).length > 0;
    if (VALUE[t.type] > VALUE[mv.piece]) targets.push({ sq: t.sq, type: t.type, why: "它的價值比攻擊它的子更高" });
    else if (!defended) targets.push({ sq: t.sq, type: t.type, why: "它沒有子保護" });
  }
  if (targets.length >= 2) {
    targets.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
    ideas.push(
      `同時攻擊多個目標（捉雙）：${list(targets.map((t) => `${t.sq} 的${NAME[t.type]}`))}。`,
    );
  } else if (targets.length === 1) {
    const t = targets[0];
    ideas.push(
      mv.piece === "p"
        ? `用兵攻擊 ${t.sq} 的${NAME[t.type]}，逼它離開。`
        : `攻擊 ${t.sq} 的${NAME[t.type]}，${t.why}。`,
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
      ideas.push(`瞄準 ${weak} 兵。它只有王在保護，是開局常見的弱點。`);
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
      ideas.push(`${piece}離開危險：它在 ${mv.from} 正受到攻擊。`);
    }
  }

  // Defending a piece that was hanging
  for (const own of pieceSquares(after, me)) {
    if (own.sq === mv.to || own.type === "k") continue;
    if (after.attackers(own.sq, them).length === 0) continue;
    const nowDefenders = after.attackers(own.sq, me);
    if (nowDefenders.includes(mv.to) && before.attackers(own.sq, me).length === 0) {
      ideas.push(`保護 ${own.sq} 受到攻擊的${NAME[own.type]}。`);
      break;
    }
  }

  // Opening principles
  const homeRank = me === "w" ? "1" : "8";
  if ((mv.piece === "n" || mv.piece === "b") && mv.from[1] === homeRank && !mv.captured) {
    ideas.push(`出子：讓${piece}離開底線，投入戰鬥。`);
  }
  if (mv.piece === "p" && !mv.captured && CENTRE.includes(mv.to)) {
    ideas.push(`用兵佔領中心，爭取空間，也方便其他子出動。`);
  } else if (mv.piece === "p" && !mv.captured && ["c4", "c5", "f4", "f5"].includes(mv.to)) {
    ideas.push(`推進 ${mv.to[0]} 兵，從側面爭奪中心。`);
  }
  const controls = CENTRE.filter((sq) => sq !== mv.to && after.attackers(sq, me).includes(mv.to));
  if (controls.length && mv.piece !== "p" && mv.piece !== "k") {
    ideas.push(`${piece}在 ${mv.to} 控制中心的 ${list(controls)}。`);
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
    if (supported.length) ideas.push(`支援 ${list(supported)} 的兵，讓中心更穩固。`);
  }

  // Opening lines for other pieces (e.g. a pawn move that frees a bishop)
  if (mv.piece === "p") {
    const beforeMe = withTurn(before.fen(), me);
    const afterMe = withTurn(after.fen(), me);
    const freed = pieceSquares(after, me)
      .filter((p) => (p.type === "b" || p.type === "q") && p.sq !== mv.to)
      .filter((p) => mobility(afterMe, p.sq) - mobility(beforeMe, p.sq) >= 2)
      .map((p) => `${p.sq} 的${NAME[p.type]}`);
    if (freed.length) ideas.push(`幫 ${list(freed)}打開線路。`);
  }

  // Fianchetto
  if (mv.piece === "b" && ["g2", "b2", "g7", "b7"].includes(mv.to) && mv.from[1] === homeRank) {
    ideas.push(`側翼出象：象在 ${mv.to} 沿著長斜線瞄準中心。`);
  }

  // Preparing to castle
  const kingHome = me === "w" ? "e1" : "e8";
  if (before.get(kingHome as Square)?.type === "k" && !mv.isKingsideCastle() && !mv.isQueensideCastle()) {
    const r = homeRank;
    const kingsideClear = (g: Chess) => !g.get(`f${r}` as Square) && !g.get(`g${r}` as Square);
    const rights = after.fen().split(" ")[2];
    const hasRight = rights.includes(me === "w" ? "K" : "k");
    if (hasRight && kingsideClear(after) && !kingsideClear(before)) {
      ideas.push(`清出位置，準備短易位。`);
    }
  }

  // Warnings
  if (mv.piece === "q" && !mv.captured && ply < 10 && !after.isCheck()) {
    ideas.push(`提早出后。后雖然很活躍，但對方可能會攻擊它來爭取時間。`);
  }
  if (mv.piece === "k" && !mv.isKingsideCastle() && !mv.isQueensideCastle() && ply < 30) {
    ideas.push(`走動王，之後就不能再易位了。`);
  }

  if (!ideas.length) {
    ideas.push(
      mv.piece === "p"
        ? `用兵爭取空間，也改變雙方控制的格子。`
        : `調整${piece}的位置，讓它發揮更大的作用。`,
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
