// Shared helper to pick AI provider based on per-request headers.
// Supports user-supplied API keys (Gemini / OpenAI / OpenRouter) via OpenAI-compatible endpoints,
// falling back to the Lovable AI Gateway when no user key is supplied.

export type AIKind = 'text' | 'image';

export interface AIConfig {
  endpoint: string;
  apiKey: string;
  model: string;
  source: 'lovable' | 'user-gemini' | 'user-openai' | 'user-openrouter';
  extraHeaders?: Record<string, string>;
}

export interface AIConfigOptions {
  kind?: AIKind;
  textModel?: string;
  imageModel?: string;
  fallbackTextModel?: string;
  fallbackImageModel?: string;
}

export function getAIConfig(req: Request, opts: AIConfigOptions = {}): AIConfig {
  const kind: AIKind = opts.kind ?? 'text';
  const provider = (req.headers.get('x-user-ai-provider') || '').toLowerCase();
  const userKey = req.headers.get('x-user-ai-key') || '';
  const rawUserModel = (req.headers.get('x-user-ai-model') || '').trim();
  // The user-saved model is generally an image-generation model (e.g. gemini-*-image-preview).
  // Don't apply it to text analysis calls — it has no text/chat endpoint and returns 404.
  const modelIsImage = /image/i.test(rawUserModel);
  const userModel = (kind === 'image' || !modelIsImage) ? rawUserModel : '';

  const defaultText = opts.textModel || 'google/gemini-2.5-flash-lite';
  const defaultImage = opts.imageModel || 'google/gemini-3.1-flash-image-preview';

  if (userKey && provider === 'gemini') {
    const model = (userModel || (kind === 'image' ? defaultImage : defaultText)).replace(/^google\//, '');
    return {
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      apiKey: userKey,
      model,
      source: 'user-gemini',
    };
  }

  if (userKey && provider === 'openai' && kind === 'text') {
    return {
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: userKey,
      model: userModel || 'gpt-4o-mini',
      source: 'user-openai',
    };
  }

  if (userKey && provider === 'openrouter') {
    // OpenRouter is OpenAI-compatible for both chat/text and multimodal image generation
    // via models like google/gemini-2.5-flash-image. Note: OpenRouter does NOT expose
    // the older `google/gemini-2.5-flash-image-preview` id, which returns 404.
    const defaultORText = 'google/gemini-2.5-flash';
    const defaultORImage = 'google/gemini-2.5-flash-image';
    return {
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: userKey,
      model: userModel || (kind === 'image' ? defaultORImage : defaultORText),
      source: 'user-openrouter',
      extraHeaders: {
        'HTTP-Referer': 'https://lovable.dev',
        'X-Title': 'Lovable Virtual Try-On',
      },
    };
  }

  // If user supplied a key but the provider/kind combo is not supported,
  // do NOT silently fall back to Lovable — surface a clear error instead.
  if (userKey && provider) {
    throw new Error(
      `Provider "${provider}" không hỗ trợ tác vụ ${kind === 'image' ? 'tạo ảnh' : 'phân tích'} qua key của bạn. ` +
      `Hãy dùng key Gemini hoặc OpenRouter trong Cài đặt AI, hoặc tắt key đó để dùng Lovable AI mặc định.`
    );
  }

  // Fallback to Lovable AI gateway (only when user has NOT supplied a key).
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
  'authorization, x-client-info, apikey, content-type, x-user-ai-provider, x-user-ai-key, x-user-ai-model, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version';
