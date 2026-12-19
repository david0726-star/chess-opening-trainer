"use client";
import { openingMastery } from "@/lib/progress";
import type { SavedOpening } from "@/lib/types";
import { isBookId } from "@/lib/book";
import { thumbnail } from "@/lib/youtube";

type Props = {
  openings: SavedOpening[];
  onOpen: (videoId: string) => void;
  onAdd: () => void;
  onBrowse: () => void;
};

export default function LibraryScreen({ openings, onOpen, onAdd, onBrowse }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My openings</h1>
        <div className="flex gap-2">
          <button onClick={onBrowse} className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-2 font-medium">
            📖 Openings
          </button>
          <button onClick={onAdd} className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 font-medium">
            + Video
          </button>
        </div>
      </div>

      {openings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-700 p-8 text-center text-zinc-400">
          <p className="mb-4">Paste a chess opening video, or pick any opening from the book, and drill its moves here.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={onAdd} className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-medium text-white">
              Add a video
            </button>
            <button onClick={onBrowse} className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 font-medium text-white">
              📖 Browse openings
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {openings.map((o) => {
            const pct = openingMastery(o);
            return (
              <button
                key={o.videoId}
                onClick={() => onOpen(o.videoId)}
                className="text-left rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-600 overflow-hidden flex"
              >
                {isBookId(o.videoId) ? (
                  <div className="w-28 shrink-0 bg-zinc-800 flex items-center justify-center text-4xl" aria-hidden>
                    ♞
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbnail(o.videoId)} alt="" className="w-28 object-cover shrink-0" />
                )}
                <div className="p-3 min-w-0 flex-1 flex flex-col gap-1">
                  <p className="font-semibold truncate">{o.openingName}</p>
                  <p className="text-xs text-zinc-400 truncate">{o.title}</p>
                  <div className="mt-auto flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-zinc-400">{pct}%</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
