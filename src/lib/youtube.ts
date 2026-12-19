/** Gets the 11-character video ID from any YouTube or Shorts link. */
export function parseVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
  let url: URL;
  try {
    url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return clean(url.pathname.slice(1));
  if (host.endsWith("youtube.com")) {
    const v = url.searchParams.get("v");
    if (v) return clean(v);
    const m = url.pathname.match(/^\/(shorts|embed|live|v)\/([\w-]{11})/);
    if (m) return m[2];
  }
  return null;
}

function clean(id: string): string | null {
  const m = id.match(/^[\w-]{11}/);
  return m ? m[0] : null;
}

/** Server-side only (YouTube doesn't allow this call from a browser). */
export async function fetchTitle(videoId: string): Promise<string> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
    );
    if (!res.ok) return "";
    const data = (await res.json()) as { title?: string };
    return data.title ?? "";
  } catch {
    return "";
  }
}

export const thumbnail = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
