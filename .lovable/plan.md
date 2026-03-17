

## Vấn đề hiện tại

Prompt hiện tại đã có hướng dẫn giữ nguyên body/pose nhưng AI vẫn bị ảnh hưởng bởi dáng người mẫu. Nguyên nhân chính:
1. Ảnh người mẫu được đặt **trước** ảnh target → AI bị "imprint" dáng người mẫu
2. Prompt chưa đủ mạnh về việc giữ **chính xác pose/dáng đứng** của target
3. Chưa gửi ảnh target person nhiều lần để AI "nhớ" rõ hơn

## Giải pháp

Cải thiện prompt và thứ tự ảnh trong edge function `outfit-transfer/index.ts`:

### 1. Đảo thứ tự ảnh - Đặt TARGET PERSON lên trước
Gửi ảnh target person **đầu tiên** để AI ghi nhớ dáng người, sau đó mới gửi ảnh model. Cuối cùng gửi lại ảnh target lần nữa để "reinforce".

### 2. Tái cấu trúc prompt thành 2-phase rõ ràng
- **Phase 1**: "Study and memorize the TARGET PERSON" - mô tả chi tiết cần giữ nguyên pose, góc đứng, tỷ lệ cơ thể
- **Phase 2**: "Extract ONLY the clothing design" - chỉ lấy quần áo, không lấy bất kỳ thông tin body nào

### 3. Thêm negative instructions mạnh hơn
- "NEVER change the standing angle, leg position, arm position"
- "The pose in the output MUST be pixel-identical to TARGET PERSON's pose"
- "If the model is standing straight but target is leaning, output must show leaning"

### 4. Gửi ảnh target 2 lần (đầu và cuối)
```
contentArray = [
  prompt,
  "=== TARGET PERSON (REFERENCE - memorize this person) ===",
  targetImage,                    // Lần 1
  "=== MODEL PHOTO (extract clothing ONLY) ===", 
  modelImage,
  "=== TARGET PERSON (generate output matching THIS exact pose/body) ===",
  targetImage,                    // Lần 2 - reinforce
]
```

### Chi tiết kỹ thuật

Chỉ cần sửa 1 file: `supabase/functions/outfit-transfer/index.ts`
- Viết lại prompt với cấu trúc 2-phase
- Đảo thứ tự và duplicate ảnh target
- Thêm explicit pose preservation rules

