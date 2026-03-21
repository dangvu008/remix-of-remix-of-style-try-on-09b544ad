import { Gem, AlertTriangle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { GEM_COSTS, GemAction } from '@/hooks/useUserGems';

interface InsufficientGemsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: GemAction;
  currentBalance: number;
  onBuyGems: () => void;
}

const ACTION_LABELS: Record<GemAction, string> = {
  'try-on': 'Thử đồ',
  'transfer': 'Copy Outfit',
  'edit': 'Chỉnh sửa',
  'analyze': 'Phân tích outfit',
};

export const InsufficientGemsDialog = ({
  open,
  onOpenChange,
  action,
  currentBalance,
  onBuyGems,
}: InsufficientGemsDialogProps) => {
  const cost = GEM_COSTS[action];
  const needed = cost - currentBalance;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xs text-center">
        <DialogHeader>
          <div className="mx-auto w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mb-2">
            <AlertTriangle size={24} className="text-destructive" />
          </div>
          <DialogTitle>Không đủ Gems</DialogTitle>
          <DialogDescription>
            <strong>{ACTION_LABELS[action]}</strong> cần <span className="text-amber-500 font-bold">{cost} gems</span>.
            <br />
            Bạn hiện có <span className="font-bold">{currentBalance} gems</span>, cần thêm <span className="text-destructive font-bold">{needed} gems</span>.
          </DialogDescription>
        </DialogHeader>

        <Button onClick={onBuyGems} className="w-full gap-2">
          <Gem size={16} />
          Mua Gems
        </Button>
        <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full text-muted-foreground">
          Để sau
        </Button>
      </DialogContent>
    </Dialog>
  );
};
