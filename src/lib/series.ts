// Built-in lessons that every signed-in user sees (src/series). Only a user's own
// progress and extra lines are stored in their account, never the lesson itself.
import { lessons } from "@/series/lessons";
import type { OpeningData, OpeningLine, LineProgress, SavedOpening } from "./types";

const SERIES = lessons as OpeningData[];

/** What a user's document holds: a full opening they saved, or just their additions to a built-in lesson. */
export type StoredOpening = Partial<SavedOpening>;

const isFullOpening = (d: StoredOpening): d is SavedOpening => Boolean(d.openingName && d.videoId && d.lines);

/** The built-in lesson for this video, with the user's own progress and lines added. */
export function builtInLesson(
  videoId: string,
  mine?: { progress?: Record<string, LineProgress>; lines?: OpeningLine[] },
): SavedOpening | null {
  const lesson = SERIES.find((l) => l.videoId === videoId);
  if (!lesson) return null;
  return { ...lesson, lines: [...lesson.lines, ...(mine?.lines ?? [])], savedAt: 0, progress: mine?.progress ?? {}, builtIn: true };
}

/** The user's saved openings (newest first), then the built-in lessons in order. A user's own copy of a lesson replaces it. */
export function withSeries(docs: { id: string; data: StoredOpening }[]): SavedOpening[] {
  const own = docs.map((d) => d.data).filter(isFullOpening).sort((a, b) => b.savedAt - a.savedAt);
  const ownIds = new Set(own.map((o) => o.videoId));
  const shared = SERIES.filter((l) => !ownIds.has(l.videoId)).map(
    (l) => builtInLesson(l.videoId, docs.find((d) => d.id === l.videoId)?.data)!,
  );
  return [...own, ...shared];
}
