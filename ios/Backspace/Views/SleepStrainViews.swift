import SwiftUI

struct SleepView: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        let e = store.engine
        let k = store.cur
        let s = store.data.days[k]?.sleep
        let t = e.tonight(k)
        let debt = e.debt(k)
        Page {
            Card {
                HStack(spacing: 18) {
                    Ring(value: e.sleepScore(k).map(Double.init), total: 100, color: .slp, label: "Sleep score", unit: "score", size: 116)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(fmtHours(s?.asleep)).font(.system(size: 38, weight: .heavy, design: .rounded))
                        if let s {
                            Text("\(fmtTime(s.start)) → \(fmtTime(s.end))").foregroundStyle(.secondary)
                            if s.inBed > 0 && !s.manual {
                                Text("Efficiency \(Int((s.asleep / s.inBed * 100).rounded()))%").font(.footnote).foregroundStyle(.secondary)
                            }
                        } else {
                            Text("No sleep for this night yet.").foregroundStyle(.secondary)
                        }
                    }
                }
            }
            if let s, s.staged { stages(s) }
            Card(title: "Tonight") {
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                    Stat(title: "Be in bed by", value: fmtTime(t.bed))
                    Stat(title: "Sleep needed", value: fmtHours(t.need))
                    Stat(title: "Sleep debt (7 days)", value: fmtHours(debt), color: debt > 3 ? .bad : debt > 1 ? .warn : .rec)
                    Stat(title: "Usual wake", value: String(format: "%02d:%02d", e.typicalWakeMinutes(k) / 60, e.typicalWakeMinutes(k) % 60))
                }
                Text("Need = your base \(fmtNum(store.data.profile.sleepNeed))h + a share of the 7-day debt\(e.strain(k) > 14 ? " + extra for today’s high strain" : ""). Includes 15 min to fall asleep. You get a wind-down alert 30 min before.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Card(title: "Hours asleep, 14 days", trailing: "line = need") {
                TrendChart(points: e.series(k) { e.sleepHrs($0) }, color: .slp, domain: 0...10, rule: store.data.profile.sleepNeed)
            }
            Card(title: "Sleep score, 14 days") {
                TrendChart(points: e.series(k) { e.sleepScore($0).map(Double.init) }, color: .slp, domain: 0...100)
            }
        }
    }

    private func stages(_ s: SleepData) -> some View {
        let parts = [Stage(id: "Deep", hours: s.deep, color: Color(red: 0.36, green: 0.29, blue: 0.95)),
                     Stage(id: "Core", hours: s.core, color: .slp),
                     Stage(id: "REM", hours: s.rem, color: Color(red: 0.45, green: 0.80, blue: 1.0)),
                     Stage(id: "Awake", hours: s.awake, color: .warn)]
        let total = max(0.01, parts.reduce(0) { $0 + $1.hours })
        return Card(title: "Stages", trailing: "deep + REM \(Int(((s.deep + s.rem) / max(0.01, s.asleep) * 100).rounded()))%") {
            GeometryReader { g in
                HStack(spacing: 2) {
                    ForEach(parts) { p in
                        RoundedRectangle(cornerRadius: 4).fill(p.color).frame(width: max(2, g.size.width * CGFloat(p.hours / total) - 2))
                    }
                }
            }
            .frame(height: 18)
            HStack {
                ForEach(parts) { p in
                    VStack(alignment: .leading) {
                        Text(p.id).font(.caption.weight(.bold)).foregroundStyle(p.color)
                        Text(fmtHours(p.hours)).font(.caption)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
}

struct Stage: Identifiable {
    let id: String
    let hours: Double
    let color: Color
}

struct StrainView: View {
    @Environment(AppStore.self) private var store
    @State private var type = "Strength"
    @State private var minutes = 45
    @State private var rpe = 6.0
    private let types = ["Strength", "Walk", "Run", "Padel", "Football", "Swim", "Cycling", "Other"]

    var body: some View {
        let e = store.engine
        let k = store.cur
        let d = store.data.days[k] ?? DayLog()
        let r = e.recovery(k)
        let t = e.target(r)
        let s = e.strain(k)
        Page {
            Card {
                HStack(spacing: 18) {
                    Ring(value: s, total: 21, color: .str, label: "Strain", unit: "of 21", size: 116)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(t.0)–\(t.1)").font(.system(size: 38, weight: .heavy, design: .rounded))
                        Text("Today’s target, from \(r.map { "\($0)% recovery" } ?? "a default (no recovery yet)").").foregroundStyle(.secondary)
                        Text(s < Double(t.0) ? "≈ \(e.minutesToTarget(k)) more min at moderate effort." : s > Double(t.1) ? "Over target. Stop and recover." : "In the zone.")
                            .font(.subheadline.weight(.bold))
                    }
                }
            }
            Card(title: "Workouts", trailing: "\(e.sessions(k))/\(store.data.profile.workoutsPerWeek) this week") {
                if d.workouts.isEmpty {
                    Text("Workouts from your Apple Watch appear here automatically.").font(.footnote).foregroundStyle(.secondary)
                }
                ForEach(d.workouts) { w in
                    HStack {
                        Image(systemName: w.fromHealth ? "applewatch" : "hand.raised").foregroundStyle(Color.str)
                        VStack(alignment: .leading) {
                            Text(w.type).font(.subheadline.weight(.bold))
                            Text(detail(w)).font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if !w.fromHealth {
                            Button { store.edit(k) { d in d.workouts.removeAll { $0.id == w.id } } } label: { Image(systemName: "xmark") }
                                .buttonStyle(.borderless).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            Card(title: "Log without the watch") {
                Picker("Type", selection: $type) { ForEach(types, id: \.self) { Text($0) } }
                Stepper("\(minutes) min", value: $minutes, in: 5...240, step: 5)
                VStack(alignment: .leading) {
                    Text("Effort \(Int(rpe))/10 · 3 easy talk, 6 hard breathing, 9 all-out").font(.footnote.weight(.semibold))
                    Slider(value: $rpe, in: 1...10, step: 1).tint(.str)
                }
                PrimaryButton(title: "Add workout") {
                    let w = Workout(type: type, minutes: Double(minutes), rpe: Int(rpe), start: Date())
                    store.edit(k) { $0.workouts.append(w) }
                }
            }
            Card(title: "Strain, 14 days") {
                TrendChart(points: e.series(k) { store.data.days[$0] == nil ? nil : e.strain($0) }, color: .str, domain: 0...21)
            }
            Card(title: "HRV, 14 days", trailing: "ms") {
                TrendChart(points: e.series(k) { store.data.days[$0]?.hrv }, color: .rec, domain: 0...max(120, (e.hrvBaseline(k).max() ?? 0) * 1.3))
            }
            Card(title: "Resting HR, 14 days", trailing: "bpm") {
                TrendChart(points: e.series(k) { store.data.days[$0]?.rhr }, color: .bad, domain: 30...100)
            }
        }
    }

    private func detail(_ w: Workout) -> String {
        var parts = ["\(Int(w.minutes)) min", fmtTime(w.start)]
        if let hr = w.avgHR { parts.append("avg \(Int(hr)) bpm") }
        if let kc = w.kcal { parts.append("\(Int(kc)) kcal") }
        if let r = w.rpe { parts.append("RPE \(r)") }
        return parts.joined(separator: " · ")
    }
}
