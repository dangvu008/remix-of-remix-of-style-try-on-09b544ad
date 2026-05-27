import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUserGems } from '@/hooks/useUserGems';
import { Gem, ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

interface Tx {
  id: string;
  amount: number;
  type: string;
  action: string;
  created_at: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const GemTransactionsDialog = ({ open, onOpenChange }: Props) => {
  const { user } = useAuth();
  const { balance, refreshBalance } = useUserGems();
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setLoading(true);
    refreshBalance();
    supabase
      .from('gem_transactions')
      .select('id, amount, type, action, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        setTxs((data as Tx[]) || []);
        setLoading(false);
      });
  }, [open, user, refreshBalance]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Lịch sử giao dịch Gem</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <Gem size={18} className="text-amber-500" />
          <span className="text-sm text-muted-foreground">Số dư hiện tại:</span>
          <span className="ml-auto font-bold text-amber-600 dark:text-amber-400">{balance}</span>
        </div>

        <div className="overflow-y-auto flex-1 -mx-6 px-6 space-y-2">
          {loading && <p className="text-sm text-muted-foreground text-center py-4">Đang tải...</p>}
          {!loading && txs.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">Chưa có giao dịch nào</p>
          )}
          {txs.map((tx) => {
            const isIn = tx.type === 'purchase' || tx.type === 'refund';
            const Icon = tx.type === 'refund' ? RotateCcw : isIn ? ArrowDown : ArrowUp;
            return (
              <div key={tx.id} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center ${isIn ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                  <Icon size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{tx.action}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(tx.created_at), { locale: vi, addSuffix: true })} · {tx.type}
                  </p>
                </div>
                <span className={`font-semibold text-sm ${isIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {isIn ? '+' : '-'}{tx.amount}
                </span>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
};
