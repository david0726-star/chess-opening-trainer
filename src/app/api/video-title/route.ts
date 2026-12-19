import { fetchTitle, parseVideoId } from "@/lib/youtube";

export async function GET(request: Request) {
  const id = parseVideoId(new URL(request.url).searchParams.get("id") ?? "");
  if (!id) return Response.json({ title: "" }, { status: 400 });
  return Response.json({ title: await fetchTitle(id) });
}
