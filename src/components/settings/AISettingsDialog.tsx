import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAISettings, type AIProvider } from '@/hooks/useAISettings';
import { toast } from 'sonner';
import { Eye, EyeOff, KeyRound, Loader2, CheckCircle2, XCircle } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AISettingsDialog = ({ open, onOpenChange }: Props) => {
  const { settings, save, reset } = useAISettings();
  const [provider, setProvider] = useState<AIProvider>(settings.provider);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model || '');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (open) {
      setProvider(settings.provider);
      setApiKey(settings.apiKey);
      setModel(settings.model || '');
      setShowKey(false);
      setTestResult(null);
    }
  }, [open, settings]);

  const handleSave = () => {
    if (provider !== 'lovable' && !apiKey.trim()) {
      toast.error('Vui lòng nhập API key');
      return;
    }
    save({ provider, apiKey: apiKey.trim(), model: model.trim() });
    toast.success('Đã lưu cài đặt AI');
    onOpenChange(false);
  };

  const handleReset = () => {
    reset();
    setProvider('lovable');
    setApiKey('');
    setModel('');
    toast.success('Đã khôi phục mặc định');
  };

  const keyPlaceholder =
    provider === 'gemini' ? 'AIza...' :
    provider === 'openai' ? 'sk-...' :
    provider === 'openrouter' ? 'sk-or-...' : '';

  const modelPlaceholder =
    provider === 'gemini' ? 'gemini-2.5-flash-lite (tuỳ chọn)' :
    provider === 'openai' ? 'gpt-4o-mini (tuỳ chọn)' :
    provider === 'openrouter' ? 'google/gemini-2.5-flash-image-preview (tuỳ chọn)' : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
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
                    Lấy tại aistudio.google.com/apikey. Hỗ trợ cả phân tích và sinh ảnh.
                  </div>
                </div>
              </label>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-accent/50">
                <RadioGroupItem value="openrouter" className="mt-1" />
                <div className="flex-1">
                  <div className="font-medium text-sm">OpenRouter API key</div>
                  <div className="text-xs text-muted-foreground">
                    Lấy tại openrouter.ai/keys. Truy cập nhiều model (Gemini, GPT, Claude...) qua 1 key. Hỗ trợ cả sinh ảnh.
                  </div>
                </div>
              </label>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-accent/50">
                <RadioGroupItem value="openai" className="mt-1" />
                <div className="flex-1">
                  <div className="font-medium text-sm">OpenAI API key</div>
                  <div className="text-xs text-muted-foreground">
                    Chỉ dùng cho phân tích/chỉnh sửa văn bản. Sinh ảnh tự fallback về Lovable.
                  </div>
                </div>
              </label>
            </RadioGroup>
          </div>

          {provider !== 'lovable' && (
            <>
              <div className="space-y-2">
                <Label htmlFor="ai-key">API Key</Label>
                <div className="relative">
                  <Input
                    id="ai-key"
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={keyPlaceholder}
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
              </div>

              <div className="space-y-2">
                <Label htmlFor="ai-model">Model (tuỳ chọn)</Label>
                <Input
                  id="ai-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={modelPlaceholder}
                />
                <p className="text-xs text-muted-foreground">
                  Để trống dùng model mặc định. Với OpenRouter, nhập đầy đủ tên model
                  (vd: <code className="text-foreground">google/gemini-2.5-flash-image-preview</code>).
                </p>
              </div>

              <p className="text-xs text-muted-foreground">
                Key chỉ lưu trên trình duyệt và gửi qua header tới edge function khi gọi AI.
                Gems vẫn được trừ như bình thường.
              </p>
            </>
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
