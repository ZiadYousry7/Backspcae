import Foundation

let defaultHabits = ["Fajr on time", "Read Quran", "Family time 1h+", "Walked 30+ min",
                     "Caffeine after 4pm", "Heavy late dinner", "Screens in bed", "Worked after 9pm"]

struct Profile: Codable, Equatable {
    var name = "Ziad"
    var age = 0
    var heightCm = 0.0
    var weightKg = 0.0
    var goal = "Stay strong and energetic for work and family"
    var sleepNeed = 7.5
    var kcal = 2300.0
    var protein = 140.0
    var carbs = 250.0
    var fat = 75.0
    var waterL = 2.5
    var workoutsPerWeek = 3
    var lat = 30.0444
    var lng = 31.2357
    var prayerAlerts = true
    var bedtimeAlert = true
    var checkinAlert = true
    var checkinHour = 7
    var saveMealsToHealth = true

    var maxHR: Double { age > 0 ? 208 - 0.7 * Double(age) : 185 }
}

struct SleepData: Codable, Equatable {
    var start: Date
    var end: Date
    var asleep: Double          // hours
    var inBed: Double           // hours
    var deep = 0.0
    var rem = 0.0
    var core = 0.0
    var awake = 0.0
    var staged = false
    var manual = false
    var quality: Int? = nil
}

struct Workout: Codable, Identifiable, Equatable {
    var id = UUID()
    var type: String
    var minutes: Double
    var rpe: Int?
    var avgHR: Double?
    var kcal: Double?
    var start: Date
    var fromHealth = false
}

struct Meal: Codable, Identifiable, Equatable {
    var id = UUID()
    var name: String
    var kcal: Double
    var protein: Double
    var carbs: Double
    var fat: Double
    var time: Date
}

struct DayLog: Codable, Equatable {
    var sleep: SleepData?
    var hrv: Double?
    var rhr: Double?
    var resp: Double?
    var steps: Double?
    var activeKcal: Double?
    var trimp: Double?
    var weight: Double?
    var water = 0.0
    var energy: Int?
    var sore: Int?
    var stress: Int?
    var workouts: [Workout] = []
    var meals: [Meal] = []
    var habits: [String: Bool] = [:]
    var note = ""
    var coach = ""

    init() {}

    // Tolerant decoding: a field added in a later version never wipes old data.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        sleep = try c.decodeIfPresent(SleepData.self, forKey: .sleep)
        hrv = try c.decodeIfPresent(Double.self, forKey: .hrv)
        rhr = try c.decodeIfPresent(Double.self, forKey: .rhr)
        resp = try c.decodeIfPresent(Double.self, forKey: .resp)
        steps = try c.decodeIfPresent(Double.self, forKey: .steps)
        activeKcal = try c.decodeIfPresent(Double.self, forKey: .activeKcal)
        trimp = try c.decodeIfPresent(Double.self, forKey: .trimp)
        weight = try c.decodeIfPresent(Double.self, forKey: .weight)
        water = try c.decodeIfPresent(Double.self, forKey: .water) ?? 0
        energy = try c.decodeIfPresent(Int.self, forKey: .energy)
        sore = try c.decodeIfPresent(Int.self, forKey: .sore)
        stress = try c.decodeIfPresent(Int.self, forKey: .stress)
        workouts = try c.decodeIfPresent([Workout].self, forKey: .workouts) ?? []
        meals = try c.decodeIfPresent([Meal].self, forKey: .meals) ?? []
        habits = try c.decodeIfPresent([String: Bool].self, forKey: .habits) ?? [:]
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
        coach = try c.decodeIfPresent(String.self, forKey: .coach) ?? ""
    }
}

enum RepeatRule: String, Codable, CaseIterable, Identifiable {
    case none, daily, workdays, weekly, monthly
    var id: String { rawValue }
    var label: String {
        switch self {
        case .none: return "Once"
        case .daily: return "Every day"
        case .workdays: return "Sun–Thu"
        case .weekly: return "Every week"
        case .monthly: return "Every month"
        }
    }
}

struct Reminder: Codable, Identifiable, Equatable {
    var id = UUID()
    var title: String
    var due: Date
    var repeatRule: RepeatRule = .none
    var nagMinutes = 5
    var done = false
    var doneAt: Date?
}

struct CountdownTimer: Codable, Identifiable, Equatable {
    var id = UUID()
    var label: String
    var seconds: Double
    var end: Date?
    var remaining: Double
}

struct ChatMsg: Codable, Identifiable, Equatable {
    var id = UUID()
    var role: String   // "user" | "assistant"
    var text: String
}

struct AppData: Codable {
    var profile = Profile()
    var habits = defaultHabits
    var days: [String: DayLog] = [:]
    var reminders: [Reminder] = []
    var timers: [CountdownTimer] = []
    var chat: [ChatMsg] = []
    var lastHealthSync: Date?
}

enum Day {
    static func key(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 2000, c.month ?? 1, c.day ?? 1)
    }
    static func date(_ k: String) -> Date {
        let p = k.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return Calendar.current.startOfDay(for: Date()) }
        return Calendar.current.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) ?? Date()
    }
    static func add(_ k: String, _ n: Int) -> String {
        key(Calendar.current.date(byAdding: .day, value: n, to: date(k)) ?? Date())
    }
    static var today: String { key(Date()) }
    static func weekday(_ k: String) -> Int { Calendar.current.component(.weekday, from: date(k)) } // 1 = Sun, 6 = Fri
    static let short = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
}

func avg(_ a: [Double]) -> Double { a.isEmpty ? 0 : a.reduce(0, +) / Double(a.count) }
func sd(_ a: [Double]) -> Double {
    guard a.count > 1 else { return 0 }
    let m = avg(a)
    return (a.map { ($0 - m) * ($0 - m) }.reduce(0, +) / Double(a.count - 1)).squareRoot()
}
func clamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double { Swift.max(lo, Swift.min(hi, v)) }
func wavg(_ parts: [(Double, Double)]) -> Double {
    let w = parts.reduce(0) { $0 + $1.1 }
    return w == 0 ? 0 : parts.reduce(0) { $0 + $1.0 * $1.1 } / w
}
func fmtHours(_ h: Double?) -> String {
    guard let h else { return "–" }
    let m = Int((h * 60).rounded())
    return "\(m / 60)h \(String(format: "%02d", m % 60))m"
}
func fmtTime(_ d: Date) -> String {
    let f = DateFormatter()
    f.dateFormat = "HH:mm"
    return f.string(from: d)
}
func fmtNum(_ v: Double) -> String {
    v.rounded() == v ? String(Int(v)) : String(format: "%.1f", v)
}
