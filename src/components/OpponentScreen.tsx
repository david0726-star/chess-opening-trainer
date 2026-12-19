"use client";
// Opponent mode: you play the opponent's moves and choose which variation to go into;
// the app answers with your repertoire move and explains it.
import { Chess } from "chess.js";
import { useEffect, useMemo, useState } from "react";
import { isBookId } from "@/lib/book";
import type { OpeningLine, SavedOpening, Side } from "@/lib/types";
import Explainer from "./Explainer";
import MoveInputBoard, { fenAfter, moveSquares, ORANGE_ARROW } from "./MoveInputBoard";

type Props = {
  opening: SavedOpening;
  onPractice: (lineId: string) => void;
  onBack: () => void;
};

const APP_DELAY_MS = 600;
const label = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "..."}${san}`;
const other = (s: Side): Side => (s === "white" ? "black" : "white");

type Option = { san: string; lines: OpeningLine[] };

export default function OpponentScreen({ opening, onPractice, onBack }: Props) {
  const sides = useMemo(() => [...new Set(opening.lines.map((l) => l.side))], [opening.lines]);
  const [mySide, setMySide] = useState<Side>(opening.lines[0]?.side ?? "white");
  const [moves, setMoves] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [flash, setFlash] = useState<"good" | "bad" | null>(null);

  const lines = useMemo(() => opening.lines.filter((l) => l.side === mySide), [opening.lines, mySide]);
  const opponent = other(mySide);
  const ply = moves.length;
  const turn: Side = ply % 2 === 0 ? "white" : "black";
  const fen = useMemo(() => fenAfter(moves, ply), [moves, ply]);
  const lastMove = ply > 0 ? moveSquares(fenAfter(moves, ply - 1), moves[ply - 1]) : null;

  // Lines that are still possible, and the moves they continue with.
  const matching = useMemo(() => lines.filter((l) => moves.every((m, i) => l.moves[i] === m)), [lines, moves]);
  const options: Option[] = useMemo(() => {
    const map = new Map<string, OpeningLine[]>();
    for (const l of matching) {
      const next = l.moves[ply];
      if (next) map.set(next, [...(map.get(next) ?? []), l]);
    }
    return [...map.entries()].map(([san, ls]) => ({ san, lines: ls })).sort((a, b) => b.lines.length - a.lines.length);
  }, [matching, ply]);
  const ended = options.length === 0;
  const appTurn = !ended && turn === mySide;

  // The app plays your side's move.
  useEffect(() => {
    if (!appTurn) return;
    const t = setTimeout(() => setMoves((m) => [...m, options[0].san]), APP_DELAY_MS);
    return () => clearTimeout(t);
  }, [appTurn, options]);

  function choose(san: string) {
    setWrong(null);
    setFlash("good");
    setTimeout(() => setFlash(null), 300);
    setMoves([...moves, san]);
  }

  function onBoardMove(from: string, to: string): boolean {
    let san: string;
    try {
      san = new Chess(fen).move({ from, to, promotion: "q" }).san;
    } catch {
      return false;
    }
    if (options.some((o) => o.san === san)) {
      choose(san);
      return true;
    }
    setWrong(`${label(ply, san)} isn't in your lines. Pick one of the moves below.`);
    setFlash("bad");
    setTimeout(() => setFlash(null), 400);
    return false;
  }

  function undo() {
    // Back to the previous time it was the opponent's turn.
    let n = moves.length - 1;
    while (n > 0 && (n % 2 === 0 ? "white" : "black") !== opponent) n--;
    setMoves(moves.slice(0, Math.max(0, n)));
    setWrong(null);
  }

  // The line to explain the app's last move with, and the line(s) that finish here.
  const myLastPly = ply > 0 && (ply - 1) % 2 === (mySide === "white" ? 0 : 1) ? ply - 1 : ply - 2;
  const explainLine = myLastPly >= 0 ? matching[0] : undefined;
  const finished = ended ? matching.filter((l) => l.moves.length === ply) : [];
  const endLine = finished[0] ?? matching[0];

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onBack} className="self-start text-zinc-400 hover:text-white text-sm">
        ← {opening.openingName}
      </button>
      <div>
        <h1 className="text-xl font-bold">🎭 Play as the opponent</h1>
        <p className="text-sm text-zinc-400 mt-1">
          You choose the {opponent} moves to steer into the variation you want. The app plays your {mySide} answer and
          explains it.
        </p>
      </div>

      {sides.length > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-zinc-400">My lines as</span>
          <div className="flex rounded-lg overflow-hidden border border-zinc-700">
            {sides.map((s) => (
              <button
                key={s}
                onClick={() => {
                  setMySide(s);
                  setMoves([]);
                  setWrong(null);
                }}
                className={`px-3 py-1.5 capitalize ${mySide === s ? "bg-emerald-600" : "bg-zinc-900"}`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-2">
          <MoveInputBoard
            fen={fen}
            orientation={opponent}
            movable={!ended && !appTurn ? (opponent === "white" ? "w" : "b") : "none"}
            onMove={onBoardMove}
            arrows={
              !ended && !appTurn
                ? options.map((o) => ({ ...moveSquares(fen, o.san)!, color: ORANGE_ARROW }))
                : []
            }
            lastMove={lastMove}
            flash={flash}
          />
          <div className="flex items-center justify-between text-sm min-h-9">
            <span className="text-zinc-400">
              {ended ? "End of the line" : appTurn ? "Your side is answering…" : `Your move as ${opponent}`}
            </span>
            <div className="flex gap-2">
              <button onClick={undo} disabled={!moves.length} className="rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 px-3 py-1.5">
                ↶ Back
              </button>
              <button onClick={() => setMoves([])} disabled={!moves.length} className="rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 px-3 py-1.5">
                Start over
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {!ended && !appTurn && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold text-zinc-200">
                Choose {opponent}&apos;s move ({options.length} in your lines):
              </p>
              {options.map((o) => (
                <button
                  key={o.san}
                  onClick={() => choose(o.san)}
                  className="text-left rounded-xl bg-zinc-900 border border-zinc-800 hover:border-orange-500 p-3 flex flex-col gap-0.5"
                >
                  <span className="font-mono font-semibold">{label(ply, o.san)}</span>
                  <span className="text-xs text-zinc-400 truncate">
                    {o.lines.length === 1 ? o.lines[0].name : `${o.lines.length} lines: ${o.lines.map((l) => l.name).join(", ")}`}
                  </span>
                </button>
              ))}
              {wrong && <p className="text-sm text-amber-400">{wrong}</p>}
            </div>
          )}

          {explainLine && myLastPly >= 0 && (
            <>
              <p className="text-sm text-zinc-300">
                Your answer: <b className="font-mono">{label(myLastPly, moves[myLastPly])}</b>
              </p>
              <Explainer line={explainLine} ply={myLastPly} />
            </>
          )}

          {ended && endLine && (
            <div className="rounded-xl bg-zinc-900 border border-emerald-800 p-4 flex flex-col gap-3">
              <p className="font-semibold">You reached the end of: {endLine.name}</p>
              <p className="text-sm text-zinc-400">
                Now practise it from memory as {mySide}
                {isBookId(opening.videoId) ? "" : ", or watch it in the video from the opening page"}.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onPractice(endLine.id)}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-medium"
                >
                  Practise this line
                </button>
                <button onClick={() => setMoves([])} className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 font-medium">
                  Try another variation
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
