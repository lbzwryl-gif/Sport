# Deploying FUTUREBODY and installing it on an iPhone

An iPhone installs a web app from a normal HTTPS address: no App Store, no Apple Developer account and no review. So deployment has two parts: put the built app on a host, then add it to the Home Screen from Safari.

## What you need

| Item | Cost | Notes |
| --- | --- | --- |
| GitHub account | Free | Hold the code in a **private** repository |
| Hosting: Vercel, Netlify or Cloudflare Pages | Free tier is enough to start | Gives you an HTTPS address. Check the plan terms before any commercial release |
| An iPhone | | Built for Safari 16 and later (iOS 16+). Not yet tested on a real iPhone: see `docs/PHASE-1.md` |
| Custom domain (optional) | Yearly fee | Choose it **before** you install: iPhone storage belongs to the exact address, so changing the address later starts with empty storage |

## 1. Put the code on GitHub

Either way, the repository stays private.

- **From your phone, with Claude (recommended).** Create an empty private repository on github.com (no README, no licence), connect your GitHub account to Claude, and tell Claude the repository name. Claude pushes the code to it. This needs write access to that one repository only.
- **From a computer.** Unzip the project, then in the folder run `git init`, `git add .`, `git commit -m "FUTUREBODY phase 1"`, `git branch -M main`, `git remote add origin <your repository address>`, `git push -u origin main`. Or upload the unzipped files with GitHub's "Add file → Upload files" page.

`node_modules`, `dist` and `.env` files are listed in `.gitignore` and are never uploaded.

## 2. Build and host it

The project already contains the hosting settings for all three hosts: `vercel.json`, `public/_headers` and `public/_redirects`. They send every address to `index.html` (so reloading `/profile` works), set basic security headers, and stop the service worker and manifest from being cached too long.

**Vercel (suggested)**

1. Sign in at vercel.com with GitHub and choose "Add New → Project".
2. Import the repository.
3. Leave the framework preset on **Vite**. Build command `npm run build`, output directory `dist`.
4. Deploy. You get an address such as `https://futurebody-xxxx.vercel.app`.

**Netlify**: "Add new site → Import an existing project", build command `npm run build`, publish directory `dist`.
**Cloudflare Pages**: "Create application → Pages → Connect to Git", framework preset Vite, build command `npm run build`, output directory `dist`.

Node 20.19 or later is required (`.nvmrc` says 22). Phase 1 needs **no environment variables**.

Every later push to `main` deploys a new version automatically.

### If the first build fails

This project was written without network access to the package registry, so its first `npm install && npm run build` has not been run. If the host reports a version conflict or a build error, copy the message and send it to Claude; it is most likely a small version adjustment in `package.json`.

## 3. Install on the iPhone

1. Open the deployed address in **Safari**.
2. Tap the **Share** button (the square with an arrow). On newer versions of iOS the Safari toolbar can hide Share behind a "more" (…) button.
3. Choose **Add to Home Screen**. On iOS 26 the sheet has an **Open as Web App** switch, on by default; leave it on.
4. Tap **Add**. The FUTUREBODY icon appears on the Home Screen.
5. **Open the app from that icon**, not from Safari, and finish the first-run setup there.

The app's own install guide shows the same steps in Hebrew: the banner on Home while the app is not installed, or Profile (the round button at the top of Home) → "התקנה" → "איך מתקינים".

### Why install before entering data

Safari and the installed app keep **separate storage**. Anything entered in a Safari tab is not visible in the installed app. Install first, then enter your data in the installed app. The app asks iOS to keep its data safe and shows on the profile whether iOS agreed. Even so, iOS treats web storage as best effort: data can be cleared when space runs low or when a site has not been used for some time. So **export a backup now and then**: Profile → "נתונים וגיבוי" → "ייצוא כל הנתונים". Home reminds you when a backup is due. If the data is ever lost, open the app and tap "יש לי קובץ גיבוי" on the welcome screen (or Profile → "שחזור מקובץ") and choose the file. Restoring replaces what is on the phone with what is in the file.

### If you already entered data in a Safari tab

Export it there (Profile → "ייצוא כל הנתונים"), install the app, open it from the icon, and on the welcome screen choose "יש לי קובץ גיבוי". The same steps move your data to a new web address, for example when you later add a custom domain.

### Check that it works

- It opens full screen, with no Safari address bar.
- Turn on Airplane mode and open it again: it still opens, and a small "offline" pill appears.
- Add a glass of water on Home, close the app completely and open it again: the amount is still there.

## 4. Updating

Push a change to `main`. The host builds and publishes it. The installed app notices the new version when it is opened and about once an hour while it stays open, and shows a banner, "גרסה חדשה זמינה". Tap "עדכון" to load it, or "אחר כך" to finish what you are doing first.

If an update does not appear, close the app completely (swipe it away) and open it again.

## 5. Removing the app and its data

Deleting the icon from the Home Screen deletes the app's data from the phone. Export a backup first. The same effect is available inside the app: Profile → "נתונים וגיבוי" → "מחיקת כל הנתונים".

## Running it locally

```sh
npm install
npm run dev          # http://localhost:5173, also reachable from your phone on the same Wi-Fi
npm run build        # production build in dist/
npm run preview      # serve the production build locally
npm test             # unit tests
npm run typecheck
npm run check:he     # Hebrew-only dictionary check
```

The service worker, install and offline behaviour only run in the production build (`npm run build` then `npm run preview`), and installing to an iPhone needs HTTPS, so test those on the deployed address.
