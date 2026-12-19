import { COSTING_CATEGORIES, type CostingCategory } from './constants';

// ------------------------------- Units --------------------------------
export interface ConversionRule { item_name: string | null; from_unit: string; to_unit: string; factor: number; deleted_at?: string | null }

export class UnitConversionError extends Error {
  constructor(from: string, to: string, item?: string | null) {
    super(`No conversion rule from "${from}" to "${to}"${item ? ` for ${item}` : ''}`);
    this.name = 'UnitConversionError';
  }
}

const BUILT_IN: ConversionRule[] = [
  { item_name: null, from_unit: 'kg', to_unit: 'g', factor: 1000 },
  { item_name: null, from_unit: 'ton', to_unit: 'kg', factor: 1000 },
  { item_name: null, from_unit: 'liter', to_unit: 'ml', factor: 1000 },
];

/**
 * Converts a quantity. Item-specific rules win over generic ones. Only exact
 * mass/volume rules are built in; packaging units (plates, cartons) ALWAYS need
 * an explicit rule — the system never guesses.
 */
export function convertQty(qty: number, from: string, to: string, rules: ConversionRule[] = [], item?: string | null): number {
  if (from === to) return qty;
  const all = [...rules.filter((r) => !r.deleted_at), ...BUILT_IN];
  const find = (a: string, b: string) =>
    all.find((r) => r.from_unit === a && r.to_unit === b && item && r.item_name === item) ??
    all.find((r) => r.from_unit === a && r.to_unit === b && r.item_name === null);
  const direct = find(from, to);
  if (direct) return qty * Number(direct.factor);
  const inverse = find(to, from);
  if (inverse) return qty / Number(inverse.factor);
  // one-hop path (e.g. carton → unit → kg)
  for (const r of all.filter((x) => x.from_unit === from && (x.item_name === null || x.item_name === item))) {
    try { return convertQty(qty * Number(r.factor), r.to_unit, to, rules.filter((x) => x !== r), item); } catch { /* next */ }
  }
  throw new UnitConversionError(from, to, item);
}

// ------------------------------ Costing -------------------------------
export interface CostLine { category: CostingCategory | string; label: string; quantity: number; unit_cost_minor: number; is_variable?: boolean; deleted_at?: string | null }
export interface CostingInput { currency: string; output_qty: number; selling_price_minor: number | null; lines: CostLine[] }

export interface CostingResult {
  currency: string;
  totalCostMinor: number;
  unitCostMinor: number;
  variableUnitCostMinor: number;
  byCategory: Record<string, number>;
  sellingPriceMinor: number | null;
  grossProfitPerUnitMinor: number | null;
  grossMarginPct: number | null;
  contributionMarginPerUnitMinor: number | null;
  contributionMarginPct: number | null;
  markupPct: number | null;
}

export const lineTotal = (l: CostLine) => Math.round(Number(l.quantity) * Number(l.unit_cost_minor));

export function computeCosting(c: CostingInput): CostingResult {
  if (!(c.output_qty > 0)) throw new Error('Output quantity must be greater than zero');
  const lines = c.lines.filter((l) => !l.deleted_at);
  const byCategory: Record<string, number> = Object.fromEntries(COSTING_CATEGORIES.map((k) => [k, 0]));
  let total = 0, variable = 0;
  for (const l of lines) {
    const t = lineTotal(l);
    total += t;
    if (l.is_variable !== false) variable += t;
    byCategory[l.category] = (byCategory[l.category] ?? 0) + t;
  }
  const unit = total / c.output_qty;
  const varUnit = variable / c.output_qty;
  const price = c.selling_price_minor;
  const gp = price != null ? price - unit : null;
  const cm = price != null && lines.some((l) => l.is_variable === false) ? price - varUnit : null;
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    currency: c.currency,
    totalCostMinor: total,
    unitCostMinor: Math.round(unit),
    variableUnitCostMinor: Math.round(varUnit),
    byCategory,
    sellingPriceMinor: price,
    grossProfitPerUnitMinor: gp != null ? Math.round(gp) : null,
    grossMarginPct: price ? r1((gp! / price) * 100) : null,
    contributionMarginPerUnitMinor: cm != null ? Math.round(cm) : null,
    contributionMarginPct: cm != null && price ? r1((cm / price) * 100) : null,
    markupPct: unit > 0 && price != null ? r1(((price - unit) / unit) * 100) : null,
  };
}

/** Estimated vs actual comparison (same currency required). */
export function compareCostings(estimated: CostingInput, actual: CostingInput) {
  if (estimated.currency !== actual.currency) throw new Error('Costing versions use different currencies; add an exchange rate first');
  const e = computeCosting(estimated), a = computeCosting(actual);
  const variance = (x: number, y: number) => ({ estimated: x, actual: y, diff: y - x, pct: x ? Math.round(((y - x) / x) * 1000) / 10 : null });
  return {
    unitCost: variance(e.unitCostMinor, a.unitCostMinor),
    margin: { estimated: e.grossMarginPct, actual: a.grossMarginPct },
    byCategory: Object.fromEntries(COSTING_CATEGORIES.map((k) => [k, variance(e.byCategory[k] ?? 0, a.byCategory[k] ?? 0)])),
  };
}

/** Margin from the idea form (quick business case). */
export function ideaMargin(priceMinor: number | null, costMinor: number | null): number | null {
  if (!priceMinor || costMinor == null) return null;
  return Math.round(((priceMinor - costMinor) / priceMinor) * 1000) / 10;
}

// -------------------- Forecast → production → procurement --------------------
export interface ForecastLike { quantity: number; unit: string; status: string; period_start: string; period_end: string; actual_quantity?: number | null; deleted_at?: string | null }
export interface FormulaLike { batch_size: number; batch_unit: string; status: string; items: { ingredient: string; quantity: number; unit: string }[] }
export interface StockLike { item_name: string; item_kind: string; unit: string; qty_available: number; deleted_at?: string | null }

export interface MaterialNeed { ingredient: string; unit: string; required: number; available: number; shortage: number; recommendedPurchase: number }
export interface PlanResult {
  productName: string; unit: string;
  forecastQty: number; finishedStock: number; requiredProduction: number; batches: number;
  materials: MaterialNeed[];
  warnings: string[];
  /** Recommendations only — the system never issues purchase orders. */
  purchaseOrdersIssued: false;
}

/**
 * Warehouse & procurement planning. Only APPROVED forecasts are used (business rule).
 * All quantities are converted with explicit rules; a missing rule is reported, never guessed.
 */
export function planProcurement(input: {
  productName: string; forecasts: ForecastLike[]; formula: FormulaLike | null; stock: StockLike[]; conversions: ConversionRule[];
}): PlanResult {
  const warnings: string[] = [];
  const f = input.formula;
  const unit = f?.batch_unit ?? input.forecasts[0]?.unit ?? 'unit';
  const approved = input.forecasts.filter((x) => !x.deleted_at && x.status === 'approved');
  const ignored = input.forecasts.filter((x) => !x.deleted_at && x.status !== 'approved').length;
  if (ignored) warnings.push(`${ignored} forecast(s) not approved — excluded from planning`);
  if (!f || f.status !== 'approved') warnings.push('No approved formulation — raw material requirements cannot be calculated');

  let forecastQty = 0;
  for (const fc of approved) {
    try { forecastQty += convertQty(Number(fc.quantity), fc.unit, unit, input.conversions, input.productName); }
    catch (e) { warnings.push((e as Error).message); }
  }
  let finishedStock = 0;
  for (const s of input.stock.filter((x) => !x.deleted_at && x.item_kind === 'finished_good' && x.item_name === input.productName)) {
    try { finishedStock += convertQty(Number(s.qty_available), s.unit, unit, input.conversions, s.item_name); }
    catch (e) { warnings.push((e as Error).message); }
  }
  const requiredProduction = Math.max(0, forecastQty - finishedStock);
  const batches = f && f.status === 'approved' ? requiredProduction / Number(f.batch_size) : 0;

  const materials: MaterialNeed[] = [];
  if (f && f.status === 'approved') {
    for (const it of f.items) {
      const required = batches * Number(it.quantity);
      let available = 0;
      for (const s of input.stock.filter((x) => !x.deleted_at && x.item_kind !== 'finished_good' && x.item_name === it.ingredient)) {
        try { available += convertQty(Number(s.qty_available), s.unit, it.unit, input.conversions, it.ingredient); }
        catch (e) { warnings.push((e as Error).message); }
      }
      const shortage = Math.max(0, required - available);
      const r3 = (x: number) => Math.round(x * 1000) / 1000;
      materials.push({ ingredient: it.ingredient, unit: it.unit, required: r3(required), available: r3(available), shortage: r3(shortage), recommendedPurchase: r3(shortage) });
    }
  }
  return { productName: input.productName, unit, forecastQty, finishedStock, requiredProduction, batches: Math.round(batches * 100) / 100,
           materials, warnings, purchaseOrdersIssued: false };
}

export function forecastVariance(f: ForecastLike) {
  if (f.actual_quantity == null) return null;
  const diff = Number(f.actual_quantity) - Number(f.quantity);
  return { diff, pct: Number(f.quantity) ? Math.round((diff / Number(f.quantity)) * 1000) / 10 : null };
}

// ------------------------- Stage gate preview -------------------------
// Mirrors public.npd_gate_blockers for instant offline feedback. The server re-checks.
export interface GateInput {
  stage: number;
  project: { description?: string | null; category?: string | null; project_code?: string | null; project_owner_id?: string | null;
             official_start_date?: string | null; first_presentation_date?: string | null; final_product_name?: string | null;
             product_code?: string | null; barcode?: string | null; launch_date?: string | null };
  departments: number; approvedSamples: number; approvedFormulation: boolean; approvedCosting: boolean; approvedForecast: boolean;
  requirements: { kind: string; label: string; is_mandatory: boolean; satisfied: boolean }[];
  today: string;
}
export function gateBlockers(g: GateInput): string[] {
  const b: string[] = []; const p = g.project;
  if (g.stage === 1) { if (!p.description) b.push('Product description is required'); if (!p.category) b.push('Product category is required'); }
  if (g.stage === 3) {
    if (!p.project_code) b.push('Official project code is required');
    if (!p.project_owner_id) b.push('Project owner must be assigned');
    if (!p.official_start_date && !p.first_presentation_date) b.push('Official start date or first formal presentation date is required');
    if (g.departments < 1) b.push('At least one participating department is required');
  }
  if (g.stage === 5 && g.approvedSamples < 1) b.push('At least one approved sample is required');
  if (g.stage === 7) { if (!g.approvedFormulation) b.push('An approved final formulation is required'); if (!g.approvedCosting) b.push('An approved final costing is required'); }
  if (g.stage === 8) {
    if (!p.final_product_name) b.push('Final product name is required');
    if (!p.product_code) b.push('Product code is required');
    if (!p.barcode) b.push('Barcode is required');
    if (!p.launch_date) b.push('Official launch date is required');
    if (!g.approvedForecast) b.push('An approved sales forecast is required');
  }
  if (g.stage === 9 && (!p.launch_date || p.launch_date > g.today)) b.push('Product must be launched (launch date reached)');
  if (g.stage === 10) b.push('Post-Launch Evaluation is the final stage');
  for (const r of g.requirements) {
    if (r.is_mandatory && !r.satisfied) b.push(`${r.kind === 'approval' ? 'Approval pending' : r.kind === 'document' ? 'Document missing' : 'Checklist incomplete'}: ${r.label}`);
  }
  return b;
}

/** Stage duration analytics from npd_stage_plan rows. */
export function stageDurations(plan: { stage: number; actual_start: string | null; actual_end: string | null }[], now = new Date()) {
  return plan.filter((p) => p.actual_start).map((p) => ({
    stage: p.stage,
    days: Math.max(0, Math.round(((p.actual_end ? new Date(p.actual_end) : now).getTime() - new Date(p.actual_start!).getTime()) / 86_400_000)),
    open: !p.actual_end,
  }));
}
