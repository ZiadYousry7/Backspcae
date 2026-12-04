import SwiftUI

struct CoachView: View {
    @Environment(AppStore.self) private var store
    @State private var input = ""
    private let starters = ["How should I train today?", "Why is my recovery low?", "Plan my week around work and family",
                            "What is hurting my sleep?", "ايه أكتر حاجة لازم أغيرها الأسبوع ده؟"]

    var body: some View {
        let impact = store.engine.impact()
        Page {
            Card(title: "Your coach") {
                Text(Coach.hasKey ? "Sees your last 14 days from Apple Watch, your habits and reminders."
                                  : "Add your Anthropic API key in Settings (gear icon) to turn the coach on.")
                    .font(.footnote).foregroundStyle(.secondary)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack { ForEach(starters, id: \.self) { q in Chip(title: q) { send(q) } } }
                }
            }
            ForEach(store.data.chat) { m in
                HStack {
                    if m.role == "user" { Spacer(minLength: 40) }
                    Text(m.text)
                        .font(.subheadline)
                        .textSelection(.enabled)
                        .padding(12)
                        .background(RoundedRectangle(cornerRadius: 18).fill(m.role == "user" ? Color.white : Color.card))
                        .foregroundStyle(m.role == "user" ? Color.black : Color.primary)
                    if m.role != "user" { Spacer(minLength: 40) }
                }
            }
            if store.coachBusy { HStack { ProgressView(); Text("Thinking…").foregroundStyle(.secondary) } }
            Card {
                HStack(alignment: .bottom) {
                    TextField("Ask your coach…", text: $input, axis: .vertical)
                        .lineLimit(1...5)
                        .padding(10).background(RoundedRectangle(cornerRadius: 12).fill(Color.card2))
                    Button { send(input) } label: { Image(systemName: "arrow.up.circle.fill").font(.title) }
                        .disabled(store.coachBusy || input.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                if !store.data.chat.isEmpty {
                    Button("New conversation") { store.data.chat = []; store.save() }.font(.footnote)
                }
            }
            Card(title: "Habit impact", trailing: "next-day recovery") {
                ForEach(impact) { i in
                    HStack {
                        VStack(alignment: .leading) {
                            Text(i.id).font(.subheadline.weight(.bold))
                            Text(i.delta == nil ? "needs 3 days with and 3 without (\(i.withN)/\(i.withoutN))" : "\(i.withN + i.withoutN) days compared")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Text(i.delta.map { ($0 > 0 ? "+" : "") + "\($0)%" } ?? "–")
                            .font(.headline.weight(.heavy))
                            .foregroundStyle(i.delta.map { $0 >= 0 ? Color.rec : Color.bad } ?? Color.secondary)
                    }
                }
            }
        }
    }

    private func send(_ q: String) {
        guard !store.coachBusy else { return }
        input = ""
        Task { await store.ask(q) }
    }
}

struct SettingsView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var apiKey = ""
    @State private var habitsText = ""
    @State private var keySaved = Coach.hasKey

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            Form {
                Section("You") {
                    TextField("Name", text: $store.data.profile.name)
                    LabeledContent("Age") { TextField("Age", value: $store.data.profile.age, format: .number).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    LabeledContent("Height cm") { TextField("cm", value: $store.data.profile.heightCm, format: .number).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
                    LabeledContent("Weight kg") { TextField("kg", value: $store.data.profile.weightKg, format: .number).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
                    TextField("Main goal", text: $store.data.profile.goal, axis: .vertical)
                }
                Section {
                    Stepper("Sleep need \(fmtNum(store.data.profile.sleepNeed)) h", value: $store.data.profile.sleepNeed, in: 6...10, step: 0.25)
                    Stepper("Sessions/week \(store.data.profile.workoutsPerWeek)", value: $store.data.profile.workoutsPerWeek, in: 1...7)
                    LabeledContent("Calories") { TextField("kcal", value: $store.data.profile.kcal, format: .number).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    LabeledContent("Protein g") { TextField("g", value: $store.data.profile.protein, format: .number).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    LabeledContent("Carbs g") { TextField("g", value: $store.data.profile.carbs, format: .number).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    LabeledContent("Fat g") { TextField("g", value: $store.data.profile.fat, format: .number).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    Stepper("Water \(fmtNum(store.data.profile.waterL)) L", value: $store.data.profile.waterL, in: 1...5, step: 0.25)
                    Button("Set protein to 1.8 g per kg") {
                        if store.data.profile.weightKg > 0 { store.data.profile.protein = (store.data.profile.weightKg * 1.8).rounded() }
                    }
                } header: { Text("Targets") }
                Section {
                    Toggle("Prayer alerts", isOn: $store.data.profile.prayerAlerts)
                    Toggle("Wind-down alert before bed", isOn: $store.data.profile.bedtimeAlert)
                    Toggle("Morning check-in alert", isOn: $store.data.profile.checkinAlert)
                    Stepper("Check-in at \(store.data.profile.checkinHour):00", value: $store.data.profile.checkinHour, in: 5...11)
                    LabeledContent("Latitude") { TextField("lat", value: $store.data.profile.lat, format: .number).keyboardType(.numbersAndPunctuation).multilineTextAlignment(.trailing) }
                    LabeledContent("Longitude") { TextField("lng", value: $store.data.profile.lng, format: .number).keyboardType(.numbersAndPunctuation).multilineTextAlignment(.trailing) }
                } header: { Text("Alerts") } footer: { Text("Prayer times use the Egyptian method. Default location is Cairo.") }
                Section {
                    TextEditor(text: $habitsText).frame(minHeight: 140)
                } header: { Text("Journal habits, one per line") }
                Section {
                    Toggle("Save meals and water to Health", isOn: $store.data.profile.saveMealsToHealth)
                    Button(store.syncing ? "Syncing…" : "Sync Apple Health now") { Task { await store.syncHealth() } }
                    if let t = store.data.lastHealthSync { LabeledContent("Last sync", value: t.formatted(date: .abbreviated, time: .shortened)) }
                    if let m = store.healthMessage { Text(m).font(.footnote).foregroundStyle(.secondary) }
                } header: { Text("Apple Health") } footer: {
                    Text("If a metric stays empty: Settings app › Health › Data Access & Devices › Backspace › turn everything on.")
                }
                Section {
                    SecureField(keySaved ? "Key saved (paste to replace)" : "sk-ant-…", text: $apiKey)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                    Button("Save key") { Keychain.set(apiKey); apiKey = ""; keySaved = Coach.hasKey }
                        .disabled(apiKey.isEmpty)
                    if keySaved { Button("Remove key", role: .destructive) { Keychain.set(""); keySaved = false } }
                } header: { Text("AI coach") } footer: {
                    Text("Get a key at console.anthropic.com › API keys. It's stored in the iPhone Keychain and sent only to api.anthropic.com. Calls are billed to that account; normal daily use costs a few cents.")
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() }.bold() } }
            .onAppear { habitsText = store.data.habits.joined(separator: "\n") }
            .onDisappear {
                let list = habitsText.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
                if !list.isEmpty { store.data.habits = Array(list.prefix(16)) }
                store.save()
                store.reschedule()
            }
        }
    }
}
