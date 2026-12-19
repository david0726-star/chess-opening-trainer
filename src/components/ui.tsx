"use client";
import { isBookId } from "@/lib/book";
import type { SavedOpening } from "@/lib/types";

export function MasteryDots({ value }: { value: number }) {
  return (
    <span className="flex gap-1" aria-label={`Mastery ${value} of 5`} title={`Mastery ${value}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i <= value ? "bg-emerald-500" : "bg-zinc-700"}`} />
      ))}
    </span>
  );
}

/** Lets you switch between the variations saved for a video. */
export function VariationPicker({
  opening,
  lineId,
  onChange,
}: {
  opening: SavedOpening;
  lineId: string;
  onChange: (lineId: string) => void;
}) {
  const count = opening.lines.length;
  return (
    <label className="flex flex-col gap-1 text-sm text-zinc-400">
      Variation ({count}{isBookId(opening.videoId) ? "" : " in this video"})
      <select
        value={lineId}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2.5 text-base text-zinc-100"
      >
        {opening.lines.map((l, i) => (
          <option key={l.id} value={l.id}>
            {i + 1}. {l.name} (you play {l.side})
          </option>
        ))}
      </select>
      {count === 1 && (
        <span className="text-xs text-zinc-500">
          Only one line is saved for this video. To add its variations, remove it from your library and add it again
          with each variation saved as its own line.
        </span>
      )}
    </label>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-zinc-400">
      <span className="h-5 w-5 rounded-full border-2 border-zinc-600 border-t-emerald-500 animate-spin" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

export function VideoEmbed({ videoId, title }: { videoId: string; title: string }) {
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${videoId}?playsinline=1`}
      className="w-full aspect-video rounded-xl"
      allow="autoplay; encrypted-media; picture-in-picture"
      allowFullScreen
      title={title || "Video"}
    />
  );
}
