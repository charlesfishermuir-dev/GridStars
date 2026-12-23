# GridStars Game Day (Rookie rules)

A phone and tablet companion for playtesting GridStars at the table. It is the scoreboard, resolves each play, keeps stats, and exports one row per game for the Playtest Log.

- No accounts, no server. Everything is saved on the device you use (in the browser's storage).
- Works offline once it's installed from the online version (see Part 2).

---

## Where things are

| What | File |
|---|---|
| **All rules, charts, rosters and cards** | `src/rules/rookie-v0.3.1.ts` |
| How the app reads unclear rules | `RULES-NOTES.md` |
| Play-resolution engine | `src/engine/game.ts` |
| Stats | `src/engine/stats.ts` |
| Playtest summary and export | `src/engine/playtest.ts` |
| Screens | `src/ui/` |
| Tests | `src/engine/*.test.ts` |

**To change a number** (a rating, a chart row, the field-goal table, a card), edit `src/rules/rookie-v0.3.1.ts` and save. The `settings` block at the top has the matchup bonus, Momentum cap, Momentum per drive, drives per team and the field-goal table.

**For a quick test game without editing code** (for example a "+3 test game"), open **Settings** in the app. There you can change the matchup bonus, drives per team, Momentum cap and Momentum per drive, and rename teams or edit rosters. Changes apply to the next new game, and each game keeps the settings it started with (they're shown in its summary and export).

---

## Part 1: Run it on your Mac and open it on your phone (home wifi)

You only need to do steps 1–2 once.

1. **Install Node.js** (the engine that runs the app). On your Mac this is already done (Node 24). On another Mac, download the "LTS" installer from https://nodejs.org and double-click it.
2. **Open Terminal** (press ⌘ Space, type `Terminal`, press Return) and paste this line, then press Return:
   ```
   cd ~/Projects/GridStars && npm install
   ```
   This downloads the app's building blocks. It takes a minute and is only needed once (and again if a step below says "command not found").
3. **Start the app:**
   ```
   cd ~/Projects/GridStars && npm run dev -- --host
   ```
   Terminal prints two addresses, like:
   ```
   ➜  Local:   http://localhost:5173/
   ➜  Network: http://192.168.1.23:5173/
   ```
4. **On the Mac:** open the `Local` address in Safari or Chrome.
5. **On your iPhone or iPad:** make sure it's on the **same wifi** as the Mac, open Safari and type the `Network` address exactly (the numbers will be different from the example).
6. **To stop it:** click in the Terminal window and press `Control C`. Leave Terminal open while you play: closing it stops the app.

Notes for this "home wifi" way:
- The Mac must stay awake and on the same wifi.
- Games are saved on the **phone** (in Safari), not on the Mac.
- Offline install doesn't work this way: iPhones only allow it from a secure (`https://`) website. For the table with poor wifi, use Part 2.
- If macOS asks "Allow incoming network connections?" for `node`, click **Allow**.

**Run the tests** (to check the rules engine after you change a number):
```
cd ~/Projects/GridStars && npm test
```
You should see `Tests  240 passed`. If a test fails after you changed a rule on purpose, the test is checking the old number: tell Claude what you changed and it will update the test.

---

## Part 2: Put it online for free (works anywhere, installs on the phone, works offline)

> **Where it lives now (since Dec 22 2026):** https://charlesfishermuir-dev.github.io/GridStars/ (GitHub Pages, repo `charlesfishermuir-dev/GridStars`). Every push to `main` runs the tests and puts the new version live by itself, in about a minute. The old Netlify address (`gridstars-gameday.netlify.app`) stays on the last version uploaded there, but it no longer gets updates: the Netlify credits ran out, and Netlify's free plan adds its own badge script to every page.

Pick **one** of these. **Netlify is the easiest** (no code tools, drag and drop). **GitHub Pages** is better if you'll update often: after the first setup, every update goes live by itself.

### Option A: Netlify (drag and drop)

1. In Terminal, build the app:
   ```
   cd ~/Projects/GridStars && npm run build
   ```
   This makes a folder called `dist` inside `Projects/GridStars`.
2. Go to https://app.netlify.com/signup and create a free account (email or GitHub sign-in).
   *Without an account, a dropped site is deleted after an hour.*
3. Go to https://app.netlify.com/drop.
4. Open Finder → Desktop → Projects → GridStars. Drag the **`dist`** folder onto the Netlify page.
5. Netlify gives you an address like `https://shiny-cupcake-123.netlify.app`. Open it on your phone.
   - To get a nicer name: in Netlify, **Site configuration → Change site name** (e.g. `gridstars-gameday.netlify.app`).
6. **To update later:** run step 1 again. Then in Netlify open your site → **Deploys** → drag the new `dist` folder onto the "Drag and drop your site output folder here" box.

### Option B: GitHub Pages (updates itself on every push)

One-time setup:

1. Create a free account at https://github.com.
2. Create a new repository: click **+** (top right) → **New repository**. Name it **`GridStars`** (exactly; the app's address depends on it). Choose **Public**, and **don't** tick "Add a README". Click **Create repository**.
3. In Terminal, paste these lines one at a time (replace `YOUR-USERNAME` with your GitHub username):
   ```
   cd ~/Projects/GridStars
   git init -b main
   git add .
   git commit -m "GridStars Game Day v0.3.1"
   git remote add origin https://github.com/YOUR-USERNAME/GridStars.git
   git push -u origin main
   ```
   - If `git` asks you to set your name and email first, run the two lines it shows you, then repeat the `git commit` line.
   - When `git push` asks for a **username**, type your GitHub username. When it asks for a **password**, it wants a GitHub *token*, not your GitHub password. To make one: go to https://github.com/settings/tokens → **Generate new token (classic)**, tick **repo** and **workflow**, click **Generate**, copy it and paste it at the password prompt (nothing shows while you paste; press Return). Your Mac remembers it after that.
4. On GitHub, open your repository → **Settings** → **Pages** (left side) → under **Build and deployment → Source**, choose **GitHub Actions**.
5. Click the **Actions** tab. The "Deploy to GitHub Pages" job runs (it also runs the tests). When it shows a green tick, your app is live at:
   ```
   https://YOUR-USERNAME.github.io/GridStars/
   ```
   If it ran before you finished step 4 and failed, click it → **Re-run all jobs**.

To update later, after changing a file:
```
cd ~/Projects/GridStars
git add .
git commit -m "Describe the change, e.g. matchup bonus +3"
git push
```
It's live again a minute or two later. If the tests fail, the update is **not** published, so a broken rule change can't reach the table.

### Install it on your iPhone or iPad (from the online address)

1. Open the online address in **Safari**.
2. Tap the **Share** button (square with an arrow) → **Add to Home Screen** → **Add**.
3. Open GridStars from the home screen icon once **while on wifi**. After that it works with no internet.
4. When you publish an update, open the app on wifi. It picks up the new version by itself (close and reopen it if you don't see the change).

---

## Good to know

- **Saving:** every tap is saved on the device. A refresh, a closed tab or a dead battery won't lose a game. Each device (and the home-wifi address vs the online address) has its own separate saves.
- **Backups:** clearing Safari's website data erases the games. Use **Download CSV** and **Full play-by-play CSV** on the Game Over screen for anything you want to keep.
- **Undo** steps back one play at a time, even from the Game Over screen.
- **Copy row** copies the 17 Playtest Log columns, tab-separated. Click the first empty row of the log and paste. (On the home-wifi address some phones block copying; use Download CSV there.)
- **Paused time** doesn't count toward game length.
