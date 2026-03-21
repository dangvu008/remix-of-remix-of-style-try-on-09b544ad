import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

export const GEM_COSTS = {
  'try-on': 10,
  'transfer': 10,
  'edit': 8,
  'analyze': 1,
} as const;

export type GemAction = keyof typeof GEM_COSTS;

export interface GemPackage {
  id: string;
  name: string;
  gems: number;
  price_usd: number;
}

export const useUserGems = () => {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [packages, setPackages] = useState<GemPackage[]>([]);

  const fetchBalance = useCallback(async () => {
    if (!user) { setBalance(0); setIsLoading(false); return; }
    
    const { data, error } = await supabase
      .from('user_gems')
      .select('balance')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!error && data) {
      setBalance(data.balance);
    } else {
      setBalance(0);
    }
    setIsLoading(false);
  }, [user]);

  const fetchPackages = useCallback(async () => {
    const { data } = await supabase
      .from('gem_packages')
      .select('*')
      .eq('is_active', true)
      .order('gems', { ascending: true });

    if (data) {
      setPackages(data.map(p => ({
        id: p.id,
        name: p.name,
        gems: p.gems,
        price_usd: Number(p.price_usd),
      })));
    }
  }, []);

  useEffect(() => {
    fetchBalance();
    fetchPackages();
  }, [fetchBalance, fetchPackages]);

  const hasEnoughGems = (action: GemAction): boolean => {
    return balance >= GEM_COSTS[action];
  };

  const deductGems = async (action: GemAction): Promise<boolean> => {
    if (!user) return false;
    const cost = GEM_COSTS[action];
    
    const { data, error } = await supabase.rpc('deduct_gems', {
      p_user_id: user.id,
      p_amount: cost,
      p_action: action,
    });

    if (error) {
      console.error('Deduct gems error:', error);
      return false;
    }

    if (data === true) {
      setBalance(prev => prev - cost);
      return true;
    }
    return false;
  };

  const refundGems = async (action: GemAction): Promise<void> => {
    if (!user) return;
    const cost = GEM_COSTS[action];

    await supabase.rpc('refund_gems', {
      p_user_id: user.id,
      p_amount: cost,
      p_action: action,
    });

    setBalance(prev => prev + cost);
  };

  const purchaseGems = async (packageId: string): Promise<boolean> => {
    if (!user) return false;
    
    const pkg = packages.find(p => p.id === packageId);
    if (!pkg) return false;

    // TODO: Integrate with Stripe for real payment
    // For now, directly add gems (simulating successful payment)
    const { error } = await supabase.rpc('add_gems', {
      p_user_id: user.id,
      p_amount: pkg.gems,
      p_action: `purchase_${pkg.name.toLowerCase()}`,
    });

    if (error) {
      console.error('Purchase error:', error);
      toast.error('Không thể mua gem. Vui lòng thử lại.');
      return false;
    }

    setBalance(prev => prev + pkg.gems);
    toast.success(`Đã mua ${pkg.gems} gems thành công!`);
    return true;
  };

  return {
    balance,
    isLoading,
    packages,
    hasEnoughGems,
    deductGems,
    refundGems,
    purchaseGems,
    refreshBalance: fetchBalance,
  };
};
