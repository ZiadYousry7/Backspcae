import SwiftUI

struct TodayView: View {
    @Environment(AppStore.self) private var store
    @State private var showCheckin = false

    var body: some View {
        let e = store.engine
        let k = store.cur
        let d = store.data.days[k] ?? DayLog()
        Page {
            gauges(e, k, d)
            if let msg = store.healthMessage { Card { Text(msg).font(.footnote).foregroundStyle(.secondary) } }
            vitals(e, k, d)
            briefCard(d)
            fuel(e, k, d)
            upNext()
            journal(d)
            Card(title: "Recovery, 14 days") {
                TrendChart(points: e.series(k) { e.recovery($0).map(Double.init) }, color: .rec, domain: 0...100)
            }
        }
        .sheet(isPresented: $showCheckin) { CheckinView() }
    }

    private func gauges(_ e: Engine, _ k: String, _ d: DayLog) -> some View {
        let r = e.recovery(k)
        let t = e.target(r)
        return Card {
            HStack {
                Ring(value: r.map(Double.init), total: 100, color: .recovery(r), label: "Recovery", unit: "%")
                Spacer(minLength: 4)
                Ring(value: e.strain(k), total: 21, color: .str, label: "Strain", unit: "target \(t.0)–\(t.1)")
                Spacer(minLength: 4)
                Ring(value: e.sleepScore(k).map(Double.init), total: 100, color: .slp, label: "Sleep", unit: fmtHours(e.sleepHrs(k)))
            }
            Text(e.verdict(k))
                .font(.subheadline.weight(.semibold))
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 14).fill(Color.card2))
            HStack {
                Text(d.energy == nil ? "No check-in yet" : "Energy \(d.energy ?? 0)/5 · Stress \(d.stress ?? 0)/5 · Sore \(d.sore ?? 0)/5")
                    .font(.footnote).foregroundStyle(.secondary)
                Spacer()
                Button(d.energy == nil ? "Check in" : "Edit") { showCheckin = true }
                    .font(.footnote.weight(.bold)).buttonStyle(.bordered)
            }
        }
    }

    private func vitals(_ e: Engine, _ k: String, _ d: DayLog) -> some View {
        let hb = e.hrvBaseline(k), rb = e.rhrBaseline(k)
        let hrvSub = hb.count >= 3 ? "baseline \(Int(avg(hb)))" : "building baseline"
        let rhrSub = rb.count >= 3 ? "baseline \(Int(avg(rb)))" : "building baseline"
        let cols = [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())]
        return Card(title: "Vitals", trailing: store.data.lastHealthSync.map { "synced " + fmtTime($0) }) {
            LazyVGrid(columns: cols, spacing: 10) {
                Stat(title: "HRV", value: d.hrv.map { "\(Int($0)) ms" } ?? "–", sub: hrvSub,
                     color: d.hrv.map { hb.count >= 3 && $0 < avg(hb) * 0.9 ? Color.bad : Color.primary } ?? .primary)
                Stat(title: "Resting HR", value: d.rhr.map { "\(Int($0))" } ?? "–", sub: rhrSub,
                     color: d.rhr.map { rb.count >= 3 && $0 > avg(rb) + 3 ? Color.bad : Color.primary } ?? .primary)
                Stat(title: "Resp. rate", value: d.resp.map { String(format: "%.1f", $0) } ?? "–", sub: "breaths/min")
                Stat(title: "Steps", value: d.steps.map { $0.formatted(.number.precision(.fractionLength(0))) } ?? "–")
                Stat(title: "Active kcal", value: d.activeKcal.map { "\(Int($0))" } ?? "–")
                Stat(title: "Weight", value: d.weight.map { "\(fmtNum(($0 * 10).rounded() / 10)) kg" } ?? "–")
            }
        }
    }

    private func briefCard(_ d: DayLog) -> some View {
        Card(title: "Coach brief", trailing: Day.weekday(store.cur) == 6 ? "Friday mode" : nil) {
            if d.coach.isEmpty {
                Text("A 75-word plan for today, from your last 14 days.").font(.footnote).foregroundStyle(.secondary)
            } else {
                Text(d.coach).font(.subheadline).textSelection(.enabled)
            }
            PrimaryButton(title: d.coach.isEmpty ? "Get today’s brief" : "Refresh brief", busy: store.coachBusy) {
                Task { await store.brief() }
            }
        }
    }

    private func fuel(_ e: Engine, _ k: String, _ d: DayLog) -> some View {
        let f = e.eaten(k), p = store.data.profile
        return Card(title: "Fuel") {
            macroRow("Calories", f.kcal, p.kcal, "kcal", .str)
            macroRow("Protein", f.p, p.protein, "g", .rec)
            macroRow("Water", d.water, p.waterL, "L", .slp)
            HStack {
                Button("−250 ml") { store.addWater(-0.25) }.buttonStyle(.bordered)
                Button("+250 ml") { store.addWater(0.25) }.buttonStyle(.borderedProminent).foregroundStyle(.black)
                Spacer()
                Text("\(e.sessions(k))/\(p.workoutsPerWeek) sessions this week").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            }
        }
    }

    private func macroRow(_ name: String, _ v: Double, _ goal: Double, _ unit: String, _ c: Color) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text(name).font(.subheadline.weight(.bold))
                Spacer()
                Text("\(fmtNum((v * 100).rounded() / 100)) / \(fmtNum(goal)) \(unit)").font(.subheadline).foregroundStyle(.secondary)
            }
            Meter(value: v, goal: goal, color: c)
        }
    }

    private func upNext() -> some View {
        let up = Array(store.openReminders.prefix(3))
        return Card(title: "Up next") {
            if up.isEmpty {
                Text("Nothing due. Add one in Remind.").font(.footnote).foregroundStyle(.secondary)
            } else {
                ForEach(up) { r in ReminderRow(r: r) }
            }
        }
    }

    private func journal(_ d: DayLog) -> some View {
        Card(title: "Journal", trailing: "feeds habit impact") {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), alignment: .leading)], alignment: .leading, spacing: 8) {
                ForEach(store.data.habits, id: \.self) { h in
                    Chip(title: h, on: d.habits[h] == true) { store.toggleHabit(h) }
                }
            }
            TextField("How did today feel? Anything unusual?", text: Binding(
                get: { store.data.days[store.cur]?.note ?? "" },
                set: { v in store.edit(store.cur) { $0.note = v } }), axis: .vertical)
                .lineLimit(2...5)
                .padding(10)
                .background(RoundedRectangle(cornerRadius: 12).fill(Color.card2))
        }
    }
}

struct CheckinView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var energy = 3
    @State private var sore = 2
    @State private var stress = 2
    @State private var quality = 3
    @State private var manualSleep = false
    @State private var bed = Calendar.current.date(bySettingHour: 23, minute: 30, second: 0, of: Date().addingTimeInterval(-86400)) ?? Date()
    @State private var wake = Calendar.current.date(bySettingHour: 6, minute: 30, second: 0, of: Date()) ?? Date()

    var body: some View {
        let d = store.data.days[store.cur] ?? DayLog()
        NavigationStack {
            Form {
                Section("How do you feel?") {
                    scale("Energy", $energy)
                    scale("Muscle soreness", $sore)
                    scale("Stress", $stress)
                    scale("Sleep quality", $quality)
                }
                Section {
                    if let s = d.sleep, !s.manual {
                        Text("Sleep from Apple Watch: \(fmtHours(s.asleep)), \(fmtTime(s.start)) → \(fmtTime(s.end))")
                            .font(.footnote)
                    } else {
                        Toggle("Log sleep manually", isOn: $manualSleep)
                        if manualSleep {
                            DatePicker("Went to bed", selection: $bed)
                            DatePicker("Woke up", selection: $wake)
                        }
                    }
                } header: { Text("Sleep") } footer: { Text("No watch last night? Log it here.") }
            }
            .navigationTitle("Check-in")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { save(); dismiss() }.bold() }
            }
            .onAppear {
                energy = d.energy ?? 3; sore = d.sore ?? 2; stress = d.stress ?? 2; quality = d.sleep?.quality ?? 3
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func scale(_ title: String, _ v: Binding<Int>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.subheadline.weight(.semibold))
            Picker(title, selection: v) { ForEach(1...5, id: \.self) { Text("\($0)").tag($0) } }
                .pickerStyle(.segmented)
        }
    }

    private func save() {
        let e = energy, so = sore, st = stress, q = quality
        let manual = manualSleep, b = bed, w = wake
        store.edit(store.cur) { d in
            d.energy = e; d.sore = so; d.stress = st
            if manual, w > b {
                let h = w.timeIntervalSince(b) / 3600
                d.sleep = SleepData(start: b, end: w, asleep: h, inBed: h, manual: true, quality: q)
            } else if d.sleep != nil {
                d.sleep?.quality = q
            }
        }
    }
}
