import React, { useCallback, useState } from "react";
import Cropper, { Area } from "react-easy-crop";
import { X, Check } from "lucide-react";

interface HomepageImageCropModalProps {
  imageSrc: string;
  targetWidth: number;
  targetHeight: number;
  title: string;
  fileName: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function cropToCanonicalWebp(
  imageSrc: string,
  area: Area,
  targetWidth: number,
  targetHeight: number,
  fileName: string
): Promise<File> {
  const image = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not get canvas context.");

  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, targetWidth, targetHeight);

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to export cropped image."))),
      "image/webp",
      0.92
    );
  });

  return new File([blob], fileName, { type: "image/webp" });
}

// Fixed-size crop for Homepage Media CMS uploads (Hero banner, Category Tiles)
// — lets an oversized or wrong-ratio upload be cropped down (never upscaled)
// and always exports as WebP, so the result is small/fast regardless of what
// was originally uploaded. Parameterized by target size so both sections
// (2400×1000 hero, 1000×1250 category tile) share one implementation. Distinct
// from the unrelated product-photo ImageCropModal (3:4, JPEG) used elsewhere
// in the admin product form.
export const HomepageImageCropModal: React.FC<HomepageImageCropModalProps> = ({
  imageSrc,
  targetWidth,
  targetHeight,
  title,
  fileName,
  onCancel,
  onConfirm
}) => {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aspect = targetWidth / targetHeight;

  const onCropComplete = useCallback((_croppedArea: Area, croppedAreaPixelsValue: Area) => {
    setCroppedAreaPixels(croppedAreaPixelsValue);
  }, []);

  const handleConfirm = async () => {
    if (!croppedAreaPixels) return;
    setIsProcessing(true);
    setError(null);
    try {
      const file = await cropToCanonicalWebp(imageSrc, croppedAreaPixels, targetWidth, targetHeight, fileName);
      onConfirm(file);
    } catch (e: any) {
      setError(e?.message || "Failed to process the cropped image. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200">
          <div>
            <h3 className="font-bold text-sm text-stone-900">{title}</h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Position and zoom so the important part of the image sits inside the frame. Output will be exactly{" "}
              {targetWidth} × {targetHeight}px.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded hover:bg-stone-100 text-stone-500 cursor-pointer"
            aria-label="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative w-full bg-stone-900" style={{ height: 360 }}>
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            restrictPosition={true}
          />
        </div>

        <div className="px-5 py-4 space-y-3">
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-stone-600 uppercase tracking-wider shrink-0">Zoom</label>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-[#B08D57]"
            />
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={isProcessing}
              className="px-4 py-2 rounded text-xs font-bold text-stone-700 hover:bg-stone-100 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isProcessing || !croppedAreaPixels}
              className="px-4 py-2 rounded text-xs font-bold text-white bg-[#B08D57] hover:bg-[#A04E2E] flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {isProcessing ? "Processing..." : "Use This Crop"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
