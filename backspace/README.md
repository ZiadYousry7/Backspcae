# Backspace

A personal health coach and reminders app in one page. Original design, built for Ziad.

Live (private): https://claude.ai/artifact/QLcZ4ca75fsMxusxwQHt4P

- **Today**: Recovery %, Strain (0–21), Sleep score, a daily verdict, an AI brief, fuel, what's next, journal habits
- **Sleep**: duration and score, 7-day sleep debt, tonight's bedtime, 14-day trends
- **Strain**: workouts scored by session RPE, a strain target set by recovery, steps/weight/HRV
- **Food**: macros against targets, AI meal estimates from text or a photo, water
- **Remind**: quick add that reads times in the text ("in 20m", "at 5pm", "tomorrow"), nags until done, repeats (Sun–Thu workdays), timers, Cairo prayer times, optional Google Calendar alerts
- **Coach**: chat that sees the last 14 days, plus how each habit changes next-day recovery

Data stays in the artifact's owner-only store, with a copy in localStorage as a fallback.
