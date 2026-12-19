'use client';
import type { ZodType } from 'zod';
import { useMutate } from '@/lib/app-context';
import { EntityForm, type FieldSpec, type Values } from './form';
import { Confirm, Modal } from './ui';

/** Create/edit modal for one entity. `value`: null = closed, 'new' = create, row = edit. */
export function CrudModal<T extends { id: string }>({ entity, title, fields, schema, value, defaults, onClose, transform, wide, deletable = true, extraValidate }: {
  entity: string; title: string; fields: FieldSpec[]; schema?: ZodType; value: T | 'new' | null; defaults?: Values; onClose: () => void;
  transform?: (v: Values, isNew: boolean) => Values | Promise<Values>; wide?: boolean; deletable?: boolean; extraValidate?: (v: Values) => Record<string, string>;
}) {
  const { create, update, remove } = useMutate();
  if (!value) return null;
  const isNew = value === 'new';
  return (
    <Modal open onClose={onClose} title={`${isNew ? 'New' : 'Edit'} ${title}`} wide={wide}>
      <EntityForm fields={fields} schema={schema} initial={isNew ? defaults ?? {} : (value as unknown as Values)} onCancel={onClose} extraValidate={extraValidate}
        onSubmit={async (v) => {
          const vals = transform ? await transform(v, isNew) : v;
          if (isNew) await create(entity, vals); else await update(entity, (value as T).id, vals);
          onClose();
        }}>
        {() => !isNew && deletable ? <div className="text-right"><Confirm message={`Delete this ${title}?`} onConfirm={async () => { await remove(entity, (value as T).id); onClose(); }} /></div> : null}
      </EntityForm>
    </Modal>
  );
}
