# Automatic updates (set once, then hands-off)

Three things update themselves:

| What | How | When |
|---|---|---|
| **Data between phones** | Live sync: the server notifies every phone of the business the moment an operation lands (Supabase Realtime); a 30-second check is the safety net | Always on with cloud sync |
| **Database (Supabase)** | GitHub Actions applies new files in `supabase/migrations/` to the live project with `supabase db push` | Every merge to `main`, only after all tests pass |
| **The app on phones** | Over-the-air code updates (Shorebird): every merge to `main` builds a patch; phones download it in the background and use it on the next start, no store review. Changes that touch native code (new plugins, permissions) or a version bump automatically become a new store build instead | Every merge to `main`, after tests |
| **Old versions** | The owner sets `min_build` in the cloud: phones below it show "Update required" and can't continue until updated (data stays safe and syncs after). `latest_build` only shows a "new version available" notice | Whenever you decide |

All deploy jobs skip themselves (with a notice) until their secrets exist, so nothing breaks before setup.

## One-time setup

### 1. Database auto-update (10 minutes)

GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Where to get it |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account (top right) → **Access Tokens** → Generate |
| `SUPABASE_DB_PASSWORD` | The database password you saved when creating the project |
| `SUPABASE_PROJECT_REF` | The id in your project URL: `https://<ref>.supabase.co` |

With these, you can **skip pasting `setup.sql`**: the first run creates everything. If you already pasted it, run the workflow once by hand: **Actions → BizPilot CI → Run workflow**, tick "Database was set up by pasting setup.sql".

### 2. App auto-update (20 minutes)

1. Create a free account at shorebird.dev, install its tool on a computer, then in `bizpilot/app` run `shorebird init` once and commit the `shorebird.yaml` it creates (it holds the app id, not a secret).
2. Run `shorebird login:ci` and save the printed token as secret **`SHOREBIRD_TOKEN`**.
3. Android signing (same key as the store): secrets **`ANDROID_KEYSTORE_BASE64`** (`base64 -w0 upload.jks`), **`ANDROID_KEYSTORE_PASSWORD`**, **`ANDROID_KEY_ALIAS`**, **`ANDROID_KEY_PASSWORD`**.
4. Repository **variables** (not secrets, they ship inside the app): **`SUPABASE_URL`**, **`SUPABASE_KEY`** (publishable key).
5. First store build: **Actions → BizPilot CI → Run workflow → app_release: release**. Download `android-release-bundle` from the run and upload it to Google Play. From then on every merge patches installed phones automatically.

iOS: same idea from a Mac (or Codemagic): `shorebird release ios` once per App Store version, then `shorebird patch ios`.

### 3. Forcing or suggesting an update

Supabase → **Table editor → app_config**:

| Column | Meaning |
|---|---|
| `min_build` | Phones with a lower build must update (blocking screen with "Update now") |
| `latest_build` | Phones with a lower build see "A new version is available" on Home |
| `store_url` | Where "Update now" goes (Play Store link is pre-filled for Android) |

The build number is the number after `+` in `app/pubspec.yaml` (`0.8.0+8` → `8`). Raise `min_build` only after the new version is live in the store.

## Rules of thumb

- Bug fixes and screens: merged → patched on phones automatically (usually within a day as phones restart the app).
- New plugin, permission, or a `version:` bump → new store build (the pipeline does this by itself and attaches the bundle to the run).
- Database changes: add a new file in `supabase/migrations/` (never edit an applied one); tests run first, then it goes live.
- Store rules: over-the-air updates may change app code and screens, not native code or the app's purpose (Shorebird's documented policy for Google Play and the App Store).
