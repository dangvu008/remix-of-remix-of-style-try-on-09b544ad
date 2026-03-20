import { useState, useRef, useCallback } from 'react';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Crop as CropIcon, RotateCcw, Check, ZoomIn, ZoomOut } from 'lucide-react';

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
  crop: PixelCrop,
  zoom: number
): string {
  const canvas = document.createElement('canvas');
  const naturalW = image.naturalWidth;
  const naturalH = image.naturalHeight;
  const displayW = image.width / zoom;
  const displayH = image.height / zoom;
  const scaleX = naturalW / displayW;
  const scaleY = naturalH / displayH;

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
  description = 'Kéo để chọn vùng chứa người mẫu bạn muốn copy outfit',
}: ImageCropDialogProps) => {
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [zoom, setZoom] = useState(1);
  const imgRef = useRef<HTMLImageElement>(null);

  const handleImageLoad = useCallback(() => {
    const img = imgRef.current;
    if (!img) return;
    
    const width = 70;
    const height = 85;
    const x = (100 - width) / 2;
    const y = (100 - height) / 2;

    setCrop({ unit: '%', x, y, width, height });
  }, []);

  const handleConfirm = () => {
    if (!completedCrop || !imgRef.current) {
      onCropComplete(imageSrc);
      onClose();
      return;
    }

    const croppedImage = getCroppedCanvas(imgRef.current, completedCrop, zoom);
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

        <div className="flex-1 overflow-auto min-h-0 flex items-center justify-center bg-muted/30 rounded-xl p-2">
          <ReactCrop
            crop={crop}
            onChange={(c) => setCrop(c)}
            onComplete={(c) => setCompletedCrop(c)}
            className="max-h-[55vh]"
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              onLoad={handleImageLoad}
              className="w-auto object-contain origin-top-left"
              style={{
                maxHeight: `${55 * zoom}vh`,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              crossOrigin="anonymous"
            />
          </ReactCrop>
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-3 px-1">
          <ZoomOut size={16} className="text-muted-foreground shrink-0" />
          <Slider
            value={[zoom]}
            onValueChange={([v]) => setZoom(v)}
            min={1}
            max={3}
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