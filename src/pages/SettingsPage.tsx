import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Globe, Moon, Sun, Monitor, Bell, KeyRound, Trash2, Loader2,
  User as UserIcon, Camera, Lock, Shield, Sparkles, Gem, ShoppingBag, Heart,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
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

const NOTIF_KEYS = {
  master: 'notif_enabled',
  ai: 'notif_ai',
  gems: 'notif_gems',
  social: 'notif_social',
  orders: 'notif_orders',
} as const;

const PRIVACY_KEYS = {
  privateOutfits: 'privacy_private_outfits',
  hideHistory: 'privacy_hide_history',
  allowComments: 'privacy_allow_comments',
  showOnline: 'privacy_show_online',
} as const;

const LANGS: { code: Language; name: string; flag: string }[] = [
  { code: 'vi', name: 'Tiếng Việt', flag: '🇻🇳' },
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'zh', name: '中文', flag: '🇨🇳' },
  { code: 'ko', name: '한국어', flag: '🇰🇷' },
  { code: 'ja', name: '日本語', flag: '🇯🇵' },
  { code: 'th', name: 'ไทย', flag: '🇹🇭' },
];

const getBool = (k: string, def = true) => {
  try { const v = localStorage.getItem(k); return v === null ? def : v !== 'false'; } catch { return def; }
};
const setBool = (k: string, v: boolean) => { try { localStorage.setItem(k, String(v)); } catch {} };

interface Props { onBack: () => void; }

export const SettingsPage = ({ onBack }: Props) => {
  const { user, signOut } = useAuth();
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();

  // Profile
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAvatar, setEditAvatar] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Notifications
  const [notif, setNotif] = useState(() => getBool(NOTIF_KEYS.master, true));
  const [notifAi, setNotifAi] = useState(() => getBool(NOTIF_KEYS.ai, true));
  const [notifGems, setNotifGems] = useState(() => getBool(NOTIF_KEYS.gems, true));
  const [notifSocial, setNotifSocial] = useState(() => getBool(NOTIF_KEYS.social, true));
  const [notifOrders, setNotifOrders] = useState(() => getBool(NOTIF_KEYS.orders, true));

  // Privacy
  const [privOutfits, setPrivOutfits] = useState(() => getBool(PRIVACY_KEYS.privateOutfits, false));
  const [hideHistory, setHideHistory] = useState(() => getBool(PRIVACY_KEYS.hideHistory, false));
  const [allowComments, setAllowComments] = useState(() => getBool(PRIVACY_KEYS.allowComments, true));
  const [showOnline, setShowOnline] = useState(() => getBool(PRIVACY_KEYS.showOnline, true));

  // Password
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  // Delete
  const [delOpen, setDelOpen] = useState(false);
  const [delLoading, setDelLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setDisplayName(data.display_name || '');
          setAvatarUrl(data.avatar_url || null);
        }
      });
  }, [user]);

  const openEdit = () => {
    setEditName(displayName);
    setEditAvatar(avatarUrl);
    setEditOpen(true);
  };

  const handleAvatarPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('Ảnh tối đa 5MB');
    setUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `avatars/${user.id}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('try-on-images').upload(path, file, {
        cacheControl: '3600', upsert: true,
      });
      if (error) throw error;
      const { data } = supabase.storage.from('try-on-images').getPublicUrl(path);
      setEditAvatar(data.publicUrl);
      toast.success('Đã tải ảnh lên');
    } catch (err: any) {
      toast.error(err?.message || 'Tải ảnh thất bại');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const saveProfile = async () => {
    if (!user) return;
    if (!editName.trim()) return toast.error('Tên hiển thị không được trống');
    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: editName.trim(), avatar_url: editAvatar })
      .eq('user_id', user.id);
    setSavingProfile(false);
    if (error) return toast.error(error.message);
    setDisplayName(editName.trim());
    setAvatarUrl(editAvatar);
    toast.success('Đã cập nhật hồ sơ');
    setEditOpen(false);
  };

  const toggleMaster = (v: boolean) => { setNotif(v); setBool(NOTIF_KEYS.master, v); toast.success(v ? 'Đã bật thông báo' : 'Đã tắt thông báo'); };
  const toggleNotif = (k: keyof typeof NOTIF_KEYS, v: boolean, setter: (b: boolean) => void) => { setter(v); setBool(NOTIF_KEYS[k], v); };
  const togglePriv = (k: keyof typeof PRIVACY_KEYS, v: boolean, setter: (b: boolean) => void) => { setter(v); setBool(PRIVACY_KEYS[k], v); };

  const changePassword = async () => {
    if (newPw.length < 6) return toast.error('Mật khẩu tối thiểu 6 ký tự');
    if (newPw !== confirmPw) return toast.error('Mật khẩu xác nhận không khớp');
    setPwLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPw });
    setPwLoading(false);
    if (error) return toast.error(error.message);
    toast.success('Đổi mật khẩu thành công');
    setPwOpen(false); setNewPw(''); setConfirmPw('');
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
      setDelLoading(false); setDelOpen(false);
    }
  };

  const SectionTitle = ({ icon: Icon, children }: any) => (
    <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
      <Icon size={16} /> {children}
    </div>
  );

  const Row = ({ title, desc, checked, onChange, disabled }: { title: string; desc?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
    <div className={`flex items-center justify-between p-4 rounded-xl bg-card border border-border ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex-1 pr-3">
        <p className="font-medium text-sm">{title}</p>
        {desc && <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );

  return (
    <div className="pb-24 pt-16 px-4 max-w-md mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="iconSm" onClick={onBack}><ArrowLeft size={20} /></Button>
        <h1 className="font-display font-bold text-xl">Cài đặt</h1>
      </div>

      {/* Profile */}
      {user && (
        <section className="space-y-3">
          <SectionTitle icon={UserIcon}>Hồ sơ</SectionTitle>
          <button
            onClick={openEdit}
            className="w-full flex items-center gap-3 p-4 rounded-xl bg-card border border-border hover:border-primary/50 transition-colors"
          >
            <div className="w-12 h-12 rounded-full gradient-primary flex items-center justify-center overflow-hidden shrink-0">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <UserIcon size={22} className="text-primary-foreground" />
              )}
            </div>
            <div className="flex-1 text-left min-w-0">
              <p className="font-semibold text-sm truncate">{displayName || user.email?.split('@')[0]}</p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            </div>
            <span className="text-xs text-primary font-medium">Chỉnh sửa</span>
          </button>
        </section>
      )}

      {/* Language */}
      <section className="space-y-3">
        <SectionTitle icon={Globe}>Ngôn ngữ</SectionTitle>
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
        <SectionTitle icon={Moon}>Giao diện</SectionTitle>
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
        <SectionTitle icon={Bell}>Thông báo</SectionTitle>
        <Row
          title="Bật tất cả thông báo"
          desc="Tổng quát cho mọi loại thông báo"
          checked={notif}
          onChange={toggleMaster}
        />
        <div className="space-y-2 pl-2 border-l-2 border-border ml-2">
          <Row
            title="Hoàn thành AI"
            desc="Khi quá trình thử đồ / chỉnh ảnh xong"
            checked={notifAi}
            onChange={(v) => toggleNotif('ai', v, setNotifAi)}
            disabled={!notif}
          />
          <Row
            title="Gem & nạp tiền"
            desc="Cập nhật số dư gem, ưu đãi nạp"
            checked={notifGems}
            onChange={(v) => toggleNotif('gems', v, setNotifGems)}
            disabled={!notif}
          />
          <Row
            title="Tương tác xã hội"
            desc="Tym, bình luận, theo dõi outfit của bạn"
            checked={notifSocial}
            onChange={(v) => toggleNotif('social', v, setNotifSocial)}
            disabled={!notif}
          />
          <Row
            title="Đơn hàng quần áo"
            desc="Khi item bạn lưu giảm giá hoặc cập nhật"
            checked={notifOrders}
            onChange={(v) => toggleNotif('orders', v, setNotifOrders)}
            disabled={!notif}
          />
        </div>
      </section>

      {/* Privacy */}
      <section className="space-y-3">
        <SectionTitle icon={Shield}>Quyền riêng tư</SectionTitle>
        <Row
          title="Ẩn outfit khỏi feed công khai"
          desc="Outfit mới sẽ mặc định chỉ mình bạn xem"
          checked={privOutfits}
          onChange={(v) => togglePriv('privateOutfits', v, setPrivOutfits)}
        />
        <Row
          title="Ẩn lịch sử thử đồ"
          desc="Không hiển thị lịch sử trên hồ sơ"
          checked={hideHistory}
          onChange={(v) => togglePriv('hideHistory', v, setHideHistory)}
        />
        <Row
          title="Cho phép bình luận"
          desc="Người khác có thể bình luận outfit của bạn"
          checked={allowComments}
          onChange={(v) => togglePriv('allowComments', v, setAllowComments)}
        />
        <Row
          title="Hiển thị trạng thái hoạt động"
          desc="Cho phép người khác thấy khi bạn online"
          checked={showOnline}
          onChange={(v) => togglePriv('showOnline', v, setShowOnline)}
        />
      </section>

      {/* Account */}
      {user && (
        <section className="space-y-3">
          <SectionTitle icon={Lock}>Tài khoản</SectionTitle>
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

      {/* Edit profile dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Chỉnh sửa hồ sơ</DialogTitle>
            <DialogDescription>Cập nhật ảnh đại diện và tên hiển thị.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-3">
              <div className="relative">
                <div className="w-24 h-24 rounded-full gradient-primary flex items-center justify-center overflow-hidden shadow-glow">
                  {editAvatar ? (
                    <img src={editAvatar} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon size={36} className="text-primary-foreground" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-primary text-primary-foreground border-2 border-background flex items-center justify-center shadow-soft hover:scale-110 transition-transform disabled:opacity-50"
                >
                  {uploadingAvatar ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                </button>
                <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleAvatarPick} />
              </div>
              {editAvatar && (
                <button
                  type="button"
                  onClick={() => setEditAvatar(null)}
                  className="text-xs text-destructive hover:underline"
                >
                  Xoá ảnh đại diện
                </button>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="dn">Tên hiển thị</Label>
              <Input id="dn" value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Tên của bạn" maxLength={50} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input value={user?.email || ''} disabled />
              <p className="text-[11px] text-muted-foreground">Email không thể thay đổi</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>Huỷ</Button>
            <Button onClick={saveProfile} disabled={savingProfile || uploadingAvatar}>
              {savingProfile && <Loader2 size={16} className="animate-spin" />} Lưu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
