import { useState } from 'react';
import { Gem, Sparkles, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useUserGems, GemPackage } from '@/hooks/useUserGems';
import { cn } from '@/lib/utils';

interface BuyGemsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const POPULAR_INDEX = 2; // Pro package

export const BuyGemsDialog = ({ open, onOpenChange }: BuyGemsDialogProps) => {
  const { packages, balance, purchaseGems } = useUserGems();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);

  const handlePurchase = async () => {
    if (!selectedId) return;
    setIsPurchasing(true);
    const success = await purchaseGems(selectedId);
    setIsPurchasing(false);
    if (success) {
      onOpenChange(false);
      setSelectedId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gem size={20} className="text-amber-500" />
            Mua Gems
          </DialogTitle>
          <DialogDescription>
            Số dư hiện tại: <span className="font-bold text-amber-500">{balance} gems</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {packages.map((pkg, i) => (
            <button
              key={pkg.id}
              onClick={() => setSelectedId(pkg.id)}
              className={cn(
                "w-full p-4 rounded-xl border-2 text-left transition-all relative",
                selectedId === pkg.id
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50",
                i === POPULAR_INDEX && "ring-2 ring-amber-500/30"
              )}
            >
              {i === POPULAR_INDEX && (
                <span className="absolute -top-2.5 right-3 px-2 py-0.5 bg-amber-500 text-white text-[10px] font-bold rounded-full flex items-center gap-1">
                  <Sparkles size={10} /> PHỔ BIẾN
                </span>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-foreground">{pkg.name}</p>
                  <p className="text-sm text-muted-foreground flex items-center gap-1">
                    <Gem size={12} className="text-amber-500" />
                    {pkg.gems} gems
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-lg text-foreground">${pkg.price_usd.toFixed(2)}</p>
                  <p className="text-[10px] text-muted-foreground">
                    ${(pkg.price_usd / pkg.gems * 10).toFixed(2)}/10 gems
                  </p>
                </div>
              </div>
              {selectedId === pkg.id && (
                <div className="absolute top-3 left-3">
                  <Check size={16} className="text-primary" />
                </div>
              )}
            </button>
          ))}
        </div>

        <Button
          onClick={handlePurchase}
          disabled={!selectedId || isPurchasing}
          className="w-full gap-2"
        >
          <Gem size={16} />
          {isPurchasing ? 'Đang xử lý...' : 'Mua ngay'}
        </Button>

        <p className="text-[10px] text-center text-muted-foreground">
          Thanh toán an toàn. Gems được cộng ngay sau khi thanh toán.
        </p>
      </DialogContent>
    </Dialog>
  );
};
