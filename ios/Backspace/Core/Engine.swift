import Foundation

/// All scores. Pure functions over AppData, so every screen and the coach see the same numbers.
struct Engine {
    let d: AppData
    var p: Profile { d.profile }

    func day(_ k: String) -> DayLog? { d.days[k] }

    func prior(_ k: String, _ n: Int, _ f: (String) -> Double?) -> [Double] {
        (1...n).compactMap { f(Day.add(k, -$0)) }
    }

    // MARK: Sleep

    func sleepHrs(_ k: String) -> Double? { day(k)?.sleep?.asleep }

    func bedMinutes(_ s: SleepData) -> Double {
        let c = Calendar.current.dateComponents([.hour, .minute], from: s.start)
        var m = Double((c.hour ?? 0) * 60 + (c.minute ?? 0))
        if m < 720 { m += 1440 }
        return m
    }

    func sleepScore(_ k: String) -> Int? {
        guard let s = day(k)?.sleep, s.asleep > 0 else { return nil }
        var parts: [(Double, Double)] = []
        let need = p.sleepNeed
        var dur = Swift.min(100, s.asleep / need * 100)
        if s.asleep > need + 1.5 { dur -= (s.asleep - need - 1.5) * 8 }
        parts.append((dur, 0.5))
        if s.inBed > 0 && !s.manual {
            let eff = s.asleep / s.inBed
            parts.append((clamp((eff - 0.75) / 0.2 * 100, 0, 100), 0.15))
        }
        if s.staged {
            let restorative = (s.deep + s.rem) / Swift.max(0.1, s.asleep)
            parts.append((Swift.min(100, restorative / 0.4 * 100), 0.2))
        } else if let q = s.quality {
            parts.append((Double(q - 1) / 4 * 100, 0.2))
        }
        let beds = prior(k, 7) { (x: String) -> Double? in
            guard let ps = day(x)?.sleep else { return nil }
            return bedMinutes(ps)
        }
        let cons = beds.count >= 2 ? clamp(100 - abs(bedMinutes(s) - avg(beds)) / 1.2, 0, 100) : 80
        parts.append((cons, 0.15))
        return Int(wavg(parts).rounded())
    }

    func debt(_ k: String) -> Double {
        var t = 0.0
        for i in 0..<7 {
            if let h = sleepHrs(Day.add(k, -i)) { t += p.sleepNeed - h }
        }
        return Swift.max(0, t)
    }

    func typicalWakeMinutes(_ k: String) -> Int {
        let w = (0...7).compactMap { (i: Int) -> Double? in
            guard let s = day(Day.add(k, -i))?.sleep else { return nil }
            let c = Calendar.current.dateComponents([.hour, .minute], from: s.end)
            return Double((c.hour ?? 0) * 60 + (c.minute ?? 0))
        }
        return w.isEmpty ? 390 : Int(avg(w).rounded())
    }

    /// Hours needed tonight and the time to be in bed.
    func tonight(_ k: String) -> (need: Double, bed: Date) {
        let need = p.sleepNeed + Swift.min(1, debt(k) / 7) + (strain(k) > 14 ? 0.25 : 0)
        var bedMin = Double(typicalWakeMinutes(k)) - need * 60 - 15
        bedMin = (bedMin + 2880).truncatingRemainder(dividingBy: 1440)
        var bed = Calendar.current.date(byAdding: .minute, value: Int(bedMin), to: Day.date(k)) ?? Date()
        if bedMin < 720 { bed = Calendar.current.date(byAdding: .day, value: 1, to: bed) ?? bed }
        return (need, bed)
    }

    // MARK: Strain

    func strain(_ k: String) -> Double {
        guard let dl = day(k) else { return 0 }
        let manual = dl.workouts.filter { !$0.fromHealth }.reduce(0.0) { $0 + $1.minutes * Double($1.rpe ?? 5) } / 5
        var load = (dl.trimp ?? 0) + manual
        if dl.trimp == nil {
            load += dl.workouts.filter { $0.fromHealth }.reduce(0.0) { $0 + $1.minutes * 6 } / 5
        }
        let steps = dl.trimp == nil ? Swift.min(3.5, (dl.steps ?? 0) / 3500) : 0
        let s = clamp(21 * (1 - exp(-load / 110)) + steps, 0, 21)
        return (s * 10).rounded() / 10
    }

    func target(_ r: Int?) -> (Int, Int) {
        guard let r else { return (8, 12) }
        if r >= 67 { return (12, 16) }
        if r >= 34 { return (8, 12) }
        return (3, 7)
    }

    /// Minutes at a moderate effort that would reach the bottom of today's target.
    func minutesToTarget(_ k: String) -> Int {
        let low = Double(target(recovery(k)).0)
        let s = strain(k)
        guard s < low else { return 0 }
        let need = -110 * log(1 - Swift.min(0.99, low / 21)) - (-110 * log(1 - Swift.min(0.99, s / 21)))
        return Int((need / 1.2).rounded())   // ~1.2 TRIMP per minute at RPE 6
    }

    func sessions(_ k: String) -> Int {
        (0..<7).reduce(0) { $0 + (day(Day.add(k, -$1))?.workouts.count ?? 0) }
    }

    // MARK: Recovery

    func hrvBaseline(_ k: String) -> [Double] { prior(k, 30) { day($0)?.hrv }.filter { $0 > 0 } }
    func rhrBaseline(_ k: String) -> [Double] { prior(k, 30) { day($0)?.rhr }.filter { $0 > 0 } }

    func recovery(_ k: String) -> Int? {
        guard let dl = day(k) else { return nil }
        var parts: [(Double, Double)] = []
        if let ss = sleepScore(k) { parts.append((Double(ss), 0.25)) }
        if let h = dl.hrv, h > 0 {
            let base = hrvBaseline(k).map { log($0) }
            if base.count >= 3 {
                let z = (log(h) - avg(base)) / Swift.max(0.06, sd(base))
                parts.append((clamp(60 + z * 18, 0, 100), 0.4))
            }
        }
        if let r = dl.rhr, r > 0 {
            let base = rhrBaseline(k)
            if base.count >= 3 {
                let z = (avg(base) - r) / Swift.max(1.5, sd(base))
                parts.append((clamp(60 + z * 15, 0, 100), 0.2))
            }
        }
        if let e = dl.energy {
            let sub = Double(e - 1) / 4 * 45 + Double(5 - (dl.sore ?? 2)) / 4 * 25 + Double(5 - (dl.stress ?? 2)) / 4 * 30
            parts.append((sub, 0.15))
        }
        guard !parts.isEmpty else { return nil }
        var r = wavg(parts)
        if let rr = dl.resp {
            let base = prior(k, 30) { day($0)?.resp }
            if base.count >= 3, rr - avg(base) > 1 { r -= (rr - avg(base)) * 6 }
        }
        r -= Swift.max(0, strain(Day.add(k, -1)) - 14) * 3
        return Int(clamp(r, 1, 99).rounded())
    }

    func verdict(_ k: String) -> String {
        let r = recovery(k), s = strain(k), t = target(r)
        guard let r else {
            return "Sync Apple Health or do the morning check-in to unlock Recovery and today’s strain target."
        }
        var v: String
        if r >= 67 { v = "Green light. Recovered \(r)%. Push today: strain \(t.0)–\(t.1)." }
        else if r >= 34 { v = "Moderate day (\(r)%). Train, but controlled: strain \(t.0)–\(t.1)." }
        else { v = "Low recovery (\(r)%). Walk, stretch, sleep early. Keep strain under \(t.1)." }
        if Day.weekday(k) == 6 { v += " Friday: family, rest and faith first. Light movement only." }
        if s > Double(t.1) { v += " You are already above target (\(fmtNum(s)))." }
        return v
    }

    // MARK: Food & habits

    func eaten(_ k: String) -> (kcal: Double, p: Double, c: Double, f: Double) {
        let m = day(k)?.meals ?? []
        return (m.reduce(0) { $0 + $1.kcal }, m.reduce(0) { $0 + $1.protein },
                m.reduce(0) { $0 + $1.carbs }, m.reduce(0) { $0 + $1.fat })
    }

    struct Impact: Identifiable { let id: String; let withN: Int; let withoutN: Int; let delta: Int? }

    func impact() -> [Impact] {
        d.habits.map { (h: String) -> Impact in
            var yes: [Double] = [], no: [Double] = []
            for (k, dl) in d.days where !dl.habits.isEmpty {
                guard let r = recovery(Day.add(k, 1)) else { continue }
                if dl.habits[h] == true { yes.append(Double(r)) } else { no.append(Double(r)) }
            }
            let delta = yes.count >= 3 && no.count >= 3 ? Int((avg(yes) - avg(no)).rounded()) : nil
            return Impact(id: h, withN: yes.count, withoutN: no.count, delta: delta)
        }
    }

    // MARK: Coach context

    func workoutLine(_ w: Workout) -> String {
        var line = "\(w.type) \(Int(w.minutes))min"
        if let hr = w.avgHR { line += " avgHR \(Int(hr))" }
        if let rpe = w.rpe { line += " RPE\(rpe)" }
        return line
    }

    func coachContext(_ k: String, upcoming: [Reminder]) -> String {
        var rows: [[String: Any]] = []
        for i in stride(from: 13, through: 0, by: -1) {
            let x = Day.add(k, -i)
            guard let dl = day(x) else { continue }
            var r: [String: Any] = ["date": x, "dow": Day.short[Day.weekday(x) - 1], "strain": strain(x)]
            func put(_ key: String, _ v: Any?) { if let v { r[key] = v } }
            put("recovery", recovery(x)); put("sleepScore", sleepScore(x))
            put("sleepHrs", dl.sleep.map { (($0.asleep * 100).rounded()) / 100 })
            put("deepH", dl.sleep.map { (($0.deep * 100).rounded()) / 100 })
            put("remH", dl.sleep.map { (($0.rem * 100).rounded()) / 100 })
            put("bed", dl.sleep.map { fmtTime($0.start) }); put("wake", dl.sleep.map { fmtTime($0.end) })
            put("hrv", dl.hrv.map { $0.rounded() }); put("rhr", dl.rhr.map { $0.rounded() })
            put("resp", dl.resp); put("steps", dl.steps.map { $0.rounded() }); put("weight", dl.weight)
            put("energy", dl.energy); put("stress", dl.stress); put("sore", dl.sore)
            let e = eaten(x)
            r["kcal"] = e.kcal; r["protein"] = e.p; r["waterL"] = dl.water
            r["workouts"] = dl.workouts.map { workoutLine($0) }
            r["habits"] = dl.habits.filter { $0.value }.map { $0.key }
            if !dl.note.isEmpty { r["note"] = dl.note }
            rows.append(r)
        }
        let rowsJSON = (try? JSONSerialization.data(withJSONObject: rows)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        let imp = impact().compactMap { i in i.delta.map { "\(i.id): \($0 > 0 ? "+" : "")\($0)" } }.joined(separator: "; ")
        let up = upcoming.prefix(6).map { "\($0.title) @ \($0.due.formatted(date: .abbreviated, time: .shortened))" }.joined(separator: "; ")
        let t = tonight(k)
        return """
        Profile: name \(p.name), age \(p.age > 0 ? String(p.age) : "unknown"), height \(Int(p.heightCm)) cm, weight \(fmtNum(p.weightKg)) kg, goal: \(p.goal). Targets: \(Int(p.kcal)) kcal, \(Int(p.protein)) g protein, \(fmtNum(p.waterL)) L water, \(p.workoutsPerWeek) sessions/week, sleep need \(fmtNum(p.sleepNeed)) h.
        Viewing date: \(k) (\(Day.short[Day.weekday(k) - 1])). Strain target: \(target(recovery(k)).0)–\(target(recovery(k)).1). Sleep debt 7d: \(String(format: "%.1f", debt(k))) h. Sessions last 7d: \(sessions(k)). Tonight: need \(String(format: "%.1f", t.need)) h, bed by \(fmtTime(t.bed)).
        HRV 30-day baseline: \(hrvBaseline(k).isEmpty ? "n/a" : String(Int(avg(hrvBaseline(k))))) ms. RHR baseline: \(rhrBaseline(k).isEmpty ? "n/a" : String(Int(avg(rhrBaseline(k))))) bpm.
        Habit impact on next-day recovery: \(imp.isEmpty ? "not enough data yet" : imp)
        Last 14 days (from Apple Watch + his logs): \(rowsJSON)
        Upcoming reminders: \(up.isEmpty ? "none" : up)
        """
    }
}

let coachSystemPrompt = """
You are the private health coach inside Backspace, Ziad's personal iPhone app. His data comes from his Apple Watch and his own daily logs.
Style: direct and blunt, no flattery. He talks with C-level people all day: lead with the answer, then at most 4 short bullets with real numbers from his data.
His health rules: sustainable, not aggressive; at least 2–3 training sessions a week; daily order is work, food, exercise, family, rest, sleep; no extreme plans. Never diagnose: for anything medical, tell him to see a doctor. Friday is for family, rest and faith, so suggest light activity only. Halal food, Egyptian food context.
Scores: Recovery 0–100 (green from 67) from HRV and resting HR against his 30-day baseline plus sleep. Strain 0–21 from heart-rate load (TRIMP). Sleep score 0–100.
Reply in the language he writes in: Egyptian Arabic or English.
"""
