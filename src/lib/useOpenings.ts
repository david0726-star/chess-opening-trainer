"use client";
import { useEffect, useState } from "react";

type OpeningMap = Record<string, string>;

let cache: OpeningMap | null = null;
let loading: Promise<OpeningMap | null> | null = null;

export function loadOpenings(): Promise<OpeningMap | null> {
  return cache ? Promise.resolve(cache) : load();
}

function load(): Promise<OpeningMap | null> {
  loading ??= fetch("/openings.json")
    .then((r) => (r.ok ? (r.json() as Promise<OpeningMap>) : null))
    .then((m) => (cache = m))
    .catch(() => {
      loading = null; // try again next time
      return null;
    });
  return loading;
}

/** The list of named opening positions (from Lichess's public-domain opening list). */
export function useOpenings(): OpeningMap | null {
  const [map, setMap] = useState<OpeningMap | null>(cache);
  useEffect(() => {
    if (cache) return;
    let alive = true;
    load().then((m) => alive && setMap(m));
    return () => {
      alive = false;
    };
  }, []);
  return map;
}
