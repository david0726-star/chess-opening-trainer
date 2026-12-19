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
    idea: "White gives up the queen: if Black takes it, Bxf7+ and Nd5 is checkmate.",
  },
  {
    name: "Scholar's Mate",
    line: "e4 e5 Bc4 Nc6 Qh5 Nf6? Qxf7#",
    idea: "The queen and bishop both hit f7, the weakest square near Black's king. Nf6 doesn't defend it.",
  },
  {
    name: "Blackburne Shilling Gambit",
    line: "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5? Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#",
    idea: "Taking on e5 looks free, but the queen comes to g5 and g2, and Nf3 ends it with a smothered-style mate.",
  },
  {
    name: "Stafford Gambit trap",
    line: "e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5 Bg5? Nxe4 Bxd8 Bxf2+ Ke2 Bg4#",
    idea: "Pinning the knight to the queen fails: Black gives the queen and mates with two bishops and a knight.",
  },
  {
    name: "Petrov's Defense: Nxe4 trap",
    line: "e4 e5 Nf3 Nf6 Nxe5 Nxe4? Qe2 Nf6? Nc6+ Qe7 Nxe7 Bxe7",
    idea: "After Qe2, the knight moves with a discovered check (Nc6+) and attacks Black's queen.",
  },
  {
    name: "Damiano Defense refutation",
    line: "e4 e5 Nf3 f6? Nxe5 fxe5 Qh5+ g6 Qxe5+ Qe7 Qxh8",
    idea: "...f6 weakens the king. White sacrifices the knight, then the queen checks and wins the rook on h8.",
  },
  {
    name: "Englund Gambit trap",
    line: "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3? Bb4 Qd2 Bxc3 Qxc3 Qc1#",
    idea: "Black's queen grabs b2, and when White tries to trap it, Black wins with a back-rank checkmate on c1.",
  },
  {
    name: "Elephant Trap",
    line: "d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5? Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8",
    idea: "The d5 pawn looks loose, but if White takes it, Black lets the queen go and wins a whole piece back with Bb4+.",
  },
  {
    name: "Lasker Trap",
    line: "d4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4? exf2+ Ke2 fxg1=N+",
    idea: "Taking the bishop lets the pawn run all the way and promote to a knight with check.",
  },
  {
    name: "Kieninger Trap",
    line: "d4 Nf6 c4 e5 dxe5 Ng4 Nf3 Nc6 Bf4 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4? Nd3#",
    idea: "Taking the bishop opens a smothered mate: the king is boxed in by its own pieces and Nd3 is checkmate.",
  },
  {
    name: "Caro-Kann smothered mate",
    line: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6? Nd6#",
    idea: "With the queen on e2 the e-pawn is pinned in place, so Nd6 is a smothered checkmate.",
  },
  {
    name: "French Defense: Nxd4 trap",
    line: "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4? Bb5+ Kd8 Qxd4",
    idea: "Taking on d4 twice walks into Bb5+, which uncovers White's queen onto Black's queen on d4.",
  },
  {
    name: "Siberian Trap",
    line: "e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3? Nd4 Nxd4 Qh2#",
    idea: "The queen and knight aim at h2. Nd4 attacks White's queen, and when White takes it, Qh2 is checkmate.",
  },
  {
    name: "Mortimer Trap",
    line: "e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Ne7 Nxe5? c6 Ba4 Qa5+ c3 Qxe5",
    idea: "The e5 pawn is bait: ...c6 chases the bishop, then Qa5+ checks the king and wins the knight.",
  },
  {
    name: "Dutch Defense: Bg6 mate",
    line: "d4 f5 Bg5 h6 Bh4 g5 Bg3 f4 e3 h5 Bd3 Rh6? Qxh5+ Rxh5 Bg6#",
    idea: "Black's king has no pawns in front of it. White gives the queen to open the way for Bg6 checkmate.",
  },
  {
    name: "From's Gambit: Qh4+ trap",
    line: "f4 e5 fxe5 d6 exd6 Bxd6 Nc3? Qh4+ g3 Qxg3+ hxg3 Bxg3#",
    idea: "After f4, the diagonal to White's king is open. Qh4+ and the bishop on g3 give checkmate.",
  },
  {
    name: "Fool's Mate",
    line: "f3 e5 g4? Qh4#",
    idea: "Moving the f- and g-pawns opens the diagonal to the king: Qh4 is checkmate in two moves.",
  },
  {
    name: "Magnus Smith Trap",
    line: "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Bc4 g6? Nxc6 bxc6 e5 dxe5 Bxf7+ Kxf7 Qxd8",
    idea: "After e5, the bishop sacrifice on f7 pulls Black's king away and White's queen takes on d8.",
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
  notes[t.mistakePly] = "❌ This is the mistake that falls into the trap.";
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
