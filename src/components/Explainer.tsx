"use client";
import { useMemo } from "react";
import { coachMove } from "@/lib/coach";
import type { OpeningLine } from "@/lib/types";
import { useOpenings } from "@/lib/useOpenings";

type Props = {
  line: OpeningLine;
  /** Index of the move to explain within line.moves. */
  ply: number;
};

/** Your note for a move, plus the built-in coach's explanation of why it's played. */
export default function Explainer({ line, ply }: Props) {
  const openings = useOpenings();
  const coaching = useMemo(() => {
    try {
      return coachMove(line.moves, ply, openings);
    } catch {
      return null;
    }
  }, [line.moves, ply, openings]);

  if (ply >= line.moves.length || !coaching) return null;
  const label = `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "..."}${line.moves[ply]}`;
  const note = line.moveNotes?.[ply] ?? "";

  return (
    <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex flex-col gap-2 text-sm">
      <p className="font-semibold text-emerald-400">Why {label}?</p>
      <ul className="flex flex-col gap-1.5 text-zinc-200">
        {coaching.ideas.map((idea, i) => (
          <li key={i} className="flex gap-2">
            <span className="text-emerald-500">•</span>
            <span>{idea}</span>
          </li>
        ))}
      </ul>
      {coaching.openingName && (
        <p className="text-zinc-400">
          📖 This is the <b className="text-zinc-200">{coaching.openingName}</b>.
        </p>
      )}
      {note && (
        <p className="border-t border-zinc-800 pt-2">
          <span className="text-zinc-500">Your note: </span>
          {note}
        </p>
      )}
    </div>
  );
}
