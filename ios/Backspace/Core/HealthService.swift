import Foundation
import HealthKit

/// One day's worth of Apple Health data, already reduced to what the scores need.
struct HealthDay {
    var sleep: SleepData?
    var hrv: Double?
    var rhr: Double?
    var resp: Double?
    var steps: Double?
    var activeKcal: Double?
    var trimp: Double?
    var weight: Double?
    var workouts: [Workout] = []
}

final class HealthService {
    static let shared = HealthService()
    let store = HKHealthStore()
    var available: Bool { HKHealthStore.isHealthDataAvailable() }

    private let bpm = HKUnit.count().unitDivided(by: .minute())
    private let ms = HKUnit.secondUnit(with: .milli)

    private var readTypes: Set<HKObjectType> {
        var s: Set<HKObjectType> = [HKCategoryType(.sleepAnalysis), HKObjectType.workoutType()]
        let ids: [HKQuantityTypeIdentifier] = [.heartRateVariabilitySDNN, .restingHeartRate, .heartRate, .stepCount,
                                               .activeEnergyBurned, .bodyMass, .respiratoryRate, .dietaryWater,
                                               .dietaryEnergyConsumed]
        for id in ids { s.insert(HKQuantityType(id)) }
        return s
    }

    private var shareTypes: Set<HKSampleType> {
        let ids: [HKQuantityTypeIdentifier] = [.dietaryWater, .dietaryEnergyConsumed, .dietaryProtein,
                                               .dietaryCarbohydrates, .dietaryFatTotal, .bodyMass]
        return Set(ids.map { HKQuantityType($0) })
    }

    func authorize() async throws {
        guard available else {
            throw NSError(domain: "Backspace", code: 1, userInfo: [NSLocalizedDescriptionKey: "Apple Health isn't available on this device."])
        }
        try await store.requestAuthorization(toShare: shareTypes, read: readTypes)
    }

    // MARK: Queries

    private func pred(_ s: Date, _ e: Date) -> NSPredicate {
        HKQuery.predicateForSamples(withStart: s, end: e, options: [])
    }

    private func quantities(_ id: HKQuantityTypeIdentifier, _ s: Date, _ e: Date) async -> [HKQuantitySample] {
        let d = HKSampleQueryDescriptor(predicates: [.quantitySample(type: HKQuantityType(id), predicate: pred(s, e))],
                                        sortDescriptors: [SortDescriptor(\.startDate)])
        return (try? await d.result(for: store)) ?? []
    }

    private func sum(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ s: Date, _ e: Date) async -> Double? {
        let d = HKStatisticsQueryDescriptor(predicate: .quantitySample(type: HKQuantityType(id), predicate: pred(s, e)),
                                            options: .cumulativeSum)
        guard let r = try? await d.result(for: store) else { return nil }
        return r.sumQuantity()?.doubleValue(for: unit)
    }

    private func sleepSamples(_ s: Date, _ e: Date) async -> [HKCategorySample] {
        let d = HKSampleQueryDescriptor(predicates: [.categorySample(type: HKCategoryType(.sleepAnalysis), predicate: pred(s, e))],
                                        sortDescriptors: [SortDescriptor(\.startDate)])
        return (try? await d.result(for: store)) ?? []
    }

    private func workoutSamples(_ s: Date, _ e: Date) async -> [HKWorkout] {
        let d = HKSampleQueryDescriptor(predicates: [.workout(pred(s, e))],
                                        sortDescriptors: [SortDescriptor(\.startDate)])
        return (try? await d.result(for: store)) ?? []
    }

    /// Daily averages (or last value) of a quantity, keyed by day.
    private func daily(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ s: Date, _ e: Date, last: Bool = false) async -> [String: Double] {
        var bucket: [String: [Double]] = [:]
        for q in await quantities(id, s, e) {
            bucket[Day.key(q.startDate), default: []].append(q.quantity.doubleValue(for: unit))
        }
        var out: [String: Double] = [:]
        for (k, v) in bucket where !v.isEmpty { out[k] = last ? (v.last ?? 0) : avg(v) }
        return out
    }

    // MARK: Sleep

    /// Total hours covered by a set of intervals, overlaps counted once (iPhone + Watch can both log).
    private func union(_ iv: [(Date, Date)]) -> Double {
        let s = iv.sorted { $0.0 < $1.0 }
        var total = 0.0
        var cur: (Date, Date)?
        for x in s {
            if let c = cur, x.0 <= c.1 {
                cur = (c.0, max(c.1, x.1))
            } else {
                if let c = cur { total += c.1.timeIntervalSince(c.0) }
                cur = x
            }
        }
        if let c = cur { total += c.1.timeIntervalSince(c.0) }
        return total / 3600
    }

    private func nights(_ samples: [HKCategorySample]) -> [String: SleepData] {
        // Group by wake day: a sample's start + 6h lands on the morning it belongs to.
        var groups: [String: [HKCategorySample]] = [:]
        for s in samples { groups[Day.key(s.startDate.addingTimeInterval(6 * 3600)), default: []].append(s) }
        var out: [String: SleepData] = [:]
        let core = HKCategoryValueSleepAnalysis.asleepCore.rawValue
        let deep = HKCategoryValueSleepAnalysis.asleepDeep.rawValue
        let rem = HKCategoryValueSleepAnalysis.asleepREM.rawValue
        let unspecified = HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue
        let awake = HKCategoryValueSleepAnalysis.awake.rawValue
        for (k, g) in groups {
            let staged = g.contains { [core, deep, rem].contains($0.value) }
            let asleepVals: Set<Int> = staged ? [core, deep, rem] : [core, deep, rem, unspecified]
            let asleep = g.filter { asleepVals.contains($0.value) }.sorted { $0.startDate < $1.startDate }
            guard !asleep.isEmpty else { continue }
            // Keep the main sleep: the longest cluster of asleep samples (drops afternoon naps).
            var clusters: [[HKCategorySample]] = []
            for s in asleep {
                if var last = clusters.last, let end = last.map({ $0.endDate }).max(), s.startDate.timeIntervalSince(end) < 2 * 3600 {
                    last.append(s)
                    clusters[clusters.count - 1] = last
                } else {
                    clusters.append([s])
                }
            }
            func hours(_ c: [HKCategorySample]) -> Double { union(c.map { ($0.startDate, $0.endDate) }) }
            guard let main = clusters.max(by: { hours($0) < hours($1) }),
                  let start = main.map({ $0.startDate }).min(),
                  let end = main.map({ $0.endDate }).max() else { continue }
            let win = g.filter { $0.endDate > start.addingTimeInterval(-1800) && $0.startDate < end.addingTimeInterval(1800) }
            func stage(_ v: Int) -> Double { union(win.filter { $0.value == v }.map { ($0.startDate, $0.endDate) }) }
            let total = hours(main)
            guard total >= 1 else { continue }
            out[k] = SleepData(start: start, end: end, asleep: total,
                               inBed: union(win.map { ($0.startDate, $0.endDate) }),
                               deep: stage(deep), rem: stage(rem), core: stage(core), awake: stage(awake),
                               staged: staged, manual: false, quality: nil)
        }
        return out
    }

    // MARK: Strain

    /// Banister TRIMP over the day's heart-rate samples; counts only time above 30% of heart-rate reserve.
    private func trimp(_ hr: [HKQuantitySample], rest: Double, maxHR: Double) -> Double {
        var t = 0.0
        for i in hr.indices {
            let v = hr[i].quantity.doubleValue(for: bpm)
            let next = i + 1 < hr.count ? hr[i + 1].startDate : hr[i].endDate.addingTimeInterval(60)
            let dt = min(10, max(0, next.timeIntervalSince(hr[i].startDate) / 60))
            let r = (v - rest) / max(20, maxHR - rest)
            if r > 0.3 {
                let x = min(1, r)
                t += dt * x * 0.64 * exp(1.92 * x)
            }
        }
        return t
    }

    private func name(_ t: HKWorkoutActivityType) -> String {
        switch t {
        case .traditionalStrengthTraining, .functionalStrengthTraining: return "Strength"
        case .walking: return "Walk"
        case .running: return "Run"
        case .cycling: return "Cycling"
        case .swimming: return "Swim"
        case .soccer: return "Football"
        case .tennis, .squash, .racquetball, .badminton: return "Racket"
        case .highIntensityIntervalTraining: return "HIIT"
        case .yoga: return "Yoga"
        case .hiking: return "Hike"
        case .elliptical: return "Elliptical"
        case .rowing: return "Rowing"
        default: return "Workout"
        }
    }

    // MARK: Fetch everything

    func fetch(days n: Int, profile: Profile) async -> [String: HealthDay] {
        let cal = Calendar.current
        let now = Date()
        let today0 = cal.startOfDay(for: now)
        let from = cal.date(byAdding: .day, value: -n, to: today0) ?? today0
        var out: [String: HealthDay] = [:]
        func edit(_ k: String, _ f: (inout HealthDay) -> Void) { var h = out[k] ?? HealthDay(); f(&h); out[k] = h }

        for (k, v) in await daily(.heartRateVariabilitySDNN, ms, from, now) { edit(k) { $0.hrv = v } }
        for (k, v) in await daily(.restingHeartRate, bpm, from, now) { edit(k) { $0.rhr = v } }
        for (k, v) in await daily(.respiratoryRate, bpm, from, now) { edit(k) { $0.resp = v } }
        for (k, v) in await daily(.bodyMass, .gramUnit(with: .kilo), from, now, last: true) { edit(k) { $0.weight = v } }
        for (k, s) in nights(await sleepSamples(from.addingTimeInterval(-12 * 3600), now)) { edit(k) { $0.sleep = s } }

        // Heavier per-day work only for the last 14 days.
        let recent = min(n, 14)
        for i in 0...recent {
            guard let s = cal.date(byAdding: .day, value: -i, to: today0),
                  let e = cal.date(byAdding: .day, value: 1, to: s) else { continue }
            let k = Day.key(s)
            let steps = await sum(.stepCount, .count(), s, min(e, now))
            let kcal = await sum(.activeEnergyBurned, .kilocalorie(), s, min(e, now))
            let hr = await quantities(.heartRate, s, min(e, now))
            let rest = out[k]?.rhr ?? 60
            let tr = hr.count >= 20 ? trimp(hr, rest: rest, maxHR: profile.maxHR) : nil
            edit(k) { $0.steps = steps; $0.activeKcal = kcal; $0.trimp = tr }
        }

        let hrType = HKQuantityType(.heartRate)
        let kcalType = HKQuantityType(.activeEnergyBurned)
        let wfrom = cal.date(byAdding: .day, value: -recent, to: today0) ?? today0
        for w in await workoutSamples(wfrom, now) {
            let k = Day.key(w.startDate)
            let wk = Workout(type: name(w.workoutActivityType), minutes: (w.duration / 60).rounded(), rpe: nil,
                             avgHR: w.statistics(for: hrType)?.averageQuantity()?.doubleValue(for: bpm),
                             kcal: w.statistics(for: kcalType)?.sumQuantity()?.doubleValue(for: .kilocalorie()),
                             start: w.startDate, fromHealth: true)
            edit(k) { $0.workouts.append(wk) }
        }
        return out
    }

    // MARK: Writing

    private func write(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ v: Double, _ at: Date) async {
        guard v > 0 else { return }
        let s = HKQuantitySample(type: HKQuantityType(id), quantity: HKQuantity(unit: unit, doubleValue: v), start: at, end: at)
        try? await store.save(s)
    }

    func saveWater(_ liters: Double) async { await write(.dietaryWater, .liter(), liters, Date()) }

    func saveMeal(_ m: Meal) async {
        await write(.dietaryEnergyConsumed, .kilocalorie(), m.kcal, m.time)
        await write(.dietaryProtein, .gram(), m.protein, m.time)
        await write(.dietaryCarbohydrates, .gram(), m.carbs, m.time)
        await write(.dietaryFatTotal, .gram(), m.fat, m.time)
    }

    func saveWeight(_ kg: Double) async { await write(.bodyMass, .gramUnit(with: .kilo), kg, Date()) }
}
