"use client";
// Saved openings and practice progress live in Firestore at
// users/{uid}/openings/{videoId}. Only the signed-in user can read or write
// their own documents (see firestore.rules).
import { arrayUnion, collection, deleteDoc, doc, getDocs, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { withSeries, type StoredOpening } from "./series";
import type { LineProgress, OpeningData, OpeningLine, SavedOpening } from "./types";

const openingsCol = (uid: string) => collection(db(), "users", uid, "openings");

export async function listOpenings(uid: string): Promise<SavedOpening[]> {
  const snap = await getDocs(openingsCol(uid));
  return withSeries(snap.docs.map((d) => ({ id: d.id, data: d.data() as StoredOpening })));
}

export async function saveOpening(uid: string, data: OpeningData): Promise<SavedOpening> {
  const opening: SavedOpening = { ...data, savedAt: Date.now(), progress: {} };
  await setDoc(doc(openingsCol(uid), data.videoId), opening);
  return opening;
}

// Built-in lessons have no document until the user practises them, so these two create it if needed.
export async function saveLineProgress(
  uid: string,
  videoId: string,
  lineId: string,
  progress: LineProgress,
): Promise<void> {
  await setDoc(doc(openingsCol(uid), videoId), { progress: { [lineId]: progress } }, { merge: true });
}

/** Adds one line to a saved opening, keeping its progress. */
export async function addLine(uid: string, videoId: string, line: OpeningLine): Promise<void> {
  await setDoc(doc(openingsCol(uid), videoId), { lines: arrayUnion(line) }, { merge: true });
}

export async function deleteOpening(uid: string, videoId: string): Promise<void> {
  await deleteDoc(doc(openingsCol(uid), videoId));
}
