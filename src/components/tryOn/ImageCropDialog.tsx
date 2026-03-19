import { useState, useRef, useCallback } from 'react';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Crop as CropIcon, RotateCcw, Check } from 'lucide-react';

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
  description = 'Kéo để chọn vùng chứa người mẫu bạn muốn copy outfit',
}: ImageCropDialogProps) => {
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const imgRef = useRef<HTMLImageElement>(null);

  const handleImageLoad = useCallback(() => {
    // Set initial crop to center 60% of image
    const img = imgRef.current;
    if (!img) return;
    
    const width = 70;
    const height = 85;
    const x = (100 - width) / 2;
    const y = (100 - height) / 2;

    const initialCrop: Crop = {
      unit: '%',
      x,
      y,
      width,
      height,
    };
    setCrop(initialCrop);
  }, []);

  const handleConfirm = () => {
    if (!completedCrop || !imgRef.current) {
      // No crop = use full image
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
              className="max-h-[55vh] w-auto object-contain"
              crossOrigin="anonymous"
            />
          </ReactCrop>
        </div>

        <div className="flex gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleUseFullImage}
            className="flex-1 text-xs"
          >
            Dùng toàn bộ ảnh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="text-xs"
          >
            <RotateCcw size={14} />
          </Button>
          <Button
            size="sm"
            onClick={handleConfirm}
            className="flex-1 text-xs gap-1"
          >
            <Check size={14} />
            Xác nhận
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
