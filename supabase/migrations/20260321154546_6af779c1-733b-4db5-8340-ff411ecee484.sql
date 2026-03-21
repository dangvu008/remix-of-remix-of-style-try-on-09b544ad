
-- Create gem transaction types
CREATE TYPE public.gem_transaction_type AS ENUM ('purchase', 'spend', 'refund');

-- User gems balance table
CREATE TABLE public.user_gems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.user_gems ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own gems" ON public.user_gems
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own gems" ON public.user_gems
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own gems" ON public.user_gems
  FOR UPDATE USING (auth.uid() = user_id);

-- Gem transactions history
CREATE TABLE public.gem_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  amount integer NOT NULL,
  type gem_transaction_type NOT NULL,
  action text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.gem_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own transactions" ON public.gem_transactions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own transactions" ON public.gem_transactions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Gem packages for purchase
CREATE TABLE public.gem_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  gems integer NOT NULL,
  price_usd numeric(10,2) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.gem_packages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active packages" ON public.gem_packages
  FOR SELECT USING (is_active = true);

-- Seed default packages
INSERT INTO public.gem_packages (name, gems, price_usd) VALUES
  ('Starter', 50, 1.99),
  ('Basic', 150, 4.99),
  ('Pro', 500, 14.99),
  ('Unlimited', 2000, 49.99);

-- Trigger for updated_at on user_gems
CREATE TRIGGER update_user_gems_updated_at
  BEFORE UPDATE ON public.user_gems
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Function to atomically deduct gems (security definer to bypass RLS)
CREATE OR REPLACE FUNCTION public.deduct_gems(
  p_user_id uuid,
  p_amount integer,
  p_action text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Try to deduct
  UPDATE public.user_gems
  SET balance = balance - p_amount
  WHERE user_id = p_user_id AND balance >= p_amount;
  
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  
  -- Log transaction
  INSERT INTO public.gem_transactions (user_id, amount, type, action)
  VALUES (p_user_id, p_amount, 'spend', p_action);
  
  RETURN true;
END;
$$;

-- Function to refund gems
CREATE OR REPLACE FUNCTION public.refund_gems(
  p_user_id uuid,
  p_amount integer,
  p_action text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.user_gems
  SET balance = balance + p_amount
  WHERE user_id = p_user_id;
  
  INSERT INTO public.gem_transactions (user_id, amount, type, action)
  VALUES (p_user_id, p_amount, 'refund', p_action);
END;
$$;

-- Function to add gems (for purchases)
CREATE OR REPLACE FUNCTION public.add_gems(
  p_user_id uuid,
  p_amount integer,
  p_action text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_gems (user_id, balance)
  VALUES (p_user_id, p_amount)
  ON CONFLICT (user_id) 
  DO UPDATE SET balance = public.user_gems.balance + p_amount;
  
  INSERT INTO public.gem_transactions (user_id, amount, type, action)
  VALUES (p_user_id, p_amount, 'purchase', p_action);
END;
$$;
