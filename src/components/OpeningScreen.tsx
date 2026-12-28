"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { isBookId } from "@/lib/book";
import { getProgress, openingMastery, pickNextLine } from "@/lib/progress";
import type { OpeningLine, SavedOpening } from "@/lib/types";
import { MasteryDots } from "./ui";
import YouTubePlayer, { formatTime, type PlayerHandle } from "./YouTubePlayer";

type Props = {
  opening: SavedOpening;
  onStudy: (lineId: string, ply?: number) => void;
  onPractice: (lineId: string, startPly?: number) => void;
  onOpponent: () => void;
  onDelete: () => void;
  onBack: () => void;
};

type Variation = {
  line: OpeningLine;
  /** Index of the first move where this line leaves the main line (0 for the main line). */
  branchPly: number;
  /** Where this variation starts in the video, in seconds. */
  startTime: number | null;
};

const moveLabel = (moves: string[], ply: number) =>
  `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "..."}${moves[ply]}`;

function buildVariations(lines: OpeningLine[]): Variation[] {
  const main = lines[0];
  const list = lines.map((line, idx) => {
    let branchPly = 0;
    if (idx > 0 && main) {
      while (branchPly < line.moves.length && line.moves[branchPly] === main.moves[branchPly]) branchPly++;
      if (branchPly >= line.moves.length) branchPly = 0; // same moves as the main line
    }
    const times = line.moveTimes ?? [];
    const startTime = times[branchPly] ?? times.find((t) => t != null) ?? null;
    return { line, branchPly, startTime };
  });
  // Show them in the order the video covers them.
  return list.sort((a, b) => {
    if (a.startTime == null && b.startTime == null) return 0;
    if (a.startTime == null) return 1;
    if (b.startTime == null) return -1;
    return a.startTime - b.startTime;
  });
}

export default function OpeningScreen({ opening, onStudy, onPractice, onOpponent, onDelete, onBack }: Props) {
  const player = useRef<PlayerHandle>(null);
  const variations = useMemo(() => buildVariations(opening.lines), [opening.lines]);
  const nextId = pickNextLine(opening);
  const [nowShowing, setNowShowing] = useState<string | null>(null);

  // While the video plays, highlight the variation it's covering.
  useEffect(() => {
    const timed = variations.filter((v) => v.startTime != null);
    if (!timed.length) return;
    const id = setInterval(() => {
      const t = player.current?.currentTime();
      if (t == null) return;
      let current: string | null = null;
      for (const v of timed) if (v.startTime! - 3 <= t) current = v.line.id;
      setNowShowing(current);
    }, 1000);
    return () => clearInterval(id);
  }, [variations]);

  return (
    <div className="flex flex-col gap-5">
      <button onClick={onBack} className="self-start text-zinc-400 hover:text-white text-sm">
        ← Library
      </button>

      <div>
        <h1 className="text-2xl font-bold">{opening.openingName}</h1>
        {opening.title && <p className="text-sm text-zinc-400 mt-1">{opening.title}</p>}
        <p className="text-sm text-emerald-400 mt-2">{openingMastery(opening)}% mastered</p>
      </div>

      <YouTubePlayer videoId={opening.videoId} ref={player} />

      {nextId && (
        <button
          onClick={() => onPractice(nextId)}
          className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-lg font-semibold"
        >
          Practice my weakest line
        </button>
      )}
      <button
        onClick={onOpponent}
        className="-mt-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 py-2.5 font-medium"
      >
        🎭 Play as the opponent: play any move
      </button>

      <div className="flex flex-col gap-3">
        <h2 className="font-semibold text-zinc-300">
          {isBookId(opening.videoId) ? "Variations" : "Variations in this video"} ({variations.length})
        </h2>
        <p className="text-xs text-zinc-500 -mt-2">
          {isBookId(opening.videoId)
            ? "Pick the one you want to work on. Study shows each move with an explanation."
            : "Pick the one you want to work on, in the order the video covers them."}
        </p>

        {variations.map(({ line, branchPly, startTime }) => {
          const p = getProgress(opening, line.id);
          const active = nowShowing === line.id;
          return (
            <div
              key={line.id}
              className={`rounded-xl border p-4 flex flex-col gap-2 transition-colors ${
                active ? "bg-emerald-950/60 border-emerald-600" : "bg-zinc-900 border-zinc-800"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">
                  {line.name}
                  {active && <span className="ml-2 text-xs text-emerald-400">● in the video now</span>}
                </p>
                <MasteryDots value={p.mastery} />
              </div>

              <p className="text-xs text-zinc-400">
                You play {line.side}
                {startTime != null && ` · starts at ${formatTime(startTime)} in the video`}
                {p.attempts > 0 && ` · practised ${p.attempts}×`}
              </p>

              {branchPly > 0 && (
                <p className="text-xs text-amber-300">
                  Branches off the main line at {moveLabel(line.moves, branchPly)}
                </p>
              )}

              <p className="text-sm font-mono leading-relaxed">
                {line.moves.map((m, i) => (
                  <span key={i} className={i < branchPly ? "text-zinc-500" : "text-zinc-200"}>
                    {i % 2 === 0 && `${i / 2 + 1}. `}
                    {m}{" "}
                  </span>
                ))}
              </p>

              <div className="flex flex-wrap gap-2 mt-1">
                {startTime != null && (
                  <button
                    onClick={() => player.current?.playFrom(startTime)}
                    className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-sm"
                  >
                    ▶ Watch ({formatTime(startTime)})
                  </button>
                )}
                <button
                  onClick={() => onStudy(line.id, branchPly)}
                  className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-sm"
                >
                  Study
                </button>
                <button
                  onClick={() => onPractice(line.id, 0)}
                  className="rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 text-sm"
                >
                  Practice whole line
                </button>
                {branchPly > 0 && (
                  <button
                    onClick={() => onPractice(line.id, branchPly)}
                    className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-sm"
                  >
                    Practice just this variation
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!opening.builtIn && (
        <button
          onClick={() => {
            if (confirm("Remove this opening and its progress?")) onDelete();
          }}
          className="self-start text-sm text-rose-400 hover:text-rose-300 mt-4"
        >
          Remove from library
        </button>
      )}
    </div>
  );
}
