"use client";
import { useEffect, useRef, useState } from "react";
import { toOpeningLines, findLines, variationName, type AutoSource } from "@/lib/autoLines";
import { hasChinese } from "@/lib/chinese";
import { detectOpening } from "@/lib/coach";
import { parsePastedTranscript } from "@/lib/transcript";
import type { FoundLine } from "@/lib/moveTree";
import { formatMoves } from "@/lib/progress";
import type { OpeningLine, Side } from "@/lib/types";
import { loadOpenings, useOpenings } from "@/lib/useOpenings";
import Listener from "./Listener";
import YouTubePlayer, { formatTime, type PlayerHandle } from "./YouTubePlayer";
import { Spinner } from "./ui";

type Props = {
  video: { id: string; title: string };
  saving: boolean;
  error: string | null;
  onSave: (openingName: string, lines: OpeningLine[]) => void;
  /** Open the board editor with these lines, to fix them or add more by hand. */
  onEditByHand: (openingName: string, lines: OpeningLine[]) => void;
  onBack: () => void;
};

type Info = { title: string; description: string; captions: { start: number; text: string }[] | null; pgn: string | null };

const SOURCE_TEXT: Record<AutoSource, string> = {
  lichess: "Found the YouTuber's own Lichess study in the description, so these moves are exactly theirs.",
  description: "Found these moves written in the video's description.",
  captions: "Read these moves from what the narrator says in the video.",
  transcript: "Read these moves from the transcript you pasted.",
  listening: "Read these moves from what the app heard through the microphone.",
};

export default function AutoReader({ video, saving, error, onSave, onEditByHand, onBack }: Props) {
  const [status, setStatus] = useState<"reading" | "done" | "nothing">("reading");
  const [found, setFound] = useState<FoundLine[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [source, setSource] = useState<AutoSource | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [side, setSide] = useState<Side>("white");
  const [openingName, setOpeningName] = useState(video.title);
  const [showPaste, setShowPaste] = useState(false);
  const [pasted, setPasted] = useState("");
  const [showListen, setShowListen] = useState(false);
  const playerRef = useRef<PlayerHandle>(null);
  const openings = useOpenings();

  function show(result: ReturnType<typeof findLines>, book: Record<string, string> | null) {
    const ordered = [result.lines[0], ...result.lines.slice(1).sort((a, b) => (startTime(a) ?? 1e9) - (startTime(b) ?? 1e9))].filter(Boolean);
    setFound(ordered);
    setNames(toOpeningLines(ordered, "white").map((l) => l.name));
    setSource(result.source);
    setStatus(ordered.length ? "done" : "nothing");
    const name = detectOpening(ordered[0]?.moves ?? [], book);
    if (name) setOpeningName(name);
    // A video that mostly covers White's different tries is usually teaching Black, and the other way round.
    const whiteTries = ordered.slice(1).filter((l) => l.branchPly % 2 === 0).length;
    const blackTries = ordered.slice(1).filter((l) => l.branchPly % 2 === 1).length;
    if (ordered.every((l) => l.side)) setSide(ordered[0].side!);
    else setSide(whiteTries > blackTries ? "black" : "white");
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      const [book, res] = await Promise.all([loadOpenings(), fetch(`/api/video-info?id=${video.id}`).catch(() => null)]);
      if (!alive) return;
      const info: (Info & { error?: string; captionError?: string | null }) | null = res ? await res.json().catch(() => null) : null;
      if (!alive) return;
      if (!info || info.error) {
        setProblem(info?.error ?? "Couldn't reach YouTube.");
        setStatus("nothing");
        setShowPaste(true);
        return;
      }
      if (!info.captions?.length && !info.pgn) setProblem(info.captionError ?? "This video has no captions.");
      show(findLines(info, book), book);
      if (!info.captions?.length) setShowPaste(true);
    })();
    return () => {
      alive = false;
    };
  }, [video.id]);

  function readPasted() {
    const captions = parsePastedTranscript(pasted);
    if (!captions.length) return;
    setProblem(null);
    show(findLines({ captions, pasted: true }, openings), openings);
    setShowPaste(false);
  }

  function readHeard(captions: { start: number; text: string }[]) {
    setProblem(null);
    show(findLines({ captions, pasted: true, listened: true }, openings), openings);
    setShowListen(false);
    setShowPaste(false);
  }

  const lines = (): OpeningLine[] =>
    toOpeningLines(found, side).map((l, i) => ({ ...l, name: names[i]?.trim() || l.name, side }));

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onBack} className="self-start text-zinc-400 hover:text-white text-sm">
        ← Change video
      </button>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-3 lg:sticky lg:top-4">
          <YouTubePlayer videoId={video.id} ref={playerRef} />
          <p className="text-sm text-zinc-400">{video.title}</p>
        </div>

        <div className="flex flex-col gap-4">
          {status === "reading" && (
            <Spinner label="Reading the video and finding the variations…" />
          )}

          {problem && <p className="text-sm text-amber-400">{problem}</p>}

          {status === "nothing" && !showPaste && (
            <p className="text-sm text-zinc-300">
              I couldn&apos;t find any moves in this video. You can listen to it with the microphone, paste its
              transcript, or add the moves by hand.
            </p>
          )}

          {(showPaste || showListen || status === "nothing") && (
            <Listener
              videoTime={() => playerRef.current?.currentTime() ?? null}
              defaultLang={hasChinese(video.title) ? "zh-CN" : "en-US"}
              onDone={readHeard}
            />
          )}

          {showPaste && (
            <div className="rounded-xl border border-zinc-800 p-3 flex flex-col gap-2">
              <p className="text-sm text-zinc-300">
                <b>Paste the transcript:</b> on YouTube, open the video&apos;s description, tap <b>Show transcript</b>,
                select all the text, copy it and paste it here.
              </p>
              <textarea
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                rows={5}
                placeholder={"0:05\nknight to f3, then black plays knight c6..."}
                className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
              <button
                onClick={readPasted}
                disabled={!pasted.trim()}
                className="self-start rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 px-4 py-2 font-medium"
              >
                Find the moves
              </button>
            </div>
          )}

          {status === "done" && (
            <>
              {source && <p className="text-sm text-emerald-400">✓ {SOURCE_TEXT[source]}</p>}
              {(source === "captions" || source === "transcript" || source === "listening") && (
                <p className="text-xs text-zinc-400">
                  Reading speech isn&apos;t perfect. Check each variation with <b>▶ Watch</b>, remove any that look
                  wrong with ✕, or tap <b>Fix by hand</b> to correct moves on a board.
                </p>
              )}

              <label className="flex flex-col gap-1 text-sm text-zinc-400">
                Opening name
                <input
                  value={openingName}
                  onChange={(e) => setOpeningName(e.target.value)}
                  className="rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-base text-white outline-none focus:border-emerald-500"
                />
              </label>

              <div className="flex items-center gap-2 text-sm">
                <span className="text-zinc-400">I want to practise as</span>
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

              <h2 className="font-semibold text-zinc-200">
                {found.length} {found.length === 1 ? "line" : "lines"} found
              </h2>
              {found.map((l, i) => {
                const t = startTime(l);
                return (
                  <div key={i} className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex flex-col gap-2">
                    <div className="flex gap-2 items-center">
                      <input
                        value={names[i] ?? ""}
                        onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                        className="flex-1 min-w-0 rounded-md bg-zinc-950 border border-zinc-800 px-2 py-1 font-medium outline-none focus:border-emerald-500"
                      />
                      {t != null && (
                        <button
                          onClick={() => playerRef.current?.playFrom(t)}
                          className="shrink-0 rounded-md bg-zinc-800 hover:bg-zinc-700 px-2 py-1 text-sm"
                        >
                          ▶ Watch {formatTime(t)}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setFound(found.filter((_, j) => j !== i));
                          setNames(names.filter((_, j) => j !== i));
                        }}
                        className="shrink-0 text-zinc-500 hover:text-rose-400 px-2"
                        aria-label="Remove this line"
                      >
                        ✕
                      </button>
                    </div>
                    <p className="text-sm font-mono text-zinc-300 leading-relaxed">
                      {i > 0 && l.branchPly > 0 && (
                        <span className="text-zinc-500">{formatMoves(l.moves.slice(0, l.branchPly))} </span>
                      )}
                      {formatMoves(l.moves.slice(i > 0 ? l.branchPly : 0), i > 0 ? l.branchPly : 0)}
                    </p>
                    {i > 0 && l.branchPly > 0 && (
                      <p className="text-xs text-zinc-500">Branches off at {variationName(l.moves, l.branchPly).replace(/^If \w+ plays /, "")}</p>
                    )}
                  </div>
                );
              })}

              {error && <p className="text-sm text-rose-400">{error}</p>}
              <button
                onClick={() => onSave(openingName.trim() || "My opening", lines())}
                disabled={!found.length || saving}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 py-3 text-lg font-semibold"
              >
                {saving ? "Saving…" : "Save to my library"}
              </button>
              {!showPaste && (source === "captions" || source === "description") && (
                <button onClick={() => setShowPaste(true)} className="text-sm text-zinc-400 hover:text-white">
                  Results look wrong? Paste the transcript instead
                </button>
              )}
              {!showPaste && !showListen && (
                <button onClick={() => setShowListen(true)} className="text-sm text-zinc-400 hover:text-white">
                  🎤 Missing moves? Listen to the video instead
                </button>
              )}
            </>
          )}

          {status !== "reading" && (
            <button
              onClick={() => onEditByHand(openingName.trim() || video.title, status === "done" ? lines() : [])}
              className="rounded-xl bg-zinc-800 hover:bg-zinc-700 py-2.5 font-medium"
            >
              ✎ {status === "done" ? "Fix by hand or add more lines" : "Add the moves by hand"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function startTime(l: FoundLine): number | null {
  return l.moveTimes[l.branchPly] ?? l.moveTimes.find((t) => t != null) ?? null;
}
