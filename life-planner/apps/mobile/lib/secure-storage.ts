import * as SecureStore from 'expo-secure-store';

// Auth tokens live in the iOS Keychain / Android Keystore (never AsyncStorage).
// SecureStore values are limited to ~2 KB, so the session JSON is split into chunks.
const CHUNK = 1800;
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = Number(await SecureStore.getItemAsync(`${safe(key)}.n`));
    if (!n) return SecureStore.getItemAsync(safe(key));
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${safe(key)}.${i}`)));
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    await this.removeItem(key);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? [''];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${safe(key)}.${i}`, p, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK })));
    await SecureStore.setItemAsync(`${safe(key)}.n`, String(parts.length));
  },
  async removeItem(key: string): Promise<void> {
    const n = Number(await SecureStore.getItemAsync(`${safe(key)}.n`));
    await Promise.all([SecureStore.deleteItemAsync(safe(key)), SecureStore.deleteItemAsync(`${safe(key)}.n`),
      ...Array.from({ length: n || 0 }, (_, i) => SecureStore.deleteItemAsync(`${safe(key)}.${i}`))]);
  },
};
