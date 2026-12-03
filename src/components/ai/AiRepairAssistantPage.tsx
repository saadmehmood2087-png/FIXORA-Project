import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  ImagePlus,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Wrench,
} from 'lucide-react';
import { SAMPLE_SERVICES } from '../../data/sampleData';
import {
  AiAnalysisResponse,
  AiUrgencyLevel,
  ServiceItem,
} from '../../types';
import {
  CameraCaptureModal,
  CapturedCameraPhoto,
} from '../common/CameraCaptureModal';
import { ServiceVisual } from '../common/ServiceVisual';

interface AiRepairAssistantPageProps {
  onBackHome: () => void;
  onViewServiceDetails: (service: ServiceItem) => void;
  onBookRecommendedService: (service: ServiceItem, bookingDescription: string) => void;
}

const EXAMPLE_PROMPTS = [
  'My bedroom 1.5-ton inverter AC turns on, blows warm air, and water is dripping down the wall.',
  'The main breaker in our distribution board keeps tripping whenever the UPS switches over.',
  'Water is leaking steadily from the braided pipe and valve under the kitchen sink.',
  'I smell gas near the kitchen stove connection whenever the burner is turned off.',
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function getUrgencyStyles(level: AiUrgencyLevel) {
  if (level === 'High') {
    return {
      text: 'text-red-700',
      surface: 'bg-red-50 border-red-200',
      label: 'High Urgency — Prompt Professional Visit Recommended',
    };
  }
  if (level === 'Medium') {
    return {
      text: 'text-amber-800',
      surface: 'bg-amber-50 border-amber-200',
      label: 'Medium Urgency — Schedule Within 24–48 Hours',
    };
  }
  return {
    text: 'text-[#0D9488]',
    surface: 'bg-teal-50 border-teal-200',
    label: 'Low Urgency — Standard Planned Appointment',
  };
}

export const AiRepairAssistantPage: React.FC<AiRepairAssistantPageProps> = ({
  onBackHome,
  onViewServiceDetails,
  onBookRecommendedService,
}) => {
  const [description, setDescription] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canOfferDemoFallback, setCanOfferDemoFallback] = useState(false);
  const [result, setResult] = useState<AiAnalysisResponse | null>(null);
  const [copiedBooking, setCopiedBooking] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    fetch('/api/ai/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.configured === 'boolean') {
          setAiConfigured(data.configured);
        }
      })
      .catch(() => {
        setAiConfigured(false);
      });
  }, []);

  const normalizeFileMime = (file: File): string => {
    const raw = (file.type || '').trim().toLowerCase();
    if (raw === 'image/jpg') return 'image/jpeg';
    if (raw) return raw;
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
    if (lowerName.endsWith('.png')) return 'image/png';
    if (lowerName.endsWith('.webp')) return 'image/webp';
    return '';
  };

  const compressLargeUploadedImage = (
    dataUrl: string,
    mimeType: string
  ): Promise<{ dataUrl: string; mimeType: string }> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, mimeType });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve({ dataUrl: compressedUrl, mimeType: 'image/jpeg' });
      };
      img.onerror = () => resolve({ dataUrl, mimeType });
      img.src = dataUrl;
    });

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setCanOfferDemoFallback(false);

    const resolvedMime = normalizeFileMime(file);
    if (!ALLOWED_MIME_TYPES.includes(resolvedMime)) {
      setErrorMessage('Please upload a JPG, PNG, or WebP photo.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setErrorMessage('Photo is larger than 5 MB. Please choose a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!rawDataUrl) {
        setErrorMessage('Could not read the selected image. Please try another photo.');
        return;
      }

      // Resize/compress uploads > 600 KB so payload transfer and vision inference stay fast
      const processed =
        file.size > 600 * 1024
          ? await compressLargeUploadedImage(rawDataUrl, resolvedMime)
          : { dataUrl: rawDataUrl, mimeType: resolvedMime };

      const commaIndex = processed.dataUrl.indexOf(',');
      const base64Data =
        commaIndex >= 0 ? processed.dataUrl.slice(commaIndex + 1) : processed.dataUrl;
      setImagePreviewUrl(processed.dataUrl);
      setImageBase64(base64Data);
      setImageMimeType(processed.mimeType);
      setImageFileName(file.name);
    };
    reader.onerror = () => {
      setErrorMessage('Failed to load the selected image.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImagePreviewUrl(null);
    setImageBase64(null);
    setImageMimeType(null);
    setImageFileName(null);
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleCameraPhotoUse = (captured: CapturedCameraPhoto) => {
    setErrorMessage(null);
    setImagePreviewUrl(captured.dataUrl);
    setImageBase64(captured.base64Data);
    setImageMimeType(captured.mimeType);
    setImageFileName(captured.fileName);
  };

  const runAnalysis = async (forceDemo = false) => {
    const trimmed = description.trim();
    if (!trimmed && !imageBase64) {
      setErrorMessage(
        'Please describe your home repair issue or upload a photo before analyzing.'
      );
      return;
    }

    setErrorMessage(null);
    setCanOfferDemoFallback(false);
    setIsAnalyzing(true);
    setCopiedBooking(false);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 50_000);

    try {
      const response = await fetch('/api/ai/analyze-problem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          description: trimmed,
          imageBase64: imageBase64 ?? undefined,
          imageMimeType: imageMimeType ?? undefined,
          forceDemo,
        }),
      });

      const rawText = await response.text();
      let payload: Partial<AiAnalysisResponse> & { error?: string } | null = null;
      if (rawText) {
        try {
          payload = JSON.parse(rawText) as Partial<AiAnalysisResponse> & { error?: string };
        } catch {
          payload = null;
        }
      }

      if (!response.ok) {
        if (response.status === 413) {
          setErrorMessage(
            'The selected photo is too large for upload. Please choose a smaller photo or retake it with the camera.'
          );
        } else {
          setErrorMessage(
            payload?.error ||
              `Live AI analysis service returned an error (HTTP ${response.status}). Please try again.`
          );
        }
        setCanOfferDemoFallback(aiConfigured === false && !forceDemo);
        return;
      }

      if (!payload || !payload.analysis) {
        setErrorMessage('Received an unexpected response from the AI service. Please try again.');
        return;
      }

      setResult(payload as AiAnalysisResponse);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMessage(
          'Photo analysis timed out waiting for a response. Please click Analyze Problem to try again.'
        );
      } else {
        setErrorMessage(
          'Could not reach the analysis service. Please check your internet connection and click Analyze Problem to retry.'
        );
      }
      setCanOfferDemoFallback(aiConfigured === false && !forceDemo);
    } finally {
      window.clearTimeout(timeoutId);
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAnalysis(false);
  };

  const handleAnalyzeAnother = () => {
    setDescription('');
    handleRemoveImage();
    setResult(null);
    setErrorMessage(null);
    setCanOfferDemoFallback(false);
    setCopiedBooking(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const recommendedService = useMemo(() => {
    if (!result) return null;
    return (
      SAMPLE_SERVICES.find(
        (srv) => srv.categoryId === result.analysis.recommendedCategoryId
      ) ?? SAMPLE_SERVICES[0]
    );
  }, [result]);

  const handleCopyBookingText = async () => {
    if (!result?.analysis.bookingDescription) return;
    try {
      await navigator.clipboard.writeText(result.analysis.bookingDescription);
      setCopiedBooking(true);
      setTimeout(() => setCopiedBooking(false), 2000);
    } catch {
      setCopiedBooking(false);
    }
  };

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Top Dark Navy Banner */}
      <section className="bg-[#0A1628] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-5">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-teal-300 font-medium">AI Repair Assistant</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold text-teal-300 mb-2">
                FIXORA Smart Diagnostics
              </p>
              <h1
                className="font-extrabold tracking-tight text-white leading-tight"
                style={{ fontSize: 'clamp(1.85rem, 3.6vw, 3rem)' }}
              >
                AI Home Repair Assistant
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                Describe what went wrong or upload a photo of the fixture, appliance, or
                leak. Get a preliminary cause overview, urgency level, PKR estimate range,
                safety guidance, and a matched FIXORA service ready to book.
              </p>
            </div>

            {aiConfigured !== null && (
              <div className="text-xs text-slate-300 border-t lg:border-t-0 lg:border-l border-white/15 pt-4 lg:pt-0 lg:pl-6 shrink-0">
                <p className="font-semibold text-white">
                  {aiConfigured ? 'Gemini AI Connected' : 'Demo Mode Environment'}
                </p>
                <p className="mt-0.5 text-slate-400 max-w-xs">
                  {aiConfigured
                    ? 'Live multimodal text & photo diagnostics enabled server-side.'
                    : 'Live AI key not configured — responses will be clearly marked as Demo Mode.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Two-Column Workspace */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Problem Input & Photo Upload */}
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-5"
            >
              <div>
                <h2 className="text-lg font-bold text-[#0A1628] tracking-tight">
                  Describe Your Home Problem
                </h2>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Include symptoms, sounds, leaks, or error codes. You can also attach a
                  photo for clearer visual context.
                </p>
              </div>

              {/* Text Input */}
              <div>
                <label
                  htmlFor="ai-problem-description"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Problem Description
                </label>
                <textarea
                  id="ai-problem-description"
                  rows={5}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Example: My living room split AC runs for 15 minutes then stops cooling, and water drips from the indoor unit..."
                  className="w-full p-3.5 rounded-xl border border-slate-200 text-sm text-[#0A1628] placeholder:text-slate-400 focus:border-[#0D9488] transition-colors resize-y"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Safety first: Never touch sparks, bare wires, or gas leaks.</span>
                  <span className="font-mono tabular-nums">
                    {description.length}/2000
                  </span>
                </div>
              </div>

              {/* Quick Sample Prompts */}
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-2">
                  Or try a sample problem:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'AC not cooling', idx: 0 },
                    { label: 'Breaker tripping', idx: 1 },
                    { label: 'Kitchen sink leak', idx: 2 },
                    { label: 'Gas smell (Safety)', idx: 3 },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setDescription(EXAMPLE_PROMPTS[item.idx]);
                        setErrorMessage(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#F7F9FC] hover:bg-slate-200/70 border border-slate-200/80 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Image Upload (Camera / Gallery) with Preview & Remove */}
              <div className="pt-2 border-t border-slate-100">
                <span className="block text-xs font-semibold text-slate-700 mb-2">
                  Attach a Photo (Optional · JPG, PNG, WebP up to 5 MB)
                </span>

                {/* Hidden File Input */}
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                  className="hidden"
                />

                {imagePreviewUrl ? (
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-[#0A1628]">
                    <div className="relative aspect-[16/10] w-full">
                      <img
                        src={imagePreviewUrl}
                        alt="Uploaded home repair issue preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="bg-white px-3.5 py-2.5 flex items-center justify-between gap-3 border-t border-slate-200">
                      <span className="text-xs text-slate-600 truncate">
                        {imageFileName || 'Attached photo'}
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-[#F7F9FC] p-4 text-center space-y-3">
                    <p className="text-xs text-slate-600">
                      Take a live photo with your camera or upload an image of the leak,
                      switchboard, or appliance panel.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCameraModalOpen(true)}
                        className="py-2.5 px-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Take Photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-[#0A1628] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-[#0D9488]" />
                        <span>Upload Photo</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Validation or API Error */}
              {errorMessage && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2"
                >
                  <p className="font-medium leading-relaxed">{errorMessage}</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => runAnalysis(false)}
                      className="text-xs font-semibold text-[#0A1628] underline underline-offset-2 hover:text-[#0D9488] cursor-pointer"
                    >
                      Retry Analysis
                    </button>
                    {canOfferDemoFallback && (
                      <button
                        type="button"
                        onClick={() => runAnalysis(true)}
                        className="text-xs font-semibold text-slate-600 underline underline-offset-2 hover:text-[#0D9488] cursor-pointer"
                      >
                        Preview with Demo Mode instead →
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Primary Submit Button */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={isAnalyzing}
                  className="flex-1 py-3.5 px-5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-65 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Analyzing Problem...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Analyze Problem</span>
                    </>
                  )}
                </button>

                {(result || description || imagePreviewUrl) && !isAnalyzing && (
                  <button
                    type="button"
                    onClick={handleAnalyzeAnother}
                    title="Reset form"
                    className="py-3.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                )}
              </div>
            </form>

            {/* Safety Notice Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 text-xs text-slate-600 leading-relaxed flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#0A1628]">Safety &amp; Estimate Disclaimer</p>
                <p className="mt-1">
                  AI suggestions provide preliminary guidance and approximate PKR ranges only.
                  For live electrical faults, gas odors, or hazardous leaks, always prioritize
                  safety and book a qualified technician.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Empty State, Loading Animation, or Analysis Results */}
          <div className="lg:col-span-7">
            {isAnalyzing ? (
              <div
                aria-live="polite"
                className="bg-white rounded-2xl border border-slate-200/90 p-8 sm:p-10 space-y-6"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-[#0A1628] text-cyan-300 flex items-center justify-center shrink-0">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#0A1628]">
                      Analyzing your home repair issue...
                    </h2>
                    <p className="text-sm text-slate-500">
                      Checking likely causes, safety priorities, required skills, and PKR
                      estimates.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="h-4 w-3/4 rounded bg-slate-200 animate-pulse" />
                  <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
                  <div className="h-4 w-5/6 rounded bg-slate-100 animate-pulse" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
                </div>
              </div>
            ) : !result ? (
              /* Attractive Empty State */
              <div className="bg-white rounded-2xl border border-slate-200/90 p-8 sm:p-10">
                <div className="w-12 h-12 rounded-xl bg-[#0A1628] text-cyan-300 flex items-center justify-center mb-5">
                  <Cpu className="w-6 h-6" />
                </div>

                <h2 className="text-xl sm:text-2xl font-bold text-[#0A1628] tracking-tight">
                  Ready to diagnose your repair need
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  Enter a description or attach a photo on the left, then click{' '}
                  <strong className="text-[#0A1628]">Analyze Problem</strong>. Here is what
                  FIXORA&apos;s assistant generates for you:
                </p>

                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      title: 'Likely Cause & Urgency',
                      desc: 'Plain-language explanation with Low, Medium, or High urgency guidance.',
                    },
                    {
                      title: 'Matched Trade & Skills',
                      desc: 'Recommends the right FIXORA category and specific technician skills.',
                    },
                    {
                      title: 'Estimated PKR Price Range',
                      desc: 'Approximate local repair cost range before you schedule a visit.',
                    },
                    {
                      title: 'Safe Tips & Booking Summary',
                      desc: 'Non-hazardous preliminary checks plus an auto-written booking note.',
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="p-4 rounded-xl bg-[#F7F9FC] border border-slate-200/80"
                    >
                      <h3 className="text-sm font-bold text-[#0A1628]">{item.title}</h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Structured AI Analysis Results */
              <div className="space-y-6">
                {/* Mode Notice Banner (Honest Live vs Demo Disclosure) */}
                <div
                  className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                    result.mode === 'live'
                      ? 'bg-teal-50/80 border-teal-200 text-[#0A1628]'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <Cpu className="w-4 h-4 text-[#0D9488] shrink-0" />
                    <span>
                      {result.mode === 'live'
                        ? 'Live Gemini AI Assessment'
                        : 'Demo Mode Analysis — Not Live AI'}
                    </span>
                  </div>
                  <span className="text-slate-600">
                    {result.notice ||
                      'Preliminary assessment only — confirm final diagnosis on-site.'}
                  </span>
                </div>

                {/* Safety Priority Callout (Prominent for Electrical, Gas, or High Urgency) */}
                {(result.analysis.isSafetyCritical ||
                  result.analysis.urgencyLevel === 'High' ||
                  result.analysis.safetyWarning) && (
                  <div
                    role="region"
                    aria-label="Safety guidance"
                    className={`rounded-2xl border p-5 flex items-start gap-3.5 ${
                      result.analysis.isSafetyCritical ||
                      result.analysis.urgencyLevel === 'High'
                        ? 'bg-red-50 border-red-200 text-red-950'
                        : 'bg-[#F7F9FC] border-slate-200 text-[#0A1628]'
                    }`}
                  >
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        result.analysis.isSafetyCritical ||
                        result.analysis.urgencyLevel === 'High'
                          ? 'text-red-600'
                          : 'text-[#0D9488]'
                      }`}
                    />
                    <div className="text-sm leading-relaxed">
                      <p className="font-bold">
                        {result.analysis.isSafetyCritical
                          ? 'Safety Priority — Professional Inspection Strongly Recommended'
                          : 'Safety Reminder'}
                      </p>
                      <p className="mt-1 text-xs sm:text-sm opacity-90">
                        {result.analysis.safetyWarning}
                      </p>
                    </div>
                  </div>
                )}

                {/* Core Assessment Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7 space-y-6">
                  {/* Cause Header */}
                  <div>
                    <p className="text-xs font-semibold text-[#0D9488] mb-1">
                      Possible Problem &amp; Cause
                    </p>
                    <h2 className="text-xl font-bold text-[#0A1628] leading-snug">
                      {result.analysis.possibleCause}
                    </h2>
                  </div>

                  {/* Structured Metrics Row: Category, Urgency, Estimated PKR Range */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-200/80">
                    <div className="p-4 rounded-xl bg-[#F7F9FC] border border-slate-200/80">
                      <p className="text-[11px] font-medium text-slate-500">
                        Recommended Category
                      </p>
                      <p className="mt-1 text-base font-bold text-[#0A1628]">
                        {result.analysis.recommendedCategoryName}
                      </p>
                    </div>

                    <div
                      className={`p-4 rounded-xl border ${
                        getUrgencyStyles(result.analysis.urgencyLevel).surface
                      }`}
                    >
                      <p className="text-[11px] font-medium text-slate-600">
                        Urgency Level
                      </p>
                      <p
                        className={`mt-1 text-base font-bold ${
                          getUrgencyStyles(result.analysis.urgencyLevel).text
                        }`}
                      >
                        {result.analysis.urgencyLevel}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600 leading-snug">
                        {getUrgencyStyles(result.analysis.urgencyLevel).label}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#F7F9FC] border border-slate-200/80">
                      <p className="text-[11px] font-medium text-slate-500">
                        Estimated Price Range (Estimate)
                      </p>
                      <p className="mt-1 font-mono text-base font-bold text-[#0A1628] tabular-nums">
                        PKR {result.analysis.estimatedPriceMinPkr.toLocaleString()} –{' '}
                        {result.analysis.estimatedPriceMaxPkr.toLocaleString()}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Rough estimate · Parts separate
                      </p>
                    </div>
                  </div>

                  {/* Recommended Technician Skills */}
                  <div className="pt-5 border-t border-slate-200/80">
                    <h3 className="text-sm font-bold text-[#0A1628] mb-2.5 flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-[#0D9488]" />
                      <span>Recommended Technician Skills</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-slate-700">
                      {result.analysis.recommendedSkills.map((skill, idx) => (
                        <React.Fragment key={skill}>
                          {idx > 0 && (
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                          )}
                          <span className="font-medium text-[#0A1628]">{skill}</span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* Safe Basic Troubleshooting Tips */}
                  <div className="pt-5 border-t border-slate-200/80">
                    <h3 className="text-sm font-bold text-[#0A1628] mb-3">
                      Safe Basic Troubleshooting Tips
                    </h3>
                    <ul className="space-y-2.5">
                      {result.analysis.safeTroubleshootingTips.map((tip) => (
                        <li
                          key={tip}
                          className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Auto-Generated Booking Description */}
                  <div className="pt-5 border-t border-slate-200/80">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="text-sm font-bold text-[#0A1628]">
                        Auto-Generated Booking Description
                      </h3>
                      <button
                        type="button"
                        onClick={handleCopyBookingText}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedBooking ? 'Copied' : 'Copy text'}</span>
                      </button>
                    </div>
                    <p className="p-4 rounded-xl bg-[#F7F9FC] border border-slate-200 text-sm text-slate-700 leading-relaxed">
                      {result.analysis.bookingDescription}
                    </p>
                  </div>
                </div>

                {/* Matched Recommended Service Card with Book This Service CTA */}
                {recommendedService && (
                  <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
                    <div className="px-6 py-3.5 bg-[#0A1628] text-white flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-teal-300">
                        Recommended FIXORA Service
                      </span>
                      <span className="font-mono text-xs text-slate-300">
                        Matched to {result.analysis.recommendedCategoryName}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <ServiceVisual
                          categoryId={recommendedService.visualTheme}
                          title={recommendedService.title}
                          imageUrl={recommendedService.imageUrl}
                          className="h-full min-h-[190px] w-full"
                        />
                      </div>

                      <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
                            <span className="font-semibold text-[#0D9488]">
                              {recommendedService.categoryName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {recommendedService.estimatedDuration}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {recommendedService.rating.toFixed(1)} Demo
                            </span>
                          </div>

                          <h3 className="text-lg font-bold text-[#0A1628]">
                            {recommendedService.title}
                          </h3>
                          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                            {recommendedService.shortDescription}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Catalog starting rate
                            </p>
                            <p className="font-mono text-lg font-bold text-[#0A1628] tabular-nums">
                              PKR {recommendedService.startingPricePkr.toLocaleString()}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onViewServiceDetails(recommendedService)}
                              className="px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0A1628] hover:border-[#0A1628] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <span>View Details</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onBookRecommendedService(
                                  recommendedService,
                                  result.analysis.bookingDescription
                                )
                              }
                              className="px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <CalendarCheck className="w-4 h-4" />
                              <span>Book This Service</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Analyze Another Problem Action */}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAnalyzeAnother}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-[#0D9488]" />
                    <span>Analyze Another Problem</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <CameraCaptureModal
        isOpen={cameraModalOpen}
        title="Take Repair Photo"
        subtitle="Capture a photo of the problem so AI Diagnostics can analyze it accurately."
        onClose={() => setCameraModalOpen(false)}
        onUsePhoto={handleCameraPhotoUse}
        onFallbackUpload={() => galleryInputRef.current?.click()}
      />
    </div>
  );
};
