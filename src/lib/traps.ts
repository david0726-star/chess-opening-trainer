// Famous opening traps. Each line marks the losing mistake with "?". A trap appears
// under every opening whose moves it starts with (so the Légal Trap shows up under
// the Philidor Defense and the King's Knight Opening). Every trap is checked by
// checkTrap() (legal moves, ends in mate or a clear material win).
import { Chess } from "chess.js";
import type { OpeningLine, Side } from "./types";

export type Trap = {
  name: string;
  /** Moves from the start, with the opponent's mistake marked "?". */
  line: string;
  /** What happens, shown on the last move. */
  idea: string;
};

export const TRAPS: Trap[] = [
  {
    name: "Légal Trap",
    line: "e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6? Nxe5 Bxd1 Bxf7+ Ke7 Nd5#",
    idea: "白方棄后：黑方一吃，白方就用 Bxf7+ 和 Nd5 將死。",
  },
  {
    name: "Scholar's Mate",
    line: "e4 e5 Bc4 Nc6 Qh5 Nf6? Qxf7#",
    idea: "后和象同時攻擊 f7，這是黑王附近最弱的格子。Nf6 並沒有守住它。",
  },
  {
    name: "Blackburne Shilling Gambit",
    line: "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5? Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#",
    idea: "e5 兵看起來可以白吃，但黑后會走到 g5 再吃 g2，最後用 Nf3 悶殺。",
  },
  {
    name: "Stafford Gambit trap",
    line: "e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5 Bg5? Nxe4 Bxd8 Bxf2+ Ke2 Bg4#",
    idea: "用象牽制馬行不通：黑方棄后，再用雙象和馬將死白王。",
  },
  {
    name: "Petrov's Defense: Nxe4 trap",
    line: "e4 e5 Nf3 Nf6 Nxe5 Nxe4? Qe2 Nf6? Nc6+ Qe7 Nxe7 Bxe7",
    idea: "走 Qe2 之後，白馬用 Nc6+ 閃將，同時攻擊黑后。",
  },
  {
    name: "Damiano Defense refutation",
    line: "e4 e5 Nf3 f6? Nxe5 fxe5 Qh5+ g6 Qxe5+ Qe7 Qxh8",
    idea: "...f6 削弱了王的防守。白方先棄馬，再用后將軍，吃掉 h8 的車。",
  },
  {
    name: "Englund Gambit trap",
    line: "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3? Bb4 Qd2 Bxc3 Qxc3 Qc1#",
    idea: "黑后吃掉 b2 兵。白方想抓死黑后，反而在 c1 被底線將死。",
  },
  {
    name: "Elephant Trap",
    line: "d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5? Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8",
    idea: "d5 兵看起來可以吃，但白方一吃，黑方就先讓白方吃后，再用 Bb4+ 把后贏回來，最後多一個子。",
  },
  {
    name: "Lasker Trap",
    line: "d4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4? exf2+ Ke2 fxg1=N+",
    idea: "白方吃了象，黑兵就能一路衝到底，升變成馬並且將軍。",
  },
  {
    name: "Kieninger Trap",
    line: "d4 Nf6 c4 e5 dxe5 Ng4 Nf3 Nc6 Bf4 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4? Nd3#",
    idea: "白方吃了象就會被悶殺：白王被自己的子困住，黑方走 Nd3 將死。",
  },
  {
    name: "Caro-Kann smothered mate",
    line: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6? Nd6#",
    idea: "白后在 e2 牽制住 e7 兵，所以它不能吃馬，Nd6 就是悶殺。",
  },
  {
    name: "French Defense: Nxd4 trap",
    line: "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4? Bb5+ Kd8 Qxd4",
    idea: "在 d4 連吃兩次會遇到 Bb5+：象離開後，白后就攻擊到 d4 的黑后。",
  },
  {
    name: "Siberian Trap",
    line: "e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3? Nd4 Nxd4 Qh2#",
    idea: "黑后和馬都瞄準 h2。Nd4 攻擊白后，白方一吃馬，Qh2 就將死。",
  },
  {
    name: "Mortimer Trap",
    line: "e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Ne7 Nxe5? c6 Ba4 Qa5+ c3 Qxe5",
    idea: "e5 兵是誘餌：...c6 先趕象，再用 Qa5+ 將軍，吃掉 e5 的馬。",
  },
  {
    name: "Dutch Defense: Bg6 mate",
    line: "d4 f5 Bg5 h6 Bh4 g5 Bg3 f4 e3 h5 Bd3 Rh6? Qxh5+ Rxh5 Bg6#",
    idea: "黑王旁邊已經沒有兵保護。白方棄后打開線路，再走 Bg6 將死。",
  },
  {
    name: "From's Gambit: Qh4+ trap",
    line: "f4 e5 fxe5 d6 exd6 Bxd6 Nc3? Qh4+ g3 Qxg3+ hxg3 Bxg3#",
    idea: "走了 f4，通往白王的斜線就打開了。黑方先走 Qh4+，最後用象在 g3 將死。",
  },
  {
    name: "Fool's Mate",
    line: "f3 e5 g4? Qh4#",
    idea: "走動 f 兵和 g 兵，打開了通往王的斜線：黑方第二步 Qh4 就將死。",
  },
  {
    name: "Magnus Smith Trap",
    line: "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Bc4 g6? Nxc6 bxc6 e5 dxe5 Bxf7+ Kxf7 Qxd8",
    idea: "走 e5 之後，白方在 f7 棄象引開黑王，再用后吃掉 d8 的黑后。",
  },
];

export type ParsedTrap = Trap & { moves: string[]; mistakePly: number; trapper: Side };

/** Moves without the "?" marks, where the (first) mistake is, and who sets the trap. */
export function parseTrap(t: Trap): ParsedTrap {
  const tokens = t.line.split(" ");
  const mistakePly = tokens.findIndex((m) => m.endsWith("?"));
  const moves = tokens.map((m) => m.replace(/\?+$/, ""));
  // The trap is set by the side that did NOT make the mistake.
  const trapper: Side = mistakePly % 2 === 0 ? "black" : "white";
  return { ...t, moves, mistakePly, trapper };
}

export const ALL_TRAPS = TRAPS.map(parseTrap);

/** Traps that start with these moves (so they can happen in this opening). */
export function trapsFor(moves: string[]): ParsedTrap[] {
  return ALL_TRAPS.filter((t) => t.moves.length > moves.length && moves.every((m, i) => t.moves[i] === m));
}

/** A trap as a practice line, played from the side that sets it. */
export function trapLine(t: ParsedTrap, id: string): OpeningLine {
  const notes = t.moves.map(() => "");
  notes[t.mistakePly] = "❌ 這步是錯誤，會掉進陷阱。";
  notes[t.moves.length - 1] = `🪤 ${t.idea}`;
  return {
    id,
    name: `🪤 ${t.name}`,
    side: t.trapper,
    moves: t.moves,
    moveNotes: notes,
    moveTimes: t.moves.map(() => null),
  };
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function material(fen: string, color: "w" | "b"): number {
  let total = 0;
  for (const ch of fen.split(" ")[0]) {
    const lower = ch.toLowerCase();
    if (!(lower in VALUE)) continue;
    const isWhite = ch !== lower;
    total += (isWhite === (color === "w") ? 1 : -1) * VALUE[lower];
  }
  return total;
}

/** For tests: every move legal, and the trap ends in mate or the trapper at least 2 points up. */
export function checkTrap(t: ParsedTrap): string | null {
  const g = new Chess();
  for (const m of t.moves) {
    try {
      g.move(m);
    } catch {
      return `illegal move ${m}`;
    }
  }
  if (t.mistakePly < 0) return "no mistake marked";
  if (g.isCheckmate()) {
    const loser = g.turn() === "w" ? "white" : "black";
    return loser === t.trapper ? "the trapper gets mated" : null;
  }
  const gain = material(g.fen(), t.trapper === "white" ? "w" : "b");
  return gain >= 2 ? null : `trapper only +${gain}`;
}
