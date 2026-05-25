// Shared helper to pick AI provider based on per-request headers.
// Supports user-supplied API keys (Gemini / OpenAI) via OpenAI-compatible endpoints,
// falling back to the Lovable AI Gateway when no user key is supplied.

export type AIKind = 'text' | 'image';

export interface AIConfig {
  endpoint: string;
  apiKey: string;
  model: string;
  source: 'lovable' | 'user-gemini' | 'user-openai';
}

export interface AIConfigOptions {
  kind?: AIKind;
  textModel?: string;        // default Lovable text model (e.g. google/gemini-2.5-flash-lite)
  imageModel?: string;       // default Lovable image model (e.g. google/gemini-3.1-flash-image-preview)
  fallbackTextModel?: string;
  fallbackImageModel?: string;
}

export function getAIConfig(req: Request, opts: AIConfigOptions = {}): AIConfig {
  const kind: AIKind = opts.kind ?? 'text';
  const provider = (req.headers.get('x-user-ai-provider') || '').toLowerCase();
  const userKey = req.headers.get('x-user-ai-key') || '';

  const defaultText = opts.textModel || 'google/gemini-2.5-flash-lite';
  const defaultImage = opts.imageModel || 'google/gemini-3.1-flash-image-preview';

  if (userKey && provider === 'gemini') {
    const model = (kind === 'image' ? defaultImage : defaultText).replace(/^google\//, '');
    return {
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      apiKey: userKey,
      // Gemini OpenAI-compat expects bare model id (e.g. gemini-2.5-flash-lite)
      model,
      source: 'user-gemini',
    };
  }

  if (userKey && provider === 'openai' && kind === 'text') {
    return {
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: userKey,
      model: 'gpt-4o-mini',
      source: 'user-openai',
    };
  }

  // Fallback to Lovable AI gateway (also used when user picked OpenAI for an image task,
  // since OpenAI's chat-completions endpoint doesn't support image modalities).
  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
  if (!LOVABLE_API_KEY) {
    throw new Error('LOVABLE_API_KEY is not configured');
  }
  return {
    endpoint: 'https://ai.gateway.lovable.dev/v1/chat/completions',
    apiKey: LOVABLE_API_KEY,
    model: kind === 'image' ? defaultImage : defaultText,
    source: 'lovable',
  };
}

// CORS header value that includes the custom headers used to pass user keys.
export const AI_CORS_ALLOW_HEADERS =
  'authorization, x-client-info, apikey, content-type, x-user-ai-provider, x-user-ai-key, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version';
