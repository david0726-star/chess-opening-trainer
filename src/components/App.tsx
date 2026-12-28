"use client";
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import { auth, firebaseConfigured } from "@/lib/firebase";
import { builtInLesson } from "@/lib/series";
import { deleteOpening, listOpenings } from "@/lib/store";
import type { LineProgress, SavedOpening } from "@/lib/types";
import AddScreen from "./AddScreen";
import BrowseScreen from "./BrowseScreen";
import LibraryScreen from "./LibraryScreen";
import OpeningScreen from "./OpeningScreen";
import OpponentScreen from "./OpponentScreen";
import PracticeScreen from "./PracticeScreen";
import StudyScreen from "./StudyScreen";
import { Spinner } from "./ui";

type View =
  | { name: "library" }
  | { name: "add" }
  | { name: "browse" }
  | { name: "opening"; videoId: string }
  | { name: "practice"; videoId: string; lineId: string; startPly?: number }
  | { name: "study"; videoId: string; lineId: string; ply?: number }
  | { name: "opponent"; videoId: string };

export default function App() {
  if (!firebaseConfigured) return <SetupNotice />;
  return <SignedInGate />;
}

function SignedInGate() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    getRedirectResult(auth()).catch((e) => setAuthError(friendlyAuthError(e)));
    return onAuthStateChanged(auth(), setUser);
  }, []);

  if (user === undefined) {
    return (
      <Centered>
        <Spinner />
      </Centered>
    );
  }
  if (!user) return <SignInScreen error={authError} />;
  return <Main user={user} />;
}

function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code.includes("unauthorized-domain")) return "This web address isn't allowed in Firebase yet (see SETUP.md, step 3).";
  if (code.includes("configuration-not-found") || code.includes("operation-not-allowed"))
    return "Google sign-in isn't turned on in Firebase yet (see SETUP.md, step 1.2).";
  if (code.includes("popup-closed") || code.includes("cancelled-popup")) return "Sign-in was cancelled.";
  if (code.includes("network-request-failed")) return "Couldn't connect. Check your internet and try again.";
  return `Sign-in failed. Please try again.${code ? ` (${code})` : ""}`;
}

function SignInScreen({ error }: { error: string | null }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(error);

  async function signIn() {
    setBusy(true);
    setErr(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    // Pop-ups are unreliable in an iPhone home-screen app, so redirect there instead.
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    try {
      if (standalone || mobile) {
        await signInWithRedirect(auth(), provider);
      } else {
        await signInWithPopup(auth(), provider);
      }
    } catch (e) {
      const code = (e as { code?: string })?.code ?? "";
      if (code.includes("popup-blocked")) {
        await signInWithRedirect(auth(), provider);
        return;
      }
      setErr(friendlyAuthError(e));
      setBusy(false);
    }
  }

  return (
    <Centered>
      <div className="flex flex-col items-center gap-6 text-center max-w-sm">
        <div className="text-6xl">♞</div>
        <div>
          <h1 className="text-3xl font-bold">Opening Trainer</h1>
          <p className="text-zinc-400 mt-2">
            Turn chess opening videos into practice. Paste a YouTube link, then drill the moves on a board until you
            know them.
          </p>
        </div>
        <button
          onClick={signIn}
          disabled={busy}
          className="flex items-center gap-3 rounded-full bg-white text-zinc-900 px-6 py-3 font-semibold hover:bg-zinc-200 disabled:opacity-60"
        >
          <GoogleLogo />
          {busy ? "Signing in…" : "Continue with Google"}
        </button>
        {err && <p className="text-sm text-rose-400">{err}</p>}
        <InstallHint />
      </div>
    </Centered>
  );
}

function Main({ user }: { user: User }) {
  const [openings, setOpenings] = useState<SavedOpening[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ name: "library" });

  useEffect(() => {
    listOpenings(user.uid)
      .then(setOpenings)
      .catch(() => setLoadError("Couldn't load your library. Check your connection and reload."));
  }, [user.uid]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view.name]);

  const updateProgress = useCallback((videoId: string, lineId: string, progress: LineProgress) => {
    setOpenings((list) =>
      (list ?? []).map((o) =>
        o.videoId === videoId ? { ...o, progress: { ...o.progress, [lineId]: progress } } : o,
      ),
    );
  }, []);

  const current =
    view.name === "opening" || view.name === "practice" || view.name === "study" || view.name === "opponent"
      ? openings?.find((o) => o.videoId === view.videoId)
      : undefined;

  let content: React.ReactNode;
  if (loadError) content = <p className="text-rose-400">{loadError}</p>;
  else if (!openings) content = <Spinner label="Loading your library…" />;
  else if (view.name === "add")
    content = (
      <AddScreen
        user={user}
        existingIds={openings.map((o) => o.videoId)}
        onBack={() => setView({ name: "library" })}
        onSaved={(o) => {
          setOpenings((list) => [o, ...(list ?? []).filter((x) => x.videoId !== o.videoId)]);
          setView({ name: "opening", videoId: o.videoId });
        }}
      />
    );
  else if (view.name === "browse")
    content = (
      <BrowseScreen
        user={user}
        existingIds={openings.map((o) => o.videoId)}
        onBack={() => setView({ name: "library" })}
        onOpenExisting={(videoId) => setView({ name: "opening", videoId })}
        onSaved={(o) => {
          setOpenings((list) => [o, ...(list ?? []).filter((x) => x.videoId !== o.videoId)]);
          setView({ name: "opening", videoId: o.videoId });
        }}
      />
    );
  else if (view.name === "opening" && current)
    content = (
      <OpeningScreen
        opening={current}
        onBack={() => setView({ name: "library" })}
        onPractice={(lineId, startPly) => setView({ name: "practice", videoId: current.videoId, lineId, startPly })}
        onStudy={(lineId, ply) => setView({ name: "study", videoId: current.videoId, lineId, ply })}
        onOpponent={() => setView({ name: "opponent", videoId: current.videoId })}
        onDelete={async () => {
          await deleteOpening(user.uid, current.videoId);
          // Removing your own copy of a built-in lesson brings the built-in one back.
          const lesson = builtInLesson(current.videoId);
          setOpenings((list) => [...(list ?? []).filter((x) => x.videoId !== current.videoId), ...(lesson ? [lesson] : [])]);
          setView({ name: "library" });
        }}
      />
    );
  else if (view.name === "practice" && current)
    content = (
      <PracticeScreen
        key={`practice-${view.lineId}-${view.startPly ?? 0}`}
        user={user}
        opening={current}
        lineId={view.lineId}
        startPly={view.startPly ?? 0}
        onProgress={(lineId, p) => updateProgress(current.videoId, lineId, p)}
        onStudy={(lineId, ply) => setView({ name: "study", videoId: current.videoId, lineId, ply })}
        onBack={() => setView({ name: "opening", videoId: current.videoId })}
      />
    );
  else if (view.name === "opponent" && current)
    content = (
      <OpponentScreen
        user={user}
        opening={current}
        onLineAdded={(line) =>
          setOpenings((list) =>
            (list ?? []).map((o) => (o.videoId === current.videoId ? { ...o, lines: [...o.lines, line] } : o)),
          )
        }
        onPractice={(lineId) => setView({ name: "practice", videoId: current.videoId, lineId })}
        onBack={() => setView({ name: "opening", videoId: current.videoId })}
      />
    );
  else if (view.name === "study" && current)
    content = (
      <StudyScreen
        key={`study-${view.lineId}-${view.ply ?? 0}`}
        opening={current}
        lineId={view.lineId}
        initialPly={view.ply ?? 0}
        onPractice={(lineId, startPly) => setView({ name: "practice", videoId: current.videoId, lineId, startPly })}
        onBack={() => setView({ name: "opening", videoId: current.videoId })}
      />
    );
  else
    content = (
      <LibraryScreen
        openings={openings}
        onAdd={() => setView({ name: "add" })}
        onBrowse={() => setView({ name: "browse" })}
        onOpen={(videoId) => setView({ name: "opening", videoId })}
      />
    );

  return (
    <div
      className={`mx-auto w-full px-4 pb-16 pt-[max(1rem,env(safe-area-inset-top))] ${
        view.name === "library" || view.name === "opening" || view.name === "browse" ? "max-w-xl" : "max-w-5xl"
      }`}
    >
      <header className="flex items-center justify-between py-3 mb-2">
        <button onClick={() => setView({ name: "library" })} className="font-bold text-lg">
          ♞ Opening Trainer
        </button>
        <div className="flex items-center gap-3">
          {user.photoURL && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.photoURL} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" />
          )}
          <button onClick={() => signOut(auth())} className="text-sm text-zinc-400 hover:text-white">
            Sign out
          </button>
        </div>
      </header>
      {content}
    </div>
  );
}

function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(ios && !standalone);
  }, []);
  if (!show) return null;
  return (
    <p className="text-xs text-zinc-500">
      Install on iPhone: tap the Share button in Safari, then <b>Add to Home Screen</b>.
    </p>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 min-h-dvh items-center justify-center p-6">{children}</div>;
}

function SetupNotice() {
  return (
    <Centered>
      <div className="max-w-md text-center text-zinc-300">
        <h1 className="text-xl font-bold mb-2">Almost there</h1>
        <p>
          Firebase isn&apos;t connected yet. Follow <b>SETUP.md</b> in the project folder to add your Firebase keys to{" "}
          <code>.env.local</code>, then restart the app.
        </p>
      </div>
    </Centered>
  );
}

function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
