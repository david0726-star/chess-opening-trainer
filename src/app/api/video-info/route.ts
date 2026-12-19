import { parseVideoId } from "@/lib/youtube";
import { getVideoInfo } from "@/lib/youtube-server";

// Returns a video's title, description and captions, plus the moves from a Lichess
// study if the description links to one. The app reads the moves out of these.
export async function GET(request: Request) {
  const id = parseVideoId(new URL(request.url).searchParams.get("id") ?? "");
  if (!id) return Response.json({ error: "Not a YouTube link." }, { status: 400 });

  let info;
  try {
    info = await getVideoInfo(id);
  } catch {
    return Response.json({ error: "Couldn't reach YouTube." }, { status: 502 });
  }

  let pgn: string | null = null;
  let studyUrl: string | null = null;
  const study = info.description.match(/lichess\.org\/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?/);
  if (study) {
    studyUrl = `https://lichess.org/study/${study[1]}${study[2] ? `/${study[2]}` : ""}`;
    const api = study[2]
      ? `https://lichess.org/api/study/${study[1]}/${study[2]}.pgn`
      : `https://lichess.org/api/study/${study[1]}.pgn`;
    try {
      const res = await fetch(`${api}?comments=true&variations=true&clocks=false`);
      if (res.ok) pgn = await res.text();
    } catch {
      // fall back to the captions
    }
  }

  return Response.json({ ...info, pgn, studyUrl });
}
