import Foundation
import Security
import UserNotifications

// MARK: - Prayer times (Egyptian General Authority of Survey: Fajr 19.5°, Isha 17.5°, Shafi'i Asr)

struct PrayerTime: Identifiable {
    let name: String
    let time: Date
    var id: String { name }
}

enum Prayer {
    static let names = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]

    static func times(_ k: String, lat latDeg: Double, lng: Double) -> [PrayerTime] {
        let R = Double.pi / 180
        let base = Day.date(k)
        let noonDate = Calendar.current.date(byAdding: .hour, value: 12, to: base) ?? base
        let D = noonDate.timeIntervalSince1970 / 86400 + 2440587.5 - 2451545
        let g = (357.529 + 0.98560028 * D) * R
        let q = 280.459 + 0.98564736 * D
        let L = (q + 1.915 * sin(g) + 0.020 * sin(2 * g)) * R
        let e = (23.439 - 0.00000036 * D) * R
        let ra = atan2(cos(e) * sin(L), cos(L)) / R / 15
        let dec = asin(sin(e) * sin(L))
        let raN = (ra.truncatingRemainder(dividingBy: 24) + 24).truncatingRemainder(dividingBy: 24)
        var eqt = q / 15 - raN
        eqt = ((eqt + 12).truncatingRemainder(dividingBy: 24) + 24).truncatingRemainder(dividingBy: 24) - 12
        let lat = latDeg * R
        let tz = Double(TimeZone.current.secondsFromGMT(for: noonDate)) / 3600
        let noon = 12 + tz - lng / 15 - eqt
        func T(_ a: Double) -> Double {
            acos(clamp((sin(a) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec)), -1, 1)) / R / 15
        }
        let asrA = atan(1 / (1 + tan(abs(lat - dec))))
        let hours = [noon - T(-19.5 * R), noon + 2.0 / 60, noon + T(asrA), noon + T(-0.833 * R) + 1.0 / 60, noon + T(-17.5 * R)]
        return zip(names, hours).map { (pair: (String, Double)) -> PrayerTime in
            PrayerTime(name: pair.0, time: Calendar.current.date(byAdding: .minute, value: Int((pair.1 * 60).rounded()), to: base) ?? base)
        }
    }
}

// MARK: - Notifications (Due-style: nag until done, actions right on the banner)

final class Notifier: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Notifier()
    let center = UNUserNotificationCenter.current()

    func setup() {
        center.delegate = self
        let done = UNNotificationAction(identifier: "DONE", title: "Done", options: [])
        let s10 = UNNotificationAction(identifier: "SNOOZE10", title: "Snooze 10 min", options: [])
        let s60 = UNNotificationAction(identifier: "SNOOZE60", title: "Snooze 1 hour", options: [])
        let cat = UNNotificationCategory(identifier: "REMINDER", actions: [done, s10, s60], intentIdentifiers: [], options: [])
        center.setNotificationCategories([cat])
    }

    func requestPermission() async -> Bool {
        (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    private func request(_ id: String, _ title: String, _ body: String, at: Date, reminderID: UUID? = nil) -> UNNotificationRequest {
        let c = UNMutableNotificationContent()
        c.title = title
        c.body = body
        c.sound = .default
        if let reminderID {
            c.categoryIdentifier = "REMINDER"
            c.userInfo = ["rid": reminderID.uuidString]
        }
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, at.timeIntervalSinceNow), repeats: false)
        return UNNotificationRequest(identifier: id, content: c, trigger: trigger)
    }

    /// iOS keeps at most 64 pending notifications, so everything is rebuilt and the soonest 60 win.
    func rebuild(_ d: AppData) {
        let now = Date()
        var list: [(Date, UNNotificationRequest)] = []
        for r in d.reminders where !r.done {
            let nag = Double(max(0, r.nagMinutes)) * 60
            let count = nag > 0 ? 6 : 1
            for i in 0..<count {
                let t = r.due.addingTimeInterval(Double(i) * nag)
                guard t > now else { continue }
                let body = i == 0 ? "Due \(fmtTime(r.due))" : "Still not done. Due \(fmtTime(r.due))"
                list.append((t, request("r-\(r.id.uuidString)-\(i)", r.title, body, at: t, reminderID: r.id)))
            }
        }
        for t in d.timers {
            if let end = t.end, end > now {
                list.append((end, request("t-\(t.id.uuidString)", "\(t.label) timer done", "\(Int(t.seconds / 60)) min finished", at: end)))
            }
        }
        let p = d.profile
        for off in 0..<2 {
            let k = Day.add(Day.today, off)
            if p.prayerAlerts {
                for pt in Prayer.times(k, lat: p.lat, lng: p.lng) where pt.time > now {
                    list.append((pt.time, request("p-\(k)-\(pt.name)", "\(pt.name) · \(fmtTime(pt.time))", "Time to pray. Everything else can wait 10 minutes.", at: pt.time)))
                }
            }
            if p.checkinAlert, let t = Calendar.current.date(byAdding: .hour, value: p.checkinHour, to: Day.date(k)), t > now {
                list.append((t, request("c-\(k)", "Morning check-in", "20 seconds: energy, soreness, stress. Your recovery gets sharper.", at: t)))
            }
        }
        if p.bedtimeAlert {
            let bed = Engine(d: d).tonight(Day.today).bed
            let t = bed.addingTimeInterval(-30 * 60)
            if t > now {
                list.append((t, request("b-\(Day.today)", "Wind down", "Be in bed by \(fmtTime(bed)) to hit tonight's sleep need.", at: t)))
            }
        }
        let chosen = list.sorted { $0.0 < $1.0 }.prefix(60).map { $0.1 }
        center.removeAllPendingNotificationRequests()
        for r in chosen { center.add(r) }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound, .list])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let rid = response.notification.request.content.userInfo["rid"] as? String
        let action = response.actionIdentifier
        Task { @MainActor in
            if let rid, let id = UUID(uuidString: rid) {
                let store = AppStore.shared
                switch action {
                case "DONE": store.complete(id)
                case "SNOOZE10": store.snooze(id, minutes: 10)
                case "SNOOZE60": store.snooze(id, minutes: 60)
                default: break
                }
                store.saveNow()
            }
            completionHandler()
        }
    }
}

// MARK: - Keychain (the API key never touches the data file)

enum Keychain {
    static let service = "backspace.anthropic"

    static func get() -> String? {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: service,
                                kSecReturnData as String: true,
                                kSecMatchLimit as String: kSecMatchLimitOne]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    static func set(_ v: String) {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service]
        SecItemDelete(base as CFDictionary)
        let key = v.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { return }
        var add = base
        add[kSecValueData as String] = Data(key.utf8)
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }
}

// MARK: - Claude API (raw HTTPS: Swift has no official Anthropic SDK)

struct CoachError: LocalizedError {
    let msg: String
    var errorDescription: String? { msg }
}

enum Coach {
    static var hasKey: Bool { !(Keychain.get() ?? "").isEmpty }

    /// One Messages API call. `content` of each message may be a string or an array of content blocks.
    static func send(system: String, messages: [[String: Any]], effort: String = "low") async throws -> String {
        guard let key = Keychain.get(), !key.isEmpty else {
            throw CoachError(msg: "Add your Anthropic API key in Settings to turn on the coach.")
        }
        guard let url = URL(string: "https://api.anthropic.com/v1/messages") else { throw CoachError(msg: "Bad URL") }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 180
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        req.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta")
        let body: [String: Any] = [
            "model": "claude-opus-5-5",
            "max_tokens": 16000,
            "system": system,
            "messages": messages,
            "output_config": ["effort": effort],
            "fallbacks": "default"   // if a safety classifier declines, the API retries on a fallback model in the same call
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, resp) = try await URLSession.shared.data(for: req)
        let obj = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any]) ?? [:]
        guard let http = resp as? HTTPURLResponse, http.statusCode == 200 else {
            let msg = ((obj["error"] as? [String: Any])?["message"] as? String) ?? "Request failed"
            throw CoachError(msg: msg)
        }
        if (obj["stop_reason"] as? String) == "refusal" {
            throw CoachError(msg: "The coach declined that one. Rephrase and try again.")
        }
        let blocks = (obj["content"] as? [[String: Any]]) ?? []
        let text = blocks.filter { ($0["type"] as? String) == "text" }.compactMap { $0["text"] as? String }.joined()
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func ask(_ text: String) async throws -> String {
        try await send(system: coachSystemPrompt, messages: [["role": "user", "content": text]])
    }

    struct MealEstimate { var name: String; var kcal: Double; var protein: Double; var carbs: Double; var fat: Double; var note: String }

    static func estimateMeal(_ desc: String, jpeg: Data?) async throws -> MealEstimate {
        var content: [[String: Any]] = []
        if let jpeg {
            content.append(["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": jpeg.base64EncodedString()]])
        }
        content.append(["type": "text", "text": """
        Estimate the nutrition of this meal for a calorie tracker. Egyptian dishes are common (ful, ta'meya, koshari, molokhia, fetteer, shawerma, mahshi). Meal: "\(desc)"\(jpeg == nil ? "" : " (photo attached)"). Use realistic Egyptian portions when not stated.
        Reply with JSON only, no other text: {"name": short name, "kcal": number, "protein": grams, "carbs": grams, "fat": grams, "note": the biggest assumption in under 12 words}
        """])
        let text = try await send(system: "You are a precise nutrition estimator. Output JSON only.", messages: [["role": "user", "content": content]])
        guard let a = text.firstIndex(of: "{"), let b = text.lastIndex(of: "}"),
              let d = String(text[a...b]).data(using: .utf8),
              let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else {
            throw CoachError(msg: "Couldn't read the estimate. Try describing the meal in words.")
        }
        func num(_ k: String) -> Double { (o[k] as? NSNumber)?.doubleValue ?? Double(o[k] as? String ?? "") ?? 0 }
        return MealEstimate(name: (o["name"] as? String) ?? desc, kcal: num("kcal").rounded(), protein: num("protein").rounded(),
                            carbs: num("carbs").rounded(), fat: num("fat").rounded(), note: (o["note"] as? String) ?? "")
    }
}
