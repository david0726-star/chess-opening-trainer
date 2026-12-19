# Opening Trainer

Paste a chess opening video from YouTube (regular videos or Shorts). The app finds the video's variations by itself, from a Lichess study or move list in the description, or from what the narrator says in the captions. Then:

- **Study** each line step by step. Arrows show every move, along with your notes and a built-in coach that explains what each move does. The coach needs no AI or account.
- **Practise** each line from memory. The app plays the opponent's moves, and a hint arrow appears if you get stuck.

You sign in with Google, and your progress is saved to your account. You can install it on an iPhone from Safari with **Add to Home Screen**.

**Getting started:** see [SETUP.md](SETUP.md).

## How it works

| Part | File |
|---|---|
| Finding the variations automatically | `src/components/AutoReader.tsx`, `src/lib/autoLines.ts` |
| Reading spoken moves from captions | `src/lib/captionMoves.ts` |
| Reading PGN / Lichess studies | `src/lib/pgn.ts`, `src/lib/moveTree.ts` |
| Fetching a video's description and captions | `src/lib/youtube-server.ts`, `src/app/api/video-info/route.ts` |
| Entering or fixing moves by hand | `src/components/AddScreen.tsx` |
| Study mode (step through, arrows, explanations) | `src/components/StudyScreen.tsx`, `src/components/Explainer.tsx` |
| Practice mode | `src/components/PracticeScreen.tsx`, `src/components/PracticeBoard.tsx` |
| The built-in coach and opening-name lookup | `src/lib/coach.ts`, `public/openings.json` (from Lichess, public domain) |
| Google sign-in and screen switching | `src/components/App.tsx` |
| Saving openings and progress | `src/lib/store.ts`, `firestore.rules` |
| Mastery scoring and choosing the next line | `src/lib/progress.ts` |
