import { useEffect, useState, useCallback } from 'react';

export type AIProvider = 'lovable' | 'gemini' | 'openai' | 'openrouter' | 'replicate';

export interface AIProfile {
  id: string;
  name: string;
  provider: AIProvider;
  apiKey: string;
  model?: string;
  enabled: boolean;
}

export interface AISettingsV2 {
  profiles: AIProfile[];
  activeId: string | null;
  rotate: boolean;
  rotateIndex: number;
}

const STORAGE_KEY = 'ai_settings_v2';
const LEGACY_KEY = 'ai_settings_v1';

const VALID: AIProvider[] = ['lovable', 'gemini', 'openai', 'openrouter'];

const defaultLovable = (): AIProfile => ({
  id: 'lovable-default',
  name: 'Mặc định (Lovable AI)',
  provider: 'lovable',
  apiKey: '',
  model: '',
  enabled: true,
});

const defaults = (): AISettingsV2 => ({
  profiles: [defaultLovable()],
  activeId: 'lovable-default',
  rotate: false,
  rotateIndex: 0,
});

function migrateLegacy(): AISettingsV2 | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const provider = (VALID.includes(parsed.provider) ? parsed.provider : 'lovable') as AIProvider;
    const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
    const model = typeof parsed.model === 'string' ? parsed.model : '';
    const profiles: AIProfile[] = [defaultLovable()];
    let activeId = 'lovable-default';
    if (provider !== 'lovable' && apiKey.trim()) {
      const id = `${provider}-${Date.now()}`;
      profiles.push({ id, name: `${provider} #1`, provider, apiKey, model, enabled: true });
      activeId = id;
    }
    return { profiles, activeId, rotate: false, rotateIndex: 0 };
  } catch {
    return null;
  }
}

function read(): AISettingsV2 {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const migrated = migrateLegacy();
      if (migrated) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
      return defaults();
    }
    const parsed = JSON.parse(raw);
    const profiles: AIProfile[] = Array.isArray(parsed.profiles)
      ? parsed.profiles
          .filter((p: any) => p && typeof p.id === 'string')
          .map((p: any) => ({
            id: String(p.id),
            name: typeof p.name === 'string' && p.name ? p.name : 'Profile',
            provider: (VALID.includes(p.provider) ? p.provider : 'lovable') as AIProvider,
            apiKey: typeof p.apiKey === 'string' ? p.apiKey : '',
            model: typeof p.model === 'string' ? p.model : '',
            enabled: p.enabled !== false,
          }))
      : [defaultLovable()];
    if (!profiles.some((p) => p.id === 'lovable-default')) profiles.unshift(defaultLovable());
    const activeId =
      typeof parsed.activeId === 'string' && profiles.some((p) => p.id === parsed.activeId)
        ? parsed.activeId
        : profiles[0].id;
    return {
      profiles,
      activeId,
      rotate: !!parsed.rotate,
      rotateIndex: Number.isFinite(parsed.rotateIndex) ? Number(parsed.rotateIndex) : 0,
    };
  } catch {
    return defaults();
  }
}

function write(s: AISettingsV2) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

function profileToHeaders(p: AIProfile | undefined): Record<string, string> {
  if (!p || p.provider === 'lovable' || !p.apiKey.trim()) return {};
  // Model is intentionally omitted: backend auto-selects the cheapest suitable
  // model per task kind (text analysis vs image generation).
  return {
    'x-user-ai-provider': p.provider,
    'x-user-ai-key': p.apiKey.trim(),
  };
}


/**
 * Returns headers for the next AI call. If rotation is enabled and there are
 * multiple enabled non-lovable profiles, cycles through them round-robin.
 * Otherwise uses the active profile.
 */
export function getAIHeaders(): Record<string, string> {
  const s = read();
  if (s.rotate) {
    const pool = s.profiles.filter((p) => p.enabled && p.provider !== 'lovable' && p.apiKey.trim());
    if (pool.length > 0) {
      const idx = ((s.rotateIndex % pool.length) + pool.length) % pool.length;
      const picked = pool[idx];
      write({ ...s, rotateIndex: (idx + 1) % pool.length });
      return profileToHeaders(picked);
    }
  }
  const active = s.profiles.find((p) => p.id === s.activeId);
  return profileToHeaders(active);
}

export function useAISettings() {
  const [state, setState] = useState<AISettingsV2>(read);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setState(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const persist = useCallback((next: AISettingsV2) => {
    write(next);
    setState(next);
  }, []);

  const upsertProfile = useCallback(
    (profile: AIProfile) => {
      setState((prev) => {
        const exists = prev.profiles.some((p) => p.id === profile.id);
        const profiles = exists
          ? prev.profiles.map((p) => (p.id === profile.id ? profile : p))
          : [...prev.profiles, profile];
        const next = { ...prev, profiles };
        write(next);
        return next;
      });
    },
    []
  );

  const removeProfile = useCallback((id: string) => {
    if (id === 'lovable-default') return;
    setState((prev) => {
      const profiles = prev.profiles.filter((p) => p.id !== id);
      const activeId = prev.activeId === id ? profiles[0]?.id ?? null : prev.activeId;
      const next = { ...prev, profiles, activeId };
      write(next);
      return next;
    });
  }, []);

  const setActive = useCallback((id: string) => {
    setState((prev) => {
      if (!prev.profiles.some((p) => p.id === id)) return prev;
      const next = { ...prev, activeId: id };
      write(next);
      return next;
    });
  }, []);

  const setRotate = useCallback((rotate: boolean) => {
    setState((prev) => {
      const next = { ...prev, rotate, rotateIndex: 0 };
      write(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    const d = defaults();
    setState(d);
  }, []);

  return { state, upsertProfile, removeProfile, setActive, setRotate, reset, persist };
}
