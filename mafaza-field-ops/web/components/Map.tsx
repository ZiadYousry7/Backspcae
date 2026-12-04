'use client';
import dynamic from 'next/dynamic';
export type { MapMarker, MapShape, MapLine } from './MapView';
/** Leaflet needs the browser: load it client-side only. */
export const Map = dynamic(() => import('./MapView'), { ssr: false, loading: () => <div className="h-[520px] animate-pulse rounded-xl bg-slate-100" /> });
