'use client';
import { useRouter } from 'next/navigation';
import { can, ideaMargin, npdIdeaSchema } from '@lp/core';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { EntityForm } from '@/components/form';
import { IDEA_FIELDS } from '@/components/npd/overview';
import { Card, Empty, PageHeader } from '@/components/ui';
import { toast } from '@/lib/toast';

export default function IdeaPage() {
  const { create } = useMutate();
  const router = useRouter();
  const me = useMe();
  if (!me.org) return <Empty title="Join an organization to submit product ideas" />;
  if (!can(me.role, 'npd.submit_idea')) return <Empty title="Your role cannot submit ideas" hint="Viewers can follow projects they are assigned to." />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Submit a product idea" subtitle="Every idea starts at Stage 1 — Idea Generation. Management reviews it in Stage 2." />
      <Card>
        <EntityForm fields={IDEA_FIELDS} schema={npdIdeaSchema} submitLabel="Submit idea"
          initial={{ org_id: me.org.id, currency: me.settings?.base_currency ?? 'EGP', strategic_importance: 'medium' }}
          onSubmit={async (v) => {
            const row = await create('npd_projects', { ...v, org_id: me.org!.id, stage: 1, status: 'active', cc_user_ids: [], submitted_at: new Date().toISOString(), direct_manager_id: me.membership?.direct_manager_id ?? null });
            toast.success('Idea submitted');
            router.push(`/npd/project?id=${row.id}`);
          }}>
          {(v) => { const m = ideaMargin((v.expected_price_minor as number) ?? null, (v.est_cost_minor as number) ?? null); return m === null ? null :
            <p className="rounded-xl bg-surface-2 p-2 text-sm">Estimated gross margin: <b className={m < 20 ? 'text-coral' : 'text-green'}>{m}%</b></p>; }}
        </EntityForm>
      </Card>
    </div>
  );
}
