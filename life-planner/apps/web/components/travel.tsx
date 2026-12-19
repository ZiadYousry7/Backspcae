'use client';
import { CURRENCIES, type Row } from '@lp/core';
import { opts, type FieldSpec } from './form';

export type Trip = Row<'trips'>;
export const tripFields: FieldSpec[] = [
  { name: 'title', label: 'Trip name', type: 'text', required: true, span: 2 }, { name: 'destination', label: 'Destination', type: 'text', required: true }, { name: 'country', label: 'Country', type: 'text' },
  { name: 'start_date', label: 'Start', type: 'date', required: true }, { name: 'end_date', label: 'End', type: 'date', required: true },
  { name: 'currency', label: 'Currency', type: 'select', required: true, options: opts(CURRENCIES) }, { name: 'budget_minor', label: 'Budget', type: 'money', currencyField: 'currency' },
  { name: 'transportation', label: 'Transportation', type: 'text' }, { name: 'accommodation', label: 'Accommodation', type: 'text' },
  { name: 'companions', label: 'Companions', type: 'tags', span: 2 }, { name: 'description', label: 'Description', type: 'textarea', span: 2 }, { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
];
