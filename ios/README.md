# Backspace for iPhone

A native SwiftUI app that pulls your Apple Watch data from Apple Health and turns it into
Recovery, Strain and Sleep scores. It also has Due-style reminders that nag until you tick them,
an AI coach, a food log, and prayer times.

## What it reads from Apple Health (automatically)
| Data | Used for |
|---|---|
| Sleep stages (core, deep, REM, awake) | Sleep score, efficiency, debt, tonight's bedtime |
| HRV (SDNN) | Recovery against your 30-day baseline |
| Resting heart rate | Recovery |
| Respiratory rate | Recovery (penalty when it rises above baseline) |
| Heart rate, all day | Strain (Banister TRIMP, 0–21) |
| Workouts (type, minutes, avg HR, kcal) | Workout list, sessions per week |
| Steps, active energy, weight | Vitals, coach context |

It writes the meals and water you log back to Apple Health.

## Build it on your Mac (about 10 minutes, once)
You need a Mac with Xcode 16 (Xcode 15 works too) and an iPhone on iOS 17 or later.

```bash
brew install xcodegen                       # one time
git clone https://github.com/ZiadYousry7/Backspcae.git
cd Backspcae && git checkout claude/brave-cerf-sc7ckl
cd ios && xcodegen && open Backspace.xcodeproj
```

In Xcode:
1. Click the **Backspace** target, open **Signing & Capabilities**, and pick your Apple ID under **Team**.
   If Xcode says the bundle ID is taken, change it to something unique, for example `com.yourname.backspace`.
2. Check that **HealthKit** is listed there. If it isn't, click **+ Capability** and add **HealthKit**.
3. Plug in your iPhone and choose it at the top of the window. On the iPhone, turn on
   Settings › Privacy & Security › **Developer Mode** (it asks you to restart).
4. Press ▶ Run.
5. With a free Apple ID, trust yourself on the iPhone the first time:
   Settings › General › VPN & Device Management › your Apple ID › Trust.

On first launch, allow **all** Health categories and allow notifications.
Then open Settings (gear icon) › AI coach and paste an Anthropic API key from console.anthropic.com.

### Free Apple ID vs paid
- **Free Apple ID:** works, but iOS stops the app after 7 days. Press Run again to renew it. Your data stays.
- **Apple Developer Program ($99/year):** the app lasts a year, and you can install it over the air with TestFlight.

## How the scores work
- **Recovery (0–100):** HRV against your 30-day log-normal baseline (40%), resting HR against baseline (20%),
  sleep score (25%), and the morning check-in (15%). Minus a penalty when yesterday's strain was above 14 or your
  respiratory rate is up. It needs 3 days of history to start, and it gets accurate after about 2 weeks.
- **Strain (0–21):** heart-rate load from all-day heart rate, counted only above 30% of heart-rate reserve.
  The strain target follows recovery: 12–16 when green, 8–12 when yellow, 3–7 when red.
- **Sleep (0–100):** hours against your need (50%), efficiency (15%), deep + REM share (20%), and bedtime consistency (15%).
- **Friday rule:** on Fridays the verdict and the coach push family, rest and faith, with light movement only.

## Reminders
- Type "Call mom at 8pm", "gym in 45m" or "pay bill tomorrow", and the time is read from the text.
- A reminder re-alerts every N minutes (default 5) until you tap **Done** on the notification or in the app.
  The banner also has Snooze 10 min and Snooze 1 hour.
- Repeats: daily, Sun–Thu workdays, weekly, monthly.
- It also schedules the 5 prayer times (Egyptian method, Cairo by default), a morning check-in alert and a wind-down
  alert 30 min before tonight's bedtime. iOS allows 64 pending alerts, so the app always keeps the soonest 60.

## Privacy
All data stays on the iPhone in the app's protected storage. The API key is kept in the Keychain.
The only network call is to api.anthropic.com, and only when you ask the coach something or estimate a meal.
