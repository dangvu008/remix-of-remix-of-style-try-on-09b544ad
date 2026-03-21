

# Tối ưu chi phí AI & Hệ thống Gem (không miễn phí)

## Tối ưu Model AI

| Function | Hiện tại | Đề xuất | Tiết kiệm |
|---|---|---|---|
| analyze-body-image | gemini-2.5-flash | **gemini-2.5-flash-lite** | ~75% |
| analyze-clothing-image | gemini-2.5-flash | **gemini-2.5-flash-lite** | ~75% |
| analyze-outfit-items | gpt-4o-mini (broken) | **gemini-2.5-flash-lite** via Lovable Gateway | Fix + tối ưu |
| virtual-try-on | gemini-3-pro-image | **gemini-3.1-flash-image** (primary) | ~50% |
| edit-try-on-result | gemini-3-pro-image | **gemini-3.1-flash-image** | ~50% |
| outfit-transfer | gemini-3.1-flash-image | Giữ nguyên | Đã tối ưu |

## Bảng giá Gem (không có miễn phí)

```text
Giá thao tác:
┌──────────────────────┬────────┐
│ Thao tác             │ Gems   │
├──────────────────────┼────────┤
│ Thử đồ (try-on)     │ 10     │
│ Copy Outfit          │ 10     │
│ Chỉnh sửa kết quả   │ 8      │
│ Phân tích outfit     │ 1      │
└──────────────────────┴────────┘

Gói mua:
┌──────────────┬────────┬──────────┐
│ Gói          │ Gems   │ Giá bán  │
├──────────────┼────────┼──────────┤
│ Starter      │ 50     │ $1.99    │
│ Basic        │ 150    │ $4.99    │
│ Pro          │ 500    │ $14.99   │
│ Unlimited    │ 2000   │ $49.99   │
└──────────────┴────────┴──────────┘

Không có gem miễn phí hàng ngày.
Không có gem tặng khi đăng ký.
Người dùng phải mua gem trước khi sử dụng bất kỳ tính năng AI nào.
```

## Triển khai

### Bước 1: Tối ưu 5 edge functions
- Đổi model phân tích sang `gemini-2.5-flash-lite`
- Đổi model sinh ảnh sang `gemini-3.1-flash-image-preview` (primary)
- Fix `analyze-outfit-items` dùng Lovable AI Gateway thay OpenAI trực tiếp

### Bước 2: Database - 3 bảng mới
- **user_gems**: user_id (unique), balance (default 0), created_at, updated_at
- **gem_transactions**: user_id, amount, type (purchase/spend/refund), action, metadata, created_at
- **gem_packages**: id, name, gems, price_usd, is_active
- RLS: users chỉ xem/thao tác data của mình
- Seed 4 gói mặc định

### Bước 3: Edge function `check-and-deduct-gems`
- Nhận: user_id, action (try-on/transfer/edit/analyze), gem_cost
- Kiểm tra balance >= cost
- Trừ gem atomically (transaction)
- Trả về success/insufficient_gems
- Hoàn gem nếu AI fail

### Bước 4: Frontend
- **GemBalance** component trên Header (hiện số gem)
- **BuyGemsDialog**: chọn gói, thanh toán (placeholder cho Stripe)
- **InsufficientGemsDialog**: khi không đủ gem, gợi ý mua
- Tích hợp kiểm tra gem trước mỗi thao tác AI trong `useAITryOn`, `OutfitTransferMode`
- Trang lịch sử giao dịch gem

### Chi tiết kỹ thuật
- Sửa: 5 edge functions (model optimization)
- Tạo mới: 1 edge function (`check-and-deduct-gems`)
- Migration: 3 bảng + seed data
- Components mới: GemBalance, BuyGemsDialog, InsufficientGemsDialog
- Hooks mới: useUserGems, useGemTransaction

