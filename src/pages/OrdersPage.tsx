import { useEffect, useState } from 'react';
import { ArrowLeft, ShoppingBag, ExternalLink, Heart, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

interface Props { onBack: () => void; }

interface OrderItem {
  id: string;
  name: string;
  image_url: string;
  purchase_url: string | null;
  is_purchased: boolean;
  category: string;
  created_at: string;
}

export const OrdersPage = ({ onBack }: Props) => {
  const { user } = useAuth();
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'purchased' | 'wishlist'>('all');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    supabase
      .from('user_clothing')
      .select('id, name, image_url, purchase_url, is_purchased, category, created_at')
      .eq('user_id', user.id)
      .not('purchase_url', 'is', null)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) toast.error('Không tải được danh sách');
        else setItems((data || []) as OrderItem[]);
        setLoading(false);
      });
  }, [user]);

  const togglePurchased = async (item: OrderItem) => {
    const next = !item.is_purchased;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, is_purchased: next } : i)));
    const { error } = await supabase
      .from('user_clothing')
      .update({ is_purchased: next })
      .eq('id', item.id);
    if (error) {
      toast.error('Lỗi cập nhật');
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, is_purchased: !next } : i)));
    } else {
      toast.success(next ? 'Đánh dấu đã mua' : 'Bỏ đánh dấu');
    }
  };

  const filtered = items.filter((i) =>
    filter === 'all' ? true : filter === 'purchased' ? i.is_purchased : !i.is_purchased
  );

  return (
    <div className="pb-24 pt-16 px-4 max-w-md mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="iconSm" onClick={onBack}><ArrowLeft size={20} /></Button>
        <h1 className="font-display font-bold text-xl flex-1">Đơn hàng của tôi</h1>
      </div>

      <div className="flex gap-2">
        {[
          { v: 'all', label: 'Tất cả', count: items.length },
          { v: 'wishlist', label: 'Muốn mua', count: items.filter((i) => !i.is_purchased).length },
          { v: 'purchased', label: 'Đã mua', count: items.filter((i) => i.is_purchased).length },
        ].map((f) => (
          <button
            key={f.v}
            onClick={() => setFilter(f.v as any)}
            className={`flex-1 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
              filter === f.v
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-muted-foreground hover:bg-secondary/70'
            }`}
          >
            {f.label} ({f.count})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <ShoppingBag size={48} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">Chưa có đơn hàng nào</p>
          <p className="text-xs mt-1">Thêm link mua vào các món trong tủ đồ để theo dõi tại đây.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex gap-3 p-3 bg-card rounded-2xl border border-border"
            >
              <img src={item.image_url} alt={item.name} className="w-20 h-20 rounded-xl object-cover bg-secondary" />
              <div className="flex-1 min-w-0 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold truncate">{item.name}</p>
                  {item.is_purchased && (
                    <Badge variant="secondary" className="text-[10px] gap-1 shrink-0">
                      <Check size={10} /> Đã mua
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground capitalize">{item.category}</p>
                <div className="mt-auto flex gap-2 pt-2">
                  {item.purchase_url && (
                    <a
                      href={item.purchase_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90"
                    >
                      <ExternalLink size={12} /> Mua
                    </a>
                  )}
                  <button
                    onClick={() => togglePurchased(item)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      item.is_purchased
                        ? 'border-border text-muted-foreground'
                        : 'border-primary/30 text-primary'
                    }`}
                  >
                    {item.is_purchased ? 'Bỏ' : <Heart size={12} className="inline mr-1" />}{' '}
                    {item.is_purchased ? 'đánh dấu' : 'Đã mua'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
