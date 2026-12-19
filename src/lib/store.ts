"use client";
// Saved openings and practice progress live in Firestore at
// users/{uid}/openings/{videoId}. Only the signed-in user can read or write
// their own documents (see firestore.rules).
import { arrayUnion, collection, deleteDoc, doc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { LineProgress, OpeningData, OpeningLine, SavedOpening } from "./types";

const openingsCol = (uid: string) => collection(db(), "users", uid, "openings");

export async function listOpenings(uid: string): Promise<SavedOpening[]> {
  const snap = await getDocs(openingsCol(uid));
  return snap.docs
    .map((d) => d.data() as SavedOpening)
    .sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveOpening(uid: string, data: OpeningData): Promise<SavedOpening> {
  const opening: SavedOpening = { ...data, savedAt: Date.now(), progress: {} };
  await setDoc(doc(openingsCol(uid), data.videoId), opening);
  return opening;
}

export async function saveLineProgress(
  uid: string,
  videoId: string,
  lineId: string,
  progress: LineProgress,
): Promise<void> {
  await updateDoc(doc(openingsCol(uid), videoId), { [`progress.${lineId}`]: progress });
}

/** Adds one line to a saved opening, keeping its progress. */
export async function addLine(uid: string, videoId: string, line: OpeningLine): Promise<void> {
  await updateDoc(doc(openingsCol(uid), videoId), { lines: arrayUnion(line) });
}

export async function deleteOpening(uid: string, videoId: string): Promise<void> {
  await deleteDoc(doc(openingsCol(uid), videoId));
}
