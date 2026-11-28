# Changelog

## [0.8.1] 2026-11-28: Connected to the live project
### Added
- **Sign in with the email link**: tapping the link in Supabase's default email opens the app already signed in (Android and iOS app links), so sign-in works on the free plan before an email service or templates are set up. The 6-digit code still works once templates show it.
- Tapping the link from anywhere in the app goes straight to choosing the business.
- `app/config/cloud.json`: the live project's public settings; every build uses it.
- **Test APK on every push**: CI builds an Android APK with cloud on and publishes it as the GitHub pre-release "android-test" (direct download on the phone).
- Live smoke test (`test/live_supabase_test.dart`, opt-in): the app's cloud code against the real project. Run 2026-11-28: update rules readable, protected functions present and refusing signed-out users, data hidden by RLS.
### Changed
- Version 0.8.1 (build 9).

## [0.8.0] 2026-11-28: Everything updates itself
### Added
- **Live sync**: a sale, payment or count on one phone appears on the business's other phones in about a second (Supabase Realtime; the 30-second check stays as a safety net).
- **App updates itself**: over-the-air code updates (Shorebird). Every merge to `main` patches installed phones; a downloaded update shows "reopen the app to apply it". Native changes or a version bump automatically produce a new store build instead.
- **Owner-controlled updates**: `app_config` in the cloud. `min_build` blocks older phones with an "Update required" screen (data stays safe); `latest_build` shows "A new version is available".
- **Database updates itself**: CI applies new migrations to the live Supabase project after all tests pass; the first run can set up a fresh project (no SQL pasting).
- Owner guide `docs/AUTO-UPDATES.md`; ADR-016.
- Tests: live sync between two phones (proved to fail without live notifications), forced-update screen, update notices, version/build consistency; database: `app_config` read-only from the app, Realtime publication.
### Changed
- Version 0.8.0 (build 8). Builds without cloud or code-push settings behave as before.

## [0.7.0] 2026-11-28: Cloud sync, sign-in, real team
### Added
- **Sign in with an emailed 6-digit code** (no passwords). Welcome screen and More → Cloud sync.
- **Cloud sync** (ADR-014): every change is an operation that shows instantly, works offline, queues, and syncs every 30 s, on app resume and right after each change. All phones end with identical books and one gapless invoice series. Status everywhere: Synced / Syncing / N waiting / Offline; invoices waiting to sync are marked.
- **Conflicts handled**: if two phones sell the last stock offline, the later sale is refused on every phone and its user sees why (Cloud sync screen).
- **Move this phone's business to the cloud** in one tap, or create a new cloud business; open it on any phone.
- **Real team**: invite by email with a role; they join when they sign in. The server enforces each role per action (e.g. a salesperson can sell but cannot change settings, adjust stock or approve purchases); the app refuses early with a clear message.
- **Delete my account** (required by Google Play / App Store): removes the sign-in and every owned business with all its data.
- Database: `ledger_ops` append-only log, `push_ops` (ordered, idempotent, permission per op), invitations, `delete_my_account`; one-file `supabase/setup.sql`; owner guide `docs/CLOUD-SETUP.md`.
- Tests: 12 sync-engine tests (offline on two phones, last-carton conflict, lost reply, role refusal, restart), a full in-app cloud flow (sign in, wrong code, create, sync, invite, second phone, refused action), app/server permission parity, 7 database test groups.
### Fixed
- Dialogs (restore, delete all, create business) disposed their text field while closing, which could throw.
- Inventory staff can now do stock counts and maintain products, as the role description says.
### Changed
- Privacy policy covers cloud storage, team access and account deletion.
- Version 0.7.0 (build 7). Without cloud settings in the build, the app runs exactly as 0.6 (local mode).

## [0.6.0] 2026-11-27: Ready-for-store details
### Added
- **Saved on the device**: everything is kept between launches (phone storage; browser storage on web). Settings and language too.
- **Data & privacy** (More): backup (share or copy), restore (paste), export to Excel/CSV (invoices, stock, customers, expenses, P&L, Arabic-safe), delete all data with type-to-confirm, privacy policy, terms of use.
- **Report a problem**: on-device error log (last 30) with copy / clear and the app version.
- **Invoice sharing**: WhatsApp message to the customer's number, branded A4 PDF (logo, Arabic right-to-left), print.
- **Edit**: draft invoices (items, customer, date, discount), customers, suppliers.
- **Date picker** for sales, payments and expenses (past 12 months).
- **Stock count**: enter counted quantities, see differences and value, post only the differences as reasoned adjustments.
- **Team & roles**: owner + invited members (pending until cloud sync) with the 7 roles described.
- Android release signing via `android/key.properties` (git-ignored, example provided); store listing AR/EN and release checklist in `docs/`.
### Fixed
- Switching tabs left the previous tab visible underneath the new one (its fade-out was frozen), so screens overlapped. Now covered by a test.
### Changed
- "Leave this business" now asks for confirmation and clears the device data.
- Arabic dates use the same digits as amounts (Western by default, Eastern with the setting).
- Version 0.6.0 (build 6).

## [0.5.0] 2026-11-27: Brand identity from the owner's logo
- Logo cut out cleanly (flat brand colours, 2x) and used everywhere: Home header, More, welcome screen, launch screens, app icons (Android, iOS, web) and favicon.
- Colour system rebuilt from the logo: mint #00ECBB, sky #00A5FF, blue #015AFF, navy #000026 (see docs/brand/README.md).
- Intro animation: the three pieces of the logo fly in and lock together, then the name appears in the logo gradient.
- Brand gradient on the centre "+" button, Commercial Partner, success check and charts; web loading screen on navy with the logo.

## [0.4.0] 2026-11-27: Stability fix, simpler "Clear Blue" UI, motion tied to work
### Fixed
- Preview crashed / overheated phones: the animated full-screen background repainted the whole app every frame (idle 3 fps under a 6x CPU throttle). Backgrounds are now static, looping effects removed, backdrop blur removed, unused icon fonts no longer loaded. Same test: idle 55 fps, JS heap 40 → 33 MB, faster start.
- Saving a form opened directly by link no longer tries to go back to a missing screen.
- Account dropdowns no longer overflow on narrow screens.
### Changed
- Light, readable blue theme; Home simplified to one summary card (tap or swipe between sales / profit / cash), 4 quick actions, today's recommendation, up to 3 alerts, 4 indicators and the chart.
### Added
- Success animation after every operation (check draws itself, sparks, fade), chart grow-in animation.

## [0.3.0] 2026-11-27: Midnight Blue redesign, interactive motion, Easy Access
- New single "Midnight Blue" look: deep blue canvas with drifting light, glass cards, electric-blue / cyan glows.
- Interactive motion: 3D tilt + glare that follows the finger on cards, swipeable 3D card deck (sales, profit, cash), sliding segmented controls, chart you can switch (line / bars) and scrub with haptic ticks, pull-to-refresh, swipe an unpaid invoice to record a payment.
- Easy Access: raised "+" in the navigation bar opens every frequent action over a blurred backdrop; global search (actions, products, customers, invoices) from Home and Quick Access.
- Loading splash matches the new look. Reduce-motion still stops all looping/pointer effects.

## [0.2.0] 2026-11-26: Visual redesign
- New "flight deck" identity: navy → teal gradients, gold highlights, custom BizPilot logo mark, soft elevated cards.
- Phosphor icon set (regular/bold/fill) across the app, mirrored automatically in Arabic.
- Motion: animated aurora backgrounds, count-up numbers, target progress ring, sparkline, staggered card/list entrances, press feedback, floating glass navigation bar with animated selection, cross-fading tabs, shared-axis page transitions. All looping motion stops when the device's "reduce motion" setting is on.
- Home rebuilt: hero header, quick actions, "today's recommendation" card from the Purchase Advisor, KPI grid.
- Welcome, Commercial Partner and Purchase Advisor screens redesigned.

## [0.1.0] 2026-11-26: First working build (Milestone 1 + core of 2 and 3.5)
Owner instruction "Make an application" taken as approval of the recommended defaults in DECISIONS.md.

### Added
- `bizpilot_calc`: deterministic pricing, discount/promo, invoice (none/exclusive/inclusive VAT), WAC, reorder + confidence, receivables. 28 tests.
- Flutter app (local/demo mode): onboarding, Arabic/English RTL, Command Center, sales/payments/returns/void, customers, products and stock adjustments, purchase orders with approval, finance P&L/aging/expenses, Purchase Advisor (draft POs, never auto-sent), discount check, settings. 15 tests.
- Demo business: 75 days of simulated distributor activity run through the real posting engine (so it reconciles).
- Supabase: tenancy/roles/permissions, RLS on all tables, composite tenant foreign keys, posting functions, audit log, append-only ledgers, isolation + posting tests.
- CI workflow, `.env.example`, ARB generator for translations.

### Changed
- ADR-005: posting functions are `SECURITY DEFINER` with explicit permission checks (instead of `SECURITY INVOKER`), so RLS can never silently filter rows mid-posting.
- Reorder engine: no urgency when stock + approved inbound already covers demand.

### Known gaps
- App not yet connected to Supabase (needs project + region decision D-13). Local data resets on restart.
- Server-side void/return RPCs, exports, stock counts, merchandising, AI chat, subscriptions: next milestones.

## [Milestone 0] 2026-11-26: Requirements & product decisions (awaiting approval)
- Added architecture proposal, MVP scope + screen inventory (~85 screens), calculation spec, build plan with risks and external dependencies.
- Added DECISIONS.md (21 open decisions with recommended defaults, 10 proposed ADRs) and ASSUMPTIONS.md.
- No application code yet; Milestone 1 starts after owner approval.
