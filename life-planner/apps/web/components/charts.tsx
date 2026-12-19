'use client';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartColors } from '@lp/core';

const axis = { stroke: 'var(--muted)', fontSize: 11 };
const tip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12, color: 'var(--text)' } };

export function BarsChart({ data, x, bars, height = 240, format }: { data: object[]; x: string; bars: { key: string; label: string; color?: string }[]; height?: number; format?: (v: number) => string }) {
  return (
    <div style={{ height }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={false} /><YAxis tick={axis} tickLine={false} axisLine={false} width={56} tickFormatter={format} />
        <Tooltip {...tip} formatter={(v) => (format ? format(Number(v)) : String(v))} />{bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {bars.map((b, i) => <Bar key={b.key} dataKey={b.key} name={b.label} fill={b.color ?? chartColors[i % chartColors.length]} radius={[6, 6, 0, 0]} maxBarSize={36} />)}
      </BarChart>
    </ResponsiveContainer></div>
  );
}

export function LinesChart({ data, x, lines, height = 220, domain }: { data: object[]; x: string; lines: { key: string; label: string; color?: string }[]; height?: number; domain?: [number, number] }) {
  return (
    <div style={{ height }}><ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={false} /><YAxis tick={axis} tickLine={false} axisLine={false} width={40} domain={domain} />
        <Tooltip {...tip} />{lines.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {lines.map((l, i) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.color ?? chartColors[i % chartColors.length]} strokeWidth={2} dot={false} connectNulls />)}
      </LineChart>
    </ResponsiveContainer></div>
  );
}

export function DonutChart({ data, height = 220, format }: { data: { name: string; value: number; color?: string }[]; height?: number; format?: (v: number) => string }) {
  return (
    <div style={{ height }}><ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none">
          {data.map((d, i) => <Cell key={d.name} fill={d.color ?? chartColors[i % chartColors.length]} />)}
        </Pie>
        <Tooltip {...tip} formatter={(v) => (format ? format(Number(v)) : String(v))} /><Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer></div>
  );
}
