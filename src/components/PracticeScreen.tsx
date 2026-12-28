"use client";
import type { User } from "firebase/auth";
import { useCallback, useRef, useState } from "react";
import { getProgress, pickNextLine, recordRun } from "@/lib/progress";
import { saveLineProgress } from "@/lib/store";
import type { LineProgress, SavedOpening } from "@/lib/types";
import Explainer from "./Explainer";
import PracticeBoard from "./PracticeBoard";
import { isBookId } from "@/lib/book";
import { MasteryDots, VariationPicker } from "./ui";
import YouTubePlayer, { formatTime, type PlayerHandle } from "./YouTubePlayer";

type Props = {
  user: User;
  opening: SavedOpening;
  lineId: string;
  /** Start partway through the line (0 = from the beginning). */
  startPly?: number;
  onProgress: (lineId: string, progress: LineProgress) => void;
  onStudy: (lineId: string, ply: number) => void;
  onBack: () => void;
};

export default function PracticeScreen({
  user,
  opening,
  lineId: initialLineId,
  startPly: initialStart = 0,
  onProgress,
  onStudy,
  onBack,
}: Props) {
  const [lineId, setLineId] = useState(initialLineId);
  const [startPly, setStartPly] = useState(initialStart);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<{ mistakes: number; partial: boolean; error?: string } | null>(null);
  const player = useRef<PlayerHandle>(null);

  const line = opening.lines.find((l) => l.id === lineId) ?? opening.lines[0];
  const progress = getProgress(opening, line.id);
  // Show arrows on a line's very first run; after that the user plays from memory.
  const [learnMode, setLearnMode] = useState(progress.attempts === 0);
  const times = line.moveTimes ?? [];

  // Places the user can start from: the beginning, or before any of their own moves.
  const startOptions = line.moves
    .map((san, i) => ({ ply: i, san }))
    .filter(({ ply }) => ply > 0 && ((ply % 2 === 0 ? "white" : "black") === line.side || ply === startPly));

  const handleComplete = useCallback(
    (mistakes: number) => {
      // Practising only part of a line doesn't change mastery.
      if (startPly > 0) {
        setResult({ mistakes, partial: true });
        return;
      }
      const updated = recordRun(getProgress(opening, line.id), mistakes, learnMode);
      onProgress(line.id, updated);
      setResult({ mistakes, partial: false });
      saveLineProgress(user.uid, opening.videoId, line.id, updated).catch(() =>
        setResult({ mistakes, partial: false, error: "Couldn't save progress (offline?)" }),
      );
    },
    [opening, line.id, learnMode, onProgress, user.uid, startPly],
  );

  const restart = (nextLineId: string, learn: boolean, from = 0) => {
    setLineId(nextLineId);
    setLearnMode(learn);
    setStartPly(from);
    setResult(null);
    setRun((r) => r + 1);
  };

  const nextId = pickNextLine(opening, line.id);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={onBack} className="text-zinc-400 hover:text-white text-sm">
          ← Back
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{line.name}</p>
          <p className="text-xs text-zinc-400">
            You play {line.side} · {Math.ceil(line.moves.length / 2)} moves
          </p>
        </div>
        <MasteryDots value={progress.mastery} />
      </div>

      <VariationPicker
        opening={opening}
        lineId={line.id}
        onChange={(id) => restart(id, getProgress(opening, id).attempts === 0, 0)}
      />

      <label className="flex items-center gap-2 text-sm text-zinc-400">
        Start from
        <select
          value={startPly}
          onChange={(e) => restart(line.id, learnMode, Number(e.target.value))}
          className="rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-1.5 text-zinc-100"
        >
          <option value={0}>the beginning</option>
          {startOptions.map(({ ply, san }) => (
            <option key={ply} value={ply}>
              move {Math.floor(ply / 2) + 1}: {ply % 2 === 0 ? "" : "..."}
              {san}
              {times[ply] != null ? ` (video ${formatTime(times[ply]!)})` : ""}
            </option>
          ))}
        </select>
      </label>

      <PracticeBoard
        key={`${line.id}-${run}`}
        line={line}
        startPly={startPly}
        learnMode={learnMode}
        onComplete={handleComplete}
        renderSide={({ ply, hintVisible, done }) => (
          <>
            {/* Below the notes on phones, above them on wide screens. */}
            <div className="order-last lg:order-none empty:hidden">
              <YouTubePlayer videoId={opening.videoId} ref={player} />
            </div>

            {done && result ? (
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 flex flex-col gap-3">
                <p className="font-semibold">
                  {learnMode
                    ? "Nice, you've walked through it. Now try it from memory."
                    : result.mistakes === 0
                      ? "Perfect run!"
                      : `Done with ${result.mistakes} mistake${result.mistakes === 1 ? "" : "s"}.`}
                </p>
                {result.partial && (
                  <p className="text-xs text-zinc-400">
                    You practised part of the line. Play it from the beginning to raise its mastery.
                  </p>
                )}
                {result.error && <p className="text-sm text-rose-400">{result.error}</p>}
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => restart(line.id, false, startPly)}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-medium"
                  >
                    {learnMode ? "Try from memory" : "Again"}
                  </button>
                  {startPly > 0 && (
                    <button
                      onClick={() => restart(line.id, false, 0)}
                      className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2"
                    >
                      Whole line
                    </button>
                  )}
                  {nextId && nextId !== line.id && (
                    <button
                      onClick={() => restart(nextId, getProgress(opening, nextId).attempts === 0)}
                      className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2"
                    >
                      Next line
                    </button>
                  )}
                  <button
                    onClick={() => onStudy(line.id, startPly)}
                    className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2"
                  >
                    Show me again
                  </button>
                </div>
              </div>
            ) : hintVisible ? (
              <>
                <Explainer line={line} ply={ply} />
                {times[ply] != null && (
                  <button
                    onClick={() => player.current?.watchFrom(times[ply]!)}
                    className="self-start rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 text-sm"
                  >
                    ▶ Watch this part ({formatTime(times[ply]!)})
                  </button>
                )}
              </>
            ) : (
              !done && (
                <p className="rounded-xl border border-dashed border-zinc-700 p-3 text-sm text-zinc-400">
                  Play your move from memory. Stuck? Tap <b>Show move</b> to see the arrow and the explanation
                  {isBookId(opening.videoId) ? "." : ", and the part of the video where it’s played."}
                </p>
              )
            )}
          </>
        )}
      />
    </div>
  );
}
