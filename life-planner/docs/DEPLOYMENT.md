# Deployment Guide

Three deployables: **Supabase project** (database, auth, storage, jobs), **web app** (Next.js), **mobile apps** (Expo/EAS).

## 1. Accounts you need (external — not included)

| Account | Why | Cost note |
|---|---|---|
| Supabase (Pro recommended) | Postgres, Auth, Storage, pg_cron, daily backups | Free tier pauses idle projects — not for production |
| Web host (Vercel, Netlify, or any Node 20 host / container) | Serves the Next.js app | |
| Email provider (Resend, Postmark, SES or SMTP) | Auth emails (sign-up confirmation, password reset, invites) via Supabase custom SMTP | Supabase's built-in mailer is rate-limited and not for production |
| Apple Developer Program | iOS App Store / TestFlight | USD 99/year |
| Google Play Console | Android distribution | one-time USD 25 |
| Expo account (EAS) | Cloud builds and store submission | free tier available |

## 2. Supabase

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push            # applies supabase/migrations/* in order
```

Then in the Supabase dashboard:
1. **Database → Extensions**: enable `pg_cron`, then re-run migration `20261219000008_scheduled_jobs.sql`'s
   final `DO` block (or `select cron.schedule(...)` from it) if cron was not enabled at push time.
   Check: `select jobname, schedule from cron.job;` → `life-planner-daily` and `life-planner-escalations`.
2. **Authentication → URL configuration**: Site URL = your web URL; redirect URLs = `https://<web>/**` and `lifeplanner://**`.
3. **Authentication → Providers → Email**: keep *Confirm email* on; set password policy (min 8, letters + digits; the app enforces the same).
4. **Authentication → SMTP**: configure your email provider (required for production sign-up/invites).
5. **Storage**: bucket `attachments` is created by migration `0006` (private; access through RLS).
6. **Settings → API**: copy the project URL and the *anon* key. Never ship the service-role key to any client.
7. Backups: enable PITR (Pro) — business records and approvals are audit-relevant.

Generated types (optional, after schema changes): `npm run db:types`.

## 3. Web

Environment variables (see `apps/web/.env.example`):

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
| `NEXT_PUBLIC_SITE_URL` | public web URL (used in invite links and auth redirects) |

Build: `npm ci && npm run build -w @lp/web`; run: `npm run start -w @lp/web` (or Vercel with root `life-planner`, project dir `apps/web`).
Security headers and CSP are set in `apps/web/next.config.ts`; add your Supabase domain if you use a custom domain.
Serve over HTTPS only (required by the service worker and secure cookies).

## 4. Mobile (iOS + Android)

```bash
cd apps/mobile
npm i -g eas-cli && eas login
eas build:configure                     # creates eas.json
eas secret:create --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co
eas secret:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key>
eas build --platform ios                # needs Apple Developer account
eas build --platform android            # needs Play Console for submission
eas submit --platform ios|android
```

Identifiers (in `app.json`): bundle id / package `com.lifeplanner.app`, URL scheme `lifeplanner`.
Change them to your own reverse-DNS before the first store build — they cannot change after publishing.

Platform permissions used today: none beyond network. (No camera, location, contacts, health or
push permissions are requested because those features are not shipped — see the feature matrix.)

## 5. Post-deploy checklist
- [ ] Sign up → confirmation email arrives → sign in on web and phone.
- [ ] Create a task offline on the phone (airplane mode) → reconnect → appears on web.
- [ ] Invite a colleague → they see only assigned work, never personal data.
- [ ] `select public.run_daily_jobs();` returns JSON counts; cron jobs listed.
- [ ] Run `npm run test:db` against a staging database before each production migration.
