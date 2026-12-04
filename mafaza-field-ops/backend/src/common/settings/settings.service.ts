import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SystemSetting } from '../../database/entities';
import { DEFAULT_SETTINGS } from './default-settings';

@Injectable()
export class SettingsService {
  private cache: { at: number; map: Map<string, unknown> } | null = null;
  constructor(private ds: DataSource) {}

  async all(): Promise<Map<string, unknown>> {
    if (this.cache && Date.now() - this.cache.at < 15_000) return this.cache.map;
    const rows = await this.ds.getRepository(SystemSetting).find();
    const map = new Map<string, unknown>(Object.entries(DEFAULT_SETTINGS).map(([k, v]) => [k, v.value]));
    for (const r of rows) map.set(r.key, r.value);
    this.cache = { at: Date.now(), map };
    return map;
  }

  async get<T = number>(key: string): Promise<T> {
    return (await this.all()).get(key) as T;
  }

  invalidate() { this.cache = null; }
}
