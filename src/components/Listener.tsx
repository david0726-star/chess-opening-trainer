"use client";
// Listens through the microphone while a video plays and writes down what the narrator
// says, so moves can be read from videos without captions. Uses the browser's own
// speech recognition (Safari sends the audio to Apple to turn it into text): free, no
// account needed.
import { useEffect, useRef, useState } from "react";
import type { Caption } from "@/lib/captionMoves";
import { linesFromCaptions } from "@/lib/captionMoves";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const LISTEN_LANGUAGES = [
  { code: "zh-CN", label: "中文 (普通话)" },
  { code: "zh-TW", label: "中文 (台灣)" },
  { code: "en-US", label: "English" },
] as const;

type Props = {
  /** The video's current time, if it is playing in the app, so moves get a ▶ Watch time. */
  videoTime: () => number | null;
  defaultLang: string;
  onDone: (captions: Caption[]) => void;
};

export default function Listener({ videoTime, defaultLang, onDone }: Props) {
  // Only shown after the video has been read, never during server rendering.
  const [supported] = useState(() => !!recognitionClass());
  const [lang, setLang] = useState(defaultLang);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<Caption[]>([]);
  const [partial, setPartial] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const wanted = useRef(false);
  const startedAt = useRef(0);
  const heardRef = useRef<Caption[]>([]);

  useEffect(() => {
    return () => {
      wanted.current = false;
      rec.current?.abort();
    };
  }, []);

  function now(): number {
    return videoTime() ?? Math.round((Date.now() - startedAt.current) / 100) / 10;
  }

  function begin() {
    const Rec = recognitionClass();
    if (!Rec) return;
    const r = new Rec();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0].transcript.trim();
        if (!text) continue;
        if (res.isFinal) {
          heardRef.current = [...heardRef.current, { start: now(), text }];
          setHeard(heardRef.current);
        } else interim += text + " ";
      }
      setPartial(interim.trim());
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        wanted.current = false;
        setProblem(
          "The microphone isn't allowed. On iPhone: Settings → Apps → Safari → Microphone → Allow (and Settings → Privacy & Security → Speech Recognition), then try again.",
        );
      } else if (e.error === "language-not-supported") {
        wanted.current = false;
        setProblem("This phone can't recognise that language. Try another one from the list.");
      }
      // "no-speech", "network", "aborted": just carry on; onend restarts.
    };
    r.onend = () => {
      // Phones stop listening after a pause or about a minute, so start again while wanted.
      if (wanted.current) {
        setTimeout(() => {
          if (wanted.current) begin();
        }, 250);
      } else {
        setListening(false);
        setPartial("");
      }
    };
    rec.current = r;
    try {
      r.start();
    } catch {
      // already started
    }
  }

  function start() {
    setProblem(null);
    heardRef.current = [];
    setHeard([]);
    startedAt.current = Date.now();
    wanted.current = true;
    setListening(true);
    begin();
  }

  function stop() {
    wanted.current = false;
    rec.current?.stop();
    setListening(false);
    setPartial("");
    if (heardRef.current.length) onDone(heardRef.current);
    else setProblem("I didn't hear anything. Turn the video up and keep it close to the phone.");
  }

  if (!supported) {
    return (
      <p className="text-sm text-amber-400">
        Listening isn&apos;t available in this browser. On iPhone, open the app in Safari (iOS 14.5 or newer). On a
        computer, use Chrome, Edge or Safari.
      </p>
    );
  }

  const movesSoFar = heard.length ? (linesFromCaptions(heard, null, [])[0]?.moves.length ?? 0) : 0;
  const tail = heard.map((c) => c.text).join(" ").slice(-220);

  return (
    <div className="rounded-xl border border-zinc-800 p-3 flex flex-col gap-2">
      <p className="text-sm text-zinc-300">
        <b>🎤 Listen to the video:</b> the app writes down what the narrator says and finds the moves, even with no
        captions.
      </p>
      <ul className="text-xs text-zinc-400 list-disc pl-4 flex flex-col gap-0.5">
        <li>
          Works best with the video playing <b>out loud on another device</b> (computer, tablet or TV) with this phone
          close to the speaker. An iPhone often can&apos;t hear its own speaker.
        </li>
        <li>Start from the beginning of the video and keep listening until the moves are done.</li>
        <li>If you play the video in the box above instead, each move also gets a ▶ Watch time.</li>
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          disabled={listening}
          className="rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-2 text-sm"
          aria-label="Language the narrator speaks"
        >
          {LISTEN_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        {!listening ? (
          <button onClick={start} className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-medium">
            🎤 Start listening
          </button>
        ) : (
          <button onClick={stop} className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 font-medium">
            ■ Stop and find the moves
          </button>
        )}
      </div>
      {listening && (
        <p className="text-sm text-emerald-400">
          <span className="animate-pulse">●</span> Listening… {movesSoFar > 0 && `${movesSoFar} moves heard so far`}
        </p>
      )}
      {(tail || partial) && (
        <p className="text-xs text-zinc-400 rounded-lg bg-zinc-950 p-2 leading-relaxed">
          …{tail} <span className="text-zinc-600">{partial}</span>
        </p>
      )}
      {problem && <p className="text-sm text-amber-400">{problem}</p>}
    </div>
  );
}
