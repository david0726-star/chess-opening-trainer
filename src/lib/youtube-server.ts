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

// YouTube's player API, asked as different YouTube apps. From hosting servers YouTube
// often refuses one app but answers another, so each is tried in turn.
const PLAYER_CLIENTS = [
  { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, ua: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip" },
  { clientName: "IOS", clientVersion: "20.10.4", deviceModel: "iPhone16,2", ua: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X)" },
  { clientName: "TVHTML5_SIMPLY_EMBEDDED_PLAYER", clientVersion: "2.0", ua: HEADERS["User-Agent"], embed: true },
  { clientName: "WEB_EMBEDDED_PLAYER", clientVersion: "1.20250310.01.00", ua: HEADERS["User-Agent"], embed: true },
  { clientName: "MWEB", clientVersion: "2.20250311.03.00", ua: HEADERS["User-Agent"] },
];

type PlayerData = { title: string; description: string; tracks: CaptionTrack[] };

async function askPlayer(videoId: string, apiKey: string | undefined, c: (typeof PLAYER_CLIENTS)[number]): Promise<PlayerData | null> {
  const { ua, embed, ...client } = c;
  const res = await fetch(`https://www.youtube.com/youtubei/v1/player?prettyPrint=false${apiKey ? `&key=${apiKey}` : ""}`, {
    method: "POST",
    headers: { "User-Agent": ua, "Accept-Language": HEADERS["Accept-Language"], "Content-Type": "application/json" },
    body: JSON.stringify({
      context: { client: { ...client, hl: "en", gl: "US" }, ...(embed ? { thirdParty: { embedUrl: "https://www.youtube.com/" } } : {}) },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.videoDetails) return null;
  return {
    title: data.videoDetails.title ?? "",
    description: data.videoDetails.shortDescription ?? "",
    tracks: data?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [],
  };
}

async function downloadCaptions(tracks: CaptionTrack[], ua: string): Promise<CaptionLine[] | null> {
  const pick =
    tracks.find((t) => t.languageCode.startsWith("en") && t.kind !== "asr") ??
    tracks.find((t) => t.languageCode.startsWith("en")) ??
    tracks[0];
  const res = await fetch(pick.baseUrl.replace(/&fmt=[^&]*/, ""), {
    headers: { "User-Agent": ua, "Accept-Language": HEADERS["Accept-Language"] },
  });
  if (!res.ok) return null;
  const lines = parseCaptionXml(await res.text());
  return lines.length ? lines : null;
}

export async function getVideoInfo(videoId: string): Promise<VideoInfo> {
  let html = "";
  try {
    const page = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, { headers: HEADERS });
    html = await page.text();
  } catch {
    // the player API below can work without the page
  }

  let title = "";
  let description = "";
  let sawTracks = false;
  let downloadFailed = false;

  const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  for (const c of PLAYER_CLIENTS) {
    let data: PlayerData | null = null;
    try {
      data = await askPlayer(videoId, apiKey, c);
    } catch {
      continue;
    }
    if (!data) continue;
    title ||= data.title;
    description ||= data.description;
    if (!data.tracks.length) continue;
    sawTracks = true;
    try {
      const captions = await downloadCaptions(data.tracks, c.ua);
      if (captions) return { title, description, captions, captionError: null };
    } catch {
      // try the next app
    }
    downloadFailed = true;
  }

  // Last try: the data embedded in the watch page.
  const embedded = extractJson(html, "ytInitialPlayerResponse = ");
  if (embedded) {
    title ||= embedded?.videoDetails?.title ?? "";
    description ||= embedded?.videoDetails?.shortDescription ?? "";
    const tracks: CaptionTrack[] = embedded?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    if (tracks.length) {
      sawTracks = true;
      try {
        const captions = await downloadCaptions(tracks, HEADERS["User-Agent"]);
        if (captions) return { title, description, captions, captionError: null };
      } catch {
        // fall through
      }
      downloadFailed = true;
    }
  }

  let captionError: string;
  if (!title) captionError = "YouTube blocked the app from reading this video. Paste the transcript instead.";
  else if (sawTracks && downloadFailed) captionError = "YouTube didn't send the captions.";
  else captionError = "This video has no captions.";
  return { title, description, captions: null, captionError };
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
