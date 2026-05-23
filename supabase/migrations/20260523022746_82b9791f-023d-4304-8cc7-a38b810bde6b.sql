CREATE TYPE public.ai_provider AS ENUM ('openai', 'gemini', 'anthropic');

CREATE TABLE public.user_ai_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  provider public.ai_provider NOT NULL,
  api_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

ALTER TABLE public.user_ai_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own ai keys"
  ON public.user_ai_keys FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own ai keys"
  ON public.user_ai_keys FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own ai keys"
  ON public.user_ai_keys FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own ai keys"
  ON public.user_ai_keys FOR DELETE
  USING (auth.uid() = user_id);

CREATE TRIGGER update_user_ai_keys_updated_at
  BEFORE UPDATE ON public.user_ai_keys
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();