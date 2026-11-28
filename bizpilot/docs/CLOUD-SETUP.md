# Turning on cloud sync (owner steps, ~15 minutes)

Cloud sync is built and tested; it needs your own Supabase project (free tier is enough to start). Nothing below needs a developer except step 6.

| # | Where | What to do |
|---|---|---|
| 1 | supabase.com → New project | Name `bizpilot`. Region: the closest to your customers (for Egypt: **Frankfurt, eu-central-1**). Save the database password in your password manager. |
| 2 | GitHub secrets (recommended) | Add the 3 Supabase secrets from `docs/AUTO-UPDATES.md` §1: the database sets itself up and stays updated with every release. *(Manual alternative: Dashboard → SQL Editor → paste all of `supabase/setup.sql` → Run, once, on a new project.)* |
| 3 | **Authentication → Sign In / Providers → Email** | Email enabled, "Confirm email" on. |
| 4 | **Authentication → URL Configuration → Redirect URLs** | Add `app.bizpilot.bizpilot://login-callback`. This lets the **sign-in link** in the email open the app already signed in. Works on the free plan with the default email. |
| 5 | **Authentication → SMTP Settings** (before real users) | Connect an email sender (e.g. Resend, SendGrid, Amazon SES). Until then Supabase's built-in sender only emails **members of your Supabase organization**, about 2 emails per hour: fine for your own tests, not for inviting staff. |
| 5b | **Authentication → Emails → Templates** (after SMTP) | Optional: add `Your BizPilot code: {{ .Token }}` to **Magic link** and **Confirm signup** so the email also shows a 6-digit code (useful when the email is opened on another device). |
| 6 | **Project Settings → API** | Copy the **Project URL** and the **publishable key** (`sb_publishable_…`, or the legacy `anon` key). Both are meant to be inside the app; data is protected by the database rules. **Never** share the `service_role` / secret key. |

Build the app with them:

```bash
cd app
flutter build appbundle --release --dart-define-from-file=config/cloud.json
```

`app/config/cloud.json` holds the project URL and publishable key (both public by design; never put a secret key there). Every push also builds a **test APK** with cloud on and publishes it as the GitHub pre-release **android-test** (Releases page of the repository): open it on an Android phone to install.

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

## Signing in (free plan, no SMTP yet)

1. Open the app → **Sign in** → your email → **Send code**.
2. Open the email **on the same phone** and tap the link: BizPilot opens signed in and shows your businesses.
3. If the email is opened on a computer instead, the link can't reach the phone: request a new one from the phone.

## Checklist once live

- Sign in on two phones with two emails, invite the second as Salesperson, make a sale on each, check both show the same invoices.
- Turn one phone to airplane mode, sell, turn it back: the sale appears on the other phone within ~30 seconds.
- Test **More → Cloud sync → Delete my account** with a test email.
