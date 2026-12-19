'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { NPD_TABS, npdStageName, type NpdProject } from '@lp/core';
import { useRow } from '@/lib/app-context';
import { label } from '@/lib/format';
import { useNpd, IMPORTANCE_COLOR, type NpdData } from '@/components/npd/data';
import { BriefTab, OverviewTab, TimelineTab } from '@/components/npd/overview';
import { CostingTab, SamplesTab, SpecsTab } from '@/components/npd/development';
import { ApprovalsTab, DepartmentsTab, LaunchTab, NpdMeetingsTab, NpdTasksTab, PerformanceTab, RisksTab } from '@/components/npd/governance';
import { Attachments, Comments } from '@/components/collab';
import { Badge, Card, Empty, PageHeader, Spinner, Tabs } from '@/components/ui';

type Tab = (typeof NPD_TABS)[number];
const TAB_LABEL: Record<Tab, string> = { overview: 'Overview', brief: 'Brief', timeline: 'Timeline', tasks: 'Tasks', departments: 'Departments', samples: 'Samples',
  specifications: 'Specifications', costing: 'Costing', approvals: 'Approvals', documents: 'Documents', meetings: 'Meetings', comments: 'Comments', risks: 'Risks', launch: 'Launch', performance: 'Performance' };

function Documents({ d }: { d: NpdData }) {
  const codes = [...new Set(d.requirements.filter((r) => r.kind === 'document').map((r) => r.code))];
  const [cat, setCat] = useState('general');
  return (
    <Card title="Documents">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">Upload as:</span>
        <select className="input w-64" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Document category">
          {['general', 'specification', 'test_report', 'artwork', 'regulatory', 'presentation', ...codes].map((c) => <option key={c} value={c}>{label(c)}{codes.includes(c) ? ' (gate document)' : ''}</option>)}</select></div>
      <Attachments entityType="npd_project" entityId={d.project.id} orgId={d.project.org_id} category={cat} />
    </Card>
  );
}

function Workspace() {
  const id = useSearchParams().get('id');
  const project = useRow<NpdProject>('npd_projects', id);
  const d = useNpd(project);
  const [tab, setTab] = useState<Tab>('overview');
  if (project === undefined) return <Spinner />;
  if (!project || !d) return <Empty title="NPD project not found" hint="It may not have synced yet, or you are not assigned to it." action={<Link className="btn-outline" href="/npd">Back to pipeline</Link>} />;
  const p = project;
  return (
    <div>
      <Link href="/npd" className="mb-2 inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={14} /> NPD pipeline</Link>
      <PageHeader title={p.final_product_name || p.name}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2">{p.project_code && <b>{p.project_code}</b>} Stage {p.stage}: {npdStageName(p.stage)} · {label(p.status)}
          <Badge color={IMPORTANCE_COLOR[p.strategic_importance]}>{label(p.strategic_importance)}</Badge>{p.version === 0 && <span className="chip bg-yellow-soft">Pending synchronization</span>}
          {!d.access.write && <span className="chip bg-surface-2">Read only</span>}</span>} />
      <Tabs tabs={NPD_TABS.map((t) => ({ id: t, label: TAB_LABEL[t] }))} value={tab} onChange={setTab} className="mb-4" />
      {tab === 'overview' && <OverviewTab d={d} />}
      {tab === 'brief' && <BriefTab d={d} />}
      {tab === 'timeline' && <TimelineTab d={d} />}
      {tab === 'tasks' && <NpdTasksTab d={d} />}
      {tab === 'departments' && <DepartmentsTab d={d} />}
      {tab === 'samples' && <SamplesTab d={d} />}
      {tab === 'specifications' && <SpecsTab d={d} />}
      {tab === 'costing' && <CostingTab d={d} />}
      {tab === 'approvals' && <ApprovalsTab d={d} />}
      {tab === 'documents' && <Documents d={d} />}
      {tab === 'meetings' && <NpdMeetingsTab d={d} />}
      {tab === 'comments' && <Card><Comments entityType="npd_project" entityId={p.id} orgId={p.org_id} /></Card>}
      {tab === 'risks' && <RisksTab d={d} />}
      {tab === 'launch' && <LaunchTab d={d} />}
      {tab === 'performance' && <PerformanceTab d={d} />}
    </div>
  );
}
export default function Page() { return <Suspense fallback={<Spinner />}><Workspace /></Suspense>; }
