import { ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ClothingCategory } from '@/types/clothing';
import { cn } from '@/lib/utils';
import { categoryEmojis } from '@/utils/categoryEmojis';

interface CategorySidebarProps {
  activeCategory: ClothingCategory;
  onCategoryChange: (category: ClothingCategory) => void;
  onAddClothing: () => void;
}

const categories: { id: ClothingCategory; emoji: string; label: string }[] = [
  { id: 'top', emoji: categoryEmojis.top, label: 'Áo' },
  { id: 'bottom', emoji: categoryEmojis.bottom, label: 'Quần' },
  { id: 'dress', emoji: categoryEmojis.dress, label: 'Váy' },
  { id: 'shoes', emoji: categoryEmojis.shoes, label: 'Giày' },
  { id: 'accessory', emoji: categoryEmojis.accessory, label: 'Phụ kiện' },
  { id: 'all', emoji: categoryEmojis.all, label: 'Khác' },
];

export const CategorySidebar = ({ 
  activeCategory, 
  onCategoryChange, 
  onAddClothing 
}: CategorySidebarProps) => {
  return (
    <div className="flex flex-col gap-2 py-2">
      {/* Add clothing button */}
      <Button
        variant="outline"
        size="category"
        onClick={onAddClothing}
        className="border-dashed border-2 border-primary text-primary hover:gradient-primary hover:text-primary-foreground"
      >
        <ImagePlus size={20} />
        <span className="text-[10px]">Thêm đồ</span>
      </Button>
      
      {/* Category buttons */}
      {categories.map((cat) => {
        const isActive = activeCategory === cat.id;
        
        return (
          <Button
            key={cat.id}
            variant={isActive ? "categoryActive" : "category"}
            size="category"
            onClick={() => onCategoryChange(cat.id)}
            className={cn(
              isActive && "scale-105"
            )}
          >
            <span className="text-xl leading-none">{cat.emoji}</span>
            <span className="text-[10px]">{cat.label}</span>
          </Button>
        );
      })}
    </div>
  );
};
