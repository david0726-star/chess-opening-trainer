"use client";
import { useEffect, useRef, useState } from "react";
import { isBookId } from "@/lib/book";
import type { SavedOpening } from "@/lib/types";
import Explainer from "./Explainer";
import { VariationPicker } from "./ui";
import MoveInputBoard, { fenAfter, GREEN_ARROW, moveSquares, ORANGE_ARROW } from "./MoveInputBoard";
import YouTubePlayer, { formatTime, type PlayerHandle } from "./YouTubePlayer";

type Props = {
  opening: SavedOpening;
  lineId: string;
  initialPly?: number;
  onPractice: (lineId: string, startPly: number) => void;
  onBack: () => void;
};

/** Step through a line move by move, with arrows, the video and the coach's explanations. */
export default function StudyScreen({ opening, lineId, initialPly = 0, onPractice, onBack }: Props) {
  const [currentLineId, setCurrentLineId] = useState(lineId);
  const line = opening.lines.find((l) => l.id === currentLineId) ?? opening.lines[0];
  const total = line.moves.length;
  const [ply, setPly] = useState(Math.min(initialPly, total));
  // On phones the video is below the notes, so it only follows along if the user asks for it.
  const [followVideo, setFollowVideo] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const moveList = useRef<HTMLDivElement>(null);
  const player = useRef<PlayerHandle>(null);
  const times = line.moveTimes ?? [];
  const hasTimes = times.some((t) => t != null);

  const fen = fenAfter(line.moves, ply);
  const next = ply < total ? moveSquares(fen, line.moves[ply]) : null;
  const prev = ply > 0 ? moveSquares(fenAfter(line.moves, ply - 1), line.moves[ply - 1]) : null;
  const nextIsYours = (ply % 2 === 0 ? "white" : "black") === line.side;
  const timeHere = ply < total ? times[ply] : null;

  // Keep the current move visible in the list without scrolling the page.
  useEffect(() => {
    const list = moveList.current;
    const here = list?.children[Math.min(ply, total - 1)] as HTMLElement | undefined;
    if (list && here) list.scrollTop = here.offsetTop - list.clientHeight / 2 + here.offsetHeight / 2;
  }, [ply, total, line.id]);

  function goTo(p: number) {
    const target = Math.max(0, Math.min(total, p));
    setPly(target);
    const t = times[target];
    if (followVideo && t != null) player.current?.playFrom(t);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="text-zinc-400 hover:text-white text-sm">
          ← Back
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">Study: {line.name}</p>
          <p className="text-xs text-zinc-400">
            You play {line.side} · <span className="text-emerald-400">green arrow</span> = your move,{" "}
            <span className="text-orange-400">orange</span> = opponent
          </p>
        </div>
      </div>

      <VariationPicker
        opening={opening}
        lineId={line.id}
        onChange={(id) => {
          setCurrentLineId(id);
          setPly(0);
        }}
      />

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start [grid-template-areas:'board''side''video'] lg:[grid-template-areas:'board_video''board_side']">
        <div className="[grid-area:video] flex flex-col gap-2">
          <YouTubePlayer videoId={opening.videoId} ref={player} />
          {isBookId(opening.videoId) ? null : hasTimes ? (
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              <input type="checkbox" checked={followVideo} onChange={(e) => setFollowVideo(e.target.checked)} />
              Jump the video to each move as I step through
            </label>
          ) : (
            <p className="text-xs text-zinc-500">
              This line has no video times saved. Lines you add from now on remember them automatically.
            </p>
          )}
        </div>

        <div className="[grid-area:board] flex flex-col gap-3">
          <MoveInputBoard
            fen={fen}
            orientation={line.side}
            movable="none"
            arrows={next ? [{ ...next, color: nextIsYours ? GREEN_ARROW : ORANGE_ARROW }] : []}
            lastMove={prev}
          />

          <div className="grid grid-cols-4 gap-2">
            <button onClick={() => goTo(0)} disabled={ply === 0} className="rounded-lg bg-zinc-800 py-3 disabled:opacity-30">
              ⏮
            </button>
            <button onClick={() => goTo(ply - 1)} disabled={ply === 0} className="rounded-lg bg-zinc-800 py-3 disabled:opacity-30">
              ◀
            </button>
            <button
              onClick={() => goTo(ply + 1)}
              disabled={ply >= total}
              className="col-span-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-3 font-semibold disabled:opacity-30"
            >
              {ply >= total ? "End of line" : "Next move ▶"}
            </button>
          </div>

          <div ref={moveList} className="relative flex flex-wrap gap-1 text-sm font-mono max-h-20 overflow-y-auto lg:max-h-none">
            {line.moves.map((m, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className={`rounded px-1.5 py-0.5 ${
                  i === ply ? "bg-emerald-600 text-white" : i < ply ? "text-zinc-300 hover:bg-zinc-800" : "text-zinc-500 hover:bg-zinc-800"
                }`}
              >
                {i % 2 === 0 ? `${i / 2 + 1}.` : ""}
                {m}
              </button>
            ))}
          </div>
          <p className="hidden lg:block text-xs text-zinc-500">Tap any move to jump to that point.</p>
        </div>

        <div className="[grid-area:side] flex flex-col gap-3">
          {ply < total ? (
            <>
              <Explainer line={line} ply={ply} />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onPractice(line.id, ply)}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-medium"
                >
                  Practice from here
                </button>
                {timeHere != null && (
                  <button
                    onClick={() => player.current?.watchFrom(timeHere)}
                    className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2"
                  >
                    ▶ Watch this part ({formatTime(timeHere)})
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 flex flex-col gap-3">
              <p>That&apos;s the whole line. Ready to play it from memory?</p>
              <button
                onClick={() => onPractice(line.id, 0)}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2.5 font-semibold"
              >
                Practice the whole line
              </button>
              <button onClick={() => goTo(0)} className="rounded-lg bg-zinc-800 hover:bg-zinc-700 py-2.5">
                Show me again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
