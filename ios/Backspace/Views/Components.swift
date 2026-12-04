import SwiftUI
import Charts

extension Color {
    static let rec = Color(red: 0.24, green: 0.88, blue: 0.63)
    static let str = Color(red: 1.0, green: 0.48, blue: 0.30)
    static let slp = Color(red: 0.62, green: 0.55, blue: 1.0)
    static let warn = Color(red: 0.96, green: 0.71, blue: 0.27)
    static let bad = Color(red: 1.0, green: 0.36, blue: 0.45)
    static let card = Color(white: 0.09)
    static let card2 = Color(white: 0.14)
    static func recovery(_ r: Int?) -> Color {
        guard let r else { return .secondary }
        return r >= 67 ? .rec : r >= 34 ? .warn : .bad
    }
}

struct Card<Content: View>: View {
    var title: String? = nil
    var trailing: String? = nil
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let title {
                HStack {
                    Text(title).font(.headline.weight(.heavy))
                    Spacer()
                    if let trailing { Text(trailing).font(.footnote.weight(.semibold)).foregroundStyle(.secondary) }
                }
            }
            content
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Color.card))
    }
}

struct Ring: View {
    let value: Double?
    let total: Double
    let color: Color
    let label: String
    let unit: String
    var size: CGFloat = 96

    var body: some View {
        VStack(spacing: 6) {
            ZStack {
                Circle().stroke(Color.card2, lineWidth: 10)
                Circle()
                    .trim(from: 0, to: CGFloat(min(1, max(0, (value ?? 0) / total))))
                    .stroke(color, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .animation(.easeOut(duration: 0.8), value: value)
                VStack(spacing: 1) {
                    Text(value.map { fmtNum($0) } ?? "–").font(.system(size: size * 0.27, weight: .heavy, design: .rounded))
                    Text(unit).font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
                }
                .padding(.horizontal, 10)
            }
            .frame(width: size, height: size)
            Text(label).font(.subheadline.weight(.bold))
        }
    }
}

struct Stat: View {
    let title: String
    let value: String
    var sub: String? = nil
    var color: Color = .primary

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            Text(value).font(.title3.weight(.heavy)).foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.7)
            if let sub { Text(sub).font(.caption2).foregroundStyle(.secondary).lineLimit(1) }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.card2))
    }
}

struct Meter: View {
    let value: Double
    let goal: Double
    let color: Color

    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.card2)
                Capsule().fill(color).frame(width: g.size.width * CGFloat(min(1, max(0, value / max(goal, 0.001)))))
            }
        }
        .frame(height: 8)
    }
}

struct Pt: Identifiable {
    let date: Date
    let value: Double
    var id: Double { date.timeIntervalSince1970 }
}

struct TrendChart: View {
    let points: [Pt]
    let color: Color
    let domain: ClosedRange<Double>
    var rule: Double? = nil

    var body: some View {
        Chart {
            ForEach(points) { p in
                BarMark(x: .value("Day", p.date, unit: .day), y: .value("Value", p.value))
                    .foregroundStyle(color)
                    .cornerRadius(4)
            }
            if let rule {
                RuleMark(y: .value("Target", rule))
                    .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [4, 4]))
                    .foregroundStyle(Color.secondary)
            }
        }
        .chartYScale(domain: domain)
        .chartXAxis {
            AxisMarks(values: .stride(by: .day, count: 2)) { _ in
                AxisValueLabel(format: .dateTime.weekday(.narrow))
            }
        }
        .frame(height: 140)
    }
}

extension Engine {
    func series(_ end: String, _ f: (String) -> Double?) -> [Pt] {
        (0..<14).reversed().compactMap { (i: Int) -> Pt? in
            let k = Day.add(end, -i)
            guard let v = f(k) else { return nil }
            return Pt(date: Day.date(k), value: v)
        }
    }
}

struct Chip: View {
    let title: String
    var on = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(.bold))
                .padding(.horizontal, 13).padding(.vertical, 9)
                .background(Capsule().fill(on ? Color.white : Color.card2))
                .foregroundStyle(on ? Color.black : Color.primary)
        }
        .buttonStyle(.plain)
    }
}

struct PrimaryButton: View {
    let title: String
    var busy = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack {
                if busy { ProgressView().tint(.black) }
                Text(title).font(.headline.weight(.heavy))
            }
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.white))
            .foregroundStyle(Color.black)
        }
        .buttonStyle(.plain)
        .disabled(busy)
    }
}

/// Shared top bar: day back/forward and settings. Pull down on any tab to re-sync Apple Health.
struct Chrome: ViewModifier {
    @Environment(AppStore.self) private var store
    @State private var showSettings = false

    func body(content: Content) -> some View {
        content
            .background(Color.black.ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { store.cur = Day.add(store.cur, -1) } label: { Image(systemName: "chevron.left") }
                }
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text(store.dayTitle).font(.headline.weight(.heavy))
                        Text(store.syncing ? "Syncing Apple Health…" : store.daySub).font(.caption2).foregroundStyle(.secondary)
                    }
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button { store.cur = Day.add(store.cur, 1) } label: { Image(systemName: "chevron.right") }
                    Button { showSettings = true } label: { Image(systemName: "gearshape") }
                }
            }
            .refreshable { await store.syncHealth() }
            .sheet(isPresented: $showSettings) { SettingsView() }
    }
}

extension View {
    func chrome() -> some View { modifier(Chrome()) }
}

struct Page<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        ScrollView {
            VStack(spacing: 14) { content }
                .padding(.horizontal, 16)
                .padding(.bottom, 28)
        }
        .scrollDismissesKeyboard(.interactively)
    }
}
