import Foundation
import Observation

@MainActor
@Observable
final class AppStore {
    static let shared = AppStore()

    var data = AppData()
    var cur = Day.today
    var syncing = false
    var healthMessage: String?
    var coachBusy = false

    @ObservationIgnored private var saveTask: Task<Void, Never>?

    private var fileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent("backspace.json")
    }

    init() { load() }

    var engine: Engine { Engine(d: data) }

    // MARK: Persistence

    private func load() {
        guard let raw = try? Data(contentsOf: fileURL) else { return }
        if let d = Self.decodeMerged(raw) { data = d }
    }

    /// Fills any field missing from an older file with today's defaults before decoding.
    static func decodeMerged(_ raw: Data) -> AppData? {
        guard let saved = (try? JSONSerialization.jsonObject(with: raw)) as? [String: Any],
              let defRaw = try? JSONEncoder().encode(AppData()),
              let def = (try? JSONSerialization.jsonObject(with: defRaw)) as? [String: Any],
              let merged = try? JSONSerialization.data(withJSONObject: merge(def, saved)) else {
            return try? JSONDecoder().decode(AppData.self, from: raw)
        }
        return try? JSONDecoder().decode(AppData.self, from: merged)
    }

    static func merge(_ a: [String: Any], _ b: [String: Any]) -> [String: Any] {
        var out = a
        for (k, v) in b {
            if let x = a[k] as? [String: Any], let y = v as? [String: Any] { out[k] = merge(x, y) } else { out[k] = v }
        }
        return out
    }

    func save() {
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 400_000_000)
            guard !Task.isCancelled else { return }
            self?.saveNow()
        }
    }

    func saveNow() {
        guard let d = try? JSONEncoder().encode(data) else { return }
        try? FileManager.default.createDirectory(at: fileURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? d.write(to: fileURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    func edit(_ k: String, _ f: (inout DayLog) -> Void) {
        var d = data.days[k] ?? DayLog()
        f(&d)
        data.days[k] = d
        save()
    }

    func reschedule() { Notifier.shared.rebuild(data) }

    // MARK: Header text

    var dayTitle: String {
        if cur == Day.today { return "Today" }
        if cur == Day.add(Day.today, -1) { return "Yesterday" }
        if cur == Day.add(Day.today, 1) { return "Tomorrow" }
        return Day.date(cur).formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated))
    }
    var daySub: String { "\(data.profile.name) · " + Day.date(cur).formatted(.dateTime.weekday(.wide).day().month(.wide)) }

    // MARK: Apple Health

    func syncHealth() async {
        guard HealthService.shared.available, !syncing else { return }
        syncing = true
        defer { syncing = false }
        do {
            try await HealthService.shared.authorize()
        } catch {
            healthMessage = error.localizedDescription
            return
        }
        let hk = await HealthService.shared.fetch(days: 30, profile: data.profile)
        for (k, h) in hk {
            var d = data.days[k] ?? DayLog()
            if let s = h.sleep {
                var s2 = s
                s2.quality = d.sleep?.quality
                if d.sleep == nil || d.sleep?.manual == false || s.asleep > 0 { d.sleep = s2 }
            }
            if h.hrv != nil { d.hrv = h.hrv }
            if h.rhr != nil { d.rhr = h.rhr }
            if h.resp != nil { d.resp = h.resp }
            if h.steps != nil { d.steps = h.steps }
            if h.activeKcal != nil { d.activeKcal = h.activeKcal }
            if h.trimp != nil { d.trimp = h.trimp }
            if h.weight != nil { d.weight = h.weight }
            if !h.workouts.isEmpty || d.workouts.contains(where: { $0.fromHealth }) {
                d.workouts = d.workouts.filter { !$0.fromHealth } + h.workouts
            }
            data.days[k] = d
        }
        if let w = hk[Day.today]?.weight { data.profile.weightKg = (w * 10).rounded() / 10 }
        data.lastHealthSync = Date()
        healthMessage = hk.isEmpty ? "No Health data yet. Wear the watch tonight, then pull to refresh." : nil
        save()
        reschedule()
    }

    // MARK: Day actions

    func addWater(_ liters: Double) {
        edit(cur) { $0.water = max(0, (($0.water + liters) * 100).rounded() / 100) }
        if liters > 0 && cur == Day.today { Task { await HealthService.shared.saveWater(liters) } }
    }

    func addMeal(_ m: Meal) {
        edit(cur) { $0.meals.append(m) }
        if data.profile.saveMealsToHealth { Task { await HealthService.shared.saveMeal(m) } }
    }

    func toggleHabit(_ h: String) { edit(cur) { $0.habits[h] = !($0.habits[h] ?? false) } }

    // MARK: Reminders

    var openReminders: [Reminder] { data.reminders.filter { !$0.done }.sorted { $0.due < $1.due } }
    var overdueCount: Int { data.reminders.filter { !$0.done && $0.due < Date() }.count }

    func addReminder(_ title: String, due: Date, rule: RepeatRule = .none, nag: Int = 5) {
        data.reminders.append(Reminder(title: title, due: due, repeatRule: rule, nagMinutes: nag))
        changed()
    }

    func update(_ r: Reminder) {
        if let i = data.reminders.firstIndex(where: { $0.id == r.id }) { data.reminders[i] = r } else { data.reminders.append(r) }
        changed()
    }

    func delete(_ id: UUID) {
        data.reminders.removeAll { $0.id == id }
        changed()
    }

    func complete(_ id: UUID) {
        guard let i = data.reminders.firstIndex(where: { $0.id == id }) else { return }
        var r = data.reminders[i]
        if r.done {
            r.done = false
            r.due = max(r.due, Date().addingTimeInterval(60))
        } else if r.repeatRule != .none {
            r.due = Self.next(r)
        } else {
            r.done = true
            r.doneAt = Date()
        }
        data.reminders[i] = r
        changed()
    }

    func snooze(_ id: UUID, minutes: Int) {
        guard let i = data.reminders.firstIndex(where: { $0.id == id }) else { return }
        data.reminders[i].due = max(Date(), data.reminders[i].due).addingTimeInterval(Double(minutes) * 60)
        changed()
    }

    func clearDone() {
        data.reminders.removeAll { $0.done }
        changed()
    }

    private func changed() {
        save()
        reschedule()
    }

    static func next(_ r: Reminder) -> Date {
        let cal = Calendar.current
        var d = r.due
        repeat {
            switch r.repeatRule {
            case .daily: d = cal.date(byAdding: .day, value: 1, to: d) ?? d
            case .workdays:
                repeat { d = cal.date(byAdding: .day, value: 1, to: d) ?? d }
                while [6, 7].contains(cal.component(.weekday, from: d))   // skip Fri & Sat
            case .weekly: d = cal.date(byAdding: .day, value: 7, to: d) ?? d
            case .monthly: d = cal.date(byAdding: .month, value: 1, to: d) ?? d
            case .none: return d
            }
        } while d <= Date()
        return d
    }

    /// "Call mom at 8pm", "gym in 45m", "pay bill tomorrow": returns the title without the time words.
    static func parseQuick(_ input: String) -> (title: String, due: Date?) {
        var t = input
        var due: Date?
        let cal = Calendar.current
        let lower = t.lowercased()
        let tomorrow = lower.contains("tomorrow")
        if let m = t.range(of: #"\bin\s+(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hour|hours)\b"#, options: [.regularExpression, .caseInsensitive]) {
            let part = String(t[m])
            let n = Double(part.filter { $0.isNumber }) ?? 0
            let isHour = part.lowercased().range(of: #"\d\s*h"#, options: .regularExpression) != nil
            due = Date().addingTimeInterval(n * (isHour ? 3600 : 60))
            t.removeSubrange(m)
        } else if let m = t.range(of: #"\bat\s+\d{1,2}(:\d{2})?\s*(am|pm)?\b"#, options: [.regularExpression, .caseInsensitive]) {
            let part = String(t[m]).lowercased().replacingOccurrences(of: "at", with: "").trimmingCharacters(in: .whitespaces)
            let pm = part.hasSuffix("pm"), am = part.hasSuffix("am")
            let nums = part.replacingOccurrences(of: "am", with: "").replacingOccurrences(of: "pm", with: "").trimmingCharacters(in: .whitespaces)
            let hm = nums.split(separator: ":").compactMap { Int($0) }
            var h = hm.first ?? 9
            if pm && h < 12 { h += 12 }
            if am && h == 12 { h = 0 }
            var d = cal.date(bySettingHour: min(23, h), minute: hm.count > 1 ? min(59, hm[1]) : 0, second: 0, of: Date()) ?? Date()
            if tomorrow || d <= Date() { d = cal.date(byAdding: .day, value: 1, to: d) ?? d }
            due = d
            t.removeSubrange(m)
        } else if tomorrow {
            let base = cal.date(byAdding: .day, value: 1, to: Date()) ?? Date()
            due = cal.date(bySettingHour: 9, minute: 0, second: 0, of: base)
        }
        t = t.replacingOccurrences(of: "tomorrow", with: "", options: .caseInsensitive)
            .replacingOccurrences(of: "  ", with: " ").trimmingCharacters(in: .whitespaces)
        return (t, due)
    }

    // MARK: Timers

    func startTimer(minutes: Int) {
        let s = Double(minutes) * 60
        data.timers.insert(CountdownTimer(label: "\(minutes) min", seconds: s, end: Date().addingTimeInterval(s), remaining: s), at: 0)
        data.timers = Array(data.timers.prefix(6))
        changed()
    }

    func toggleTimer(_ id: UUID) {
        guard let i = data.timers.firstIndex(where: { $0.id == id }) else { return }
        if let end = data.timers[i].end {
            data.timers[i].remaining = max(0, end.timeIntervalSinceNow)
            data.timers[i].end = nil
        } else {
            let left = data.timers[i].remaining > 0 ? data.timers[i].remaining : data.timers[i].seconds
            data.timers[i].remaining = left
            data.timers[i].end = Date().addingTimeInterval(left)
        }
        changed()
    }

    func deleteTimer(_ id: UUID) {
        data.timers.removeAll { $0.id == id }
        changed()
    }

    // MARK: Coach

    func brief() async {
        let k = cur
        coachBusy = true
        defer { coachBusy = false }
        let ctx = engine.coachContext(k, upcoming: openReminders)
        do {
            let text = try await Coach.ask(ctx + """

            Write today's brief. Format exactly:
            Verdict: one line.
            Train: what, how long, strain target.
            Eat: one concrete food action with numbers.
            Sleep: bedtime and why.
            Avoid: one thing.
            Max 75 words.
            """)
            edit(k) { $0.coach = text }
        } catch {
            edit(k) { $0.coach = "⚠︎ " + error.localizedDescription }
        }
    }

    func ask(_ q: String) async {
        let question = q.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !question.isEmpty else { return }
        data.chat.append(ChatMsg(role: "user", text: question))
        coachBusy = true
        defer { coachBusy = false }
        var msgs: [[String: Any]] = data.chat.suffix(20).dropLast().map { ["role": $0.role, "content": $0.text] }
        // History must start with a user turn.
        while let first = msgs.first, (first["role"] as? String) != "user" { msgs.removeFirst() }
        msgs.append(["role": "user", "content": engine.coachContext(cur, upcoming: openReminders) + "\n\nHis message: " + question])
        do {
            let a = try await Coach.send(system: coachSystemPrompt, messages: msgs)
            data.chat.append(ChatMsg(role: "assistant", text: a))
        } catch {
            data.chat.append(ChatMsg(role: "assistant", text: "Couldn't reach the coach: " + error.localizedDescription))
        }
        data.chat = Array(data.chat.suffix(60))
        save()
    }
}
