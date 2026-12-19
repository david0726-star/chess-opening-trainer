// Makes book lines longer using the Lichess masters database (free, no account):
// after the moves that give an opening its name, it keeps adding the move masters
// play most often, and adds lines for the opponent's other common replies.
// Runs in the browser; Lichess asks for one request at a time, so requests go in order.
import { Chess } from "chess.js";
import { variationName } from "./moveTree";
import type { Side } from "./types";

type ExplorerMove = { uci: string; san: string; white: number; draws: number; black: number };

const games = (m: ExplorerMove) => m.white + m.draws + m.black;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const cache = new Map<string, ExplorerMove[]>();

export class ExplorerBusyError extends Error {}

async function topMoves(uci: string[]): Promise<ExplorerMove[]> {
  const key = uci.join(",");
  const hit = cache.get(key);
  if (hit) return hit;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://explorer.lichess.ovh/masters?play=${key}&moves=4&topGames=0`);
    if (res.status === 429) {
      // Too many requests: Lichess asks clients to wait a minute.
      if (attempt === 2) break;
      await sleep(attempt === 0 ? 15000 : 60000);
      continue;
    }
    if (!res.ok) throw new Error(`explorer ${res.status}`);
    const data = (await res.json()) as { moves?: ExplorerMove[] };
    const moves = (data.moves ?? []).slice().sort((a, b) => games(b) - games(a));
    cache.set(key, moves);
    return moves;
  }
  throw new ExplorerBusyError("Lichess is busy");
}

function toUci(sans: string[]): string[] | null {
  const g = new Chess();
  const out: string[] = [];
  for (const san of sans) {
    try {
      const m = g.move(san);
      out.push(m.from + m.to + (m.promotion ?? ""));
    } catch {
      return null;
    }
  }
  return out;
}

/** The moves masters played in this position, most played first, with game counts. */
export async function masterMoves(sans: string[]): Promise<{ san: string; games: number }[]> {
  const uci = toUci(sans);
  if (!uci) return [];
  const moves = await topMoves(uci);
  return moves.map((m) => ({ san: m.san, games: games(m) }));
}

/** Lichess cloud engine's best move, if it has analysed this position (common positions only). */
export async function engineMove(sans: string[]): Promise<string | null> {
  const g = new Chess();
  for (const s of sans) g.move(s);
  const res = await fetch(`https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(g.fen())}&multiPv=1`);
  if (!res.ok) return null;
  const data = (await res.json()) as { pvs?: { moves: string }[] };
  const uci = data.pvs?.[0]?.moves.split(" ")[0];
  if (!uci) return null;
  try {
    return g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }).san;
  } catch {
    return null;
  }
}

export type ExtendOptions = {
  /** Stop at this many plies (24 = move 12). */
  maxPly: number;
  /** Stop when fewer master games than this reached the position. */
  minGames: number;
  /** Extra lines for the opponent's other common replies, per named line. */
  repliesPerLine: number;
  onProgress?: (requests: number) => void;
};

export const DEFAULT_EXTEND: ExtendOptions = { maxPly: 20, minGames: 25, repliesPerLine: 2 };

type Found = { moves: string[]; branchFrom?: { base: string[]; ply: number } };

/**
 * Takes the named lines (each a list of moves) and returns longer lines, plus lines for
 * the opponent's common alternatives. Each result names which input line it came from.
 */
export async function extendLines(
  named: { name: string; moves: string[] }[],
  side: Side,
  opts: ExtendOptions = DEFAULT_EXTEND,
): Promise<{ name: string; moves: string[] }[]> {
  let requests = 0;
  const ask = async (sans: string[]) => {
    const uci = toUci(sans);
    if (!uci) return [];
    const wasCached = cache.has(uci.join(","));
    const r = await topMoves(uci);
    if (!wasCached) {
      requests++;
      opts.onProgress?.(requests);
      await sleep(120);
    }
    return r;
  };

  const extend = async (start: string[]): Promise<string[]> => {
    const moves = [...start];
    while (moves.length < opts.maxPly) {
      const cands = await ask(moves);
      const best = cands[0];
      if (!best || games(best) < opts.minGames) break;
      moves.push(best.san);
    }
    return moves;
  };

  const opponentToMove = (ply: number) => (ply % 2 === 0 ? "white" : "black") !== side;
  const out: { name: string; moves: string[] }[] = [];

  for (const line of named) {
    const main = await extend(line.moves);
    out.push({ name: line.name, moves: main });

    // The opponent's other popular replies after the named moves.
    const found: Found[] = [];
    for (let ply = line.moves.length; ply < main.length && found.length < opts.repliesPerLine; ply++) {
      if (!opponentToMove(ply)) continue;
      const cands = await ask(main.slice(0, ply));
      const total = cands.reduce((s, m) => s + games(m), 0);
      for (const alt of cands.slice(1)) {
        if (found.length >= opts.repliesPerLine) break;
        if (games(alt) < Math.max(opts.minGames * 4, total * 0.15)) continue;
        // Already one of the chosen lines (e.g. 3...Nf6 when the Two Knights is picked too).
        const start = [...main.slice(0, ply), alt.san];
        if (named.some((o) => o !== line && start.every((m, k) => o.moves[k] === m || k >= o.moves.length) && o.moves.length >= start.length)) continue;
        found.push({ moves: await extend([...main.slice(0, ply), alt.san]), branchFrom: { base: main, ply } });
      }
    }
    for (const f of found) {
      out.push({ name: `${line.name} · ${variationName(f.moves, f.branchFrom!.ply).replace(/^If /, "if ")}`, moves: f.moves });
    }
  }

  // Drop a line that is just the start of a longer one, and exact repeats.
  const keep = out.filter(
    (a, i) =>
      !out.some(
        (b, j) =>
          j !== i &&
          b.moves.length >= a.moves.length &&
          a.moves.every((m, k) => b.moves[k] === m) &&
          (b.moves.length > a.moves.length || j < i),
      ),
  );
  return keep;
}
