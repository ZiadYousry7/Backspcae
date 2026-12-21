// Daily habits: tap a tile to count one. The list below is the only thing to edit.
const HABITS = [
  { id: "water", name: "Water", icon: "drop", goal: 8 },
  { id: "prayers", name: "Pray", icon: "moon-stars", goal: 5 },
  { id: "doaa", name: "Doaa", icon: "heart", goal: 2 },
  { id: "steps", name: "Steps", icon: "person-simple-run", goal: 10, unit: "k" },   // each tap is 1,000 steps
  { id: "mom", name: "Mom", icon: "phone", goal: 1 },
  { id: "quran", name: "Quran", icon: "book-open", goal: 2 },   // 2 pages a day
];
const TW = Math.floor((310 - 8 * (HABITS.length - 1)) / HABITS.length), TWX = Math.floor((335 - 8 * (HABITS.length - 1)) / HABITS.length);   // tile widths
const ACC = "#FF7A1A", INK = "#FFFFFF", FAINT = { color: INK, opacity: 0.25 }, FILL = { color: ACC, opacity: 0.3 };
const P = (light, dark) => ({ light, dark });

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
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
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

const { t, second, hero, root, round, well, ground } = system({ ground: P("#14161C", "#0B0C10"), well: P("#1E2128", "#15171C"), ink: P("#FFFFFF", "#FFFFFF"), gray: P("#FFFFFFC7", "#FFFFFFB8"), accent: P("#FF7A1A", "#FF7A1A"), muted: P("#FFFFFFA6", "#FFFFFF8C") });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };

// 1 log by day, today too: log["<day number>"] = { water: 3, ... }
const dayN = ctx => dayOf(ctx.now, ctx.timeZone);
const val = (ctx, id, d = dayN(ctx)) => ctx.state.log[String(d)]?.[id] ?? 0;
const doneCount = ctx => HABITS.filter(h => val(ctx, h.id) >= h.goal).length;
const dayShare = (ctx, d) => HABITS.reduce((s, h) => s + Math.min(val(ctx, h.id, d), h.goal) / h.goal, 0) / HABITS.length;
const canUndo = ctx => ctx.state.last.some(e => e.d === String(dayN(ctx)));
const fmt = (h, v) => v + (h.unit || "");

// Race day: one start light for each habit, one for each habit still to do. All out means the day is done. A short engineer line a day (my own words).
const LINES = ["Lights out. Go!", "Clean lap. Keep on.", "Smooth is fast.", "Stay calm. Push.", "No drama. Next one.", "Box, then push.", "Good pace.", "Purple sector.", "Tyres are fine.", "Gap is closing."];
const lineOf = ctx => doneCount(ctx) === HABITS.length ? "Chequered flag!" : LINES[((dayN(ctx) % LINES.length) + LINES.length) % LINES.length];
const lights = ctx => ZStack({ label: (HABITS.length - doneCount(ctx)) + " of " + HABITS.length + " habits to do" }, HStack({ spacing: 4 }, HABITS.map((h, i) => Circle({ width: 10, height: 10, fill: val(ctx, h.id) < h.goal ? "#E5221B" : { color: "#FFFFFF", opacity: 0.18 } }))));
const heroOf = (ctx, label = "Habits today") => hero(label, doneCount(ctx) === HABITS.length ? "All done" : HABITS.length - doneCount(ctx) + " to go", 34, { minScale: 0.8, ...LEFT });
const undoBtn = ctx => round("arrow-bend-up-left", "Undo", "undo", {}, { hidden: !canUndo(ctx) });

// A tile counts one habit. Tall tiles show a glass under the words that fills from the bottom; a done tile is tinted and ticked.
function tile(ctx, h, w, ht) {
  const n = val(ctx, h.id), full = n >= h.goal, share = Math.min(n, h.goal) / h.goal, gh = ht - 90;
  return Button({ action: "add", args: { id: h.id } },
    ZStack({ align: "center", width: w, height: ht, cornerRadius: 10, background: well, label: h.name + ", " + n + " of " + h.goal },
      full ? Rectangle({ fill: FILL, ...FULL }) : null,
      VStack({ spacing: 0, padding: { vertical: 2, horizontal: 2 }, ...FULL },
        Icon(full ? "check-circle" : h.icon, { font: 17, color: full ? ACC : INK, ...(full ? { style: "fill" } : {}) }),
        t(fmt(h, n), 20, "bold", { minScale: 0.7, contentTransition: "numericText" }),
        second("of " + fmt(h, h.goal), 13, { minScale: 0.8 }),
        t(h.name, 13, "semibold", { minScale: 0.8 }),
        gh >= 24 ? Spacer({ minLength: 8 }) : null,
        gh >= 24 ? ZStack({ align: "bottom", width: 14, height: gh - 10, clip: "capsule" }, Rectangle({ fill: FAINT }), Rectangle({ fill: ACC, height: (gh - 10) * share })) : null)));
}
const tiles = (ctx, w, ht, m = { horizontal: -4 }) => HStack({ spacing: 8, margin: m }, HABITS.map(h => tile(ctx, h, w, ht)));

// The last 7 days: a bar for each day, as full as the day was.
function week(ctx, h) {
  const d0 = dayN(ctx);
  return HStack({ spacing: 0 }, [6, 5, 4, 3, 2, 1, 0].map(i => {
    const d = d0 - i, s = dayShare(ctx, d);
    return [i < 6 ? Spacer({ minLength: 0 }) : null, VStack({ spacing: 6, width: 30 },
      ZStack({ align: "bottom", width: 18, height: h, clip: "capsule" }, Rectangle({ fill: FAINT }), Rectangle({ fill: INK, height: h * s })),
      t(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, i === 0 ? "semibold" : "regular", { label: sayDay(d, ctx.locale, { weekday: "long" }) + ", " + Math.round(s * 100) + " percent", color: i === 0 ? INK : { color: INK, opacity: 0.8 } }))];
  }));
}

// The last 28 days as a heat map: 4 rows of 7.
const month = (ctx, h) => VStack({ align: "leading", spacing: 6 },
  t("Last 28 days", 17, "semibold", LEFT),
  Dots({ data: Array.from({ length: 28 }, (_, i) => dayShare(ctx, dayN(ctx) - 27 + i)), columns: 7, gap: 0.3, color: ACC, today: 27, maxWidth: "infinity", height: h, label: "Habits done in the last 28 days" }));

// The Lock Screen: today's progress.
const lock = {
  circular: ctx => Gauge({ value: doneCount(ctx), max: HABITS.length, valueLabel: String(doneCount(ctx)), label: "Habits", style: "circularCapacity" }),
  rectangular: ctx => VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
    Text("Habits today", { font: 15, weight: "semibold", lineLimit: 1 }),
    Text("Water " + val(ctx, "water") + " of " + HABITS[0].goal, { font: 15, lineLimit: 1 }),
    Progress({ value: doneCount(ctx), total: HABITS.length })),
  inline: ctx => Text(doneCount(ctx) + " of " + HABITS.length + " habits done", { lineLimit: 1 }),
};

const quick = (ctx, h) => Button({ action: "add", args: { id: h.id } },
  HStack({ spacing: 2, maxWidth: "infinity", height: 40, background: INK, clip: "capsule", label: "Add " + h.name + ", " + val(ctx, h.id) + " of " + h.goal },
    Icon(h.icon, { font: 17, weight: "semibold", color: ground }), Icon("plus", { font: 17, weight: "semibold", color: ground })));

widget = {
  layout: 2,
  initialState: { log: {}, last: [] }, refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    add(ctx, args) {
      const h = HABITS.find(x => x.id === args?.id), d = String(dayN(ctx));
      if (!h) return;
      const day = (ctx.state.log[d] = { ...(ctx.state.log[d] ?? {}) });
      if ((day[h.id] ?? 0) >= 99) return;
      day[h.id] = (day[h.id] ?? 0) + 1;
      ctx.state.last = [...ctx.state.last.filter(e => e.d === d), { d, id: h.id }].slice(-40);
      for (const k of Object.keys(ctx.state.log)) if (+k < +d - 40) delete ctx.state.log[k];
    },
    undo(ctx) {
      const e = ctx.state.last.pop(), d = String(dayN(ctx));
      if (e && e.d === d && ctx.state.log[d]?.[e.id] > 0) ctx.state.log[d][e.id]--;
    },
  },
  control: ctx => ({ title: "Add a glass", value: "Water " + val(ctx, "water") + " of " + HABITS[0].goal, icon: "drop", action: "add", args: { id: "water" } }),
  leftOut: { small: ["undo"] },
  lockScreen: lock,
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, n = doneCount(ctx), gap = Spacer({ minLength: 8 });
    const head = HStack({ spacing: 8, align: "top" }, heroOf(ctx, lineOf(ctx)), lights(ctx), undoBtn(ctx));
    let body;
    if (f === "small") body = [heroOf(ctx), gap, HStack({ spacing: 8, margin: { horizontal: -4, bottom: -4 } }, quick(ctx, HABITS[0]), quick(ctx, HABITS[1]))];
    else if (f === "medium") body = [tiles(ctx, TW, 82), gap, HStack({ spacing: 8 }, lights(ctx), t(n + " of " + HABITS.length + " done", 15, "semibold", LEFT), undoBtn(ctx))];
    else if (f === "large") body = [head, gap, tiles(ctx, TW, 160), gap, week(ctx, 40)];
    else if (f === "extraLarge") body = [head, gap, tiles(ctx, TW, 210), gap, month(ctx, 172)];
    else body = [HStack({ spacing: 32 }, VStack({ align: "leading", spacing: 8, ...FULL }, head, gap, month(ctx, 190)), tiles(ctx, TWX, 310, 0))];
    return VStack({ ...root, design: "rounded", align: "leading", spacing: 0 }, body);
  },
};
