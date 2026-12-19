// Server-only: reads a YouTube video's description and captions.
// YouTube has no free public API for captions, so this reads the same data the
// YouTube player uses. It can stop working if YouTube changes things or blocks a
// server; the app then asks the user to paste the transcript.

export type CaptionLine = { start: number; text: string };

export type VideoInfo = {
  title: string;
  description: string;
  captions: CaptionLine[] | null;
  captionError: string | null;
};

type CaptionTrack = { baseUrl: string; languageCode: string; kind?: string };

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
};

export async function getVideoInfo(videoId: string): Promise<VideoInfo> {
  const page = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, { headers: HEADERS });
  const html = await page.text();

  let title = "";
  let description = "";
  let tracks: CaptionTrack[] = [];

  // Ask the player API as the Android app: it usually returns caption links that work without extra tokens.
  const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  if (apiKey) {
    try {
      const res = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${apiKey}`, {
        method: "POST",
        headers: { ...HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", hl: "en" } },
          videoId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        title = data?.videoDetails?.title ?? "";
        description = data?.videoDetails?.shortDescription ?? "";
        tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      }
    } catch {
      // fall back to the page itself
    }
  }

  // Fallback: the data embedded in the watch page.
  const embedded = extractJson(html, "ytInitialPlayerResponse = ");
  if (embedded) {
    title ||= embedded?.videoDetails?.title ?? "";
    description ||= embedded?.videoDetails?.shortDescription ?? "";
    if (!tracks.length) tracks = embedded?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  }

  let captions: CaptionLine[] | null = null;
  let captionError: string | null = null;
  if (!tracks.length) {
    captionError = "This video has no captions.";
  } else {
    const pick =
      tracks.find((t) => t.languageCode.startsWith("en") && t.kind !== "asr") ??
      tracks.find((t) => t.languageCode.startsWith("en")) ??
      tracks[0];
    try {
      const res = await fetch(pick.baseUrl.replace(/&fmt=[^&]*/, ""), { headers: HEADERS });
      captions = res.ok ? parseCaptionXml(await res.text()) : null;
      if (!captions?.length) {
        captions = null;
        captionError = "YouTube didn't send the captions.";
      }
    } catch {
      captionError = "Couldn't download the captions.";
    }
  }

  return { title, description, captions, captionError };
}

/** Reads the JSON object that starts right after `marker` in a page. */
function extractJson(html: string, marker: string): Record<string, any> | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const i = start + marker.length;
  if (html[i] !== "{") return null;
  let depth = 0;
  let inString = false;
  for (let j = i; j < html.length; j++) {
    const ch = html[j];
    if (inString) {
      if (ch === "\\") j++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(i, j + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function parseCaptionXml(xml: string): CaptionLine[] {
  const out: CaptionLine[] = [];
  for (const m of xml.matchAll(/<text start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g)) {
    const text = decodeEntities(m[2]);
    if (text) out.push({ start: Number(m[1]), text });
  }
  if (out.length) return out;
  for (const m of xml.matchAll(/<p t="(\d+)"[^>]*>([\s\S]*?)<\/p>/g)) {
    const text = decodeEntities(m[2]);
    if (text) out.push({ start: Number(m[1]) / 1000, text });
  }
  return out;
}
