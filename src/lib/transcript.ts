import type { Caption } from "./captionMoves";

/**
 * Reads a transcript pasted from YouTube's "Show transcript" panel, which looks like
 * "0:05\nsome words\n0:09\nmore words". Text without timestamps also works.
 */
export function parsePastedTranscript(text: string): Caption[] {
  const out: Caption[] = [];
  let time = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const ts = line.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
    if (ts) {
      time = Number(ts[1] ?? 0) * 3600 + Number(ts[2]) * 60 + Number(ts[3]);
      continue;
    }
    // "0:05 some words" on one line
    const inline = line.match(/^(\d{1,2}):(\d{2})\s+(.*)$/);
    if (inline) {
      out.push({ start: Number(inline[1]) * 60 + Number(inline[2]), text: inline[3] });
      continue;
    }
    if (/^\d+ (seconds?|minutes?)(, \d+ seconds?)?$/i.test(line)) continue; // screen-reader duplicates
    out.push({ start: time, text: line });
  }
  return out;
}
