import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAISettings, type AIProvider, type AIProfile } from '@/hooks/useAISettings';
import { toast } from 'sonner';
import { Eye, EyeOff, KeyRound, Loader2, CheckCircle2, XCircle, Plus, Trash2, Check } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PROVIDER_LABEL: Record<AIProvider, string> = {
  lovable: 'Lovable AI',
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  replicate: 'Replicate',
};

const newId = () => `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function testProfile(p: AIProfile): Promise<{ ok: boolean; msg: string }> {
  const key = p.apiKey.trim();
  if (p.provider !== 'lovable' && !key) return { ok: false, msg: 'Thiếu API key' };

  // Replicate chặn CORS từ trình duyệt → chỉ kiểm tra định dạng key
  if (p.provider === 'replicate') {
    return /^r8_[A-Za-z0-9]{20,}$/.test(key)
      ? { ok: true, msg: 'Định dạng hợp lệ (Replicate không cho test CORS)' }
      : { ok: false, msg: 'Key Replicate phải bắt đầu bằng r8_' };
  }

  try {
    let res: Response;
    if (p.provider === 'lovable') {
      res = await fetch('https://ai.gateway.lovable.dev/v1/models');
    } else if (p.provider === 'gemini') {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    } else if (p.provider === 'openai') {
      res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
    } else {
      res = await fetch('https://openrouter.ai/api/v1/auth/key', { headers: { Authorization: `Bearer ${key}` } });
    }
    if (res.ok) {
      let extra = '';
      try {
        const data = await res.json();
        if (p.provider === 'openrouter' && data?.data?.usage !== undefined) {
          extra = ` · usage $${data.data.usage} / limit ${data.data.limit ?? '∞'}`;
        }
      } catch {}
      return { ok: true, msg: `OK${extra}` };
    }
    const text = await res.text().catch(() => '');
    const reason =
      res.status === 401 || res.status === 403 ? 'Key không hợp lệ'
      : res.status === 429 ? 'Rate limit'
      : res.status === 402 ? 'Hết credit'
      : `HTTP ${res.status}`;
    return { ok: false, msg: `${reason}${text ? ` — ${text.slice(0, 80)}` : ''}` };
  } catch (e) {
    return { ok: false, msg: `Lỗi mạng: ${(e as Error).message}` };
  }
}

const ProfileEditor = ({
  profile,
  isActive,
  onSetActive,
  onChange,
  onRemove,
}: {
  profile: AIProfile;
  isActive: boolean;
  onSetActive: () => void;
  onChange: (p: AIProfile) => void;
  onRemove?: () => void;
}) => {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleTest = async () => {
    setTesting(true);
    setResult(null);
    setResult(await testProfile(profile));
    setTesting(false);
  };

  const keyPh =
    profile.provider === 'gemini' ? 'AIza...' :
    profile.provider === 'openai' ? 'sk-...' :
    profile.provider === 'openrouter' ? 'sk-or-...' :
    profile.provider === 'replicate' ? 'r8_...' : '';

  return (
    <div className={`rounded-lg border p-3 space-y-2 ${isActive ? 'border-primary bg-primary/5' : 'border-border'}`}>
      <div className="flex items-center gap-2">
        <Input
          value={profile.name}
          onChange={(e) => onChange({ ...profile, name: e.target.value })}
          className="h-8 text-sm font-medium"
          placeholder="Tên cấu hình"
        />
        <Switch
          checked={profile.enabled}
          onCheckedChange={(v) => onChange({ ...profile, enabled: v })}
          aria-label="Bật/tắt"
        />
        {onRemove && (
          <Button size="icon" variant="ghost" onClick={onRemove} className="h-8 w-8 text-destructive">
            <Trash2 size={14} />
          </Button>
        )}
      </div>

      {profile.provider !== 'lovable' && (
        <>
          <select
            value={profile.provider}
            onChange={(e) => onChange({ ...profile, provider: e.target.value as AIProvider, model: '' })}
            className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
          >
            <option value="gemini">Gemini</option>
            <option value="openrouter">OpenRouter</option>
            <option value="openai">OpenAI</option>
            <option value="replicate">Replicate</option>
          </select>
          <div className="relative">
            <Input
              type={showKey ? 'text' : 'password'}
              value={profile.apiKey}
              onChange={(e) => onChange({ ...profile, apiKey: e.target.value })}
              placeholder={keyPh}
              className="h-8 text-xs pr-8"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Hệ thống tự chọn model phù hợp theo từng tác vụ (phân tích / tạo ảnh) để tối ưu chi phí.
          </p>
        </>
      )}


      {profile.provider === 'lovable' && (
        <p className="text-xs text-muted-foreground">Dùng credits hệ thống, không cần key.</p>
      )}

      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={handleTest} disabled={testing} className="h-7 text-xs">
          {testing ? <Loader2 size={12} className="animate-spin" /> : 'Test'}
        </Button>
        <Button
          size="sm"
          variant={isActive ? 'default' : 'outline'}
          onClick={onSetActive}
          className="h-7 text-xs"
        >
          {isActive ? <><Check size={12} /> Đang dùng</> : 'Chọn'}
        </Button>
        {result && (
          <span className={`text-xs flex items-center gap-1 ${result.ok ? 'text-emerald-500' : 'text-destructive'}`}>
            {result.ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
            <span className="truncate max-w-[160px]">{result.msg}</span>
          </span>
        )}
      </div>
    </div>
  );
};

export const AISettingsDialog = ({ open, onOpenChange }: Props) => {
  const { state, upsertProfile, removeProfile, setActive, setRotate, reset } = useAISettings();

  const rotatablePool = state.profiles.filter((p) => p.enabled && p.provider !== 'lovable' && p.apiKey.trim());

  const handleAdd = () => {
    const p: AIProfile = {
      id: newId(),
      name: `Key #${state.profiles.length}`,
      provider: 'openrouter',
      apiKey: '',
      model: '',
      enabled: true,
    };
    upsertProfile(p);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound size={18} /> Cài đặt AI
          </DialogTitle>
          <DialogDescription>
            Lưu nhiều API key và luân chuyển sử dụng. Key được lưu cục bộ trên thiết bị này.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <div className="text-sm font-medium">Luân chuyển key</div>
              <div className="text-xs text-muted-foreground">
                Lần lượt dùng {rotatablePool.length} key đang bật cho mỗi lần gọi.
              </div>
            </div>
            <Switch
              checked={state.rotate}
              onCheckedChange={setRotate}
              disabled={rotatablePool.length < 2}
            />
          </div>

          <div className="space-y-2">
            {state.profiles.map((p) => (
              <ProfileEditor
                key={p.id}
                profile={p}
                isActive={!state.rotate && state.activeId === p.id}
                onSetActive={() => setActive(p.id)}
                onChange={(np) => upsertProfile(np)}
                onRemove={p.id === 'lovable-default' ? undefined : () => removeProfile(p.id)}
              />
            ))}
          </div>

          <Button variant="outline" onClick={handleAdd} className="w-full">
            <Plus size={16} /> Thêm cấu hình
          </Button>

          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={() => { reset(); toast.success('Đã khôi phục mặc định'); }} className="flex-1">
              Khôi phục mặc định
            </Button>
            <Button onClick={() => { toast.success('Đã lưu'); onOpenChange(false); }} className="flex-1">
              Xong
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
