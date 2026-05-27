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

  const handleTest = async () => {
    const key = apiKey.trim();
    if (provider !== 'lovable' && !key) {
      toast.error('Vui lòng nhập API key trước khi kiểm tra');
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      let res: Response;
      if (provider === 'lovable') {
        res = await fetch('https://ai.gateway.lovable.dev/v1/models');
      } else if (provider === 'gemini') {
        res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
        );
      } else if (provider === 'openai') {
        res = await fetch('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${key}` },
        });
      } else {
        // openrouter
        res = await fetch('https://openrouter.ai/api/v1/auth/key', {
          headers: { Authorization: `Bearer ${key}` },
        });
      }

      if (res.ok) {
        let extra = '';
        try {
          const data = await res.json();
          if (provider === 'openrouter' && data?.data?.usage !== undefined) {
            extra = ` · usage: $${data.data.usage} / limit: ${data.data.limit ?? '∞'}`;
          } else if (provider === 'gemini' && Array.isArray(data?.models)) {
            extra = ` · ${data.models.length} models`;
          } else if (provider === 'openai' && Array.isArray(data?.data)) {
            extra = ` · ${data.data.length} models`;
          }
        } catch {}
        setTestResult({ ok: true, msg: `Key hoạt động tốt${extra}` });
      } else {
        const text = await res.text().catch(() => '');
        const reason =
          res.status === 401 || res.status === 403
            ? 'Key không hợp lệ hoặc không có quyền'
            : res.status === 429
            ? 'Đã vượt rate limit'
            : res.status === 402
            ? 'Hết credit/quota'
            : `HTTP ${res.status}`;
        setTestResult({ ok: false, msg: `${reason}${text ? ` — ${text.slice(0, 120)}` : ''}` });
      }
    } catch (e) {
      setTestResult({ ok: false, msg: `Lỗi mạng: ${(e as Error).message}` });
    } finally {
      setTesting(false);
    }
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

          <Button
            variant="secondary"
            onClick={handleTest}
            disabled={testing}
            className="w-full"
          >
            {testing ? (
              <><Loader2 size={16} className="animate-spin" /> Đang kiểm tra...</>
            ) : (
              <>Kiểm tra key</>
            )}
          </Button>

          {testResult && (
            <div
              className={`flex items-start gap-2 text-xs p-2.5 rounded-lg border ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                  : 'bg-destructive/10 border-destructive/30 text-destructive'
              }`}
            >
              {testResult.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <XCircle size={14} className="mt-0.5 shrink-0" />}
              <span className="break-words">{testResult.msg}</span>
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
