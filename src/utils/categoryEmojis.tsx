import { ClothingCategory } from '@/types/clothing';

export const categoryEmojis: Record<string, string> = {
  top: '👕',
  bottom: '👖',
  dress: '👗',
  shoes: '👟',
  accessory: '🕶️',
  all: '📦',
};

export const CategoryEmoji = ({ category, size = 20 }: { category: string; size?: number }) => (
  <span style={{ fontSize: size }} className="leading-none">
    {categoryEmojis[category] || '👕'}
  </span>
);
