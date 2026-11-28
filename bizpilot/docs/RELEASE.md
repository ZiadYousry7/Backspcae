# Release checklist

## One-time setup (owner)

| # | Item | Who | Notes |
|---|---|---|---|
| 1 | Google Play developer account | Owner | One-time $25. Organisation account needs a D-U-N-S number |
| 2 | Apple Developer Program | Owner | $99/year. Needs a Mac (or a cloud Mac / Codemagic) to build and upload |
| 3 | Upload keystore (Android) | Owner | See "Android signing". Back it up in two places; losing it blocks updates unless Play App Signing is on (it is by default) |
| 4 | Support email + privacy policy URL | Owner | Required by both stores. Text is in the app (More → Data & privacy) |
| 5 | Trademark check for "BizPilot" | Owner | Several products use similar names; check Egypt + target markets before marketing spend |
| 6 | Legal review of privacy policy and terms | Owner | Texts in `app/tool/l10n_strings.py` (`privacyBody`, `termsBody`) |

## Android signing

```bash
keytool -genkey -v -keystore ~/bizpilot-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
cp app/android/key.properties.example app/android/key.properties   # fill in; git-ignored
cd app && flutter build appbundle --release \
  --dart-define=SUPABASE_URL=https://YOUR-PROJECT.supabase.co \
  --dart-define=SUPABASE_KEY=sb_publishable_XXXX                   # → build/app/outputs/bundle/release/app-release.aab
```

Without `key.properties` the release build falls back to debug keys (fine locally, rejected by Play).

## iOS

```bash
cd app && flutter build ipa --release     # on a Mac with Xcode; set the Team in Runner → Signing & Capabilities
```

Bundle id: `app.bizpilot.bizpilot` (permanent once published, same as the Android application id).

## Every release

1. Only for a new **store** version: bump `version:` in `app/pubspec.yaml` and `appVersion` / `appBuild` in `app/lib/core/app_info.dart` (a test checks they match). Fixes without a version bump reach phones as over-the-air patches (`docs/AUTO-UPDATES.md`). After the store version is live, raise `latest_build` (and `min_build` if older phones must stop) in Supabase `app_config`.
2. `CHANGELOG.md` entry.
3. Green CI: calc tests, `flutter analyze`, `flutter test`, database tests, secret scan.
4. Manual pass on a real Android phone and iPhone, in Arabic and English: onboarding, sale → confirm → WhatsApp / PDF → payment, return, stock count, purchase order receive, backup → delete all → restore; with cloud: sign in, two phones, offline sale, invite a salesperson, delete a test account.
5. Store listing text: `docs/store/STORE-LISTING.md`. Update the data-safety answers if anything about data changed.
6. Release to internal testing → closed testing (Play requires 12 testers for 14 days on new personal accounts) → production.

## Known limits of the current version

- Cloud sync needs the owner's Supabase project (`docs/CLOUD-SETUP.md`); builds without it run in local mode.
- All phones of a business should run the same app version (a newer operation type pauses sync on older apps with "update the app").
- Invoices are not ETA e-invoices.
