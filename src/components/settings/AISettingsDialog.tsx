import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAISettings, type AIProvider } from '@/hooks/useAISettings';
import { toast } from 'sonner';
import { Eye, EyeOff, KeyRound } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AISettingsDialog = ({ open, onOpenChange }: Props) => {
  const { settings, save, reset } = useAISettings();
  const [provider, setProvider] = useState<AIProvider>(settings.provider);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open) {
      setProvider(settings.provider);
      setApiKey(settings.apiKey);
      setShowKey(false);
    }
  }, [open, settings]);

  const handleSave = () => {
    if (provider !== 'lovable' && !apiKey.trim()) {
      toast.error('Vui lòng nhập API key');
      return;
    }
    save({ provider, apiKey: apiKey.trim() });
    toast.success('Đã lưu cài đặt AI');
    onOpenChange(false);
  };

  const handleReset = () => {
    reset();
    setProvider('lovable');
    setApiKey('');
    toast.success('Đã khôi phục mặc định');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound size={18} /> Cài đặt AI
          </DialogTitle>
          <DialogDescription>
            Chọn nguồn AI dùng cho phân tích, thử đồ và chỉnh sửa. Key được lưu cục bộ trên thiết bị này.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Nhà cung cấp</Label>
            <RadioGroup value={provider} onValueChange={(v) => setProvider(v as AIProvider)}>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-accent/50">
                <RadioGroupItem value="lovable" className="mt-1" />
                <div className="flex-1">
                  <div className="font-medium text-sm">Mặc định (Lovable AI)</div>
                  <div className="text-xs text-muted-foreground">Không cần key — dùng credits hệ thống.</div>
                </div>
              </label>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-accent/50">
                <RadioGroupItem value="gemini" className="mt-1" />
                <div className="flex-1">
                  <div className="font-medium text-sm">Google Gemini API key</div>
                  <div className="text-xs text-muted-foreground">
                    Lấy key tại aistudio.google.com/apikey. Hỗ trợ cả phân tích và sinh ảnh.
                  </div>
                </div>
              </label>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-accent/50">
                <RadioGroupItem value="openai" className="mt-1" />
                <div className="flex-1">
                  <div className="font-medium text-sm">OpenAI API key</div>
                  <div className="text-xs text-muted-foreground">
                    Chỉ dùng cho phân tích/chỉnh sửa văn bản. Sinh ảnh sẽ tự fallback về Lovable.
                  </div>
                </div>
              </label>
            </RadioGroup>
          </div>

          {provider !== 'lovable' && (
            <div className="space-y-2">
              <Label htmlFor="ai-key">API Key</Label>
              <div className="relative">
                <Input
                  id="ai-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={provider === 'gemini' ? 'AIza...' : 'sk-...'}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Toggle key visibility"
                >
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Key chỉ lưu trên trình duyệt và gửi qua header tới edge function khi gọi AI.
                Gems vẫn được trừ như bình thường.
              </p>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={handleReset} className="flex-1">
              Khôi phục mặc định
            </Button>
            <Button onClick={handleSave} className="flex-1">
              Lưu
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
