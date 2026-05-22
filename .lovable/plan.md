## Mục tiêu
Thêm ô slot thứ 6 **"Tóc/Mũ"** vào lưới chọn trang phục trên Try-On, cho phép user upload ảnh kiểu tóc hoặc mũ và AI sẽ áp lên đầu nhân vật khi render.

## Thay đổi

### 1. Kiểu dữ liệu
**`src/types/clothing.ts`**
- Thêm `'hair_hat'` vào union `ClothingCategory`.

### 2. Lưới slot UI (mở rộng 5 → 6 ô)
**`src/components/tryOn/SelectedClothingList.tsx`**
- Thêm slot `{ category: 'hair_hat', labelKey: 'slot_hair_hat', icon: HardHat }` (dùng icon `HardHat` hoặc `Scissors` từ lucide-react) vào mảng `outfitSlots`.
- Đổi `grid grid-cols-5` → `grid grid-cols-6 gap-1.5` để giữ kích thước ô hợp lý trên mobile.
- Logic upload / chọn / popover của các slot khác tự động áp dụng cho slot mới (không phải sửa).

**`src/pages/TryOnPage.tsx`**
- Thêm `{ id: 'hair_hat', icon: HardHat, label: 'Tóc/Mũ' }` vào `categories`.
- Import icon mới ở dòng `lucide-react`.

### 3. Đa ngôn ngữ
**`src/i18n/translations.ts`**
- Thêm key `slot_hair_hat` cho cả 6 ngôn ngữ: VI "Tóc/Mũ", EN "Hair/Hat", v.v.
- Thêm `msg_clothing_category_hair_hat`.

### 4. Upload & phân loại AI
**`supabase/functions/analyze-clothing-image/index.ts`**
- Bổ sung `'hair_hat'` vào danh sách category mà AI có thể trả về; mô tả rõ "wig, hairpiece, hat, cap, beanie, headwear".
- Map AI output → app category (case `hair_hat`).

**`src/components/clothing/SelectCategoryDialog.tsx`**
- Thêm tuỳ chọn "Tóc/Mũ" để user chỉnh thủ công khi AI sai.

### 5. Prompt render (quan trọng)
**`supabase/functions/virtual-try-on/index.ts`**
- Trong `basePrompt`: thêm rule mới
  - Nếu có item `hair_hat`:
    - **Mũ**: đặt đúng tư thế trên đầu, không che mặt, giữ tóc lộ tự nhiên dưới mũ.
    - **Tóc giả/kiểu tóc**: thay thế kiểu tóc hiện tại bằng kiểu tóc trong ảnh tham chiếu, giữ nguyên màu da, đường viền tóc, khuôn mặt.
  - Nới lỏng rule "keep EXACT same hair" → "keep same hair UNLESS a hair/hat reference is provided".
- Trong vòng lặp `items.forEach`: thêm nhánh `if (category === 'hair_hat')` để in placement instruction riêng ("MUST BE WORN ON THE HEAD").
- Truyền `category` của item xuống edge function (hiện chỉ truyền `name`, `imageUrl` — sửa `processVirtualTryOn` & `useAITryOn` để gửi kèm `category`).

**`supabase/functions/outfit-transfer/index.ts`** (Copy Outfit mode)
- Áp dụng tương tự để khi outfit mẫu có mũ/tóc thì transfer chính xác.

### 6. Cập nhật bộ nhớ
- Update `mem://features/user-clothing-management` để ghi nhận category `hair_hat`.

## Phạm vi
- Chỉ thêm slot mới, không sửa luồng try-on / gem / auth hiện tại.
- Không thêm UI mới ngoài 1 ô slot + 1 mục trong dialog chọn category.
- Tương thích ngược: items cũ không có category `hair_hat` không bị ảnh hưởng.
