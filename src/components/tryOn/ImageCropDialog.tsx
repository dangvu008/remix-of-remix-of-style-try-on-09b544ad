import { useState, useRef, useCallback } from 'react';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Crop as CropIcon, RotateCcw, Check, ZoomIn, ZoomOut, Move } from 'lucide-react';

interface ImageCropDialogProps {
  isOpen: boolean;
  onClose: () => void;
  imageSrc: string;
  onCropComplete: (croppedImage: string) => void;
  title?: string;
  description?: string;
}

function getCroppedCanvas(
  image: HTMLImageElement,
  crop: PixelCrop
): string {
  const canvas = document.createElement('canvas');
  const scaleX = image.naturalWidth / image.width;
  const scaleY = image.naturalHeight / image.height;

  canvas.width = crop.width * scaleX;
  canvas.height = crop.height * scaleY;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(
    image,
    crop.x * scaleX,
    crop.y * scaleY,
    crop.width * scaleX,
    crop.height * scaleY,
    0,
    0,
    canvas.width,
    canvas.height
  );

  return canvas.toDataURL('image/jpeg', 0.92);
}

export const ImageCropDialog = ({
  isOpen,
  onClose,
  imageSrc,
  onCropComplete,
  title = 'Chọn vùng ảnh',
  description = 'Nhấp đúp vào vùng muốn zoom, kéo để chọn vùng cắt',
}: ImageCropDialogProps) => {
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [zoom, setZoom] = useState(1);
  const imgRef = useRef<HTMLImageElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleImageLoad = useCallback(() => {
    const img = imgRef.current;
    if (!img) return;
    
    const width = 70;
    const height = 85;
    const x = (100 - width) / 2;
    const y = (100 - height) / 2;

    setCrop({ unit: '%', x, y, width, height });
  }, []);

  // Double-click to zoom into that point
  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    const container = scrollRef.current;
    const img = imgRef.current;
    if (!container || !img) return;

    const rect = img.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / rect.width;
    const clickY = (e.clientY - rect.top) / rect.height;

    const newZoom = zoom < 2 ? 2.5 : 1;
    setZoom(newZoom);

    requestAnimationFrame(() => {
      const imgEl = imgRef.current;
      const cont = scrollRef.current;
      if (!imgEl || !cont) return;

      const scrollX = imgEl.offsetWidth * clickX - cont.clientWidth / 2;
      const scrollY = imgEl.offsetHeight * clickY - cont.clientHeight / 2;

      cont.scrollTo({
        left: Math.max(0, scrollX),
        top: Math.max(0, scrollY),
        behavior: 'smooth',
      });
    });
  }, [zoom]);

  const handleZoomChange = useCallback(([v]: number[]) => {
    const container = scrollRef.current;
    if (container) {
      const ratioX = container.scrollWidth > 0
        ? (container.scrollLeft + container.clientWidth / 2) / container.scrollWidth
        : 0.5;
      const ratioY = container.scrollHeight > 0
        ? (container.scrollTop + container.clientHeight / 2) / container.scrollHeight
        : 0.5;
      setZoom(v);
      requestAnimationFrame(() => {
        if (!scrollRef.current) return;
        const newScrollX = scrollRef.current.scrollWidth * ratioX - scrollRef.current.clientWidth / 2;
        const newScrollY = scrollRef.current.scrollHeight * ratioY - scrollRef.current.clientHeight / 2;
        scrollRef.current.scrollTo({ left: Math.max(0, newScrollX), top: Math.max(0, newScrollY) });
      });
    } else {
      setZoom(v);
    }
  }, []);

  const handleConfirm = () => {
    if (!completedCrop || !imgRef.current) {
      onCropComplete(imageSrc);
      onClose();
      return;
    }

    const croppedImage = getCroppedCanvas(imgRef.current, completedCrop);
    if (croppedImage) {
      onCropComplete(croppedImage);
    } else {
      onCropComplete(imageSrc);
    }
    onClose();
  };

  const handleReset = () => {
    setCrop(undefined);
    setCompletedCrop(undefined);
    setZoom(1);
    scrollRef.current?.scrollTo({ left: 0, top: 0 });
  };

  const handleUseFullImage = () => {
    onCropComplete(imageSrc);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CropIcon size={18} className="text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {/* Scrollable zoom container */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-auto min-h-0 bg-muted/30 rounded-xl p-2"
          style={{ maxHeight: '55vh' }}
        >
          <div
            className="inline-block min-w-full min-h-[200px]"
            style={{ width: zoom > 1 ? `${100 * zoom}%` : '100%' }}
            onDoubleClick={handleDoubleClick}
          >
            <ReactCrop
              crop={crop}
              onChange={(c) => setCrop(c)}
              onComplete={(c) => setCompletedCrop(c)}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                onLoad={handleImageLoad}
                className="block w-full"
                crossOrigin="anonymous"
              />
            </ReactCrop>
          </div>
        </div>

        {/* Zoom hint */}
        {zoom > 1 && (
          <p className="text-xs text-muted-foreground flex items-center gap-1 px-1">
            <Move size={12} /> Cuộn để di chuyển vùng nhìn • Nhấp đúp để thu nhỏ
          </p>
        )}
        {zoom === 1 && (
          <p className="text-xs text-muted-foreground px-1">
            💡 Nhấp đúp vào vùng muốn phóng to
          </p>
        )}

        <div className="flex items-center gap-3 px-1">
          <ZoomOut size={16} className="text-muted-foreground shrink-0" />
          <Slider
            value={[zoom]}
            onValueChange={handleZoomChange}
            min={1}
            max={4}
            step={0.1}
            className="flex-1"
          />
          <ZoomIn size={16} className="text-muted-foreground shrink-0" />
          <span className="text-xs text-muted-foreground w-10 text-right">{Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={handleUseFullImage} className="flex-1 text-xs">
            Dùng toàn bộ ảnh
          </Button>
          <Button variant="outline" size="sm" onClick={handleReset} className="text-xs">
            <RotateCcw size={14} />
          </Button>
          <Button size="sm" onClick={handleConfirm} className="flex-1 text-xs gap-1">
            <Check size={14} />
            Xác nhận
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
