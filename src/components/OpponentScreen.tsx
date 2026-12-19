"use client";
// Opponent mode: you play the opponent and can play ANY legal move. The app answers
// with your repertoire move when the position is in your lines (transpositions too);
// otherwise with the move masters play most (Lichess masters database), or Lichess's
// cloud engine. You can save anything you discover as a new line.
import type { User } from "firebase/auth";
import { Chess } from "chess.js";
import { useEffect, useMemo, useState } from "react";
import { positionKey } from "@/lib/coach";
import { engineMove, masterMoves } from "@/lib/explorer";
import { addLine } from "@/lib/store";
import type { OpeningLine, SavedOpening, Side } from "@/lib/types";
import Explainer from "./Explainer";
import MoveInputBoard, { fenAfter, moveSquares, GREEN_ARROW, ORANGE_ARROW } from "./MoveInputBoard";

type Props = {
  user: User;
  opening: SavedOpening;
  onPractice: (lineId: string) => void;
  onLineAdded: (line: OpeningLine) => void;
  onBack: () => void;
};

const APP_DELAY_MS = 600;
const label = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "..."}${san}`;
const other = (s: Side): Side => (s === "white" ? "black" : "white");

type Source = "lines" | "masters" | "engine" | "none";
type AppMove = { ply: number; source: Source; games?: number; share?: number; note?: string };
type Choice = { san: string; lines: OpeningLine[]; games?: number; share?: number };

/** For every position in your lines: the moves played there, and which lines play them. */
function indexLines(lines: OpeningLine[]) {
  const index = new Map<string, Map<string, { lines: OpeningLine[]; note: string }>>();
  const ends = new Map<string, OpeningLine>();
  for (const l of lines) {
    const g = new Chess();
    l.moves.forEach((san, i) => {
      const key = positionKey(g.fen());
      const here = index.get(key) ?? new Map();
      const entry = here.get(san) ?? { lines: [], note: "" };
      entry.lines.push(l);
      entry.note ||= l.moveNotes?.[i] ?? "";
      here.set(san, entry);
      index.set(key, here);
      try {
        g.move(san);
      } catch {
        // a bad saved move: stop indexing this line
      }
    });
    ends.set(positionKey(g.fen()), l);
  }
  return { index, ends };
}

export default function OpponentScreen({ user, opening, onPractice, onLineAdded, onBack }: Props) {
  const sides = useMemo(() => [...new Set(opening.lines.map((l) => l.side))], [opening.lines]);
  const [mySide, setMySide] = useState<Side>(opening.lines[0]?.side ?? "white");
  const [moves, setMoves] = useState<string[]>([]);
  const [appMoves, setAppMoves] = useState<AppMove[]>([]);
  const [thinking, setThinking] = useState(false);
  const [mastersHere, setMastersHere] = useState<{ key: string; list: { san: string; games: number }[] } | null>(null);
  const [continuePast, setContinuePast] = useState<number>(-1);
  const [flash, setFlash] = useState<"good" | "bad" | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const lines = useMemo(() => opening.lines.filter((l) => l.side === mySide), [opening.lines, mySide]);
  const { index, ends } = useMemo(() => indexLines(lines), [lines]);
  const opponent = other(mySide);
  const ply = moves.length;
  const turn: Side = ply % 2 === 0 ? "white" : "black";
  const fen = useMemo(() => fenAfter(moves, ply), [moves, ply]);
  const key = positionKey(fen);
  const game = useMemo(() => new Chess(fen), [fen]);
  const over = game.isGameOver();
  const lastMove = ply > 0 ? moveSquares(fenAfter(moves, ply - 1), moves[ply - 1]) : null;
  const inLines = index.get(key);
  const endedLine = ply > 0 ? ends.get(key) : undefined;
  const pausedAtEnd = !!endedLine && continuePast !== ply;
  const myTurn = !over && turn === mySide;
  const lastApp = appMoves[appMoves.length - 1];
  const needsUser = myTurn && lastApp?.ply === ply && lastApp.source === "none";
  const appToMove = myTurn && !pausedAtEnd && !needsUser;

  function reset(next: string[] = []) {
    setMoves(next);
    setAppMoves((a) => a.filter((m) => m.ply < next.length));
    setSaved(null);
    setContinuePast(-1);
  }

  // Your side's answer.
  useEffect(() => {
    if (!appToMove) return;
    let alive = true;
    const t = setTimeout(async () => {
      const here = index.get(key);
      if (here?.size) {
        const [san, entry] = [...here.entries()].sort((a, b) => b[1].lines.length - a[1].lines.length)[0];
        if (!alive) return;
        setAppMoves((a) => [...a.filter((m) => m.ply < ply), { ply, source: "lines", note: entry.note }]);
        setMoves((m) => [...m, san]);
        return;
      }
      setThinking(true);
      let move: AppMove = { ply, source: "none" };
      let san: string | null = null;
      try {
        const masters = await masterMoves(moves);
        const total = masters.reduce((s, m) => s + m.games, 0);
        if (masters[0]?.games) {
          san = masters[0].san;
          move = { ply, source: "masters", games: masters[0].games, share: Math.round((100 * masters[0].games) / total) };
        } else {
          san = await engineMove(moves);
          if (san) move = { ply, source: "engine" };
        }
      } catch {
        // offline or Lichess busy: let the user play this move
      }
      if (!alive) return;
      setThinking(false);
      setAppMoves((a) => [...a.filter((m) => m.ply < ply), move]);
      if (san) setMoves((m) => [...m, san!]);
    }, APP_DELAY_MS);
    return () => {
      alive = false;
      clearTimeout(t);
      setThinking(false);
    };
  }, [appToMove, index, key, moves, ply]);

  // Popular opponent moves from master games, to choose from.
  useEffect(() => {
    if (over || turn !== opponent) return;
    let alive = true;
    masterMoves(moves)
      .then((list) => alive && setMastersHere({ key, list: list.slice(0, 5) }))
      .catch(() => alive && setMastersHere({ key, list: [] }));
    return () => {
      alive = false;
    };
  }, [key, moves, over, turn, opponent]);

  const choices: Choice[] = useMemo(() => {
    if (turn !== opponent) return [];
    const map = new Map<string, Choice>();
    for (const [san, entry] of inLines ?? []) map.set(san, { san, lines: entry.lines });
    const masters = mastersHere?.key === key ? mastersHere.list : [];
    const total = masters.reduce((s, m) => s + m.games, 0);
    for (const m of masters) {
      const c = map.get(m.san) ?? { san: m.san, lines: [] };
      map.set(m.san, { ...c, games: m.games, share: total ? Math.round((100 * m.games) / total) : 0 });
    }
    return [...map.values()].sort((a, b) => b.lines.length - a.lines.length || (b.games ?? 0) - (a.games ?? 0));
  }, [turn, opponent, inLines, mastersHere, key]);

  function play(san: string) {
    setFlash("good");
    setTimeout(() => setFlash(null), 250);
    setSaved(null);
    setMoves([...moves, san]);
  }

  function onBoardMove(from: string, to: string): boolean {
    try {
      play(new Chess(fen).move({ from, to, promotion: "q" }).san);
      return true;
    } catch {
      return false;
    }
  }

  function undo() {
    let n = moves.length - 1;
    while (n > 0 && (n % 2 === 0 ? "white" : "black") !== opponent) n--;
    reset(moves.slice(0, Math.max(0, n)));
  }

  // Is the game so far exactly one of your lines (or the start of one)?
  const followsALine = lines.some((l) => moves.every((m, i) => l.moves[i] === m));

  async function saveAsLine() {
    const deviation = moves.findIndex((_, i) => !lines.some((l) => moves.slice(0, i + 1).every((m, j) => l.moves[j] === m)));
    const name = prompt("Name for this line:", deviation >= 0 ? `If ${label(deviation, moves[deviation])}` : "My line");
    if (name == null) return;
    const line: OpeningLine = {
      id: `o${Date.now().toString(36)}`,
      name: name.trim() || "My line",
      side: mySide,
      moves,
      moveNotes: moves.map(() => ""),
      moveTimes: moves.map(() => null),
    };
    setSaving(true);
    try {
      await addLine(user.uid, opening.videoId, line);
      onLineAdded(line);
      setSaved(`Saved "${line.name}" to ${opening.openingName}.`);
    } catch {
      setSaved("Couldn't save. Check your connection and try again.");
    }
    setSaving(false);
  }

  // Explain your side's last move.
  const myLastPly = ply > 0 && (ply - 1) % 2 === (mySide === "white" ? 0 : 1) ? ply - 1 : ply - 2;
  const myLast = appMoves.find((m) => m.ply === myLastPly);
  const explainLine: OpeningLine | null =
    myLastPly >= 0
      ? { id: "here", name: "", side: mySide, moves, moveNotes: moves.map((_, i) => (i === myLastPly ? (myLast?.note ?? "") : "")) }
      : null;

  const status = over
    ? game.isCheckmate()
      ? "Checkmate"
      : "Game over (draw)"
    : thinking
      ? "Looking up the best answer…"
      : needsUser
        ? `Play ${mySide}'s move yourself`
        : myTurn
          ? pausedAtEnd
            ? "End of the line"
            : "Your side is answering…"
          : `Your move as ${opponent} (any move)`;

  const arrows = !over && turn === opponent
    ? choices.map((c) => ({ ...moveSquares(fen, c.san)!, color: c.lines.length ? GREEN_ARROW : ORANGE_ARROW }))
    : [];

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <button onClick={onBack} className="self-start text-zinc-400 hover:text-white text-sm">
        ← {opening.openingName}
      </button>
      <div>
        <h1 className="text-lg font-bold">🎭 Play as the opponent</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Play any {opponent} move. The app answers as {mySide}.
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
                  setAppMoves([]);
                  reset();
                }}
                className={`px-3 py-1.5 capitalize ${mySide === s ? "bg-emerald-600" : "bg-zinc-900"}`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2 lg:items-start min-w-0">
        <div className="flex flex-col gap-2 min-w-0 w-full max-w-[min(100%,calc(100dvh-16rem))] mx-auto lg:max-w-none">
          <MoveInputBoard
            fen={fen}
            orientation={opponent}
            movable={over ? "none" : turn === opponent || needsUser ? (turn === "white" ? "w" : "b") : "none"}
            onMove={onBoardMove}
            arrows={arrows}
            lastMove={lastMove}
            flash={flash}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-zinc-400 min-w-0">{status}</span>
            <div className="flex gap-2 shrink-0">
              <button onClick={undo} disabled={!moves.length} className="rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 px-3 py-1.5">
                ↶ Back
              </button>
              <button onClick={() => reset()} disabled={!moves.length} className="rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 px-3 py-1.5">
                Start over
              </button>
            </div>
          </div>
          <p className={`text-xs ${inLines || endedLine ? "text-emerald-400" : "text-amber-400"}`}>
            {inLines || endedLine ? "📗 In your lines" : "📙 Outside your lines"}
          </p>
        </div>

        <div className="flex flex-col gap-3 min-w-0">
          {endedLine && pausedAtEnd && (
            <div className="rounded-xl bg-zinc-900 border border-emerald-800 p-4 flex flex-col gap-3">
              <p className="font-semibold">You reached the end of: {endedLine.name}</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => onPractice(endedLine.id)} className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-medium">
                  Practise this line
                </button>
                {myTurn && (
                  <button onClick={() => setContinuePast(ply)} className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 font-medium">
                    Keep playing
                  </button>
                )}
              </div>
            </div>
          )}

          {!over && turn === opponent && (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-zinc-400">
                Tap a move or play any move on the board. <span className="text-emerald-400">Green</span> = in your lines,{" "}
                <span className="text-orange-400">orange</span> = popular with masters (% of games).
              </p>
              <div className="flex flex-wrap gap-2">
                {choices.map((c) => (
                  <button
                    key={c.san}
                    onClick={() => play(c.san)}
                    title={c.lines.length ? c.lines.map((l) => l.name).join(", ") : undefined}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-mono font-semibold ${
                      c.lines.length
                        ? "bg-emerald-950 border-emerald-700 hover:border-emerald-400"
                        : "bg-zinc-900 border-orange-800 hover:border-orange-400"
                    }`}
                  >
                    {label(ply, c.san)}
                    {c.share != null && <span className="ml-1.5 text-xs font-sans font-normal text-zinc-400">{c.share}%</span>}
                  </button>
                ))}
              </div>
              {!choices.length && mastersHere?.key === key && (
                <p className="text-xs text-zinc-500">No suggestions here. Play any move on the board.</p>
              )}
            </div>
          )}

          {needsUser && (
            <p className="text-sm text-amber-400">
              No master games or engine analysis for this position. Play {mySide}&apos;s move on the board yourself and
              keep going.
            </p>
          )}

          {explainLine && myLastPly >= 0 && (
            <>
              <p className="text-sm text-zinc-300">
                Your answer: <b className="font-mono">{label(myLastPly, moves[myLastPly])}</b>
                <span className="ml-2 text-xs text-zinc-500">
                  {myLast?.source === "lines"
                    ? "· from your lines"
                    : myLast?.source === "masters"
                      ? `· masters' most played move (${myLast.share}% of games)`
                      : myLast?.source === "engine"
                        ? "· the engine's best move"
                        : ""}
                </span>
              </p>
              <Explainer line={explainLine} ply={myLastPly} />
            </>
          )}

          {moves.length > 1 && !followsALine && (
            <div className="flex flex-col gap-1">
              <button
                onClick={saveAsLine}
                disabled={saving}
                className="self-start rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 px-3 py-2 text-sm font-medium"
              >
                ➕ Save these moves as a new line
              </button>
              {saved && <p className="text-xs text-emerald-400">{saved}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
