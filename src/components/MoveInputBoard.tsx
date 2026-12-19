"use client";
import { Chess, type Square } from "chess.js";
import { useState } from "react";
import { Chessboard } from "react-chessboard";
import type { Side } from "@/lib/types";

export type Arrow = { from: string; to: string; color?: string };

type Props = {
  fen: string;
  orientation: Side;
  /** Which colour's pieces may be moved: "w", "b", "any" or "none". */
  movable: "w" | "b" | "any" | "none";
  /** Called with a legal move. Return true to accept it. */
  onMove?: (from: string, to: string) => boolean;
  arrows?: Arrow[];
  lastMove?: { from: string; to: string } | null;
  flash?: "good" | "bad" | null;
};

export const GREEN_ARROW = "rgba(16, 185, 129, 0.85)";
export const ORANGE_ARROW = "rgba(249, 115, 22, 0.8)";

/** A chessboard you can move on by dragging or by tapping a piece then a square. */
export default function MoveInputBoard({ fen, orientation, movable, onMove, arrows = [], lastMove, flash }: Props) {
  const [selected, setSelected] = useState<{ square: Square; fen: string } | null>(null);
  // Forget the selection when the position changes.
  const sel = selected && selected.fen === fen ? selected.square : null;
  const turn = fen.split(" ")[1] as "w" | "b";
  const canMove = movable !== "none" && (movable === "any" || movable === turn);

  const isLegal = (from: string, to: string) => {
    try {
      new Chess(fen).move({ from, to, promotion: "q" });
      return true;
    } catch {
      return false;
    }
  };

  const attempt = (from: string, to: string) => {
    setSelected(null);
    if (!canMove || !onMove || !isLegal(from, to)) return false;
    return onMove(from, to);
  };

  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = { backgroundColor: "rgba(255, 214, 10, 0.35)" };
    squareStyles[lastMove.to] = { backgroundColor: "rgba(255, 214, 10, 0.45)" };
  }
  if (sel) {
    squareStyles[sel] = { backgroundColor: "rgba(56, 189, 248, 0.55)" };
    for (const m of new Chess(fen).moves({ square: sel, verbose: true })) {
      squareStyles[m.to] = {
        ...squareStyles[m.to],
        backgroundImage: "radial-gradient(circle, rgba(0,0,0,0.25) 22%, transparent 24%)",
      };
    }
  }

  return (
    <div
      className={`rounded-lg overflow-hidden ring-4 transition-colors ${
        flash === "good" ? "ring-emerald-500" : flash === "bad" ? "ring-rose-500 animate-shake" : "ring-transparent"
      }`}
    >
      <Chessboard
        options={{
          position: fen,
          boardOrientation: orientation,
          allowDrawingArrows: false,
          arrows: arrows.map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color ?? GREEN_ARROW })),
          squareStyles,
          darkSquareStyle: { backgroundColor: "#769656" },
          lightSquareStyle: { backgroundColor: "#eeeed2" },
          canDragPiece: ({ piece }) => canMove && piece.pieceType[0] === turn,
          onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? attempt(sourceSquare, targetSquare) : false),
          onSquareClick: ({ square, piece }) => {
            if (!canMove) return;
            const own = piece && piece.pieceType[0] === turn;
            if (sel && !own) {
              attempt(sel, square);
              return;
            }
            if (own) setSelected(sel === square ? null : { square: square as Square, fen });
          },
        }}
      />
    </div>
  );
}

/** Returns the from/to squares of a move written in standard notation. */
export function moveSquares(fen: string, san: string): { from: string; to: string } | null {
  try {
    const m = new Chess(fen).move(san);
    return { from: m.from, to: m.to };
  } catch {
    return null;
  }
}

/** The position after the first `ply` moves of a line. */
export function fenAfter(moves: string[], ply: number): string {
  const c = new Chess();
  for (let i = 0; i < ply; i++) c.move(moves[i]);
  return c.fen();
}
