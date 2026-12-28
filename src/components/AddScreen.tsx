"use client";
import type { User } from "firebase/auth";
import { Chess } from "chess.js";
import { useRef, useState } from "react";
import { detectOpening } from "@/lib/coach";
import { parseNotes } from "@/lib/notes";
import { formatMoves } from "@/lib/progress";
import { useOpenings } from "@/lib/useOpenings";
import { saveOpening } from "@/lib/store";
import type { OpeningLine, SavedOpening, Side } from "@/lib/types";
import { parseVideoId } from "@/lib/youtube";
import AutoReader from "./AutoReader";
import MoveInputBoard, { fenAfter, moveSquares } from "./MoveInputBoard";
import YouTubePlayer, { formatTime, type PlayerHandle } from "./YouTubePlayer";

type Props = {
  user: User;
  existingIds: string[];
  onSaved: (opening: SavedOpening) => void;
  onBack: () => void;
};

export default function AddScreen({ user, existingIds, onSaved, onBack }: Props) {
  const [url, setUrl] = useState("");
  const [video, setVideo] = useState<{ id: string; title: string } | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  // Lines handed to the board editor ("Fix by hand"); null while the app is reading the video.
  const [byHand, setByHand] = useState<{ name: string; lines: OpeningLine[]; category?: string } | null>(null);
  const [notesText, setNotesText] = useState("");
  const [notesError, setNotesError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function saveFound(openingName: string, lines: OpeningLine[]) {
    if (!video) return;
    if (existingIds.includes(video.id) && !confirm("This video is already in your library. Replace it? Its progress will reset.")) return;
    setSaving(true);
    setSaveError(null);
    try {
      onSaved(await saveOpening(user.uid, { videoId: video.id, title: video.title, openingName, lines }));
    } catch {
      setSaveError("Couldn't save. Check your connection and try again.");
      setSaving(false);
    }
  }

  function importNotes(text: string) {
    try {
      const notes = parseNotes(text);
      setNotesError(null);
      setVideo({ id: notes.videoId, title: notes.title });
      setByHand({ name: notes.openingName, lines: notes.lines, category: notes.category });
    } catch (e) {
      setNotesError((e as Error).message);
    }
  }

  async function submitLink() {
    const id = parseVideoId(url);
    if (!id) {
      setLinkError("That doesn't look like a YouTube link.");
      return;
    }
    setLinkError(null);
    let title = "";
    try {
      const res = await fetch(`/api/video-title?id=${id}`);
      title = (await res.json()).title ?? "";
    } catch {
      // the title is optional
    }
    setVideo({ id, title });
  }

  if (!video) {
    return (
      <div className="flex flex-col gap-5">
        <button onClick={onBack} className="self-start text-zinc-400 hover:text-white text-sm">
          ← Library
        </button>
        <h1 className="text-2xl font-bold">Add a video</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) submitLink();
          }}
          className="flex flex-col gap-3"
        >
          <input
            type="url"
            inputMode="url"
            placeholder="Paste a YouTube or Shorts link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="rounded-lg bg-zinc-900 border border-zinc-700 px-4 py-3 outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!url.trim()}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 py-3 font-semibold"
          >
            Next
          </button>
        </form>
        {linkError && <p className="text-sm text-rose-400">{linkError}</p>}
        <p className="text-sm text-zinc-400">
          The app reads the video and finds each variation for you. It uses the YouTuber&apos;s Lichess study or move
          list if the description has one, otherwise what the narrator says.
        </p>
        <div className="flex flex-col gap-3 border-t border-zinc-800 pt-5">
          <h2 className="font-semibold">Import notes</h2>
          <p className="text-sm text-zinc-400">Have a notes file made from a video&apos;s sound track? Choose it or paste it here.</p>
          <input
            type="file"
            accept=".json,application/json"
            aria-label="Choose a notes file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) importNotes(await file.text());
            }}
            className="text-sm text-zinc-400 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-4 file:py-2 file:text-white"
          />
          <textarea
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder="Or paste the notes"
            rows={3}
            className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 outline-none focus:border-emerald-500"
          />
          <button
            onClick={() => importNotes(notesText)}
            disabled={!notesText.trim()}
            className="rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 py-3 font-semibold"
          >
            Check notes
          </button>
          {notesError && <p className="text-sm text-rose-400">{notesError}</p>}
        </div>
      </div>
    );
  }

  if (!byHand) {
    return (
      <AutoReader
        video={video}
        saving={saving}
        error={saveError}
        onSave={saveFound}
        onEditByHand={(name, lines) => setByHand({ name, lines })}
        onBack={() => setVideo(null)}
      />
    );
  }

  return (
    <LineBuilder
      user={user}
      video={video}
      initialName={byHand.name}
      initialCategory={byHand.category ?? ""}
      initialLines={byHand.lines}
      replacing={existingIds.includes(video.id)}
      onSaved={onSaved}
      onBack={() => setByHand(null)}
    />
  );
}

function LineBuilder({
  user,
  video,
  initialName,
  initialCategory,
  initialLines,
  replacing,
  onSaved,
  onBack,
}: {
  user: User;
  video: { id: string; title: string };
  initialName: string;
  initialCategory: string;
  initialLines: OpeningLine[];
  replacing: boolean;
  onSaved: (opening: SavedOpening) => void;
  onBack: () => void;
}) {
  const [openingName, setOpeningName] = useState(initialName);
  const [category, setCategory] = useState(initialCategory);
  const [lines, setLines] = useState<OpeningLine[]>(initialLines);
  const [side, setSide] = useState<Side>(initialLines[0]?.side ?? "white");
  const [lineName, setLineName] = useState(initialLines.length ? `Variation ${initialLines.length}` : "Main line");
  const [moves, setMoves] = useState<string[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [times, setTimes] = useState<(number | null)[]>([]);
  const playerRef = useRef<PlayerHandle>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fen = fenAfter(moves, moves.length);
  const lastMove = moves.length ? moveSquares(fenAfter(moves, moves.length - 1), moves[moves.length - 1]) : null;
  const lastIdx = moves.length - 1;
  const openings = useOpenings();
  // Name the opening from the main line (or the moves on the board if no line is saved yet).
  const detected = detectOpening(lines[0]?.moves ?? moves, openings);

  function play(from: string, to: string) {
    const mv = new Chess(fen).move({ from, to, promotion: "q" });
    setMoves([...moves, mv.san]);
    setNotes([...notes, ""]);
    // Remember where the video is, so practice can jump back to this moment.
    setTimes([...times, playerRef.current?.currentTime() ?? null]);
    setMessage(null);
    return true;
  }

  function undo() {
    setMoves(moves.slice(0, -1));
    setNotes(notes.slice(0, -1));
    setTimes(times.slice(0, -1));
  }

  function clearAll() {
    setMoves([]);
    setNotes([]);
    setTimes([]);
  }

  function saveLine() {
    const line: OpeningLine = {
      id: `l${Date.now().toString(36)}`,
      name: lineName.trim() || `Line ${lines.length + 1}`,
      side,
      moves,
      moveNotes: notes.map((n) => n.trim()),
      moveTimes: times,
    };
    setLines([...lines, line]);
    setLineName(`Variation ${lines.length + 1}`);
    setMessage(
      "Line saved! To add a variation, tap Undo back to where it branches off and play the new moves. Or tap Clear to start from the beginning.",
    );
  }

  async function saveAll() {
    if (replacing && !confirm("This video is already in your library. Replace it? Its progress will reset.")) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(
        await saveOpening(user.uid, {
          videoId: video.id,
          title: video.title,
          openingName: openingName.trim() || "My opening",
          lines,
          ...(category.trim() ? { category: category.trim() } : {}),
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
        ← Back to the lines found
      </button>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="flex flex-col gap-3 lg:sticky lg:top-4">
        <YouTubePlayer videoId={video.id} ref={playerRef} />
        <p className="text-xs text-zinc-400">
          Play the video and copy each move onto the board as it happens. The app remembers the video time for every
          move, so later it can jump straight to the part that explains it.
        </p>
      </div>

      <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm text-zinc-400">
        Opening name
        <input
          value={openingName}
          onChange={(e) => setOpeningName(e.target.value)}
          placeholder="e.g. Italian Game"
          className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-base text-white outline-none focus:border-emerald-500"
        />
        {detected && detected !== openingName && (
          <button
            type="button"
            onClick={() => setOpeningName(detected)}
            className="self-start text-left text-emerald-400 hover:text-emerald-300"
          >
            📖 Recognised: {detected}. Tap to use this name.
          </button>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm text-zinc-400">
        Category (optional)
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="e.g. French Defense"
          className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-base text-white outline-none focus:border-emerald-500"
        />
      </label>

      <div className="rounded-xl border border-zinc-800 p-3 flex flex-col gap-3">
        <div className="flex gap-2 items-center">
          <input
            value={lineName}
            onChange={(e) => setLineName(e.target.value)}
            placeholder="Line name"
            className="flex-1 min-w-0 rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 outline-none focus:border-emerald-500"
          />
          <div className="flex rounded-lg overflow-hidden border border-zinc-700 text-sm shrink-0">
            {(["white", "black"] as Side[]).map((s) => (
              <button
                key={s}
                onClick={() => setSide(s)}
                className={`px-3 py-2 ${side === s ? "bg-emerald-600" : "bg-zinc-900"}`}
              >
                I play {s}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-zinc-400">
          Play the moves from the video for <b>both</b> sides. Drag a piece, or tap it and then tap where it goes.
        </p>

        <MoveInputBoard fen={fen} orientation={side} movable="any" onMove={play} lastMove={lastMove} />

        <p className="text-sm font-mono text-zinc-300 min-h-5">{moves.length ? formatMoves(moves) : "No moves yet"}</p>

        {lastIdx >= 0 && (
          <label className="flex flex-col gap-1 text-sm text-zinc-400">
            Note for {Math.floor(lastIdx / 2) + 1}
            {lastIdx % 2 === 0 ? "." : "..."}
            {moves[lastIdx]} (optional, e.g. what the video says about it)
            <input
              value={notes[lastIdx] ?? ""}
              onChange={(e) => setNotes(notes.map((n, i) => (i === lastIdx ? e.target.value : n)))}
              className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-base text-white outline-none focus:border-emerald-500"
            />
            <span className="flex items-center gap-2 text-xs">
              🎬 {times[lastIdx] != null ? `Video time: ${formatTime(times[lastIdx]!)}` : "No video time yet"}
              <button
                type="button"
                onClick={() => {
                  const t = playerRef.current?.currentTime() ?? null;
                  setTimes(times.map((x, i) => (i === lastIdx ? t : x)));
                }}
                className="rounded-md bg-zinc-800 hover:bg-zinc-700 px-2 py-1 text-zinc-200"
              >
                Use current video time
              </button>
            </span>
          </label>
        )}

        <div className="flex gap-2">
          <button
            onClick={undo}
            disabled={!moves.length}
            className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 disabled:opacity-30"
          >
            ↶ Undo
          </button>
          <button
            onClick={clearAll}
            disabled={!moves.length}
            className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 disabled:opacity-30"
          >
            Clear
          </button>
          <button
            onClick={saveLine}
            disabled={moves.length < 2}
            className="ml-auto rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-medium disabled:opacity-30"
          >
            Save line
          </button>
        </div>
        {message && <p className="text-sm text-emerald-400">{message}</p>}
      </div>

      {lines.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-zinc-300">Saved lines ({lines.length})</h2>
          {lines.map((l) => (
            <div key={l.id} className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex gap-3 items-start">
              <div className="flex-1 min-w-0">
                <p className="font-medium">
                  {l.name} <span className="text-xs text-zinc-400">· you play {l.side}</span>
                </p>
                <p className="text-sm font-mono text-zinc-300">{formatMoves(l.moves)}</p>
              </div>
              <button
                onClick={() => setLines(lines.filter((x) => x.id !== l.id))}
                className="text-zinc-500 hover:text-rose-400 px-2"
                aria-label={`Remove ${l.name}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-rose-400">{error}</p>}
      <button
        onClick={saveAll}
        disabled={!lines.length || saving}
        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 py-3 text-lg font-semibold"
      >
        {saving ? "Saving…" : lines.length ? "Save opening to my library" : "Save at least one line first"}
      </button>
      </div>
      </div>
    </div>
  );
}
