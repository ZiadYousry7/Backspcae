// Calendar and tasks in one widget. Items come from data.json (told in the chat); ticks are kept on the iPhone.
// item: { id, title, ws: "p" personal | "w" work, kind: "task" | "event" | "date", date: "YYYY-MM-DD", time?: "HH:MM", every: none | d:N | weekly | monthly | yearly }
const FIRST = 6;   // the week starts on Saturday (0 = Sunday, 1 = Monday)
const P = (light, dark) => ({ light, dark });
const A = P("#FF7A1A", "#FF7A1A"), BLUE = P("#5BC8F5", "#5BC8F5"), RED = P("#FF8A7A", "#FF8A7A"), LIGHT = "#E5221B";   // race day: carbon ground, orange accent, red start lights
const WORD = { p: "Personal", w: "Work" }, COLOR = { p: BLUE, w: A };

// from start.js, as it is
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const monthGrid = (year, month, firstWeekday = 0) => { const first = weekOf(dayAt(year, month, 1), firstWeekday)[0], weeks = Math.ceil((dayAt(year, month + 1, 1) - first) / 7); return Array.from({ length: weeks }, (_, w) => daysFrom(first + w * 7, 7).map(day => ({ day, n: partsOf(day).n, inMonth: partsOf(day).month === (month + 11) % 12 + 1 }))); };
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const { t, second, hero, round, quiet, root, ground, gray, ink, muted } = system({ ground: P("#14161C", "#0B0C10"), well: P("#1E2128", "#15171C"), ink: P("#FFFFFF", "#FFFFFF"), gray: P("#FFFFFFC7", "#FFFFFFB8"), muted: P("#FFFFFFA6", "#FFFFFF8C"), accent: A });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };

// What is next for each item: its next open date (a repeat moves on). Late tasks come first, tasks that are weeks late go last. Ticked tasks stay today, checked.
const today = ctx => dayOf(ctx.now, ctx.timeZone);
const occ = (x, d) => d >= x.d0 && (x.every === "none" ? d === x.d0 : x.every === "weekly" ? (d - x.d0) % 7 === 0 : x.every === "monthly" ? partsOf(d).n === partsOf(x.d0).n
  : x.every === "yearly" ? partsOf(d).n === partsOf(x.d0).n && partsOf(d).month === partsOf(x.d0).month : (d - x.d0) % +x.every.slice(2) === 0);
const isDone = (ctx, x, d) => x.kind === "task" && !!ctx.state.done[x.id + ":" + d];
const sortKey = e => (e.x.time || "99") + e.x.title;
const entries = (ctx, d) => ctx.state.items.filter(x => occ(x, d)).map(x => ({ x, d })).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
const nextOf = (ctx, x) => { const d0 = today(ctx);
  if (x.every === "none") return x.d0 < d0 && x.kind !== "task" || isDone(ctx, x, x.d0) ? null : { x, d: x.d0 };
  for (let d = d0; d <= d0 + 400; d++) if (occ(x, d) && !isDone(ctx, x, d)) return { x, d };
  return null; };
const rank = (ctx, e) => (e.done ? 5e6 : 0) + (e.d < today(ctx) - 7 ? 1e6 : 0) + e.d;
const agenda = ctx => { const byId = new Map(ctx.state.items.map(x => [x.id, x]));
  const ticked = Object.keys(ctx.state.done).filter(k => ctx.state.done[k] === today(ctx)).map(k => ({ x: byId.get(k.split(":")[0]), d: +k.split(":")[1], done: true })).filter(e => e.x);
  return [...ctx.state.items.map(x => nextOf(ctx, x)).filter(Boolean), ...ticked].sort((a, b) => rank(ctx, a) - rank(ctx, b) || sortKey(a).localeCompare(sortKey(b))).slice(0, 40); };
const left = ctx => agenda(ctx).filter(e => !e.done && e.x.kind === "task" && e.d <= today(ctx)).length;
const todayTasks = ctx => entries(ctx, today(ctx)).filter(e => e.x.kind === "task");
const whenOf = (ctx, e) => { const n = e.d - today(ctx);
  return e.done ? "Done" : n < 0 ? count(-n, "day") + " late" : e.x.time ? (n ? sayDay(e.d, ctx.locale, { weekday: "short", day: "numeric" }) + " " : "") + e.x.time : !n ? "Today" : n === 1 ? "Tomorrow" : sayDay(e.d, ctx.locale, { weekday: "short", month: "short", day: "numeric" }); };
const inDays = (ctx, e) => e.done ? "Done today" : e.d < today(ctx) ? count(today(ctx) - e.d, "day") + " late" : e.d === today(ctx) ? "Today" : "in " + count(e.d - today(ctx), "day");
const canTick = (ctx, e) => e.x.kind === "task" && (e.done || e.d <= today(ctx));

// A dot for personal, a square for work. A day's marks show what falls on it.
const mark = ws => ws === "p" ? Circle({ fill: COLOR.p, width: 6, height: 6 }) : RoundedRectangle({ radius: 1.5, fill: COLOR.w, width: 6, height: 6 });
const marks = (ctx, d) => { const on = new Set(entries(ctx, d).map(e => e.x.ws)); return HStack({ spacing: 3, height: 6 }, on.has("p") ? mark("p") : null, on.has("w") ? mark("w") : null); };
const dayNo = (d, now, size, faint) => ZStack({ width: size, height: size }, d === now ? Circle({ fill: A }) : null, t(partsOf(d).n, size > 26 ? 15 : 13, "semibold", { color: d === now ? ground : faint ? muted : ink, minScale: 0.8 }));
const cell = (ctx, d, now, size, faint, h) => VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading", height: h }, dayNo(d, now, size, faint), faint ? null : marks(ctx, d));
const weekdays = (ctx, now) => HStack({ spacing: 0 }, weekOf(now, FIRST).map(d => t(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, "regular", { color: gray, ...LEFT })));
const strip = ctx => { const now = today(ctx); return VStack({ spacing: 2 }, weekdays(ctx, now), HStack({ spacing: 0 }, weekOf(now, FIRST).map(d => cell(ctx, d, now, 28, false)))); };
const gridOf = ctx => { const p = partsOf(today(ctx)); return monthGrid(p.year, p.month, FIRST); };
const monthView = (ctx, rowsH) => { const now = today(ctx), grid = gridOf(ctx), ch = Math.floor(rowsH / grid.length);
  return VStack({ spacing: 0 }, weekdays(ctx, now), grid.map(row => HStack({ spacing: 0 }, row.map(c => cell(ctx, c.day, now, 26, !c.inMonth, ch))))); };

// A line of the race engineer for each day (the first page of every list). My own words, not anyone's quotes.
const LINES = ["Lights out. Go get it.", "Push now. Gap is closing.", "Clean lap. Next task.", "Tyres are fine. Keep going.", "Stay calm. Hit your marks.", "Box this one, then push.", "Good pace. Stay focused.", "Purple sector. Keep it up.", "No drama. Just the next one.", "Smooth is fast.", "Win the morning first.", "Undercut the to-do list.", "DRS open. Take the list.", "Chequered flag is close."];
const lineOf = ctx => left(ctx) ? LINES[((today(ctx) % LINES.length) + LINES.length) % LINES.length] : "Chequered flag!";
const lineRow = (ctx, f, h) => f === "small"
  ? VStack({ align: "leading", spacing: 4, height: h, ...LEFT }, Icon("flag", { font: 17, style: "fill", color: A }), t(lineOf(ctx), 15, "semibold", { lineLimit: 4, ...LEFT }), Spacer({ minLength: 0 }), second("Pit wall", 15, LEFT))
  : HStack({ spacing: 12, align: "center", height: h }, Icon("flag", { font: 17, style: "fill", color: A }), t(lineOf(ctx), 13, "semibold", { lineLimit: 2, minScale: 0.85, ...LEFT }));
// 5 start lights: one lit for each task left today (up to 5). All out means clear.
const lights = ctx => HStack({ spacing: 4 }, [0, 1, 2, 3, 4].map(i => Circle({ width: 10, height: 10, fill: i < Math.min(5, left(ctx)) ? LIGHT : { color: "#FFFFFF", opacity: 0.18 } })));

// One row of 2 lines: title over time and list, then Done at the right (tasks of today and late ones), else the days to go.
const tick = (e, narrow) => Toggle({ isOn: !!e.done, style: "check", action: "done", args: { id: e.x.id, d: e.d }, font: 17, width: narrow ? 76 : 96, height: 44, frameAlign: "trailing", padding: { trailing: 4 } }, t("Done", 13, "semibold"));
const color = (ctx, e) => e.done ? muted : e.d < today(ctx) ? RED : gray;
const when = (ctx, e, size, word) => HStack({ spacing: 4, ...LEFT }, mark(e.x.ws), second(whenOf(ctx, e), size, { color: color(ctx, e), lineLimit: 1 }), word ? second("·", size, { fixedSize: true }) : null, word ? second(WORD[e.x.ws], size, { color: COLOR[e.x.ws] }) : null);
const rowOf = (ctx, e, f, h) => f === "small"
  ? VStack({ align: "leading", spacing: 4, height: h, ...LEFT }, t(e.x.title, 15, "semibold", { privacy: true, lineLimit: 2, color: e.done ? muted : ink, ...LEFT }), when(ctx, e, 15), Spacer({ minLength: 0 }),
    canTick(ctx, e) && !e.done ? quiet("Done", "done", { id: e.x.id, d: e.d, value: true }, { maxWidth: "infinity", height: 32, padding: 0, font: 15 }) : second(inDays(ctx, e), 15, LEFT))
  : HStack({ spacing: 12, align: "center", height: h }, VStack({ align: "leading", spacing: 6, ...LEFT }, t(e.x.title, 13, "semibold", { privacy: true, minScale: 0.75, color: e.done ? muted : ink, ...LEFT }), when(ctx, e, 13, f !== "medium")),
    canTick(ctx, e) ? tick(e, f === "medium") : f === "medium" ? null : second(inDays(ctx, e), 13, { fixedSize: true, padding: { trailing: 4 } }));
const status = ctx => left(ctx) ? count(left(ctx), "task") + " left" : "All clear";
const listOf = (ctx, f, h) => List({ id: "agenda", spacing: 0 }, f === "medium" ? null : Header({ height: 32 }, HStack({ spacing: 8 }, f === "small" || f === "medium" ? null : lights(ctx), t(f === "small" ? (left(ctx) ? left(ctx) + " left" : "All clear") : status(ctx), f === "small" ? 15 : 17, "semibold", { contentTransition: "numericText", ...LEFT }))), [lineRow(ctx, f, h), ...agenda(ctx).map(e => rowOf(ctx, e, f, h))]);

widget = {
  layout: 2,
  initialState: { items: [], done: {} }, refreshMinutes: 60,
  async load(ctx) {
    const d = storage.get("data", null), s = v => (typeof v === "string" ? v.trim() : "");
    ctx.state.items = (d && Array.isArray(d.items) ? d.items : []).filter(x => x && s(x.id) && s(x.title) && !isNaN(dayOf(s(x.date))) && /^(none|weekly|monthly|yearly|d:\d{1,3})$/.test(s(x.every) || "none")).slice(0, 80)
      .map(x => ({ id: s(x.id), title: s(x.title), ws: x.ws === "w" ? "w" : "p", kind: ["event", "date"].includes(x.kind) ? x.kind : "task", d0: dayOf(s(x.date)), time: /^\d{2}:\d{2}$/.test(s(x.time)) ? s(x.time) : "", every: s(x.every) || "none" }));
  },
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    // Ticking again takes it back: the Toggle sends value false.
    done(ctx, a) { const k = a.id + ":" + a.d; if (a.value === false) delete ctx.state.done[k]; else ctx.state.done[k] = today(ctx);
      for (const key of Object.keys(ctx.state.done)) if (ctx.state.done[key] < today(ctx) - 60) delete ctx.state.done[key]; },
  },
  lockScreen: {
    circular: ctx => { const all = todayTasks(ctx), open = all.filter(e => !isDone(ctx, e.x, e.d)).length; return Gauge({ value: all.length - open, max: Math.max(1, all.length), valueLabel: String(left(ctx)), label: "Left", style: "circularCapacity" }); },
    rectangular: ctx => { const next = agenda(ctx).find(e => !e.done); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text(left(ctx) ? count(left(ctx), "task") + " left" : "All clear", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(next ? next.x.title : "Nothing planned", { font: 15, lineLimit: 1, privacy: true }), Text(next ? whenOf(ctx, next) : "Enjoy the day", { font: 15, lineLimit: 1, color: "secondary" })); },
    inline: ctx => Text(left(ctx) ? count(left(ctx), "task") + " left today" : "Nothing left today", { lineLimit: 1 }),
  },
  leftOut: { small: ["done"] },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, base = { ...root, align: "leading", spacing: 0 }, now = today(ctx);
    if (!ctx.state.items.length) return VStack(base, hero("Calendar", f === "small" ? "Empty" : "No items yet", f === "small" ? 34 : 28, LEFT), Spacer(), second(f === "small" ? "Add in chat" : "Add tasks and dates in the chat", f === "small" ? 13 : 15, LEFT));
    if (f === "small") return VStack(base, listOf(ctx, f, ctx.height - 72));
    if (f === "medium") return HStack({ ...base, spacing: 12 }, VStack({ align: "leading", spacing: 0, width: 96 }, hero(sayDay(now, ctx.locale, { weekday: "long" }), partsOf(now).n, 34, LEFT), Spacer({ minLength: 0 }), second(left(ctx) + " left", 13, LEFT)), VStack({ spacing: 0, ...FULL }, listOf(ctx, f, 48)));
    if (f === "large") return VStack({ ...base, spacing: 8 }, strip(ctx), listOf(ctx, f, 54));
    if (f === "extraLarge") { const n = gridOf(ctx).length, room = 494 - 20 - 34 * n - 8 - 32, k = Math.floor(room / 52);   // rows of 34 for the month, then whole rows of about 54
      return VStack({ ...base, spacing: 8 }, monthView(ctx, 34 * n), listOf(ctx, f, Math.floor(room / k))); }
    return HStack({ ...base, spacing: 32 }, monthView(ctx, 290), VStack({ spacing: 0, ...FULL }, listOf(ctx, f, 55)));
  },
};
