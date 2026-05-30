import { useState } from 'react';
import { ArrowLeft, Globe, Moon, Sun, Monitor, Bell, KeyRound, Trash2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme, Theme } from '@/contexts/ThemeContext';
import { Language } from '@/i18n/translations';

const NOTIF_KEY = 'app_notifications_enabled';

const LANGS: { code: Language; name: string; flag: string }[] = [
  { code: 'vi', name: 'Tiếng Việt', flag: '🇻🇳' },
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'zh', name: '中文', flag: '🇨🇳' },
  { code: 'ko', name: '한국어', flag: '🇰🇷' },
  { code: 'ja', name: '日本語', flag: '🇯🇵' },
  { code: 'th', name: 'ไทย', flag: '🇹🇭' },
];

interface Props { onBack: () => void; }

export const SettingsPage = ({ onBack }: Props) => {
  const { user, signOut } = useAuth();
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [notif, setNotif] = useState<boolean>(() => {
    try { return localStorage.getItem(NOTIF_KEY) !== 'false'; } catch { return true; }
  });

  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  const [delOpen, setDelOpen] = useState(false);
  const [delLoading, setDelLoading] = useState(false);

  const toggleNotif = (v: boolean) => {
    setNotif(v);
    try { localStorage.setItem(NOTIF_KEY, String(v)); } catch {}
    toast.success(v ? 'Đã bật thông báo' : 'Đã tắt thông báo');
  };

  const changePassword = async () => {
    if (newPw.length < 6) return toast.error('Mật khẩu tối thiểu 6 ký tự');
    if (newPw !== confirmPw) return toast.error('Mật khẩu xác nhận không khớp');
    setPwLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPw });
    setPwLoading(false);
    if (error) return toast.error(error.message);
    toast.success('Đổi mật khẩu thành công');
    setPwOpen(false);
    setNewPw(''); setConfirmPw('');
  };

  const deleteAccount = async () => {
    setDelLoading(true);
    try {
      const { error } = await supabase.functions.invoke('delete-account');
      if (error) throw error;
      toast.success('Đã xoá tài khoản');
      await signOut();
      onBack();
    } catch (e: any) {
      toast.error(e?.message || 'Không thể xoá tài khoản');
    } finally {
      setDelLoading(false);
      setDelOpen(false);
    }
  };

  return (
    <div className="pb-24 pt-16 px-4 max-w-md mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="iconSm" onClick={onBack}><ArrowLeft size={20} /></Button>
        <h1 className="font-display font-bold text-xl">Cài đặt</h1>
      </div>

      {/* Language */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Globe size={16} /> Ngôn ngữ
        </div>
        <div className="grid grid-cols-2 gap-2">
          {LANGS.map((l) => (
            <button
              key={l.code}
              onClick={() => setLanguage(l.code)}
              className={`flex items-center gap-2 p-3 rounded-xl border transition-colors text-sm ${
                language === l.code
                  ? 'border-primary bg-primary/10 text-primary font-semibold'
                  : 'border-border bg-card hover:border-primary/30'
              }`}
            >
              <span className="text-lg">{l.flag}</span>
              <span>{l.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Theme */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Moon size={16} /> Giao diện
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { v: 'light' as Theme, label: 'Sáng', Icon: Sun },
            { v: 'dark' as Theme, label: 'Tối', Icon: Moon },
            { v: 'system' as Theme, label: 'Hệ thống', Icon: Monitor },
          ].map(({ v, label, Icon }) => (
            <button
              key={v}
              onClick={() => setTheme(v)}
              className={`flex flex-col items-center gap-1 p-3 rounded-xl border transition-colors ${
                theme === v
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-card hover:border-primary/30'
              }`}
            >
              <Icon size={18} />
              <span className="text-xs font-medium">{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Notifications */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Bell size={16} /> Thông báo
        </div>
        <div className="flex items-center justify-between p-4 rounded-xl bg-card border border-border">
          <div>
            <p className="font-medium text-sm">Bật thông báo</p>
            <p className="text-xs text-muted-foreground">Nhận thông báo về AI, gem, đơn hàng</p>
          </div>
          <Switch checked={notif} onCheckedChange={toggleNotif} />
        </div>
      </section>

      {/* Account */}
      {user && (
        <section className="space-y-3">
          <div className="text-sm font-semibold text-muted-foreground">Tài khoản</div>
          <button
            onClick={() => setPwOpen(true)}
            className="w-full flex items-center gap-3 p-4 rounded-xl bg-card border border-border hover:border-primary/50"
          >
            <KeyRound size={18} className="text-muted-foreground" />
            <span className="flex-1 text-left text-sm font-medium">Đổi mật khẩu</span>
          </button>
          <button
            onClick={() => setDelOpen(true)}
            className="w-full flex items-center gap-3 p-4 rounded-xl bg-card border border-destructive/30 hover:bg-destructive/5 text-destructive"
          >
            <Trash2 size={18} />
            <span className="flex-1 text-left text-sm font-medium">Xoá tài khoản</span>
          </button>
        </section>
      )}

      {/* Change password dialog */}
      <Dialog open={pwOpen} onOpenChange={setPwOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Đổi mật khẩu</DialogTitle>
            <DialogDescription>Nhập mật khẩu mới (tối thiểu 6 ký tự).</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="np">Mật khẩu mới</Label>
              <Input id="np" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cp">Xác nhận mật khẩu</Label>
              <Input id="cp" type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPwOpen(false)}>Huỷ</Button>
            <Button onClick={changePassword} disabled={pwLoading}>
              {pwLoading && <Loader2 size={16} className="animate-spin" />} Cập nhật
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete account */}
      <AlertDialog open={delOpen} onOpenChange={setDelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá tài khoản vĩnh viễn?</AlertDialogTitle>
            <AlertDialogDescription>
              Toàn bộ dữ liệu (lịch sử thử đồ, gems, tủ đồ, outfit) sẽ bị xoá và không thể khôi phục.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={delLoading}>Huỷ</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); deleteAccount(); }}
              disabled={delLoading}
              className="bg-destructive hover:bg-destructive/90"
            >
              {delLoading && <Loader2 size={16} className="animate-spin" />} Xoá tài khoản
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
