import { useEffect, useState } from 'react';
import { Eye, EyeOff, Key, Trash2, Save, ArrowLeft, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

type Provider = 'openai' | 'gemini' | 'anthropic' | 'openrouter';

interface ProviderConfig {
  id: Provider;
  label: string;
  placeholder: string;
  helpUrl: string;
  prefix?: string;
  description?: string;
}

const PROVIDERS: ProviderConfig[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    placeholder: 'sk-...',
    helpUrl: 'https://platform.openai.com/api-keys',
    prefix: 'sk-',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    placeholder: 'AIza...',
    helpUrl: 'https://aistudio.google.com/app/apikey',
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    placeholder: 'sk-ant-...',
    helpUrl: 'https://console.anthropic.com/settings/keys',
    prefix: 'sk-ant-',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    placeholder: 'sk-or-...',
    helpUrl: 'https://openrouter.ai/keys',
    prefix: 'sk-or-',
    description: 'Truy cập GPT, Claude, Llama, Mistral... qua một key duy nhất.',
  },
];

const maskKey = (key: string) => {
  if (!key) return '';
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 4)}${'•'.repeat(Math.max(8, key.length - 8))}${key.slice(-4)}`;
};

interface SettingsPageProps {
  onBack?: () => void;
}

export const SettingsPage = ({ onBack }: SettingsPageProps) => {
  const { user } = useAuth();
  const [keys, setKeys] = useState<Record<Provider, string>>({
    openai: '',
    gemini: '',
    anthropic: '',
    openrouter: '',
  });
  const [savedKeys, setSavedKeys] = useState<Record<Provider, string>>({
    openai: '',
    gemini: '',
    anthropic: '',
    openrouter: '',
  });
  const [showKey, setShowKey] = useState<Record<Provider, boolean>>({
    openai: false,
    gemini: false,
    anthropic: false,
    openrouter: false,
  });
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<Provider | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    (async () => {
      const { data, error } = await supabase
        .from('user_ai_keys')
        .select('provider, api_key')
        .eq('user_id', user.id);
      if (!error && data) {
        const next = { openai: '', gemini: '', anthropic: '', openrouter: '' } as Record<Provider, string>;
        data.forEach((row: any) => {
          next[row.provider as Provider] = row.api_key;
        });
        setKeys(next);
        setSavedKeys(next);
      }
      setLoading(false);
    })();
  }, [user]);

  const handleSave = async (provider: Provider) => {
    if (!user) return;
    const value = keys[provider].trim();
    if (!value) {
      toast.error('Vui lòng nhập API key');
      return;
    }
    setSavingId(provider);
    const { error } = await supabase
      .from('user_ai_keys')
      .upsert(
        { user_id: user.id, provider, api_key: value },
        { onConflict: 'user_id,provider' },
      );
    setSavingId(null);
    if (error) {
      toast.error('Lưu thất bại: ' + error.message);
      return;
    }
    setSavedKeys((p) => ({ ...p, [provider]: value }));
    toast.success(`Đã lưu API key ${PROVIDERS.find((p) => p.id === provider)?.label}`);
  };

  const handleDelete = async (provider: Provider) => {
    if (!user) return;
    const { error } = await supabase
      .from('user_ai_keys')
      .delete()
      .eq('user_id', user.id)
      .eq('provider', provider);
    if (error) {
      toast.error('Xoá thất bại: ' + error.message);
      return;
    }
    setKeys((p) => ({ ...p, [provider]: '' }));
    setSavedKeys((p) => ({ ...p, [provider]: '' }));
    toast.success('Đã xoá API key');
  };

  if (!user) {
    return (
      <div className="pb-24 pt-20 px-4 max-w-md mx-auto text-center">
        <p className="text-muted-foreground font-display italic">
          Vui lòng đăng nhập để quản lý API key.
        </p>
      </div>
    );
  }

  return (
    <div className="pb-24 pt-20 px-4 max-w-md mx-auto space-y-6">
      <div className="flex items-center gap-3">
        {onBack && (
          <Button variant="ghost" size="iconSm" onClick={onBack}>
            <ArrowLeft size={18} />
          </Button>
        )}
        <div>
          <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
            Settings
          </p>
          <h1 className="font-display text-2xl italic font-semibold leading-tight">
            API Keys
          </h1>
        </div>
      </div>

      <div className="border-t border-foreground/20" />

      <p className="text-sm text-muted-foreground leading-relaxed">
        Nhập API key riêng của bạn để dùng thay cho key mặc định. Key được lưu trữ
        an toàn và chỉ tài khoản của bạn truy cập được.
      </p>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin w-6 h-6 border-2 border-foreground border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="space-y-5">
          {PROVIDERS.map((p) => {
            const hasSaved = !!savedKeys[p.id];
            const isDirty = keys[p.id] !== savedKeys[p.id];
            const isShown = showKey[p.id];
            return (
              <div
                key={p.id}
                className="border border-border bg-card p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Key size={16} className="text-foreground" />
                    <Label className="font-display text-base font-semibold">
                      {p.label}
                    </Label>
                    {hasSaved && (
                      <span className="text-[9px] uppercase tracking-[0.2em] bg-foreground text-background px-1.5 py-0.5">
                        Đã lưu
                      </span>
                    )}
                  </div>
                  <a
                    href={p.helpUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    Lấy key <ExternalLink size={10} />
                  </a>
                </div>

                <div className="relative">
                  <Input
                    type={isShown ? 'text' : 'password'}
                    value={isShown ? keys[p.id] : keys[p.id] ? maskKey(keys[p.id]) : ''}
                    placeholder={p.placeholder}
                    onChange={(e) =>
                      setKeys((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    onFocus={() =>
                      setShowKey((prev) => ({ ...prev, [p.id]: true }))
                    }
                    className="pr-10 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowKey((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                  >
                    {isShown ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={() => handleSave(p.id)}
                    disabled={!isDirty || savingId === p.id || !keys[p.id]}
                    className="flex-1 text-[10px] uppercase tracking-[0.25em]"
                    size="sm"
                  >
                    <Save size={14} />
                    {savingId === p.id ? 'Đang lưu...' : 'Lưu'}
                  </Button>
                  {hasSaved && (
                    <Button
                      onClick={() => handleDelete(p.id)}
                      variant="outline"
                      size="sm"
                      className="text-destructive border-destructive/30 hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <Trash2 size={14} />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground leading-relaxed">
        Lưu ý: API key được lưu trong cơ sở dữ liệu bảo mật, chỉ tài khoản bạn
        truy cập được. Không chia sẻ key với người khác.
      </p>
    </div>
  );
};
