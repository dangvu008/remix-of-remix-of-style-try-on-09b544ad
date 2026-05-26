
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (new.id, new.raw_user_meta_data ->> 'display_name');

  -- Tặng 1000 gems mặc định để test
  INSERT INTO public.user_gems (user_id, balance)
  VALUES (new.id, 1000)
  ON CONFLICT (user_id) DO UPDATE SET balance = public.user_gems.balance + 1000;

  INSERT INTO public.gem_transactions (user_id, amount, type, action)
  VALUES (new.id, 1000, 'purchase', 'signup_bonus');

  RETURN new;
END;
$function$;
