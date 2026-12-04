import SwiftUI
import PhotosUI
import UIKit

struct FoodView: View {
    @Environment(AppStore.self) private var store
    @State private var desc = ""
    @State private var photo: PhotosPickerItem?
    @State private var jpeg: Data?
    @State private var name = ""
    @State private var kcal = ""
    @State private var protein = ""
    @State private var carbs = ""
    @State private var fat = ""
    @State private var note = ""
    @State private var estimating = false

    var body: some View {
        let e = store.engine
        let k = store.cur
        let f = e.eaten(k)
        let p = store.data.profile
        let d = store.data.days[k] ?? DayLog()
        Page {
            Card {
                Text("\(Int(max(0, p.kcal - f.kcal)))").font(.system(size: 44, weight: .heavy, design: .rounded))
                    + Text("  kcal left").font(.title3.weight(.semibold)).foregroundColor(.secondary)
                macro("Calories", f.kcal, p.kcal, "kcal", .str)
                macro("Protein", f.p, p.protein, "g", .rec)
                macro("Carbs", f.c, p.carbs, "g", .warn)
                macro("Fat", f.f, p.fat, "g", .slp)
            }
            addMeal()
            Card(title: "Meals", trailing: "\(d.meals.count)") {
                if d.meals.isEmpty { Text("No meals logged.").font(.footnote).foregroundStyle(.secondary) }
                ForEach(d.meals) { m in
                    HStack {
                        VStack(alignment: .leading) {
                            Text(m.name).font(.subheadline.weight(.bold))
                            Text("\(fmtTime(m.time)) · \(Int(m.kcal)) kcal · P\(Int(m.protein)) C\(Int(m.carbs)) F\(Int(m.fat))")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Button { store.addMeal(Meal(name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, time: Date())) } label: { Image(systemName: "arrow.clockwise") }.buttonStyle(.borderless)
                        Button { store.edit(k) { day in day.meals.removeAll { $0.id == m.id } } } label: { Image(systemName: "xmark") }.buttonStyle(.borderless).foregroundStyle(.secondary)
                    }
                }
            }
            Card(title: "Water", trailing: "\(fmtNum(d.water)) / \(fmtNum(p.waterL)) L") {
                Meter(value: d.water, goal: p.waterL, color: .slp)
                HStack {
                    Button("−250") { store.addWater(-0.25) }.buttonStyle(.bordered)
                    Button("+250 ml") { store.addWater(0.25) }.buttonStyle(.borderedProminent).foregroundStyle(.black)
                    Button("+500 ml") { store.addWater(0.5) }.buttonStyle(.borderedProminent).foregroundStyle(.black)
                }
            }
        }
        .onChange(of: photo) { _, item in
            Task {
                guard let item, let raw = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: raw) else { return }
                jpeg = Self.shrink(img)
            }
        }
    }

    private func macro(_ n: String, _ v: Double, _ g: Double, _ u: String, _ c: Color) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text(n).font(.subheadline.weight(.bold))
                Spacer()
                Text("\(Int(v)) / \(Int(g)) \(u)").font(.subheadline).foregroundStyle(.secondary)
            }
            Meter(value: v, goal: g, color: c)
        }
    }

    private func addMeal() -> some View {
        Card(title: "Add meal") {
            TextField("e.g. 2 ta'meya sandwiches + tea with sugar", text: $desc, axis: .vertical)
                .padding(10).background(RoundedRectangle(cornerRadius: 12).fill(Color.card2))
            HStack {
                PhotosPicker(selection: $photo, matching: .images) {
                    Label(jpeg == nil ? "Photo" : "Photo added", systemImage: jpeg == nil ? "camera" : "checkmark.circle.fill")
                }
                .buttonStyle(.bordered)
                Button {
                    Task { await estimate() }
                } label: {
                    HStack { if estimating { ProgressView() }; Text("Estimate with AI") }
                }
                .buttonStyle(.borderedProminent).foregroundStyle(.black)
                .disabled(estimating || (desc.isEmpty && jpeg == nil))
            }
            if !note.isEmpty { Text(note).font(.caption).foregroundStyle(.secondary) }
            TextField("Name", text: $name).textFieldStyle(.roundedBorder)
            HStack {
                num("kcal", $kcal); num("Protein g", $protein); num("Carbs g", $carbs); num("Fat g", $fat)
            }
            PrimaryButton(title: "Save meal") {
                let n = name.isEmpty ? desc : name
                guard !n.isEmpty else { return }
                store.addMeal(Meal(name: n, kcal: Double(kcal) ?? 0, protein: Double(protein) ?? 0,
                                   carbs: Double(carbs) ?? 0, fat: Double(fat) ?? 0, time: Date()))
                desc = ""; name = ""; kcal = ""; protein = ""; carbs = ""; fat = ""; note = ""; jpeg = nil; photo = nil
            }
        }
    }

    private func num(_ label: String, _ v: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.caption2).foregroundStyle(.secondary)
            TextField("0", text: v).keyboardType(.decimalPad).textFieldStyle(.roundedBorder)
        }
    }

    private func estimate() async {
        estimating = true
        defer { estimating = false }
        do {
            let r = try await Coach.estimateMeal(desc, jpeg: jpeg)
            name = r.name
            kcal = fmtNum(r.kcal); protein = fmtNum(r.protein); carbs = fmtNum(r.carbs); fat = fmtNum(r.fat)
            note = r.note.isEmpty ? "" : "Assumed: " + r.note
        } catch {
            note = error.localizedDescription
        }
    }

    static func shrink(_ img: UIImage) -> Data? {
        let maxSide: CGFloat = 1024
        let s = min(1, maxSide / max(img.size.width, img.size.height))
        let size = CGSize(width: img.size.width * s, height: img.size.height * s)
        let out = UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        return out.jpegData(compressionQuality: 0.7)
    }
}
