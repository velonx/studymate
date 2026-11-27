# StudyMate for Android: publishing on Google Play

The Android app is a **Trusted Web Activity (TWA)**: a small native shell that opens
`https://studymate.velonx.in` full-screen in Chrome. All features, updates and data come
from the website, so you only publish a new app version when the icon, name, colours or
package settings change.

| Setting | Value | Where |
|---|---|---|
| Package name | `in.studymate.app` (permanent once published) | `twa.config.json` |
| Site | `studymate.velonx.in`, opens at `/dashboard` | `twa.config.json` |
| Min Android | 7.0 (API 24) · target API 36 | `app/build.gradle` |

`twa.config.json` is the single source of truth. After editing it, run
`node scripts/sync-assetlinks.mjs` and rebuild.

## What you need

- JDK 17+ and the Android SDK (Android Studio installs both; `local.properties` points at the SDK).
- Node.js (for the two helper scripts).
- A Google Play developer account (one-time US$25). New personal accounts must run a
  **closed test with at least 12 testers for 14 days** before they can publish to production.
- The website deployed at `https://studymate.velonx.in` (see `../DEPLOY.md`).

## 1. Create your upload key (once)

```bash
keytool -genkeypair -v -keystore ~/studymate-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Keep the `.jks` file and its password in a password manager **and** a second backup.
Never commit it (`.gitignore` already blocks `*.jks`). With Play App Signing, Google holds the
real signing key; if you lose the upload key you can ask Google to reset it, but it takes days.

## 2. Build the release bundle

```bash
export STUDYMATE_KEYSTORE=~/studymate-upload.jks
export STUDYMATE_KEYSTORE_PASSWORD='…'   # or type it into the shell without saving history
./gradlew bundleRelease
```

Output: `app/build/outputs/bundle/release/app-release.aab`.

## 3. Create the app in Play Console

1. **Create app** → name *StudyMate: Study Planner*, default language, App, Free.
2. Fill **Policy → App content** and **Store presence → Main store listing** using
   [`store/listing.md`](store/listing.md) (texts, data safety answers, target audience 13+,
   graphics from `store/`).
3. **Testing → Internal testing → Create release**, upload `app-release.aab`. Accept Play App Signing.

## 4. Link the app to the website (Digital Asset Links)

Without this the app shows a browser address bar at the top.

1. Play Console → **Test and release → App integrity → App signing**. Copy both
   SHA-256 fingerprints: *App signing key certificate* (Google's) and *Upload key certificate* (yours).
   You can also print your upload key's with `node scripts/fingerprint.mjs ~/studymate-upload.jks`.
2. Put both in `twa.config.json`:
   ```json
   "sha256Fingerprints": ["AA:BB:…(Play signing)", "CC:DD:…(upload)"]
   ```
3. `node scripts/sync-assetlinks.mjs` → updates `frontend/public/.well-known/assetlinks.json`.
4. Redeploy the website and check it serves the file as JSON:
   ```bash
   curl -i https://studymate.velonx.in/.well-known/assetlinks.json
   ```
   Google's checker: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://studymate.velonx.in&relation=delegate_permission/common.handle_all_urls`
5. Install from the internal testing link on a phone: no address bar = verified.

## 5. Screenshots

Open each screen in the verified app on a phone (USB debugging on) and run
`scripts/screenshots.sh dashboard`, `scripts/screenshots.sh roadmap`, … Files land in
`store/screenshots/`. Use a demo account with realistic data, not real student data.

## 6. Closed test → production

1. **Closed testing**: add at least 12 testers (email list or Google Group), share the opt-in link,
   keep them opted in for 14 days. Collect feedback via the app's Support page.
2. **Production → Create release**: promote the same bundle, roll out to a percentage first.

## Updating the app

Website changes need no app update. For an app update (new icon, colours, package settings):
increase `versionCode` (and `versionName`) in `twa.config.json`, rebuild with step 2, upload.

To regenerate icons after changing `themeColor`: `python3 scripts/make_icons.py` (needs Pillow).

## Testing locally

```bash
STUDYMATE_DEV_URL=http://localhost:5173/dashboard ./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:5173 tcp:5173
adb shell am start -n in.studymate.app/com.google.androidbrowserhelper.trusted.LauncherActivity
```

The debug build isn't verified against localhost, so Chrome shows its address bar; that's expected.
The phone/emulator needs Chrome set up (its first-run screen must be completed once).

## Troubleshooting

| Symptom | Fix |
|---|---|
| Address bar visible in release app | Fingerprints in `assetlinks.json` don't match the installed signing key, or the file isn't reachable at the URL above. Play-installed builds use Google's key; sideloaded builds use your upload key: include both. |
| App opens in a normal browser tab | Chrome (or another TWA browser) is missing or very old on the device. |
| Build fails with "SDK location not found" | Set `sdk.dir` in `local.properties`. |
| `checkTwaConfig` fails | Fix the value it names in `twa.config.json`. |
