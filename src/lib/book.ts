// The opening book: every named opening with its moves, from Lichess's public-domain
// list (public/opening-lines.json, rows of [ECO code, name, "e4 e5 Nf3 ..."]).
// Used to search for an opening and learn it without a video.
import type { OpeningLine, Side } from "./types";

export type BookEntry = { eco: string; name: string; moves: string[] };

let cache: BookEntry[] | null = null;
let loading: Promise<BookEntry[]> | null = null;

export function loadBook(): Promise<BookEntry[]> {
  if (cache) return Promise.resolve(cache);
  loading ??= fetch("/opening-lines.json")
    .then((r) => {
      if (!r.ok) throw new Error("not found");
      return r.json() as Promise<[string, string, string][]>;
    })
    .then((rows) => (cache = rows.map(([eco, name, moves]) => ({ eco, name, moves: moves.split(" ") }))))
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** Saved book openings use this instead of a YouTube video ID. */
export const BOOK_PREFIX = "book-";
export const isBookId = (id: string) => id.startsWith(BOOK_PREFIX);
export const bookId = (name: string) =>
  BOOK_PREFIX + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/defence/g, "defense")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Common nicknames people type that aren't in the official names.
const ALIASES: Record<string, string> = {
  spanish: "ruy lopez",
  "fried liver": "italian game two knights defense fried liver attack",
  london: "london system",
  "kings indian": "king s indian",
  "queens gambit": "queen s gambit",
  "kings gambit": "king s gambit",
  caro: "caro kann",
  najdorf: "sicilian defense najdorf",
  dragon: "sicilian defense dragon",
  jobava: "jobava london",
  stafford: "russian game stafford gambit",
  englund: "englund gambit",
  scotch: "scotch game",
  vienna: "vienna game",
  italian: "italian game",
  sicilian: "sicilian defense",
  french: "french defense",
  slav: "slav defense",
  petrov: "russian game",
  petroff: "russian game",
};

export type SearchResult = BookEntry & { variations: number };

/** Openings matching the search, with whole families (e.g. "Italian Game") first. */
export function searchBook(book: BookEntry[], query: string): SearchResult[] {
  let q = norm(query);
  if (!q) return [];
  q = ALIASES[q] ?? q;
  const words = q.split(" ");

  const scored: { e: BookEntry; score: number }[] = [];
  for (const e of book) {
    const n = norm(e.name);
    const eco = e.eco.toLowerCase();
    if (!words.every((w) => n.includes(w) || eco === w)) continue;
    let score = e.name.length + e.moves.length;
    if (n.startsWith(q)) score -= 100;
    if (!e.name.includes(":")) score -= 200; // a family's main entry
    scored.push({ e, score });
  }
  scored.sort((a, b) => a.score - b.score);
  // One entry per exact name (some names appear twice with different move orders): keep the shortest.
  const seen = new Set<string>();
  const out: SearchResult[] = [];
  for (const { e } of scored) {
    if (seen.has(e.name)) continue;
    seen.add(e.name);
    out.push({ ...e, variations: subVariations(book, e).length });
    if (out.length >= 40) break;
  }
  return out;
}

/** Named lines that continue this opening ("Italian Game: Giuoco Piano" under "Italian Game"). */
export function subVariations(book: BookEntry[], root: BookEntry): BookEntry[] {
  // "Italian Game: ...", "London System, with Bd3", "Queen's Gambit Declined".
  const named = (e: BookEntry) =>
    e.name.length > root.name.length && e.name.startsWith(root.name) && /[:, ]/.test(e.name[root.name.length]);
  const startsSame = (e: BookEntry) =>
    e.moves.length > root.moves.length && root.moves.every((m, i) => e.moves[i] === m);
  const seen = new Set<string>();
  return book
    .filter((e) => named(e) && startsSame(e))
    .sort((a, b) => a.moves.length - b.moves.length || a.name.localeCompare(b.name))
    .filter((e) => (seen.has(e.name) ? false : (seen.add(e.name), true)));
}

/** The next level down only: "Italian Game: Giuoco Piano", not "Italian Game: Giuoco Piano, Center Holding Variation". */
export function directVariations(book: BookEntry[], root: BookEntry): BookEntry[] {
  const all = subVariations(book, root);
  return all.filter((e) => !/[:,]/.test(e.name.slice(root.name.length).replace(/^[:,]?\s*/, "")));
}

/** The last part of a name: "Fried Liver Attack" from "Italian Game: Two Knights Defense, Fried Liver Attack". */
export const shortName = (name: string) => name.split(/[:,]/).pop()!.trim();

/** Who usually learns this opening: Black for defences, White otherwise. */
export function guessSide(entry: BookEntry): Side {
  const n = shortName(entry.name).toLowerCase();
  if (/defen[cs]e|counter|refused|declined/.test(n)) return "black";
  if (/gambit/.test(n) && entry.moves.length % 2 === 0) return "black";
  return "white";
}

/** Names for the chosen entries: the first is the main line. */
export const namedLines = (chosen: BookEntry[]) =>
  chosen.map((e, i) => ({ name: i === 0 ? "Main line" : shortName(e.name), moves: e.moves }));

export function bookLines(chosen: { name: string; moves: string[] }[], side: Side): OpeningLine[] {
  const stamp = Date.now().toString(36);
  return chosen.map((e, i) => ({
    id: `b${stamp}${i}`,
    name: e.name,
    side,
    moves: e.moves,
    moveNotes: e.moves.map(() => ""),
    moveTimes: e.moves.map(() => null),
  }));
}
