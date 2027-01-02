import React, { useState } from 'react';
import { X, Star, Camera, Loader2, CheckCircle2 } from 'lucide-react';
import { ImageCropModal } from '../ImageCropModal';

interface WriteReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  productId: string;
  productName: string;
  productImage?: string;
  onSubmitted: () => void;
}

// Same resize+compress shape as CustomerReturnsPage's photo upload (800px
// longest side, JPEG q0.75) — used for the "skip crop" path, so a review
// photo is never stored raw/uncompressed regardless of which path a
// customer takes.
function compressImageFile(file: File, maxDim = 800, quality = 0.75): Promise<File> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) { height *= maxDim / width; width = maxDim; }
        } else if (height > maxDim) {
          width *= maxDim / height; height = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('Canvas 2D context unavailable')); return; }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (!blob) { reject(new Error('Compression failed')); return; }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '') + '-compressed.jpg', { type: 'image/jpeg' }));
        }, 'image/jpeg', quality);
      };
      img.onerror = () => reject(new Error('Could not read image'));
      img.src = event.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export const WriteReviewModal: React.FC<WriteReviewModalProps> = ({
  isOpen,
  onClose,
  orderId,
  productId,
  productName,
  productImage,
  onSubmitted
}) => {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [rawFileForCrop, setRawFileForCrop] = useState<File | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a JPEG, PNG, or WEBP image.');
      return;
    }
    setError(null);
    setRawFileForCrop(file);
  };

  const finalizePhoto = async (file: File) => {
    setProcessingPhoto(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      setPhotoDataUrl(dataUrl);
    } catch (err) {
      console.error('Failed to process review photo:', err);
      setError("Couldn't process that photo. Please try another.");
    } finally {
      setProcessingPhoto(false);
      setRawFileForCrop(null);
    }
  };

  const handleCropConfirm = (croppedFile: File) => {
    finalizePhoto(croppedFile);
  };

  const handleCropUseOriginal = async () => {
    if (!rawFileForCrop) return;
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(rawFileForCrop);
      await finalizePhoto(compressed);
    } catch (err) {
      console.error('Failed to compress review photo:', err);
      setError("Couldn't process that photo. Please try another.");
      setProcessingPhoto(false);
      setRawFileForCrop(null);
    }
  };

  const handleCropCancel = () => setRawFileForCrop(null);

  const handleSubmit = async () => {
    if (rating < 1) {
      setError('Please choose a star rating.');
      return;
    }
    if (comment.trim().length < 5) {
      setError('Please write a few words about your experience.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const token = localStorage.getItem('kora_customer_auth_token') || localStorage.getItem('verification_token') || '';
      const res = await fetch('/api/customer/reviews', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-verification-token': token,
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ orderId, productId, rating, comment: comment.trim(), photoDataUrl })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to submit review.');
        return;
      }
      setSubmitted(true);
      setTimeout(() => onSubmitted(), 1400);
    } catch (err) {
      console.error('Error submitting review:', err);
      setError('Network error while submitting your review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-stone-100">
            <h3 className="text-sm font-serif font-bold text-stone-900">Write a Review</h3>
            <button onClick={onClose} className="text-stone-400 hover:text-stone-700">
              <X className="w-4 h-4" />
            </button>
          </div>

          {submitted ? (
            <div className="p-8 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <p className="text-sm font-semibold text-stone-800">Thank you for your review!</p>
              <p className="text-xs text-stone-500">It'll appear on the product page once approved.</p>
            </div>
          ) : (
            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                {productImage && (
                  <div className="w-12 h-14 rounded-lg bg-stone-100 border border-stone-200 overflow-hidden flex-shrink-0">
                    <img src={productImage} alt={productName} className="w-full h-full object-cover" />
                  </div>
                )}
                <p className="text-xs font-semibold text-stone-800">{productName}</p>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-stone-500 block mb-1.5">Your Rating</label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onMouseEnter={() => setHoverRating(n)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(n)}
                      className="p-0.5"
                    >
                      <Star className={`w-6 h-6 ${(hoverRating || rating) >= n ? 'fill-amber-500 text-amber-500' : 'text-stone-300'}`} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-stone-500 block mb-1.5">Your Review</label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="How did this piece fit, feel, and wear?"
                  className="w-full text-xs rounded-lg border border-stone-200 p-3 focus:outline-none focus:ring-2 focus:ring-amber-200"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-stone-500 block mb-1.5">Add a Photo (optional)</label>
                {photoDataUrl ? (
                  <div className="flex items-center gap-3">
                    <img src={photoDataUrl} alt="Your upload" className="w-16 h-20 object-cover rounded-lg border border-stone-200" />
                    <button type="button" onClick={() => setPhotoDataUrl(null)} className="text-[11px] font-bold text-red-600 hover:text-red-700 underline">
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer border border-stone-200 w-fit">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{processingPhoto ? 'Processing...' : 'Choose Photo'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleFileSelect} disabled={processingPhoto} />
                  </label>
                )}
                <p className="text-[10px] text-stone-400 mt-1.5">Photos are cropped and compressed automatically for fast page loads.</p>
              </div>

              {error && <p className="text-[11px] font-semibold text-red-600">{error}</p>}

              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || processingPhoto}
                className="w-full py-2.5 text-xs font-bold uppercase tracking-wide text-white bg-stone-900 hover:bg-stone-800 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Submit Review</span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {rawFileForCrop && (
        <ImageCropModal
          file={rawFileForCrop}
          title="Crop Your Photo"
          accentColor="#B08D57"
          targetWidth={900}
          targetHeight={1200}
          onConfirm={handleCropConfirm}
          onUseOriginal={handleCropUseOriginal}
          onCancel={handleCropCancel}
        />
      )}
    </>
  );
};
