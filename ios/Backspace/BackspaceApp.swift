import SwiftUI

@main
struct BackspaceApp: App {
    @State private var store = AppStore.shared
    @Environment(\.scenePhase) private var phase

    init() { Notifier.shared.setup() }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .preferredColorScheme(.dark)
                .tint(.white)
                .task {
                    _ = await Notifier.shared.requestPermission()
                    await store.syncHealth()
                    store.reschedule()
                }
        }
        .onChange(of: phase) { _, p in
            if p == .active {
                if store.cur == Day.add(Day.today, -1) { store.cur = Day.today }
                Task { await store.syncHealth() }
                store.reschedule()
            } else if p == .background {
                store.saveNow()
            }
        }
    }
}

struct RootView: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        TabView {
            NavigationStack { TodayView().chrome() }
                .tabItem { Label("Today", systemImage: "gauge.with.needle") }
            NavigationStack { SleepView().chrome() }
                .tabItem { Label("Sleep", systemImage: "moon.zzz") }
            NavigationStack { StrainView().chrome() }
                .tabItem { Label("Strain", systemImage: "waveform.path.ecg") }
            NavigationStack { FoodView().chrome() }
                .tabItem { Label("Food", systemImage: "fork.knife") }
            NavigationStack { RemindView().chrome() }
                .tabItem { Label("Remind", systemImage: "bell") }
                .badge(store.overdueCount)
            NavigationStack { CoachView().chrome() }
                .tabItem { Label("Coach", systemImage: "bubble.left.and.bubble.right") }
        }
    }
}
