-- Add 1000 test gems to every existing user
UPDATE public.user_gems SET balance = balance + 1000;

INSERT INTO public.gem_transactions (user_id, amount, type, action, metadata)
SELECT user_id, 1000, 'purchase', 'test_topup', '{"note":"Manual test top-up"}'::jsonb
FROM public.user_gems;