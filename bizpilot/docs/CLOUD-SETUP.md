# Turning on cloud sync (owner steps, ~15 minutes)

Cloud sync is built and tested; it needs your own Supabase project (free tier is enough to start). Nothing below needs a developer except step 6.

| # | Where | What to do |
|---|---|---|
| 1 | supabase.com → New project | Name `bizpilot`. Region: the closest to your customers (for Egypt: **Frankfurt, eu-central-1**). Save the database password in your password manager. |
| 2 | GitHub secrets (recommended) | Add the 3 Supabase secrets from `docs/AUTO-UPDATES.md` §1: the database sets itself up and stays updated with every release. *(Manual alternative: Dashboard → SQL Editor → paste all of `supabase/setup.sql` → Run, once, on a new project.)* |
| 3 | **Authentication → Sign In / Providers → Email** | Email enabled, "Confirm email" on. |
| 4 | **Authentication → Emails → Templates → Magic link** | Make the email show the code: put `{{ .Token }}` in the body, e.g. `Your BizPilot code: {{ .Token }}`. Do the same in **Confirm signup**. (The app signs in with a 6-digit code, no links.) |
| 5 | **Authentication → SMTP Settings** | Before real users: connect an email sender (e.g. Resend, SendGrid, Amazon SES). Supabase's built-in sender only allows a few emails per hour, for testing. |
| 6 | **Project Settings → API** | Copy the **Project URL** and the **publishable key** (`sb_publishable_…`, or the legacy `anon` key). Both are meant to be inside the app; data is protected by the database rules. **Never** share the `service_role` / secret key. |

Build the app with them:

```bash
cd app
flutter build appbundle --release \
  --dart-define=SUPABASE_URL=https://YOUR-PROJECT.supabase.co \
  --dart-define=SUPABASE_KEY=sb_publishable_XXXX
```

Without these two values the app runs exactly as before (local mode), which is also how the web preview runs.

## How it works (one paragraph)

Every change in the app (a sale, a payment, a stock count...) is recorded as an **operation**. It shows on the phone at once, works offline, and is queued. When online, operations are sent to the server, which checks the sender's role for that kind of operation and appends it to **one ordered log per business**. Every phone replays the log in the same order with the same rules, so all phones show identical books, with one gapless invoice series. If two phones sell the last carton while offline, the later one is refused on every phone and its user is told. The log can't be edited or deleted (except by the owner's account deletion).

## Who can do what (enforced by the server)

| Role | Can |
|---|---|
| Owner | Everything, incl. team, settings, restore, account deletion |
| Admin | Everything except deleting the business |
| Manager | Sales, returns/voids, payments in, stock, purchasing incl. approval, customers, suppliers |
| Salesperson | Sales, payments in, customers |
| Inventory staff | Products, stock counts/adjustments, purchase drafts, receiving |
| Finance | Payments in/out, expenses |
| Merchandiser | (store visits, coming with Milestone 4) |

Invite people from **More → Team & roles** by email; they join when they sign in with that email.

## Checklist once live

- Sign in on two phones with two emails, invite the second as Salesperson, make a sale on each, check both show the same invoices.
- Turn one phone to airplane mode, sell, turn it back: the sale appears on the other phone within ~30 seconds.
- Test **More → Cloud sync → Delete my account** with a test email.
