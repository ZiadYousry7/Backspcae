import SwiftUI

struct ReminderRow: View {
    @Environment(AppStore.self) private var store
    let r: Reminder
    @State private var editing = false

    init(r: Reminder) { self.r = r }

    var body: some View {
        HStack(spacing: 12) {
            Button { store.complete(r.id) } label: {
                Image(systemName: r.done ? "checkmark.circle.fill" : "circle")
                    .font(.title2).foregroundStyle(r.done ? Color.rec : Color.secondary)
            }
            .buttonStyle(.borderless)
            VStack(alignment: .leading, spacing: 2) {
                Text(r.title).font(.subheadline.weight(.bold)).strikethrough(r.done)
                Text(sub).font(.caption).foregroundStyle(!r.done && r.due < Date() ? Color.bad : Color.secondary)
            }
            Spacer()
            if !r.done {
                Menu {
                    Button("Snooze 10 min") { store.snooze(r.id, minutes: 10) }
                    Button("Snooze 1 hour") { store.snooze(r.id, minutes: 60) }
                    Button("Tomorrow, same time") { store.snooze(r.id, minutes: 1440) }
                    Button("Edit") { editing = true }
                    Button("Delete", role: .destructive) { store.delete(r.id) }
                } label: {
                    Image(systemName: "ellipsis.circle").font(.title3).foregroundStyle(.secondary)
                }
            }
        }
        .contentShape(Rectangle())
        .onTapGesture { editing = true }
        .sheet(isPresented: $editing) { ReminderEditor(original: r) }
    }

    private var sub: String {
        let cal = Calendar.current
        let day: String
        if cal.isDateInToday(r.due) { day = "Today" }
        else if cal.isDateInTomorrow(r.due) { day = "Tomorrow" }
        else if cal.isDateInYesterday(r.due) { day = "Yesterday" }
        else { day = r.due.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated)) }
        var s = "\(day) \(fmtTime(r.due))"
        if r.repeatRule != .none { s += " · " + r.repeatRule.label }
        if r.nagMinutes > 0 && !r.done { s += " · nag \(r.nagMinutes)m" }
        return s
    }
}

struct ReminderEditor: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let original: Reminder?

    init(original: Reminder?) { self.original = original }

    @State private var title = ""
    @State private var due = Date().addingTimeInterval(3600)
    @State private var rule = RepeatRule.none
    @State private var nag = 5

    var body: some View {
        NavigationStack {
            Form {
                TextField("Title", text: $title)
                DatePicker("When", selection: $due)
                Picker("Repeat", selection: $rule) { ForEach(RepeatRule.allCases) { Text($0.label).tag($0) } }
                Picker("Nag until done", selection: $nag) {
                    ForEach([0, 1, 5, 10, 15, 30, 60], id: \.self) { Text($0 == 0 ? "Off" : "Every \($0) min").tag($0) }
                }
                if let original {
                    Button("Delete reminder", role: .destructive) { store.delete(original.id); dismiss() }
                }
            }
            .navigationTitle(original == nil ? "New reminder" : "Edit reminder")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var r = original ?? Reminder(title: title, due: due)
                        r.title = title; r.due = due; r.repeatRule = rule; r.nagMinutes = nag; r.done = false
                        store.update(r)
                        dismiss()
                    }
                    .bold()
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onAppear {
                if let o = original { title = o.title; due = o.due; rule = o.repeatRule; nag = o.nagMinutes }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

struct RemindView: View {
    @Environment(AppStore.self) private var store
    @State private var quick = ""
    @State private var showNew = false
    @State private var showDone = false

    var body: some View {
        let open = store.openReminders
        let now = Date()
        let overdue = open.filter { $0.due < now }
        let today = open.filter { $0.due >= now && Calendar.current.isDateInToday($0.due) }
        let later = open.filter { $0.due >= now && !Calendar.current.isDateInToday($0.due) }
        let done = store.data.reminders.filter { $0.done }.sorted { ($0.doneAt ?? .distantPast) > ($1.doneAt ?? .distantPast) }
        Page {
            Card(title: "New reminder") {
                HStack {
                    TextField("Call mom at 8pm · Gym in 45m", text: $quick)
                        .padding(10).background(RoundedRectangle(cornerRadius: 12).fill(Color.card2))
                        .submitLabel(.done)
                        .onSubmit(addQuick)
                    Button("Add", action: addQuick).buttonStyle(.borderedProminent).foregroundStyle(.black)
                }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack {
                        Chip(title: "+10m") { preset(minutes: 10) }
                        Chip(title: "+30m") { preset(minutes: 30) }
                        Chip(title: "+1h") { preset(minutes: 60) }
                        Chip(title: "Tonight 9pm") { preset(hour: 21, tomorrow: false) }
                        Chip(title: "Tomorrow 9am") { preset(hour: 9, tomorrow: true) }
                        Chip(title: "Custom…") { showNew = true }
                    }
                }
                Text("Type “in 20m”, “at 5pm” or “tomorrow” inside the text. Alerts keep coming every 5 min until you tap Done, even with the app closed.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Card {
                if open.isEmpty { Text("All clear.").foregroundStyle(.secondary) }
                section("Overdue", overdue)
                section("Today", today)
                section("Upcoming", later)
                if !done.isEmpty {
                    DisclosureGroup("Done (\(done.count))", isExpanded: $showDone) {
                        ForEach(done.prefix(10)) { ReminderRow(r: $0) }
                        Button("Clear done") { store.clearDone() }.font(.footnote)
                    }
                    .font(.subheadline.weight(.semibold))
                }
            }
            timers()
            prayers()
        }
        .sheet(isPresented: $showNew) { ReminderEditor(original: nil) }
    }

    @ViewBuilder private func section(_ title: String, _ items: [Reminder]) -> some View {
        if !items.isEmpty {
            HStack { Text(title).font(.headline.weight(.heavy)); Spacer(); Text("\(items.count)").foregroundStyle(.secondary) }
            ForEach(items) { ReminderRow(r: $0) }
        }
    }

    private func addQuick() {
        let text = quick.trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { return }
        let p = AppStore.parseQuick(text)
        if let due = p.due {
            store.addReminder(p.title.isEmpty ? text : p.title, due: due)
            quick = ""
        } else {
            showNew = true
        }
    }

    private func titleOrDefault() -> String {
        let t = AppStore.parseQuick(quick).title
        return t.isEmpty ? "Reminder" : t
    }

    private func preset(minutes: Int) {
        store.addReminder(titleOrDefault(), due: Date().addingTimeInterval(Double(minutes) * 60))
        quick = ""
    }

    private func preset(hour: Int, tomorrow: Bool) {
        let cal = Calendar.current
        let base = tomorrow ? (cal.date(byAdding: .day, value: 1, to: Date()) ?? Date()) : Date()
        var d = cal.date(bySettingHour: hour, minute: 0, second: 0, of: base) ?? Date()
        if d <= Date() { d = cal.date(byAdding: .day, value: 1, to: d) ?? d }
        store.addReminder(titleOrDefault(), due: d)
        quick = ""
    }

    private func timers() -> some View {
        Card(title: "Timers") {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach([1, 5, 10, 15, 25, 45, 60], id: \.self) { m in Chip(title: "\(m) min") { store.startTimer(minutes: m) } }
                }
            }
            ForEach(store.data.timers) { t in
                HStack {
                    VStack(alignment: .leading) {
                        Text(t.label).font(.subheadline.weight(.bold))
                        Text(t.end.map { $0 < Date() ? "finished" : "ends " + fmtTime($0) } ?? "paused").font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                    if let end = t.end, end > Date() {
                        Text(timerInterval: Date()...end, countsDown: true).font(.title3.weight(.heavy).monospacedDigit())
                    } else if t.end == nil {
                        Text(String(format: "%02d:%02d", Int(t.remaining) / 60, Int(t.remaining) % 60)).font(.title3.weight(.heavy).monospacedDigit())
                    }
                    Button { store.toggleTimer(t.id) } label: { Image(systemName: t.end == nil ? "play.fill" : "pause.fill") }
                        .buttonStyle(.bordered)
                    Button { store.deleteTimer(t.id) } label: { Image(systemName: "xmark") }
                        .buttonStyle(.borderless).foregroundStyle(.secondary)
                }
            }
        }
    }

    private func prayers() -> some View {
        let p = store.data.profile
        let times = Prayer.times(Day.today, lat: p.lat, lng: p.lng)
        let next = times.first { $0.time > Date() }?.name
        return Card(title: "Prayer times", trailing: p.prayerAlerts ? "alerts on" : "alerts off") {
            HStack(spacing: 6) {
                ForEach(times) { pt in
                    VStack(spacing: 2) {
                        Text(pt.name).font(.caption2.weight(.bold))
                        Text(fmtTime(pt.time)).font(.subheadline.weight(.heavy))
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                    .background(RoundedRectangle(cornerRadius: 12).fill(pt.name == next ? Color.white : Color.card2))
                    .foregroundStyle(pt.name == next ? Color.black : Color.primary)
                }
            }
            Text("Egyptian method. Location and alerts in Settings.").font(.caption).foregroundStyle(.secondary)
        }
    }
}
