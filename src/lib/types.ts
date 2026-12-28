export type Side = "white" | "black";

/** One move sequence from the video, e.g. the main line or a side variation. */
export type OpeningLine = {
  id: string;
  name: string;
  /** The side the viewer plays in this line. */
  side: Side;
  /** Moves in standard notation from the starting position, e.g. ["e4", "e5", "Nf3"]. */
  moves: string[];
  /** Your own note for each move (same length as moves, "" when there's no note). */
  moveNotes: string[];
  /** Seconds into the video where each move happens (null if not recorded). */
  moveTimes?: (number | null)[];
};

export type OpeningData = {
  videoId: string;
  title: string;
  openingName: string;
  /** Library heading this opening is listed under, e.g. "French Defense". */
  category?: string;
  lines: OpeningLine[];
};

export type LineProgress = {
  attempts: number;
  perfectRuns: number;
  /** 0 (new) to 5 (mastered). Goes up on a run with no mistakes, down on a run with mistakes. */
  mastery: number;
  lastPracticed: number | null;
};

export type SavedOpening = OpeningData & {
  savedAt: number;
  progress: Record<string, LineProgress>;
  /** A lesson that comes with the app (see lib/series.ts). Never stored. */
  builtIn?: true;
};

export const emptyProgress = (): LineProgress => ({
  attempts: 0,
  perfectRuns: 0,
  mastery: 0,
  lastPracticed: null,
});
