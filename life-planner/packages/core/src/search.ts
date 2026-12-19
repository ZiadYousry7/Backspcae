// Global search runs on the LOCAL database so it works offline.
export interface SearchSource { entity: string; label: string; fields: string[]; title: (r: Record<string, unknown>) => string; href: (r: Record<string, unknown>) => string }

export const SEARCH_SOURCES: SearchSource[] = [
  { entity: 'tasks', label: 'Task', fields: ['title', 'description', 'notes'], title: (r) => String(r.title), href: (r) => `/tasks?ws=${r.workspace ?? 'combined'}&open=${r.id}` },
  { entity: 'projects', label: 'Project', fields: ['name', 'description', 'objective'], title: (r) => String(r.name), href: (r) => `/projects/view?id=${r.id}` },
  { entity: 'goals', label: 'Goal', fields: ['title', 'description', 'notes'], title: (r) => String(r.title), href: (r) => `/goals?open=${r.id}` },
  { entity: 'habits', label: 'Habit', fields: ['name', 'description'], title: (r) => String(r.name), href: () => `/habits` },
  { entity: 'events', label: 'Event', fields: ['title', 'description', 'location'], title: (r) => String(r.title), href: () => `/calendar` },
  { entity: 'important_dates', label: 'Date', fields: ['name', 'relationship', 'notes'], title: (r) => String(r.name), href: () => `/occasions` },
  { entity: 'books', label: 'Book', fields: ['title', 'author', 'category', 'review'], title: (r) => String(r.title), href: () => `/reading` },
  { entity: 'trips', label: 'Trip', fields: ['title', 'destination', 'country', 'notes'], title: (r) => String(r.title), href: (r) => `/travel/view?id=${r.id}` },
  { entity: 'journal_entries', label: 'Journal', fields: ['title', 'body', 'highlights', 'reflections'], title: (r) => String(r.title || r.entry_date), href: () => `/journal` },
  { entity: 'npd_projects', label: 'NPD', fields: ['name', 'project_code', 'product_code', 'description', 'final_product_name'], title: (r) => String(r.final_product_name || r.name), href: (r) => `/npd/project?id=${r.id}` },
  { entity: 'meetings', label: 'Meeting', fields: ['title', 'agenda', 'notes', 'decisions'], title: (r) => String(r.title), href: (r) => `/meetings?open=${r.id}` },
];

const norm = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface SearchHit { entity: string; label: string; id: string; title: string; snippet: string; href: string; score: number }

export function searchRows(source: SearchSource, rows: Record<string, unknown>[], query: string): SearchHit[] {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const out: SearchHit[] = [];
  for (const r of rows) {
    if (r.deleted_at) continue;
    let score = 0; let snippet = '';
    for (const [i, f] of source.fields.entries()) {
      const v = r[f]; if (typeof v !== 'string' || !v) continue;
      const nv = norm(v);
      const hits = terms.filter((t) => nv.includes(t)).length;
      if (hits) { score += hits * (i === 0 ? 3 : 1); if (!snippet) snippet = v.slice(Math.max(0, nv.indexOf(terms[0]!) - 30), 120); }
    }
    const allTerms = terms.every((t) => source.fields.some((f) => typeof r[f] === 'string' && norm(r[f] as string).includes(t)));
    if (score && allTerms) out.push({ entity: source.entity, label: source.label, id: String(r.id), title: source.title(r), snippet, href: source.href(r), score });
  }
  return out.sort((a, b) => b.score - a.score);
}
