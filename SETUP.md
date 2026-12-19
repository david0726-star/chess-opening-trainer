# Setting up Opening Trainer

You'll do three things, each once:

1. Create a Firebase project. It handles Google sign-in and saves your progress.
2. Run the app on your PC to try it.
3. Put it online and install it on your iPhone.

Everything here is free. Some of these services have age rules on their sign-up pages, so check them first. If a service needs an adult, ask a parent or guardian to create that account or help you set it up.

---

## 1. Firebase (Google sign-in + saved progress)

1. Go to <https://console.firebase.google.com> and click **Create a project**. Any name works (e.g. `opening-trainer`). You can turn Google Analytics off.
2. **Turn on Google sign-in:** in the left menu choose **Security → Authentication** (or **Build → Authentication**). Click **Get started**, then **Sign-in method → Google → Enable**. Pick your support email and click **Save**.
3. **Create the database:** choose **Databases → Firestore** (or **Build → Firestore Database**), then **Create database**. Pick a location near you and choose **production mode**. Skip any paid backup options.
4. **Lock down the database:** open the **Rules** tab of Firestore. Replace everything there with the contents of `firestore.rules` from this folder, then click **Publish**. This makes sure each user can only see their own data.
5. **Get your web keys:** click the ⚙️ gear → **Project settings**. Under **Your apps**, click the **</>** (Web) icon, give it a nickname and click **Register app**. Leave Firebase Hosting unticked. You'll see a `firebaseConfig` block. Keep that page open.

## 2. Run it on your PC

1. In the project folder, copy `.env.example` to a new file named `.env.local`. Fill it in from `firebaseConfig`:

   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=...        (apiKey)
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...     (projectId)
   NEXT_PUBLIC_FIREBASE_APP_ID=...         (appId)
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...    (authDomain, e.g. opening-trainer.firebaseapp.com)
   ```

2. Open PowerShell in the project folder and run:

   ```
   npm run dev
   ```

3. Open <http://localhost:3000>, sign in with Google and add a video.

If you change `.env.local` while the app is running, stop it with **Ctrl+C** and run `npm run dev` again.

## 3. Put it online and install it on your iPhone

Your iPhone needs a real web address, so you'll host the app on **Vercel**. Its free plan covers personal projects.

1. **Upload the code to GitHub.** Make an account at <https://github.com>, then create a new **private** repository named `chess-opening-trainer` and leave it empty. Then run these commands in the project folder, using your GitHub username:

   ```
   git config --global user.name "Your Name"
   git config --global user.email "the-email-on-your-github-account"
   git add -A
   git commit -m "First version"
   git remote add origin https://github.com/YOUR-USERNAME/chess-opening-trainer.git
   git push -u origin main
   ```

   You only need the two `git config` lines once per computer. Your `.env.local` file is never uploaded.

2. **Deploy.** Sign in to <https://vercel.com> with GitHub. Click **Add New → Project** and import the repository. Before you click Deploy, open **Environment Variables** and add the same four values as in `.env.local`, with one change:
   - set `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` to your Vercel address, e.g. `chess-opening-trainer.vercel.app`, with no `https://`.

   Then click **Deploy**. Vercel shows your address when the deploy finishes. If it differs from what you guessed, fix the variable under **Settings → Environment Variables** and redeploy.

3. **Allow sign-in from that address. This step is required, or Google sign-in will fail.**
   - Firebase console → **Authentication → Settings → Authorized domains → Add domain** → `chess-opening-trainer.vercel.app`
   - Go to <https://console.cloud.google.com/apis/credentials> and select your Firebase project at the top. Open **OAuth 2.0 Client IDs → Web client (auto created by Google Service)**. Under **Authorized redirect URIs**, add
     `https://chess-opening-trainer.vercel.app/__/auth/handler`, then click **Save**.

4. **Install on iPhone:** open your Vercel address in **Safari**, tap the **Share** button and choose **Add to Home Screen**. The app gets its own icon and opens full-screen like a normal app.

To update the app later, run `git add -A`, then `git commit -m "describe change"`, then `git push`. Vercel redeploys automatically.

---

## Good to know

- **Adding a video:** paste the link and the app finds the variations by itself. It looks in this order:
  1. A **Lichess study** linked in the video's description. These are exactly the YouTuber's own moves.
  2. **Moves written in the description**, like "1. e4 e5 2. Nf3".
  3. **What the narrator says**, read from the video's captions. This is usually right on the main line but can get side variations wrong, so check each one with **▶ Watch**, remove wrong ones with ✕, or tap **Fix by hand** to correct them on a board.
- **Videos without captions:** the app asks you to paste the transcript (on YouTube: description → **Show transcript**, then copy it). Music-only Shorts with no spoken moves can't be read, so add those by hand.
- **Once the app is online:** YouTube sometimes blocks caption downloads from hosting servers like Vercel. If every video says it has no captions, paste the transcript instead.
- **Video times:** lines read from captions get a video time for each move. Lines entered by hand get times if the video is playing while you enter them. Study jumps the video to each move, and Practice has a **Watch this part** button.
- **Practising part of a line:** in Study, tap a move and choose **Practice from here**, or use **Start from** on the Practice screen. Only full runs from the beginning change the mastery score.
- **The coach:** the "Why this move?" box is worked out by the app from the position itself: development, centre control, attacks, pins, forks, castling and so on. It needs no AI or internet, so it's always free. It explains what a move *does*. For deeper plans, add your own notes from the video.
- **Opening names** come from Lichess's public-domain list of about 3,900 openings.
- **App Store later:** if you ever want a real App Store listing, this web app can be wrapped with a tool like Capacitor. That needs an Apple Developer account ($99/year).
