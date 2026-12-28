"use client";
import { isBookId } from "@/lib/book";
// A YouTube player the app can control: read the current time and jump to a moment.
import { useEffect, useImperativeHandle, useRef } from "react";

type YTPlayer = {
  getCurrentTime(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  destroy(): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      host?: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, number>;
      events?: { onReady?: () => void };
    },
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT!);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return apiPromise;
}

export type PlayerHandle = {
  /** Seconds into the video, or null if it hasn't been started. */
  currentTime(): number | null;
  /** Jumps to a moment (a few seconds early, so you hear the lead-up) and plays. */
  playFrom(seconds: number): void;
  /** Same, and scrolls the video into view (on phones it sits below the notes). */
  watchFrom(seconds: number): void;
};

/** How many seconds before a recorded moment to start playing. */
const LEAD_IN = 3;

/** Openings from the opening book have no video, so nothing is shown for them. */
export default function YouTubePlayer(props: { videoId: string; ref?: React.Ref<PlayerHandle> }) {
  return isBookId(props.videoId) ? null : <VideoPlayer {...props} />;
}

function VideoPlayer({ videoId, ref }: { videoId: string; ref?: React.Ref<PlayerHandle> }) {
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const ready = useRef(false);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    // YouTube replaces the element it's given, so hand it a child React doesn't manage.
    const target = document.createElement("div");
    holder.current?.appendChild(target);
    loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      player.current = new YT.Player(target, {
        videoId,
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: { playsinline: 1, rel: 0 },
        events: {
          onReady: () => {
            ready.current = true;
            if (pending.current !== null) {
              player.current?.seekTo(pending.current, true);
              player.current?.playVideo();
              pending.current = null;
            }
          },
        },
      });
    });
    return () => {
      cancelled = true;
      ready.current = false;
      player.current?.destroy();
      player.current = null;
      target.remove();
    };
  }, [videoId]);

  useImperativeHandle(ref, () => ({
    watchFrom(seconds: number) {
      holder.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      this.playFrom(seconds);
    },
    currentTime() {
      if (!ready.current || !player.current) return null;
      const t = player.current.getCurrentTime();
      return t > 0 ? Math.round(t * 10) / 10 : null;
    },
    playFrom(seconds: number) {
      const t = Math.max(0, seconds - LEAD_IN);
      if (!ready.current || !player.current) {
        pending.current = t;
        return;
      }
      player.current.seekTo(t, true);
      player.current.playVideo();
    },
  }));

  return <div ref={holder} className="w-full aspect-video rounded-xl overflow-hidden bg-black [&>iframe]:w-full [&>iframe]:h-full" />;
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
