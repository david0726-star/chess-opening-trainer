"use client";
import { Chess } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import type { OpeningLine } from "@/lib/types";
import MoveInputBoard, { fenAfter, moveSquares } from "./MoveInputBoard";

export type PracticeState = {
  /** Index of the move the user should play now (or the next one coming). */
  ply: number;
  /** True when the arrow for the user's move is showing. */
  hintVisible: boolean;
  done: boolean;
};

type Props = {
  line: OpeningLine;
  /** Start partway through the line: the board is set up after this many moves. */
  startPly?: number;
  /** Show every move as an arrow so the user can learn the line. */
  learnMode: boolean;
  onComplete: (mistakes: number) => void;
  /** Content shown beside the board (below it on phones): video, notes, explanation. */
  renderSide?: (state: PracticeState) => React.ReactNode;
};

const OPPONENT_DELAY_MS = 450;

export default function PracticeBoard({ line, startPly = 0, learnMode, onComplete, renderSide }: Props) {
  const [fen, setFen] = useState(() => fenAfter(line.moves, startPly));
  const [ply, setPly] = useState(startPly);
  const [mistakes, setMistakes] = useState(0);
  const [wrongHere, setWrongHere] = useState(0);
  const [flash, setFlash] = useState<"good" | "bad" | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(() =>
    startPly > 0 ? moveSquares(fenAfter(line.moves, startPly - 1), line.moves[startPly - 1]) : null,
  );
  const [showHint, setShowHint] = useState(false);
  const completedRef = useRef(false);

  const userColor = line.side === "white" ? "w" : "b";
  const done = ply >= line.moves.length;
  const userTurn = !done && (ply % 2 === 0 ? "w" : "b") === userColor;

  // Play the opponent's moves automatically.
  useEffect(() => {
    if (done || userTurn) return;
    const t = setTimeout(() => {
      const game = new Chess(fen);
      const mv = game.move(line.moves[ply]);
      setLastMove({ from: mv.from, to: mv.to });
      setFen(game.fen());
      setPly(ply + 1);
    }, ply === startPly ? 700 : OPPONENT_DELAY_MS);
    return () => clearTimeout(t);
  }, [ply, done, userTurn, fen, line, startPly]);

  // Report the result once the rest of the line has been played.
  useEffect(() => {
    if (done && !completedRef.current) {
      completedRef.current = true;
      onComplete(learnMode ? 0 : mistakes);
    }
  }, [done, mistakes, learnMode, onComplete]);

  const expected = useMemo(() => {
    if (!userTurn) return null;
    try {
      return new Chess(fen).move(line.moves[ply]);
    } catch {
      return null;
    }
  }, [fen, ply, userTurn, line]);

  const hintVisible = !!expected && (learnMode || showHint || wrongHere >= 2);

  function handleMove(from: string, to: string): boolean {
    if (!expected) return false;
    const game = new Chess(fen);
    const mv = game.move({ from, to, promotion: "q" });
    if (mv.san === expected.san) {
      setLastMove({ from, to });
      setFen(game.fen());
      setPly((p) => p + 1);
      setWrongHere(0);
      setShowHint(false);
      setFlash("good");
      setTimeout(() => setFlash(null), 300);
      return true;
    }
    setMistakes((m) => m + 1);
    setWrongHere((w) => w + 1);
    setFlash("bad");
    if (navigator.vibrate) navigator.vibrate(120);
    setTimeout(() => setFlash(null), 500);
    return false;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="flex flex-col gap-3">
        <MoveInputBoard
          fen={fen}
          orientation={line.side}
          movable={userTurn ? userColor : "none"}
          onMove={handleMove}
          arrows={hintVisible && expected ? [{ from: expected.from, to: expected.to }] : []}
          lastMove={lastMove}
          flash={flash}
        />

        <div className="flex items-center justify-between text-sm min-h-9">
          <span className="text-zinc-400">
            {done
              ? "Line complete"
              : userTurn
                ? learnMode
                  ? "Learning: play the arrow move"
                  : wrongHere > 0
                    ? "Not the move from the video. Try again."
                    : "Your move"
                : "Opponent is moving…"}
          </span>
          {userTurn && !learnMode && !hintVisible && (
            <button
              onClick={() => {
                setShowHint(true);
                setMistakes((m) => m + 1);
              }}
              className="rounded-md px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
            >
              Show move
            </button>
          )}
        </div>

        <p className="text-sm font-mono text-zinc-300 leading-relaxed min-h-10">
          {line.moves.slice(0, ply).map((m, i) => (
            <span key={i} className={i < startPly ? "text-zinc-500" : undefined}>
              {i % 2 === 0 && <span className="text-zinc-500">{i / 2 + 1}. </span>}
              {m}{" "}
            </span>
          ))}
        </p>
      </div>

      {renderSide && <div className="flex flex-col gap-3">{renderSide({ ply, hintVisible, done })}</div>}
    </div>
  );
}
