import { Gem } from 'lucide-react';
import { useUserGems } from '@/hooks/useUserGems';
import { useAuth } from '@/contexts/AuthContext';

interface GemBalanceProps {
  onClick?: () => void;
}

export const GemBalance = ({ onClick }: GemBalanceProps) => {
  const { user } = useAuth();
  const { balance, isLoading } = useUserGems();

  if (!user) return null;

  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors text-xs font-semibold"
    >
      <Gem size={14} className="text-amber-500" />
      {isLoading ? '...' : balance}
    </button>
  );
};
