import { useState } from 'react';
import { ArrowLeft, Mail, MessageCircle, Send, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';

interface Props { onBack: () => void; }

const FAQ = [
  {
    q: 'Gem là gì và dùng để làm gì?',
    a: 'Gem là đơn vị thanh toán nội bộ. Mỗi lần thử đồ AI tốn 10 gem, copy outfit 8 gem, chỉnh sửa 1 gem. Tài khoản mới được tặng 1000 gem để dùng thử.',
  },
  {
    q: 'Làm sao để thử đồ ảo?',
    a: 'Vào tab "Try-On", tải ảnh cơ thể của bạn, chọn quần áo từ tủ đồ hoặc tải ảnh quần áo mới, sau đó bấm "Tạo ảnh".',
  },
  {
    q: 'AI không nhận diện đúng loại quần áo?',
    a: 'Bạn có thể chỉnh sửa thủ công loại quần áo trong tủ đồ. AI sẽ học từ các chỉnh sửa của bạn để nhận diện tốt hơn lần sau.',
  },
  {
    q: 'Tôi có thể dùng API key riêng (Gemini/OpenRouter) không?',
    a: 'Có. Vào "Cài đặt AI / API Key" trong trang Hồ sơ, thêm profile với key của bạn. Khi bật, mọi cuộc gọi AI sẽ dùng key của bạn thay vì Lovable mặc định.',
  },
  {
    q: 'Kết quả thử đồ còn sót lại tay áo cũ?',
    a: 'Hãy thử lại với ảnh cơ thể có ánh sáng đều, đứng thẳng, mặc đồ bó sát. AI sẽ xử lý tốt hơn khi cơ thể được nhìn rõ.',
  },
  {
    q: 'Làm sao xoá lịch sử thử đồ?',
    a: 'Vào tab "Lịch sử", vuốt sang trái trên mục cần xoá hoặc bấm nút thùng rác.',
  },
];

const SUPPORT_EMAIL = 'support@tryon.app';

export const HelpPage = ({ onBack }: Props) => {
  const { user } = useAuth();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const send = () => {
    if (!subject.trim() || !message.trim()) {
      return toast.error('Vui lòng nhập tiêu đề và nội dung');
    }
    setSending(true);
    try {
      const body = `${message}\n\n---\nUser: ${user?.email || 'guest'}\nUser ID: ${user?.id || 'n/a'}`;
      const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = mailto;
      toast.success('Đang mở ứng dụng email...');
      setSubject(''); setMessage('');
    } finally {
      setTimeout(() => setSending(false), 500);
    }
  };

  return (
    <div className="pb-24 pt-16 px-4 max-w-md mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="iconSm" onClick={onBack}><ArrowLeft size={20} /></Button>
        <h1 className="font-display font-bold text-xl">Trợ giúp & Hỗ trợ</h1>
      </div>

      {/* Quick contacts */}
      <section className="grid grid-cols-2 gap-3">
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-card border border-border hover:border-primary/50"
        >
          <Mail size={22} className="text-primary" />
          <span className="text-xs font-medium">Email</span>
          <span className="text-[10px] text-muted-foreground truncate w-full text-center">{SUPPORT_EMAIL}</span>
        </a>
        <a
          href="https://m.me/tryon"
          target="_blank"
          rel="noreferrer"
          className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-card border border-border hover:border-primary/50"
        >
          <MessageCircle size={22} className="text-primary" />
          <span className="text-xs font-medium">Chat</span>
          <span className="text-[10px] text-muted-foreground">Trả lời 24h</span>
        </a>
      </section>

      {/* FAQ */}
      <section>
        <h2 className="text-sm font-semibold text-muted-foreground mb-2">Câu hỏi thường gặp</h2>
        <Accordion type="single" collapsible className="bg-card rounded-2xl border border-border px-4">
          {FAQ.map((item, i) => (
            <AccordionItem key={i} value={`q-${i}`} className="border-border">
              <AccordionTrigger className="text-sm font-medium text-left">{item.q}</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">{item.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* Contact form */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground">Gửi phản hồi</h2>
        <div className="space-y-2 bg-card p-4 rounded-2xl border border-border">
          <div className="space-y-1">
            <Label htmlFor="subj">Tiêu đề</Label>
            <Input id="subj" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Vd: Bug khi thử đồ" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="msg">Nội dung</Label>
            <Textarea id="msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={5} placeholder="Mô tả chi tiết..." />
          </div>
          <Button onClick={send} disabled={sending} className="w-full gap-2">
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Gửi
          </Button>
        </div>
      </section>

      <p className="text-center text-xs text-muted-foreground">Phiên bản 1.0.0</p>
    </div>
  );
};
