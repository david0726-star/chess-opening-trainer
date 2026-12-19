// A tree of moves: the main line plus every variation branching off it.
import { Chess } from "chess.js";

export type TreeNode = {
  san: string;
  fen: string; // position after this move
  time: number | null;
  note: string;
  children: TreeNode[];
  parent: TreeNode | null;
};

/** One playable line pulled out of a tree. */
export type FoundLine = {
  name: string;
  moves: string[];
  moveNotes: string[];
  moveTimes: (number | null)[];
  /** Index of the first move that differs from the lines before it (0 for the first line). */
  branchPly: number;
  side?: "white" | "black";
};

/** "If Black plays 3...Nf6" */
export function variationName(moves: string[], ply: number): string {
  const san = moves[ply];
  if (!san) return "Variation";
  const num = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? `If White plays ${num}.${san}` : `If Black plays ${num}...${san}`;
}

export function newRoot(fen = new Chess().fen()): TreeNode {
  return { san: "", fen, time: null, note: "", children: [], parent: null };
}

/** Adds a move after `node` (or reuses the existing child with the same move). Returns null if illegal. */
export function addMove(node: TreeNode, move: string, time: number | null = null): TreeNode | null {
  const game = new Chess(node.fen);
  let san: string;
  try {
    san = game.move(move).san;
  } catch {
    return null;
  }
  const existing = node.children.find((c) => c.san === san);
  if (existing) return existing;
  const child: TreeNode = { san, fen: game.fen(), time, note: "", children: [], parent: node };
  node.children.push(child);
  return child;
}

export function isLegal(node: TreeNode, move: string): string | null {
  try {
    return new Chess(node.fen).move(move).san;
  } catch {
    return null;
  }
}

export function depth(node: TreeNode): number {
  let d = 0;
  for (let n = node; n.parent; n = n.parent) d++;
  return d;
}

/**
 * Turns a tree into lines: the first line follows the first choice at every move,
 * then each other branch becomes its own line (repeating the shared moves).
 * Branches adding fewer than `minNewPlies` moves are dropped as noise.
 */
export function treeToLines(root: TreeNode, minNewPlies = 1): FoundLine[] {
  const lines: FoundLine[] = [];
  const walk = (node: TreeNode, path: TreeNode[], branchPly: number) => {
    if (!node.children.length) {
      if (path.length === 0) return;
      if (lines.length > 0 && path.length - branchPly < minNewPlies) return;
      lines.push({
        name: "",
        moves: path.map((n) => n.san),
        moveNotes: path.map((n) => n.note),
        moveTimes: path.map((n) => n.time),
        branchPly,
      });
      return;
    }
    node.children.forEach((child, i) => walk(child, [...path, child], i === 0 ? branchPly : path.length));
  };
  walk(root, [], 0);
  return lines;
}
