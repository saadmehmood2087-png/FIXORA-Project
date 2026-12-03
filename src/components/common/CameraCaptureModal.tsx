import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';

export interface CapturedCameraPhoto {
  dataUrl: string;
  base64Data: string;
  mimeType: 'image/jpeg';
  fileName: string;
  sizeBytes: number;
  sizeLabel: string;
}

interface CameraCaptureModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onUsePhoto: (photo: CapturedCameraPhoto) => void;
  onFallbackUpload?: () => void;
}

const MAX_INLINE_DATA_URL_CHARS = 320_000;

function formatByteSize(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

function isSecureCameraContext(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  return Boolean(window.isSecureContext || window.location.protocol === 'https:' || isLocal);
}

function getCameraErrorMessage(err: unknown): string {
  const name =
    err && typeof err === 'object' && 'name' in err && typeof (err as { name?: unknown }).name === 'string'
      ? (err as { name: string }).name
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Camera permission was denied. Please allow camera access in your browser site settings and try again, or upload a photo from your device.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device. Connect a webcam or upload a photo from your device instead.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Unable to start the camera because it may be in use by another app or browser tab. Close other camera apps and try again.';
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'The requested camera mode is not supported by your device. Try switching cameras or uploading a photo instead.';
  }
  if (name === 'AbortError') {
    return 'Camera initialization was interrupted. Please tap Retry Camera or upload a photo.';
  }

  return 'Unable to access your device camera right now. You can retry or upload a photo from your device.';
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  title = 'Take Repair Photo',
  subtitle = 'Position the appliance, leak, or fixture clearly in the frame.',
  onClose,
  onUsePhoto,
  onFallbackUpload,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isOpenRef = useRef<boolean>(isOpen);
  const requestCounterRef = useRef<number>(0);

  const [isInitializing, setIsInitializing] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<CapturedCameraPhoto | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const stopCameraTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors during cleanup
        }
      }
      streamRef.current = null;
    }

    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
      } catch {
        // Ignore pause errors
      }
      if (video.srcObject) {
        video.srcObject = null;
      }
    }
    setIsVideoReady(false);
  }, []);

  const handleCloseModal = useCallback(() => {
    requestCounterRef.current += 1;
    stopCameraTracks();
    setCapturedPhoto(null);
    setCameraError(null);
    onClose();
  }, [onClose, stopCameraTracks]);

  const startCamera = useCallback(
    async (targetFacingMode: 'environment' | 'user') => {
      const requestId = ++requestCounterRef.current;
      stopCameraTracks();
      setCameraError(null);
      setCapturedPhoto(null);

      if (!isSecureCameraContext()) {
        setIsInitializing(false);
        setCameraError(
          'Live camera access requires a secure HTTPS connection or localhost. Please open FIXORA over HTTPS or upload a photo from your device.'
        );
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setIsInitializing(false);
        setCameraError(
          'Your browser does not support direct camera capture (MediaDevices API). Please upload a photo from your device instead.'
        );
        return;
      }

      setIsInitializing(true);

      let acquiredStream: MediaStream | null = null;
      try {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch (constraintErr) {
          const errName =
            constraintErr &&
            typeof constraintErr === 'object' &&
            'name' in constraintErr &&
            typeof (constraintErr as { name?: unknown }).name === 'string'
              ? (constraintErr as { name: string }).name
              : '';
          // Fall back to generic video constraint on desktop webcams / constrained browsers
          if (
            errName === 'OverconstrainedError' ||
            errName === 'ConstraintNotSatisfiedError' ||
            errName === 'NotFoundError'
          ) {
            acquiredStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } else {
            throw constraintErr;
          }
        }

        // If modal closed or another camera start superseded this request, stop tracks immediately
        if (!isOpenRef.current || requestCounterRef.current !== requestId) {
          for (const track of acquiredStream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = acquiredStream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = acquiredStream;
          try {
            await video.play();
          } catch {
            // Autoplay promise may resolve via onLoadedMetadata; handled below
          }
        }

        // Check if multiple cameras exist (e.g., mobile front + rear)
        if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
          navigator.mediaDevices
            .enumerateDevices()
            .then((devices) => {
              if (!isOpenRef.current || requestCounterRef.current !== requestId) return;
              const videoInputs = devices.filter((d) => d.kind === 'videoinput');
              setHasMultipleCameras(videoInputs.length > 1);
            })
            .catch(() => {
              // Ignore enumeration failures
            });
        }

        setIsInitializing(false);
      } catch (err) {
        if (!isOpenRef.current || requestCounterRef.current !== requestId) return;
        stopCameraTracks();
        setIsInitializing(false);
        setCameraError(getCameraErrorMessage(err));
      }
    },
    [stopCameraTracks]
  );

  // Start camera when modal opens, and stop all media tracks when closing or unmounting
  useEffect(() => {
    if (isOpen) {
      setFacingMode('environment');
      void startCamera('environment');
    } else {
      requestCounterRef.current += 1;
      stopCameraTracks();
      setCapturedPhoto(null);
      setCameraError(null);
    }

    return () => {
      requestCounterRef.current += 1;
      stopCameraTracks();
    };
  }, [isOpen, startCamera, stopCameraTracks]);

  // Allow Escape key to close and stop camera cleanly
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleCloseModal]);

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera stream is still warming up. Please wait a moment and try again.');
      return;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;

    const encodeFrame = (maxDim: number, quality: number): string => {
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      const width = Math.max(1, Math.round(vw * scale));
      const height = Math.max(1, Math.round(vh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context is unavailable.');
      }
      ctx.drawImage(video, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', quality);
    };

    try {
      let dataUrl = encodeFrame(1280, 0.85);
      if (dataUrl.length > MAX_INLINE_DATA_URL_CHARS) {
        dataUrl = encodeFrame(1280, 0.72);
      }
      if (dataUrl.length > MAX_INLINE_DATA_URL_CHARS) {
        dataUrl = encodeFrame(960, 0.68);
      }

      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const sizeBytes = Math.round((base64Data.length * 3) / 4);
      const stamp = new Date()
        .toISOString()
        .replace(/[:.]/g, '-')
        .slice(0, 19);

      // Pause video stream preview while reviewing captured snapshot
      try {
        video.pause();
      } catch {
        // Ignore
      }

      setCapturedPhoto({
        dataUrl,
        base64Data,
        mimeType: 'image/jpeg',
        fileName: `fixora-photo-${stamp}.jpg`,
        sizeBytes,
        sizeLabel: formatByteSize(sizeBytes),
      });
    } catch {
      setCameraError('Could not capture photo from the camera preview. Please try again.');
    }
  };

  const handleRetake = () => {
    setCapturedPhoto(null);
    setCameraError(null);
    const stream = streamRef.current;
    const video = videoRef.current;
    const hasActiveTrack = Boolean(
      stream && stream.getTracks().some((t) => t.readyState === 'live')
    );

    if (hasActiveTrack && video) {
      video.srcObject = stream;
      void video.play().catch(() => {
        void startCamera(facingMode);
      });
      setIsVideoReady(true);
    } else {
      void startCamera(facingMode);
    }
  };

  const handleUseCapturedPhoto = () => {
    if (!capturedPhoto) return;
    const selected = capturedPhoto;
    requestCounterRef.current += 1;
    stopCameraTracks();
    setCapturedPhoto(null);
    setCameraError(null);
    onUsePhoto(selected);
    onClose();
  };

  const handleSwitchCamera = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    void startCamera(nextMode);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-capture-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0A1628]/75 backdrop-blur-xs overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseModal();
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="bg-[#0A1628] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="camera-capture-modal-title"
              className="text-base sm:text-lg font-bold flex items-center gap-2"
            >
              <Camera className="w-4 h-4 text-teal-300 shrink-0" />
              <span>{title}</span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close camera"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Viewport / Preview Area */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-[#060D1A] rounded-xl overflow-hidden border border-slate-200 flex items-center justify-center">
            {/* Live Video Feed (kept mounted while open for smooth Retake) */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => setIsVideoReady(true)}
              onCanPlay={() => setIsVideoReady(true)}
              className={`w-full h-full object-cover ${
                capturedPhoto || cameraError ? 'hidden' : 'block'
              }`}
            />

            {/* Captured Snapshot Preview */}
            {capturedPhoto && (
              <img
                src={capturedPhoto.dataUrl}
                alt="Captured repair photo preview"
                className="w-full h-full object-contain bg-[#060D1A]"
              />
            )}

            {/* Initializing Overlay */}
            {isInitializing && !cameraError && !capturedPhoto && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#060D1A]/85 text-white px-4 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-teal-300" />
                <p className="text-xs sm:text-sm font-semibold">Starting camera preview...</p>
                <p className="text-[11px] text-slate-300 max-w-xs">
                  Please allow camera permission if prompted by your browser.
                </p>
              </div>
            )}

            {/* Error State */}
            {cameraError && !capturedPhoto && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 text-white p-5 text-center">
                <div className="w-11 h-11 rounded-xl bg-red-500/15 border border-red-400/30 text-red-300 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <p className="text-sm font-bold text-white">Camera Unavailable</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void startCamera(facingMode)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Camera</span>
                  </button>
                  {onFallbackUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseModal();
                        onFallbackUpload();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#0A1628] hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#0D9488]" />
                      <span>Upload Photo Instead</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Camera Switch Button (Mobile / Multi-Camera Devices) */}
            {!capturedPhoto && !cameraError && !isInitializing && hasMultipleCameras && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                aria-label="Switch camera"
                className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A1628]/80 hover:bg-[#0A1628] text-white text-xs font-semibold border border-white/15 transition-colors cursor-pointer"
              >
                <SwitchCamera className="w-3.5 h-3.5 text-teal-300" />
                <span>Switch</span>
              </button>
            )}
          </div>

          {/* Captured Photo Metadata Pill */}
          {capturedPhoto && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F9FC] border border-slate-200 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[#0A1628] truncate">
                {capturedPhoto.fileName}
              </span>
              <span className="font-mono text-slate-600 shrink-0">
                {capturedPhoto.sizeLabel} · Ready to review
              </span>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleCloseModal}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            {capturedPhoto ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-[#0D9488]" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseCapturedPhoto}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Use Photo</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isInitializing || !isVideoReady || Boolean(cameraError)}
                onClick={handleCapturePhoto}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shadow-xs"
              >
                <Camera className="w-4 h-4" />
                <span>Capture Photo</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
