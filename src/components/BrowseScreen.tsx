"use client";
// Search every named opening and add it to the library to study and practise, no video needed.
import type { User } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import {
  bookId,
  bookLines,
  directVariations,
  guessSide,
  loadBook,
  namedLines,
  searchBook,
  shortName,
  subVariations,
  type BookEntry,
} from "@/lib/book";
import { extendLines } from "@/lib/explorer";
import { formatMoves } from "@/lib/progress";
import { trapLine, trapsFor } from "@/lib/traps";
import { saveOpening } from "@/lib/store";
import type { SavedOpening, Side } from "@/lib/types";
import { Spinner } from "./ui";

type Props = {
  user: User;
  existingIds: string[];
  onSaved: (opening: SavedOpening) => void;
  onOpenExisting: (id: string) => void;
  onBack: () => void;
};

const POPULAR = [
  "Italian Game",
  "Ruy Lopez",
  "Sicilian Defense",
  "French Defense",
  "Caro-Kann Defense",
  "Queen's Gambit",
  "London System",
  "King's Indian Defense",
  "Scandinavian Defense",
  "Vienna Game",
  "Scotch Game",
  "English Opening",
];

/** How many variations are ticked when you open an opening. */
const PRESELECT = 4;

export default function BrowseScreen({ user, existingIds, onSaved, onOpenExisting, onBack }: Props) {
  const [book, setBook] = useState<BookEntry[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  // The opening being looked at, and the ones above it (to go back up).
  const [trail, setTrail] = useState<BookEntry[]>([]);

  useEffect(() => {
    loadBook()
      .then(setBook)
      .catch(() => setLoadError(true));
  }, []);

  const results = useMemo(() => (book ? searchBook(book, query) : []), [book, query]);
  const root = trail[trail.length - 1];

  if (loadError) return <p className="text-rose-400">Couldn&apos;t load the opening list. Check your connection and try again.</p>;
  if (!book) return <Spinner label="Loading openings…" />;

  if (root) {
    return (
      <OpeningDetail
        key={root.name}
        book={book}
        root={root}
        user={user}
        existingIds={existingIds}
        onSaved={onSaved}
        onOpenExisting={onOpenExisting}
        onOpenChild={(child) => setTrail([...trail, child])}
        onBack={() => setTrail(trail.slice(0, -1))}
      />
    );
  }

  const open = (name: string) => {
    const e = searchBook(book, name).find((x) => x.name === name);
    if (e) setTrail([e]);
  };

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onBack} className="self-start text-zinc-400 hover:text-white text-sm">
        ← Library
      </button>
      <h1 className="text-2xl font-bold">Learn an opening</h1>
      <p className="text-sm text-zinc-400 -mt-2">
        Search any of {book.length.toLocaleString()} named openings, then study it with the coach and practise it.
      </p>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search, e.g. Italian, Caro-Kann, Najdorf, C50"
        autoFocus
        className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2.5 text-base outline-none focus:border-emerald-500"
      />

      {!query.trim() && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-zinc-400">Popular openings</p>
          <div className="flex flex-wrap gap-2">
            {POPULAR.map((name) => (
              <button
                key={name}
                onClick={() => open(name)}
                className="rounded-full bg-zinc-900 border border-zinc-700 hover:border-emerald-500 px-3 py-1.5 text-sm"
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      )}

      {query.trim() && results.length === 0 && <p className="text-sm text-zinc-400">No openings match that.</p>}

      <div className="flex flex-col gap-2">
        {results.map((r) => (
          <button
            key={r.name}
            onClick={() => setTrail([r])}
            className="text-left rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-600 p-3 flex flex-col gap-1"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{r.name}</span>
              <span className="shrink-0 text-xs text-zinc-500">{r.eco}</span>
            </div>
            <span className="text-xs font-mono text-zinc-400 truncate">{formatMoves(r.moves)}</span>
            {r.variations > 0 && (
              <span className="text-xs text-emerald-400">
                {r.variations} variation{r.variations === 1 ? "" : "s"}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function OpeningDetail({
  book,
  root,
  user,
  existingIds,
  onSaved,
  onOpenExisting,
  onOpenChild,
  onBack,
}: {
  book: BookEntry[];
  root: BookEntry;
  user: User;
  existingIds: string[];
  onSaved: (opening: SavedOpening) => void;
  onOpenExisting: (id: string) => void;
  onOpenChild: (child: BookEntry) => void;
  onBack: () => void;
}) {
  const children = useMemo(() => directVariations(book, root), [book, root]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(children.slice(0, PRESELECT).map((c) => c.name)));
  const [side, setSide] = useState<Side>(() => guessSide(root));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** How far to play each line: 0 = only the moves that name it, else full moves. */
  const [length, setLength] = useState(10);
  const [replies, setReplies] = useState(true);
  const [lookups, setLookups] = useState<number | null>(null);
  const [lichessDown, setLichessDown] = useState(false);
  const traps = useMemo(() => trapsFor(root.moves), [root]);
  const [pickedTraps, setPickedTraps] = useState<Set<string>>(() => new Set(trapsFor(root.moves).map((t) => t.name)));
  const id = bookId(root.name);
  const already = existingIds.includes(id);

  function toggle(name: string) {
    const next = new Set(picked);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setPicked(next);
  }

  async function save(shortOnly = false) {
    if (already && !confirm("This opening is already in your library. Replace it? Its progress will reset.")) return;
    setSaving(true);
    setError(null);
    setLichessDown(false);
    const chosen = namedLines([root, ...children.filter((c) => picked.has(c.name))]);
    let lines = chosen;
    if (length > 0 && !shortOnly) {
      setLookups(0);
      try {
        lines = await extendLines(chosen, side, {
          maxPly: length * 2,
          minGames: 25,
          repliesPerLine: replies ? 2 : 0,
          onProgress: setLookups,
        });
      } catch {
        setLookups(null);
        setSaving(false);
        setLichessDown(true);
        return;
      }
      setLookups(null);
    }
    try {
      onSaved(
        await saveOpening(user.uid, {
          videoId: id,
          title: `${root.eco} · from the opening book${length > 0 && !shortOnly ? " + master games" : ""}`,
          openingName: root.name,
          lines: [
            ...bookLines(lines, side),
            ...traps.filter((t) => pickedTraps.has(t.name)).map((t, i) => trapLine(t, `t${Date.now().toString(36)}${i}`)),
          ],
        }),
      );
    } catch {
      setError("Couldn't save. Check your connection and try again.");
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onBack} className="self-start text-zinc-400 hover:text-white text-sm">
        ← Back
      </button>
      <div>
        <p className="text-xs text-zinc-500">{root.eco}</p>
        <h1 className="text-2xl font-bold">{root.name}</h1>
        <p className="mt-2 font-mono text-sm text-zinc-300">{formatMoves(root.moves)}</p>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <span className="text-zinc-400">I want to play it as</span>
        <div className="flex rounded-lg overflow-hidden border border-zinc-700">
          {(["white", "black"] as Side[]).map((s) => (
            <button
              key={s}
              onClick={() => setSide(s)}
              className={`px-3 py-1.5 capitalize ${side === s ? "bg-emerald-600" : "bg-zinc-900"}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {children.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-zinc-200">Variations to learn too</h2>
          <p className="text-xs text-zinc-500 -mt-1">
            Tick the ones you want. Tap › to see the variations inside one.
          </p>
          {children.map((c) => {
            const deeper = subVariations(book, c).length;
            return (
              <div key={c.name} className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex gap-3 items-start">
                <input
                  type="checkbox"
                  checked={picked.has(c.name)}
                  onChange={() => toggle(c.name)}
                  className="mt-1 h-5 w-5 accent-emerald-500 shrink-0"
                  aria-label={`Learn ${shortName(c.name)}`}
                />
                <button onClick={() => toggle(c.name)} className="flex-1 min-w-0 text-left flex flex-col gap-0.5">
                  <span className="font-medium">{shortName(c.name)}</span>
                  <span className="text-xs font-mono text-zinc-400">
                    {formatMoves(c.moves.slice(root.moves.length), root.moves.length)}
                  </span>
                </button>
                {deeper > 0 && (
                  <button
                    onClick={() => onOpenChild(c)}
                    className="shrink-0 rounded-md bg-zinc-800 hover:bg-zinc-700 px-2 py-1 text-sm"
                    aria-label={`See variations of ${shortName(c.name)}`}
                  >
                    {deeper} ›
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {traps.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-zinc-200">🪤 Traps in this opening</h2>
          {traps.map((t) => {
            const yours = t.trapper === side;
            return (
              <label key={t.name} className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex gap-3 items-start">
                <input
                  type="checkbox"
                  checked={pickedTraps.has(t.name)}
                  onChange={() => {
                    const next = new Set(pickedTraps);
                    if (next.has(t.name)) next.delete(t.name);
                    else next.add(t.name);
                    setPickedTraps(next);
                  }}
                  className="mt-1 h-5 w-5 accent-emerald-500 shrink-0"
                />
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-medium">
                    {t.name}{" "}
                    <span className={`text-xs ${yours ? "text-emerald-400" : "text-amber-400"}`}>
                      {yours ? "· a trap you can set" : `· a trap set against you (practise it as ${t.trapper})`}
                    </span>
                  </span>
                  <span className="text-xs text-zinc-400">{t.idea}</span>
                  <span className="text-xs font-mono text-zinc-500">{formatMoves(t.moves)}</span>
                </span>
              </label>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-zinc-800 p-3 flex flex-col gap-2 text-sm">
        <label className="flex items-center justify-between gap-2">
          <span className="text-zinc-300">How far to learn each line</span>
          <select
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
            disabled={saving}
            className="rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-1.5"
          >
            <option value={0}>Only the named moves</option>
            <option value={8}>To move 8</option>
            <option value={10}>To move 10</option>
            <option value={12}>To move 12</option>
            <option value={15}>To move 15</option>
          </select>
        </label>
        {length > 0 && (
          <>
            <label className="flex items-start gap-2 text-zinc-300">
              <input
                type="checkbox"
                checked={replies}
                onChange={(e) => setReplies(e.target.checked)}
                disabled={saving}
                className="mt-0.5 h-4 w-4 accent-emerald-500"
              />
              <span>Also learn what to play against the opponent&apos;s other common replies</span>
            </label>
            <p className="text-xs text-zinc-500">
              The moves after the opening&apos;s name are the ones masters play most often (from the Lichess masters
              database). Looking them up takes about 10 seconds per line.
            </p>
          </>
        )}
      </div>

      {error && <p className="text-sm text-rose-400">{error}</p>}
      {lichessDown && (
        <div className="rounded-xl border border-amber-700 p-3 text-sm flex flex-col gap-2">
          <p className="text-amber-400">
            Couldn&apos;t reach the Lichess masters database, or it&apos;s busy. Try again in a minute, or save the short lines
            now.
          </p>
          <button onClick={() => save(true)} className="self-start rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5">
            Save the short lines
          </button>
        </div>
      )}
      <button
        onClick={() => save()}
        disabled={saving}
        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 py-3 text-lg font-semibold"
      >
        {lookups != null
          ? `Looking up master games… (${lookups})`
          : saving
            ? "Saving…"
            : `Add to my library (${1 + picked.size} line${picked.size ? "s" : ""}${length > 0 && replies ? " + replies" : ""}${pickedTraps.size ? ` + ${pickedTraps.size} trap${pickedTraps.size === 1 ? "" : "s"}` : ""})`}
      </button>
      {already && (
        <button onClick={() => onOpenExisting(id)} className="text-sm text-zinc-400 hover:text-white">
          Already in your library: open it
        </button>
      )}
    </div>
  );
}
