import { useState, useRef, useEffect, useCallback } from 'react';
import { Upload, ImagePlus, Sparkles, X, RotateCcw, Save, Share2, Camera, AlertTriangle, ChevronRight, Crop, Clipboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AIProgressBar } from './AIProgressBar';
import { LoginRequiredDialog } from '@/components/auth/LoginRequiredDialog';
import { ShareOutfitDialog } from '@/components/outfit/ShareOutfitDialog';
import { ImageCropDialog } from './ImageCropDialog';
import { InsufficientGemsDialog } from '@/components/gems/InsufficientGemsDialog';
import { BuyGemsDialog } from '@/components/gems/BuyGemsDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAITryOn } from '@/hooks/useAITryOn';
import { useTryOnHistory } from '@/hooks/useTryOnHistory';
import { useUserGems } from '@/hooks/useUserGems';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { getAIHeaders } from '@/hooks/useAISettings';

const BODY_IMAGE_STORAGE_KEY = 'tryon_body_image';

interface ImageAnalysis {
  suitable: boolean;
  reason?: string;
  peopleCount: number;
  hasTextOverlay: boolean;
  hasComplexBackground: boolean;
  isBannerOrAd: boolean;
  suggestions: string[];
}

export const OutfitTransferMode = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const { processOutfitTransfer, isProcessing, progress, updateProgress, cancelProcessing, clearResult } = useOutfitTransferAI();
  const { saveTryOnResult } = useTryOnHistory();
  const { balance, hasEnoughGems, deductGems, refundGems } = useUserGems();

  const [bodyImage, setBodyImage] = useState<string | undefined>(() => {
    try {
      return localStorage.getItem(BODY_IMAGE_STORAGE_KEY) || undefined;
    } catch {
      return undefined;
    }
  });
  const [modelImage, setModelImage] = useState<string | undefined>();
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [isResultSaved, setIsResultSaved] = useState(false);
  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [modelAnalysis, setModelAnalysis] = useState<ImageAnalysis | null>(null);
  const [showWarning, setShowWarning] = useState(false);
  const [rawModelImage, setRawModelImage] = useState<string | undefined>();
  const [showCropDialog, setShowCropDialog] = useState(false);
  const [showInsufficientGems, setShowInsufficientGems] = useState(false);
  const [showBuyGems, setShowBuyGems] = useState(false);
  const [includeHairstyle, setIncludeHairstyle] = useState(false);
  const [includeHat, setIncludeHat] = useState(false);
  const [hatOnly, setHatOnly] = useState(false);
  const [eyeLockStrict, setEyeLockStrict] = useState(true);
  const [autoRetryOnEyeFail, setAutoRetryOnEyeFail] = useState(true);

  const bodyInputRef = useRef<HTMLInputElement>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = (
    setter: (v: string) => void,
    storageKey?: string,
    isModel?: boolean
  ) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const result = ev.target?.result as string;
      if (isModel) {
        // Open crop dialog first for model images
        setRawModelImage(result);
        setShowCropDialog(true);
      } else {
        setter(result);
        if (storageKey) {
          try { localStorage.setItem(storageKey, result); } catch {}
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCropComplete = async (croppedImage: string) => {
    setModelImage(croppedImage);
    setShowCropDialog(false);
    setRawModelImage(undefined);
    setModelAnalysis(null);
    setShowWarning(false);
    await analyzeModelImage(croppedImage);
  };

  const handleRecrop = () => {
    if (modelImage) {
      // Use the original raw image if available, otherwise the current model image
      setRawModelImage(rawModelImage || modelImage);
      setShowCropDialog(true);
    }
  };

  // Process image from File (shared by paste, drop, upload)
  const processModelFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      setRawModelImage(result);
      setShowCropDialog(true);
    };
    reader.readAsDataURL(file);
  }, []);

  // Clipboard paste handler (Ctrl+V / Cmd+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      // Only handle if not in result/processing view
      if (resultImage || isProcessing) return;

      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) {
            toast.info('Đã dán ảnh từ clipboard');
            processModelFile(file);
          }
          return;
        }
      }
    };

    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [resultImage, isProcessing, processModelFile]);

  // Drag-and-drop state
  const [isDraggingModel, setIsDraggingModel] = useState(false);
  const [isDraggingBody, setIsDraggingBody] = useState(false);

  const handleDragOver = (e: React.DragEvent, type: 'model' | 'body') => {
    e.preventDefault();
    e.stopPropagation();
    if (type === 'model') setIsDraggingModel(true);
    else setIsDraggingBody(true);
  };

  const handleDragLeave = (e: React.DragEvent, type: 'model' | 'body') => {
    e.preventDefault();
    e.stopPropagation();
    if (type === 'model') setIsDraggingModel(false);
    else setIsDraggingBody(false);
  };

  const handleDrop = (e: React.DragEvent, type: 'model' | 'body') => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingModel(false);
    setIsDraggingBody(false);

    // Check for files first (dragged from desktop or another tab)
    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type.startsWith('image/')) {
      if (type === 'model') {
        processModelFile(files[0]);
      } else {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const result = ev.target?.result as string;
          setBodyImage(result);
          try { localStorage.setItem(BODY_IMAGE_STORAGE_KEY, result); } catch {}
        };
        reader.readAsDataURL(files[0]);
      }
      toast.info('Đã nhận ảnh kéo thả');
      return;
    }

    // Check for image URL from browser drag
    const html = e.dataTransfer.getData('text/html');
    const imgMatch = html?.match(/<img[^>]+src="([^"]+)"/);
    if (imgMatch?.[1]) {
      const imgUrl = imgMatch[1];
      // Load from URL via canvas to get base64
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')?.drawImage(img, 0, 0);
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          if (type === 'model') {
            setRawModelImage(dataUrl);
            setShowCropDialog(true);
          } else {
            setBodyImage(dataUrl);
            try { localStorage.setItem(BODY_IMAGE_STORAGE_KEY, dataUrl); } catch {}
          }
          toast.info('Đã nhận ảnh kéo thả');
        } catch {
          toast.error('Không thể tải ảnh này (CORS). Hãy thử copy & paste thay vì kéo thả.');
        }
      };
      img.onerror = () => {
        toast.error('Không thể tải ảnh. Hãy thử lưu ảnh về máy rồi upload.');
      };
      img.src = imgUrl;
      return;
    }
  };

  const analyzeModelImage = async (imageData: string) => {
    setIsAnalyzing(true);
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.functions.invoke('analyze-model-image', {
        body: { imageData },
        headers: getAIHeaders(),
      });

      if (error) {
        console.error('Analysis error:', error);
        setModelAnalysis(null);
        return;
      }

      const analysis = data as ImageAnalysis;
      setModelAnalysis(analysis);

      if (!analysis.suitable) {
        setShowWarning(true);
      }
    } catch (err) {
      console.error('Analysis failed:', err);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTransfer = async () => {
    if (!user) {
      setShowLoginDialog(true);
      return;
    }
    if (!bodyImage || !modelImage) {
      toast.error('Vui lòng upload cả ảnh người mẫu và ảnh của bạn');
      return;
    }

    // If analysis says not suitable and user hasn't dismissed warning, show it
    if (modelAnalysis && !modelAnalysis.suitable && showWarning) {
      return;
    }

    // Check gems
    if (!hasEnoughGems('transfer')) {
      setShowInsufficientGems(true);
      return;
    }

    // Deduct gems first
    const deducted = await deductGems('transfer');
    if (!deducted) {
      setShowInsufficientGems(true);
      return;
    }

    setShowWarning(false);
    updateProgress('compressing', 5, 'Đang nén hình ảnh...');
    const { compressImageForAI } = await import('@/utils/imageCompression');

    const [compressedBody, compressedModel] = await Promise.all([
      compressImageForAI(bodyImage, 1024, 1024, 0.85),
      compressImageForAI(modelImage, 1024, 1024, 0.85),
    ]);

    const result = await processOutfitTransfer(compressedBody, compressedModel, { includeHairstyle, includeHat: hatOnly ? true : includeHat, hatOnly, eyeLockStrict, autoRetryOnEyeFail });

    if (result?.success && result.generatedImage) {
      setResultImage(result.generatedImage);
      setIsResultSaved(false);

      if (user) {
        const saved = await saveTryOnResult(
          user.id,
          bodyImage,
          result.generatedImage,
          [{ name: 'Outfit từ người mẫu', imageUrl: modelImage }]
        );
        if (saved) setIsResultSaved(true);
      }
    } else {
      // AI failed - refund gems
      await refundGems('transfer');
      toast.info('Đã hoàn lại gems do xử lý thất bại');
    }
  };

  const handleForceTransfer = async () => {
    setShowWarning(false);
    setModelAnalysis(prev => prev ? { ...prev, suitable: true } : null);
    // Small delay then trigger transfer
    setTimeout(() => {
      handleTransfer();
    }, 100);
  };

  const handleReset = () => {
    setResultImage(null);
    setIsResultSaved(false);
    setModelAnalysis(null);
    setShowWarning(false);
    clearResult();
  };

  const handleSave = async () => {
    if (!user) { setShowLoginDialog(true); return; }
    if (!bodyImage || !resultImage || !modelImage) return;
    if (isResultSaved) { toast.info('Đã lưu rồi!'); return; }

    const saved = await saveTryOnResult(
      user.id,
      bodyImage,
      resultImage,
      [{ name: 'Outfit từ người mẫu', imageUrl: modelImage }]
    );
    if (saved) setIsResultSaved(true);
  };

  // Result view
  if (resultImage) {
    return (
      <div className="relative w-full max-w-md mx-auto animate-fade-in">
        <div className="relative rounded-2xl overflow-hidden shadow-lg border border-border">
          <img src={resultImage} alt="Result" className="w-full object-contain max-h-[70vh]" />
          <button
            onClick={handleReset}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Action buttons */}
        <div className="fixed bottom-24 right-4 flex flex-col gap-2 z-30">
          <button onClick={handleReset} className="w-12 h-12 rounded-full bg-card/80 backdrop-blur-md border border-border shadow-lg flex items-center justify-center text-foreground hover:bg-card transition-colors">
            <RotateCcw size={20} />
          </button>
          <button onClick={handleSave} className={cn("w-12 h-12 rounded-full backdrop-blur-md border shadow-lg flex items-center justify-center transition-colors", isResultSaved ? "bg-primary/20 border-primary text-primary" : "bg-card/80 border-border text-foreground hover:bg-card")}>
            <Save size={20} />
          </button>
          <button onClick={() => setShowShareDialog(true)} className="w-12 h-12 rounded-full bg-card/80 backdrop-blur-md border border-border shadow-lg flex items-center justify-center text-foreground hover:bg-card transition-colors">
            <Share2 size={20} />
          </button>
        </div>

        {resultImage && (
          <ShareOutfitDialog
            open={showShareDialog}
            onOpenChange={setShowShareDialog}
            imageUrl={resultImage}
            title="Outfit Transfer Result"
          />
        )}
      </div>
    );
  }

  // Processing view
  if (isProcessing) {
    return (
      <div className="w-full max-w-md mx-auto">
        <AIProgressBar progress={progress} isVisible={true} onCancel={cancelProcessing} />
      </div>
    );
  }

  // Upload view
  return (
    <div className="w-full max-w-md mx-auto space-y-6 animate-fade-in">
      <div className="text-center space-y-2">
        <h3 className="font-display font-bold text-lg text-foreground">
          Thử nguyên outfit từ người mẫu
        </h3>
        <p className="text-sm text-muted-foreground">
          Upload ảnh người mẫu và ảnh bạn, AI sẽ chuyển outfit sang
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Model image */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Ảnh người mẫu
          </label>
          <div
            onClick={() => modelInputRef.current?.click()}
            onDragOver={(e) => handleDragOver(e, 'model')}
            onDragLeave={(e) => handleDragLeave(e, 'model')}
            onDrop={(e) => handleDrop(e, 'model')}
            className={cn(
              "aspect-[3/4] rounded-2xl border-2 border-dashed cursor-pointer transition-all duration-300 overflow-hidden flex items-center justify-center",
              isDraggingModel
                ? "border-primary bg-primary/10 scale-[1.02]"
                : modelImage
                  ? modelAnalysis && !modelAnalysis.suitable
                    ? "border-destructive/50 hover:border-destructive"
                    : "border-primary/50 hover:border-primary"
                  : "border-border hover:border-primary/50 bg-muted/30"
            )}
          >
            {modelImage ? (
              <div className="relative w-full h-full group">
                <img src={modelImage} alt="Model" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center gap-2">
                  <Camera size={20} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                {/* Re-crop button */}
                <button
                  onClick={(e) => { e.stopPropagation(); handleRecrop(); }}
                  className="absolute bottom-2 left-2 px-2 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-white text-[10px] font-medium flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/80"
                >
                  <Crop size={12} /> Cắt lại
                </button>
                {isAnalyzing && (
                  <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center">
                    <div className="text-center space-y-2">
                      <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto" />
                      <p className="text-xs text-white font-medium">Đang phân tích...</p>
                    </div>
                  </div>
                )}
                {modelAnalysis && !modelAnalysis.suitable && !isAnalyzing && (
                  <div className="absolute top-2 right-2">
                    <div className="w-6 h-6 rounded-full bg-destructive flex items-center justify-center">
                      <AlertTriangle size={14} className="text-destructive-foreground" />
                    </div>
                  </div>
                )}
                {modelAnalysis && modelAnalysis.suitable && !isAnalyzing && (
                  <div className="absolute top-2 right-2">
                    <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center">
                      <span className="text-white text-xs">✓</span>
                    </div>
                  </div>
                )}
              </div>
            ) : isDraggingModel ? (
              <div className="text-center space-y-2 p-4">
                <ImagePlus size={32} className="mx-auto text-primary animate-pulse" />
                <p className="text-xs text-primary font-medium">Thả ảnh vào đây</p>
              </div>
            ) : (
              <div className="text-center space-y-2 p-3">
                <ImagePlus size={28} className="mx-auto text-muted-foreground/50" />
                <p className="text-xs text-muted-foreground">Ảnh mặc outfit</p>
                <div className="flex flex-col gap-1 mt-1">
                  <span className="text-[10px] text-muted-foreground/60 flex items-center justify-center gap-1">
                    <Clipboard size={10} /> Ctrl+V dán ảnh
                  </span>
                  <span className="text-[10px] text-muted-foreground/60">
                    hoặc kéo thả từ web
                  </span>
                </div>
              </div>
            )}
          </div>
          <input ref={modelInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload(setModelImage, undefined, true)} />
        </div>

        {/* Body image */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Ảnh của bạn
          </label>
          <div
            onClick={() => bodyInputRef.current?.click()}
            onDragOver={(e) => handleDragOver(e, 'body')}
            onDragLeave={(e) => handleDragLeave(e, 'body')}
            onDrop={(e) => handleDrop(e, 'body')}
            className={cn(
              "aspect-[3/4] rounded-2xl border-2 border-dashed cursor-pointer transition-all duration-300 overflow-hidden flex items-center justify-center",
              isDraggingBody
                ? "border-primary bg-primary/10 scale-[1.02]"
                : bodyImage
                  ? "border-primary/50 hover:border-primary"
                  : "border-border hover:border-primary/50 bg-muted/30"
            )}
          >
            {bodyImage ? (
              <div className="relative w-full h-full group">
                <img src={bodyImage} alt="You" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                  <Camera size={24} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>
            ) : (
              <div className="text-center space-y-2 p-4">
                <Upload size={32} className="mx-auto text-muted-foreground/50" />
                <p className="text-xs text-muted-foreground">Ảnh toàn thân</p>
              </div>
            )}
          </div>
          <input ref={bodyInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload(setBodyImage, BODY_IMAGE_STORAGE_KEY)} />
        </div>
      </div>

      {/* Warning banner for unsuitable images */}
      {showWarning && modelAnalysis && !modelAnalysis.suitable && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3 animate-fade-in">
          <div className="flex items-start gap-3">
            <AlertTriangle size={20} className="text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <p className="text-sm font-medium text-foreground">
                Ảnh có thể không phù hợp
              </p>
              {modelAnalysis.reason && (
                <p className="text-xs text-muted-foreground">{modelAnalysis.reason}</p>
              )}
              {modelAnalysis.isBannerOrAd && (
                <p className="text-xs text-muted-foreground">
                  📢 Đây có vẻ là ảnh quảng cáo/banner
                </p>
              )}
              {modelAnalysis.peopleCount > 1 && (
                <p className="text-xs text-muted-foreground">
                  👥 Phát hiện {modelAnalysis.peopleCount} người trong ảnh
                </p>
              )}
              {modelAnalysis.hasTextOverlay && (
                <p className="text-xs text-muted-foreground">
                  📝 Ảnh có chữ/watermark phủ lên
                </p>
              )}
            </div>
          </div>

          {modelAnalysis.suggestions && modelAnalysis.suggestions.length > 0 && (
            <div className="space-y-1 pl-8">
              <p className="text-xs font-medium text-foreground">Gợi ý:</p>
              {modelAnalysis.suggestions.map((s, i) => (
                <p key={i} className="text-xs text-muted-foreground flex items-start gap-1">
                  <span>•</span> {s}
                </p>
              ))}
            </div>
          )}

          <div className="flex gap-2 pl-8">
            <Button
              variant="default"
              size="sm"
              onClick={handleRecrop}
              className="text-xs gap-1"
            >
              <Crop size={14} /> Cắt vùng ảnh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => modelInputRef.current?.click()}
              className="text-xs"
            >
              Chọn ảnh khác
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleForceTransfer}
              className="text-xs text-muted-foreground"
            >
              Vẫn tiếp tục <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      )}

      {/* Style transfer options */}
      <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
        <p className="text-xs font-medium text-foreground">Sao chép thêm từ người mẫu (tuỳ chọn)</p>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground">
          <input
            type="checkbox"
            checked={includeHairstyle}
            onChange={(e) => setIncludeHairstyle(e.target.checked)}
            className="w-4 h-4 rounded border-border accent-primary"
          />
          <span>Sao chép kiểu tóc của người mẫu</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground">
          <input
            type="checkbox"
            checked={includeHat}
            onChange={(e) => { setIncludeHat(e.target.checked); if (!e.target.checked) setHatOnly(false); }}
            className="w-4 h-4 rounded border-border accent-primary"
          />
          <span>Sao chép mũ/nón của người mẫu (nếu có)</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground pl-6">
          <input
            type="checkbox"
            checked={hatOnly}
            onChange={(e) => { setHatOnly(e.target.checked); if (e.target.checked) { setIncludeHat(true); setIncludeHairstyle(false); } }}
            className="w-4 h-4 rounded border-border accent-primary"
          />
          <span>Chỉ thay mỗi mũ (giữ nguyên quần áo, tóc, mặt)</span>
        </label>
        {(includeHairstyle || !includeHat) && !hatOnly && (
          <>
            <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground pt-1 border-t border-border/50 mt-2">
              <input
                type="checkbox"
                checked={eyeLockStrict}
                onChange={(e) => setEyeLockStrict(e.target.checked)}
                className="w-4 h-4 rounded border-border accent-primary"
              />
              <span>Khóa mắt nghiêm ngặt (giữ mắt y hệt ảnh gốc)</span>
            </label>
            {eyeLockStrict && (
              <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground pl-6">
                <input
                  type="checkbox"
                  checked={autoRetryOnEyeFail}
                  onChange={(e) => setAutoRetryOnEyeFail(e.target.checked)}
                  className="w-4 h-4 rounded border-border accent-primary"
                />
                <span>Tự động render lại nếu mắt bị thay đổi (tối đa 3 lần)</span>
              </label>
            )}
          </>
        )}
        <p className="text-[11px] text-muted-foreground">
          Mặc định AI giữ nguyên tóc và bỏ mũ. Bật "Chỉ thay mỗi mũ" nếu bạn chỉ muốn lấy mũ của người mẫu mà giữ nguyên trang phục hiện tại.
        </p>
      </div>

      {/* Transfer button */}
      <Button
        onClick={handleTransfer}
        disabled={!bodyImage || !modelImage || isProcessing || isAnalyzing}
        className="w-full h-12 text-base gap-2"
        variant="default"
      >
        <Sparkles size={20} />
        {isAnalyzing ? 'Đang phân tích ảnh...' : 'Thử outfit này'}
      </Button>

      <LoginRequiredDialog isOpen={showLoginDialog} onClose={() => setShowLoginDialog(false)} />

      <InsufficientGemsDialog
        open={showInsufficientGems}
        onOpenChange={setShowInsufficientGems}
        action="transfer"
        currentBalance={balance}
        onBuyGems={() => { setShowInsufficientGems(false); setShowBuyGems(true); }}
      />
      <BuyGemsDialog open={showBuyGems} onOpenChange={setShowBuyGems} />

      {/* Crop dialog for model image */}
      {rawModelImage && (
        <ImageCropDialog
          isOpen={showCropDialog}
          onClose={() => { setShowCropDialog(false); setRawModelImage(undefined); }}
          imageSrc={rawModelImage}
          onCropComplete={handleCropComplete}
          title="Chọn vùng người mẫu"
          description="Kéo để chọn vùng chứa người mẫu bạn muốn copy outfit. Cắt bỏ phần text, banner hoặc người thừa."
        />
      )}
    </div>
  );
};
// Custom hook for outfit transfer AI call
function useOutfitTransferAI() {
  const { isProcessing, progress, updateProgress, cancelProcessing, clearResult } = useAITryOn();
  const [isTransferring, setIsTransferring] = useState(false);

  const processOutfitTransfer = async (
    bodyImage: string,
    modelImage: string,
    options?: { includeHairstyle?: boolean; includeHat?: boolean; hatOnly?: boolean; eyeLockStrict?: boolean; autoRetryOnEyeFail?: boolean }
  ) => {
    setIsTransferring(true);
    updateProgress('uploading', 10, 'Đang gửi dữ liệu...');

    try {
      updateProgress('processing', 30, 'AI đang phân tích outfit...');

      const progressInterval = setInterval(() => {
        // Progress simulation handled by parent
      }, 800);

      updateProgress('generating', 50, options?.hatOnly ? 'Đang chuyển mũ...' : 'Đang chuyển outfit...');

      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.functions.invoke('outfit-transfer', {
        body: {
          bodyImage,
          modelImage,
          includeHairstyle: !!options?.includeHairstyle,
          includeHat: !!options?.includeHat,
          hatOnly: !!options?.hatOnly,
          eyeLockStrict: options?.eyeLockStrict !== false,
          autoRetryOnEyeFail: options?.autoRetryOnEyeFail !== false,
        },
        headers: getAIHeaders(),
      });

      clearInterval(progressInterval);

      if (error) {
        console.error('Function error:', error);
        updateProgress('error', 0, 'Lỗi kết nối');
        toast.error(error.message || 'Không thể xử lý');
        return null;
      }

      if (data.error) {
        updateProgress('error', 0, data.error);
        toast.error(data.error);
        return { success: false, error: data.error };
      }

      updateProgress('complete', 100, 'Hoàn thành!');
      toast.success('Đã chuyển outfit thành công!');
      return {
        success: true,
        generatedImage: data.generatedImage,
        message: data.message,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Đã xảy ra lỗi';
      updateProgress('error', 0, msg);
      toast.error(msg);
      return { success: false, error: msg };
    } finally {
      setIsTransferring(false);
    }
  };

  return {
    processOutfitTransfer,
    isProcessing: isProcessing || isTransferring,
    progress,
    updateProgress,
    cancelProcessing,
    clearResult,
  };
}
