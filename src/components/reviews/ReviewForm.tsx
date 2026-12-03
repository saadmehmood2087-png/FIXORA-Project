import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { IS_FIREBASE_BOOKING_CONFIGURED } from '../../services/bookingStore';
import {
  CameraCaptureModal,
  CapturedCameraPhoto,
} from '../common/CameraCaptureModal';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export interface ReviewFormValues {
  rating: number;
  comment: string;
  photoDataUrl?: string;
  photoName?: string;
}

interface ReviewFormProps {
  serviceTitle: string;
  technicianName?: string;
  bookingId: string;
  mode: 'create' | 'edit';
  initialValues?: ReviewFormValues;
  onSubmit: (values: ReviewFormValues) => { error?: string };
  onCancel?: () => void;
}

export const ReviewForm: React.FC<ReviewFormProps> = ({
  serviceTitle,
  technicianName,
  bookingId,
  mode,
  initialValues,
  onSubmit,
  onCancel,
}) => {
  const [rating, setRating] = useState<number>(initialValues?.rating ?? 5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>(initialValues?.comment ?? '');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    initialValues?.photoDataUrl
  );
  const [photoName, setPhotoName] = useState<string | undefined>(initialValues?.photoName);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoChange = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
      setPhotoError('Unsupported image format. Please upload JPG, PNG, or WebP.');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Photo exceeds 5 MB. Please upload a smaller image.');
      return;
    }
    setPhotoError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setPhotoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl(undefined);
    setPhotoName(undefined);
    setPhotoError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCameraPhotoUse = (captured: CapturedCameraPhoto) => {
    setPhotoError(null);
    setPhotoDataUrl(captured.dataUrl);
    setPhotoName(captured.fileName);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmittedSuccess(null);

    if (rating < 1 || rating > 5) {
      setFormError('Please choose a star rating between 1 and 5.');
      return;
    }
    const trimmed = comment.trim();
    if (trimmed.length < 10) {
      setFormError('Please write at least 10 characters describing your service experience.');
      return;
    }
    if (trimmed.length > 600) {
      setFormError('Review feedback must be 600 characters or fewer.');
      return;
    }

    setSubmitting(true);
    window.setTimeout(() => {
      const result = onSubmit({
        rating,
        comment: trimmed,
        photoDataUrl,
        photoName,
      });
      setSubmitting(false);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      setSubmittedSuccess(
        mode === 'create'
          ? 'Thank you! Your review has been published and linked to this service and technician.'
          : 'Your review updates have been saved.'
      );
    }, 300);
  };

  const displayRating = hoverRating || rating;

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4">
      <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 px-4 py-3 text-xs text-slate-600">
        <p className="font-bold text-[#0A1628]">{serviceTitle}</p>
        <p className="mt-0.5">
          Booking <span className="font-mono font-semibold text-[#0A1628]">{bookingId}</span>
          {technicianName ? ` · Technician: ${technicianName}` : ''}
        </p>
      </div>

      {!IS_FIREBASE_BOOKING_CONFIGURED && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Demo Mode: Reviews are saved locally in this browser session and are not permanently
          persisted to a remote database until Firebase is connected.
        </p>
      )}

      {formError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      {submittedSuccess && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-900"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{submittedSuccess}</span>
        </div>
      )}

      {/* 1–5 Star Rating Selector */}
      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-2">
          Your Rating <span className="text-red-500">*</span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => {
                setRating(star);
                setFormError(null);
              }}
              onMouseEnter={() => setHoverRating(star)}
              onMouseLeave={() => setHoverRating(0)}
              aria-label={`Rate ${star} out of 5 stars`}
              className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Star
                className={`w-7 h-7 transition-colors ${
                  star <= displayRating
                    ? 'text-amber-500 fill-amber-500'
                    : 'text-slate-300'
                }`}
              />
            </button>
          ))}
          <span className="ml-2 text-xs font-semibold text-[#0A1628] font-mono tabular-nums">
            {displayRating}.0 / 5.0
          </span>
          <span className="text-xs text-slate-500">· {RATING_LABELS[displayRating]}</span>
        </div>
      </div>

      {/* Written Feedback */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor={`review-comment-${bookingId}`}
            className="text-xs font-semibold text-slate-700"
          >
            Written Feedback <span className="text-red-500">*</span>
          </label>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {comment.trim().length}/600
          </span>
        </div>
        <textarea
          id={`review-comment-${bookingId}`}
          rows={4}
          maxLength={600}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
            setFormError(null);
          }}
          placeholder="Share how the technician performed, punctuality, workmanship quality, and whether the issue was resolved..."
          className="w-full p-3 rounded-xl border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] resize-none"
        />
      </div>

      {/* Optional Review Photo */}
      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          Optional Review Photo
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => handlePhotoChange(e.target.files?.[0])}
          className="hidden"
        />

        {photoDataUrl ? (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F9FC] border border-slate-200">
            <img
              src={photoDataUrl}
              alt="Review photo preview"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-semibold text-[#0A1628] truncate">
                {photoName || 'Attached review photo'}
              </p>
              <p className="text-slate-500 mt-0.5">Shown alongside your published review</p>
            </div>
            <button
              type="button"
              onClick={handleRemovePhoto}
              aria-label="Remove review photo"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-[#F7F9FC] p-3.5 space-y-2.5 text-center">
            <p className="text-xs text-slate-600">
              Add a photo of the completed work (JPG, PNG, WebP · max 5 MB).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCameraModalOpen(true)}
                className="py-2.5 px-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-2.5 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-[#0A1628] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>Upload Photo</span>
              </button>
            </div>
          </div>
        )}

        {photoError && <p className="mt-1.5 text-xs text-red-600">{photoError}</p>}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{mode === 'create' ? 'Submit Review' : 'Save Review Changes'}</span>
        </button>
      </div>
      <CameraCaptureModal
        isOpen={cameraModalOpen}
        title="Take Review Photo"
        subtitle="Capture a photo of the completed repair work for your review."
        onClose={() => setCameraModalOpen(false)}
        onUsePhoto={handleCameraPhotoUse}
        onFallbackUpload={() => fileInputRef.current?.click()}
      />
    </form>
  );
};
