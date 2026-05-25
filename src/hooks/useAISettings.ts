import { useEffect, useState, useCallback } from 'react';

export type AIProvider = 'lovable' | 'gemini' | 'openai' | 'openrouter';

export interface AISettings {
  provider: AIProvider;
  apiKey: string;
  // Optional custom model override (mainly for OpenRouter where user picks the model id)
  model?: string;
}

const STORAGE_KEY = 'ai_settings_v1';

const defaults: AISettings = { provider: 'lovable', apiKey: '', model: '' };

const VALID: AIProvider[] = ['lovable', 'gemini', 'openai', 'openrouter'];

function read(): AISettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      provider: (VALID.includes(parsed.provider) ? parsed.provider : 'lovable') as AIProvider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
    };
  } catch {
    return defaults;
  }
}

export function getAIHeaders(): Record<string, string> {
  const s = read();
  if (s.provider !== 'lovable' && s.apiKey.trim()) {
    const h: Record<string, string> = {
      'x-user-ai-provider': s.provider,
      'x-user-ai-key': s.apiKey.trim(),
    };
    if (s.model && s.model.trim()) h['x-user-ai-model'] = s.model.trim();
    return h;
  }
  return {};
}

export function useAISettings() {
  const [settings, setSettings] = useState<AISettings>(read);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setSettings(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const save = useCallback((next: AISettings) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSettings(next);
  }, []);

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setSettings(defaults);
  }, []);

  return { settings, save, reset };
}
