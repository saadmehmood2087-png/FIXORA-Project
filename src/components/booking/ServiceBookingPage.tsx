import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Home,
  Info,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_CITY,
  SAMPLE_SERVICES,
  SAMPLE_TECHNICIANS,
  SERVICE_CATEGORIES,
  SUPPORTED_CITIES,
} from '../../data/sampleData';
import {
  AVAILABLE_TIME_SLOTS,
  formatBookingServicesSummary,
  formatReadableDate,
  generateUniqueBookingId,
  getAiRecommendedTechnician,
  getBookingServices,
  getTodayLocalIsoDate,
  IS_FIREBASE_BOOKING_CONFIGURED,
  isValidEmailAddress,
  isValidPhoneNumber,
} from '../../services/bookingStore';
import {
  createSafepayCheckoutSession,
  fetchSafepayReadinessStatus,
  SafepayReadinessResponse,
  switchBookingToCashAfterService,
} from '../../services/paymentService';
import {
  AuthModalMode,
  BookingPaymentMethod,
  BookingRecord,
  BookingServiceItem,
  CustomerProfile,
  ServiceItem,
  TechnicianPreferenceMode,
} from '../../types';
import {
  CameraCaptureModal,
  CapturedCameraPhoto,
} from '../common/CameraCaptureModal';
import { ServiceVisual, TechnicianAvatar } from '../common/ServiceVisual';
import { PaymentStatusBadge } from '../customer/BookingStatusBadge';

interface ServiceBookingPageProps {
  service: ServiceItem;
  availableServices?: ServiceItem[];
  selectedCity: string;
  customerProfile?: CustomerProfile;
  initialNotes?: string;
  bookingSource?: 'catalog' | 'service-detail' | 'ai-assistant';
  onCityChange: (city: string) => void;
  onBookingCreated: (
    booking: BookingRecord
  ) => Promise<{ error?: string } | void> | { error?: string } | void;
  onBookingPaymentUpdated?: (bookingId: string, patch: Partial<BookingRecord>) => void;
  onViewMyBookings: () => void;
  onTrackBooking?: (bookingId: string) => void;
  onReturnHome: () => void;
  onBackToDetail: () => void;
  onBackToServices: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

interface BookingFormErrors {
  services?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  serviceAddress?: string;
  bookingDate?: string;
  timeSlot?: string;
  problemDescription?: string;
  specificTechnicianId?: string;
  photo?: string;
}

const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const ServiceBookingPage: React.FC<ServiceBookingPageProps> = ({
  service,
  availableServices,
  selectedCity,
  customerProfile,
  initialNotes = '',
  bookingSource = 'catalog',
  onCityChange,
  onBookingCreated,
  onBookingPaymentUpdated,
  onViewMyBookings,
  onTrackBooking,
  onReturnHome,
  onBackToDetail,
  onBackToServices,
  onOpenAuth,
}) => {
  const effectiveCity = selectedCity || customerProfile?.city || DEFAULT_CITY;
  const todayIso = useMemo(() => getTodayLocalIsoDate(), []);
  const catalogServices = useMemo(
    () => (availableServices && availableServices.length > 0 ? availableServices : SAMPLE_SERVICES),
    [availableServices]
  );

  const [selectedServices, setSelectedServices] = useState<ServiceItem[]>([service]);
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [servicePickerSearch, setServicePickerSearch] = useState('');
  const [servicePickerCategory, setServicePickerCategory] = useState<string>('all');

  const primaryService = selectedServices[0] ?? service;
  const combinedTotalPkr = useMemo(
    () =>
      selectedServices.reduce(
        (sum, item) => sum + (Number.isFinite(item.startingPricePkr) ? Math.round(item.startingPricePkr) : 0),
        0
      ),
    [selectedServices]
  );
  const bookingSummaryTitle = useMemo(() => {
    if (selectedServices.length === 0) return service.title.slice(0, 195);
    if (selectedServices.length === 1) return selectedServices[0].title.slice(0, 195);
    return `${selectedServices[0].title} + ${selectedServices.length - 1} more`.slice(0, 195);
  }, [selectedServices, service.title]);
  const bookingCategoryNames = useMemo(() => {
    const names = Array.from(new Set(selectedServices.map((item) => item.categoryName)));
    if (names.length === 0) return service.categoryName.slice(0, 115);
    if (names.length === 1) return names[0].slice(0, 115);
    const joined =
      names.slice(0, 2).join(' · ') + (names.length > 2 ? ` +${names.length - 2}` : '');
    return joined.slice(0, 115);
  }, [selectedServices, service.categoryName]);
  const combinedDurationLabel = useMemo(() => {
    if (selectedServices.length <= 1) {
      return primaryService.estimatedDuration;
    }
    return `${selectedServices.length} services combined`;
  }, [primaryService.estimatedDuration, selectedServices.length]);

  const aiRecommendedTech = useMemo(
    () => getAiRecommendedTechnician(primaryService.categoryId),
    [primaryService.categoryId]
  );

  // Form fields (pre-filled from saved customer profile when customized)
  const [customerName, setCustomerName] = useState(
    customerProfile?.name && customerProfile.name !== 'FIXORA Customer'
      ? customerProfile.name
      : ''
  );
  const [customerPhone, setCustomerPhone] = useState(customerProfile?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(
    customerProfile?.email && customerProfile.email !== 'customer.demo@fixora.local'
      ? customerProfile.email
      : ''
  );
  const [serviceAddress, setServiceAddress] = useState(customerProfile?.address || '');
  const [bookingDate, setBookingDate] = useState(todayIso);
  const [timeSlot, setTimeSlot] = useState<string>(AVAILABLE_TIME_SLOTS[0].label);
  const [problemDescription, setProblemDescription] = useState(initialNotes);

  // Optional problem photo
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string>('');
  const [photoSizeLabel, setPhotoSizeLabel] = useState<string>('');
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  // Technician preference
  const [techPreference, setTechPreference] = useState<TechnicianPreferenceMode>(
    bookingSource === 'ai-assistant' ? 'ai-recommended' : 'auto'
  );
  const [specificTechnicianId, setSpecificTechnicianId] = useState<string>(
    aiRecommendedTech.id
  );

  // Payment method & Safepay server readiness
  const [paymentMethod, setPaymentMethod] =
    useState<BookingPaymentMethod>('cash-after-service');
  const [safepayReadiness, setSafepayReadiness] = useState<SafepayReadinessResponse | null>(
    null
  );
  const [loadingPaymentStatus, setLoadingPaymentStatus] = useState(true);
  const [checkoutRedirectUrl, setCheckoutRedirectUrl] = useState<string | null>(null);
  const [paymentSessionError, setPaymentSessionError] = useState<string | null>(null);
  const [isPaymentActionBusy, setIsPaymentActionBusy] = useState(false);

  // Validation, submission & confirmation states
  const [errors, setErrors] = useState<BookingFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const isCloudBookingEnabled =
    IS_FIREBASE_BOOKING_CONFIGURED && customerProfile?.authMode === 'firebase-auth';
  const isOnlineGatewayReady = Boolean(safepayReadiness?.ready);
  const canUseOnlinePayment = isOnlineGatewayReady && isCloudBookingEnabled;

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Query server Safepay readiness (never exposes secret keys)
  useEffect(() => {
    let cancelled = false;
    setLoadingPaymentStatus(true);
    void fetchSafepayReadinessStatus()
      .then((status) => {
        if (!cancelled) {
          setSafepayReadiness(status);
          setLoadingPaymentStatus(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingPaymentStatus(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync profile fields when Firestore customer profile finishes hydrating
  useEffect(() => {
    if (!customerProfile) return;
    if (
      !customerName &&
      customerProfile.name &&
      customerProfile.name !== 'FIXORA Customer'
    ) {
      setCustomerName(customerProfile.name);
    }
    if (!customerPhone && customerProfile.phone) {
      setCustomerPhone(customerProfile.phone);
    }
    if (
      !customerEmail &&
      customerProfile.email &&
      customerProfile.email !== 'customer.demo@fixora.local'
    ) {
      setCustomerEmail(customerProfile.email);
    }
    if (!serviceAddress && customerProfile.address) {
      setServiceAddress(customerProfile.address);
    }
  }, [customerProfile]);

  useEffect(() => {
    setSelectedServices([service]);
    setAddServiceOpen(false);
    setServicePickerSearch('');
    setServicePickerCategory('all');
    setProblemDescription(initialNotes);
    setConfirmedBooking(null);
    setCheckoutRedirectUrl(null);
    setPaymentSessionError(null);
    setErrors({});
    setSubmitError(null);
    setSubmitAttempted(false);
    setCameraModalOpen(false);
    setTechPreference(bookingSource === 'ai-assistant' ? 'ai-recommended' : 'auto');
    setSpecificTechnicianId(getAiRecommendedTechnician(service.categoryId).id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [service, initialNotes, bookingSource]);

  const filteredAddableServices = useMemo(() => {
    const q = servicePickerSearch.trim().toLowerCase();
    return catalogServices.filter((item) => {
      if (servicePickerCategory !== 'all' && item.categoryId !== servicePickerCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q)
      );
    });
  }, [catalogServices, servicePickerCategory, servicePickerSearch]);

  const selectedServiceIds = useMemo(
    () => new Set(selectedServices.map((item) => item.id)),
    [selectedServices]
  );

  const handleAddService = (item: ServiceItem) => {
    setSelectedServices((prev) => {
      if (prev.some((existing) => existing.id === item.id)) return prev;
      return [...prev, item];
    });
    clearFieldError('services');
  };

  const handleRemoveService = (serviceId: string) => {
    setSelectedServices((prev) => prev.filter((item) => item.id !== serviceId));
  };

  const selectedSpecificTech = useMemo(
    () => SAMPLE_TECHNICIANS.find((t) => t.id === specificTechnicianId) ?? null,
    [specificTechnicianId]
  );

  const validateFields = (): BookingFormErrors => {
    const nextErrors: BookingFormErrors = {};

    if (selectedServices.length === 0) {
      nextErrors.services = 'Please add at least one service before confirming your booking.';
    }

    if (!customerName.trim()) {
      nextErrors.customerName = 'Please enter your full name.';
    } else if (customerName.trim().length < 2) {
      nextErrors.customerName = 'Name must be at least 2 characters long.';
    }

    if (!customerPhone.trim()) {
      nextErrors.customerPhone = 'Please enter a valid contact phone number.';
    } else if (!isValidPhoneNumber(customerPhone)) {
      nextErrors.customerPhone =
        'Enter a valid Pakistani phone number (e.g. 0303-2208208 or +92 303 2208208).';
    }

    if (!customerEmail.trim()) {
      nextErrors.customerEmail = 'Please enter your email address for booking updates.';
    } else if (!isValidEmailAddress(customerEmail)) {
      nextErrors.customerEmail = 'Please enter a valid email address (e.g. name@example.com).';
    }

    if (!serviceAddress.trim()) {
      nextErrors.serviceAddress = 'Please enter your complete service address.';
    } else if (serviceAddress.trim().length < 8) {
      nextErrors.serviceAddress =
        'Please include house/flat number, street, or sector/colony landmark.';
    }

    const currentToday = getTodayLocalIsoDate();
    if (!bookingDate) {
      nextErrors.bookingDate = 'Please select your preferred booking date.';
    } else if (bookingDate < currentToday) {
      nextErrors.bookingDate = 'Booking date cannot be in the past. Please pick today or later.';
    }

    if (!timeSlot) {
      nextErrors.timeSlot = 'Please select an available arrival time slot.';
    }

    if (!problemDescription.trim()) {
      nextErrors.problemDescription = 'Please describe the repair or maintenance issue.';
    } else if (problemDescription.trim().length < 10) {
      nextErrors.problemDescription =
        'Please provide a brief description (at least 10 characters) so the technician brings the right tools.';
    }

    if (techPreference === 'specific' && !selectedSpecificTech) {
      nextErrors.specificTechnicianId = 'Please choose a technician from the list.';
    }

    return nextErrors;
  };

  const clearFieldError = (field: keyof BookingFormErrors) => {
    if (errors[field]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  };

  const handlePhotoSelect = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
      setErrors((prev) => ({
        ...prev,
        photo: 'Unsupported file type. Please upload a JPG, PNG, or WebP photo.',
      }));
      return;
    }
    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      setErrors((prev) => ({
        ...prev,
        photo: 'Photo is too large. Please upload an image smaller than 5 MB.',
      }));
      return;
    }

    clearFieldError('photo');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setPhotoName(file.name);
        const kb = Math.round(file.size / 1024);
        setPhotoSizeLabel(kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl(null);
    setPhotoName('');
    setPhotoSizeLabel('');
    clearFieldError('photo');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCameraPhotoUse = (captured: CapturedCameraPhoto) => {
    clearFieldError('photo');
    setPhotoDataUrl(captured.dataUrl);
    setPhotoName(captured.fileName);
    setPhotoSizeLabel(captured.sizeLabel);
  };

  const handleCopyBookingId = async (bookingId: string) => {
    try {
      await navigator.clipboard.writeText(bookingId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted frames
    }
  };

  const handleRetrySafepayCheckout = async (bookingId: string) => {
    setIsPaymentActionBusy(true);
    setPaymentSessionError(null);
    try {
      const session = await createSafepayCheckoutSession(bookingId);
      setCheckoutRedirectUrl(session.checkoutUrl);
      setConfirmedBooking((prev) =>
        prev && prev.id === bookingId
          ? {
              ...prev,
              paymentMethod: 'online-payment',
              paymentStatus: 'pending',
              paymentProvider: 'safepay',
              paymentCurrency: 'PKR',
              safepayTracker: session.tracker,
            }
          : prev
      );
      onBookingPaymentUpdated?.(bookingId, {
        paymentMethod: 'online-payment',
        paymentStatus: 'pending',
        paymentProvider: 'safepay',
        paymentCurrency: 'PKR',
        safepayTracker: session.tracker,
      });
      window.location.assign(session.checkoutUrl);
    } catch (err) {
      setPaymentSessionError(
        err instanceof Error ? err.message : 'Unable to initialize Safepay payment session.'
      );
    } finally {
      setIsPaymentActionBusy(false);
    }
  };

  const handleSwitchConfirmationToCash = async (bookingId: string) => {
    setIsPaymentActionBusy(true);
    setPaymentSessionError(null);
    try {
      await switchBookingToCashAfterService(bookingId);
      setCheckoutRedirectUrl(null);
      setConfirmedBooking((prev) =>
        prev && prev.id === bookingId
          ? {
              ...prev,
              paymentMethod: 'cash-after-service',
              paymentStatus: 'unpaid',
              paymentFailureReason: undefined,
            }
          : prev
      );
      onBookingPaymentUpdated?.(bookingId, {
        paymentMethod: 'cash-after-service',
        paymentStatus: 'unpaid',
        paymentFailureReason: undefined,
      });
    } catch (err) {
      setPaymentSessionError(
        err instanceof Error ? err.message : 'Unable to switch payment method to Cash After Service.'
      );
    } finally {
      setIsPaymentActionBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setSubmitError(null);
    setPaymentSessionError(null);
    setCheckoutRedirectUrl(null);

    const validationErrors = validateFields();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstErrorEl = document.querySelector('[data-field-error="true"]');
      firstErrorEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (paymentMethod === 'online-payment') {
      if (!isOnlineGatewayReady) {
        setSubmitError(
          safepayReadiness?.missingRequirements?.length
            ? `Online payment is currently unavailable (${safepayReadiness.missingRequirements.join(', ')}). Please select Cash After Service or complete Safepay configuration.`
            : 'Safepay payment gateway is not configured on the server. Please select Cash After Service.'
        );
        return;
      }
      if (!isCloudBookingEnabled) {
        setSubmitError(
          'Please sign in to your FIXORA customer account to pay online with Safepay, or select Cash After Service.'
        );
        return;
      }
    }

    setErrors({});
    setIsSubmitting(true);

    const assignedTech =
      techPreference === 'ai-recommended'
        ? aiRecommendedTech
        : techPreference === 'specific'
        ? selectedSpecificTech
        : null;

    const effectivePaymentMethod: BookingPaymentMethod =
      paymentMethod === 'online-payment' && canUseOnlinePayment
        ? 'online-payment'
        : 'cash-after-service';

    const nowIso = new Date().toISOString();
    const bookingServicesPayload: BookingServiceItem[] = selectedServices.map((item) => ({
      serviceId: item.id,
      serviceTitle: item.title,
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      pricePkr: Math.round(item.startingPricePkr),
      estimatedDuration: item.estimatedDuration,
      ...(item.imageUrl ? { serviceImageUrl: item.imageUrl } : {}),
    }));

    const newRecord: BookingRecord = {
      id: generateUniqueBookingId(),
      customerId: customerProfile?.id ?? (isCloudBookingEnabled ? 'authenticated-user' : 'guest-demo'),
      serviceId: primaryService.id,
      serviceTitle: bookingSummaryTitle,
      categoryId: primaryService.categoryId,
      categoryName: bookingCategoryNames,
      serviceImageUrl: primaryService.imageUrl,
      services: bookingServicesPayload,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim(),
      city: effectiveCity,
      serviceAddress: serviceAddress.trim(),
      bookingDate,
      timeSlot,
      problemDescription: problemDescription.trim(),
      problemPhotoDataUrl: photoDataUrl ?? undefined,
      problemPhotoName: photoName || undefined,
      technicianPreference: techPreference,
      assignedTechnicianId: assignedTech?.id,
      assignedTechnicianName: assignedTech?.name,
      assignedTechnicianSpecialization: assignedTech?.specialization,
      assignedTechnicianAvatarUrl: assignedTech?.avatarUrl,
      estimatedPricePkr: combinedTotalPkr,
      estimatedDuration: combinedDurationLabel,
      paymentMethod: effectivePaymentMethod,
      paymentStatus: effectivePaymentMethod === 'online-payment' ? 'pending' : 'unpaid',
      paymentProvider: effectivePaymentMethod === 'online-payment' ? 'safepay' : undefined,
      paymentCurrency: effectivePaymentMethod === 'online-payment' ? 'PKR' : undefined,
      status: 'Pending Confirmation',
      source: bookingSource,
      storageMode: isCloudBookingEnabled ? 'firestore' : 'demo-local',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      const result = await Promise.resolve(onBookingCreated(newRecord));
      if (result && result.error) {
        setSubmitError(result.error);
        setIsSubmitting(false);
        return;
      }

      if (effectivePaymentMethod === 'online-payment') {
        try {
          const session = await createSafepayCheckoutSession(newRecord.id);
          const pendingRecord: BookingRecord = {
            ...newRecord,
            safepayTracker: session.tracker,
            paymentStatus: 'pending',
          };
          setConfirmedBooking(pendingRecord);
          setCheckoutRedirectUrl(session.checkoutUrl);
          onBookingPaymentUpdated?.(newRecord.id, {
            safepayTracker: session.tracker,
            paymentStatus: 'pending',
            paymentProvider: 'safepay',
            paymentCurrency: 'PKR',
          });
          setIsSubmitting(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          window.location.assign(session.checkoutUrl);
          return;
        } catch (sessionErr) {
          setConfirmedBooking(newRecord);
          setPaymentSessionError(
            sessionErr instanceof Error
              ? sessionErr.message
              : 'Unable to create Safepay Hosted Checkout session.'
          );
          setIsSubmitting(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      setConfirmedBooking(newRecord);
      setIsSubmitting(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save booking. Please try again.'
      );
      setIsSubmitting(false);
    }
  };

  // =========================================================================
  // BOOKING CONFIRMATION VIEW
  // =========================================================================
  if (confirmedBooking) {
    return (
      <div className="bg-[#F7F9FC] min-h-screen pb-16">
        <div className="bg-white border-b border-slate-200/90">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onReturnHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Home</span>
            </button>
            <span className="font-mono text-xs text-slate-500">
              Booking Reference · {confirmedBooking.id}
            </span>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-6">
          {/* Temporary Demo Storage Transparency Banner */}
          {confirmedBooking.storageMode !== 'firestore' && (
            <div
              role="status"
              className="rounded-xl bg-amber-50/90 border border-amber-200 px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-amber-950"
            >
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="font-semibold">
                  {IS_FIREBASE_BOOKING_CONFIGURED ? 'Guest Browser Mode:' : 'Temporary Demo Mode:'}
                </strong>{' '}
                {IS_FIREBASE_BOOKING_CONFIGURED
                  ? 'You booked as a guest, so this booking is stored in this browser only. Sign in to save bookings to your FIXORA cloud account.'
                  : 'Firebase database and authentication are not connected yet. Your booking record is saved temporarily in this browser.'}
              </p>
            </div>
          )}

          {/* Main Confirmation Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            {/* Navy Confirmation Header */}
            <div className="bg-[#0A1628] px-6 sm:px-8 py-7 text-white">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#0D9488]/20 border border-[#14B8A6]/40 text-[#2DD4BF] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                      Booking Submitted Successfully
                    </p>
                    <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      Your Service Request Is Confirmed
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-300 max-w-xl leading-relaxed">
                      Thank you, <strong className="text-white">{confirmedBooking.customerName}</strong>.
                      We have logged your request for{' '}
                      <strong className="text-white">
                        {formatBookingServicesSummary(confirmedBooking)}
                      </strong>
                      .
                    </p>
                  </div>
                </div>

                {/* Status Indicator */}
                <div className="shrink-0 sm:text-right">
                  <span className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                    Booking Status
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/15 border border-amber-300/35 text-amber-200 text-xs font-semibold">
                    <Clock className="w-3.5 h-3.5" />
                    {confirmedBooking.status}
                  </span>
                </div>
              </div>

              {/* Unique Booking ID Bar */}
              <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                    Unique Booking ID
                  </span>
                  <span className="font-mono text-lg sm:text-xl font-bold text-cyan-300 tracking-wide">
                    {confirmedBooking.id}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyBookingId(confirmedBooking.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  {copiedId ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-teal-300" />
                      <span>Copied ID</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-300" />
                      <span>Copy Booking ID</span>
                    </>
                  )}
                </button>
              </div>
            </div>

              {/* Safepay Checkout Continuation / Failure Panel */}
              {confirmedBooking.paymentMethod === 'online-payment' && (
                <div className="px-6 sm:px-8 pt-6">
                  {paymentSessionError ? (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 border border-red-200 p-4 sm:p-5 space-y-3 text-xs sm:text-sm text-red-900"
                    >
                      <div className="flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-bold text-red-950">
                            Safepay Hosted Checkout Could Not Be Started
                          </p>
                          <p className="leading-relaxed text-red-800">{paymentSessionError}</p>
                          <p className="text-xs text-red-700">
                            Your booking ({confirmedBooking.id}) is safely saved with status{' '}
                            <strong>Awaiting Payment Verification</strong>. Retry Safepay checkout or
                            switch to Cash After Service below.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={isPaymentActionBusy}
                          onClick={() => void handleRetrySafepayCheckout(confirmedBooking.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {isPaymentActionBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>Retry Safepay Checkout</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPaymentActionBusy}
                          onClick={() => void handleSwitchConfirmationToCash(confirmedBooking.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5 text-[#0D9488]" />
                          <span>Switch to Cash After Service</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      role="status"
                      className="rounded-xl bg-teal-50/80 border border-teal-200 p-4 sm:p-5 space-y-3 text-xs sm:text-sm text-[#0A1628]"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <CreditCard className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-bold">
                              {checkoutRedirectUrl
                                ? 'Redirecting to Safepay Hosted Checkout...'
                                : 'Safepay Payment Session Pending'}
                            </p>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              Complete PKR {confirmedBooking.estimatedPricePkr.toLocaleString()} payment
                              on Safepay. Your booking will be marked <strong>Paid</strong> only after
                              verified server webhook confirmation.
                            </p>
                            {confirmedBooking.safepayTracker && (
                              <p className="font-mono text-[11px] text-slate-600">
                                Safepay Tracker: {confirmedBooking.safepayTracker}
                              </p>
                            )}
                          </div>
                        </div>
                        <PaymentStatusBadge
                          paymentMethod={confirmedBooking.paymentMethod}
                          paymentStatus={confirmedBooking.paymentStatus}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        {checkoutRedirectUrl && (
                          <a
                            href={checkoutRedirectUrl}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Continue to Safepay Checkout</span>
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={isPaymentActionBusy}
                          onClick={() => void handleSwitchConfirmationToCash(confirmedBooking.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5 text-[#0D9488]" />
                          <span>Switch to Cash After Service</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Confirmation Details Grid */}
            <div className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Service & Schedule */}
                <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/90 p-5 space-y-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                    Service &amp; Schedule
                  </p>
                  <div className="space-y-2.5 text-sm">
                    <div>
                      <span className="block text-xs text-slate-500 mb-1.5">
                        Selected Services ({getBookingServices(confirmedBooking).length})
                      </span>
                      <div className="space-y-1.5">
                        {getBookingServices(confirmedBooking).map((srv, idx) => (
                          <div
                            key={`${srv.serviceId}-${idx}`}
                            className="flex items-start justify-between gap-2 bg-white border border-slate-200/80 rounded-lg px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <strong className="block text-[#0A1628]">{srv.serviceTitle}</strong>
                              <span className="text-[11px] text-slate-500">
                                {srv.categoryName} · {srv.estimatedDuration}
                              </span>
                            </div>
                            <span className="font-mono font-semibold text-[#0A1628] shrink-0 tabular-nums">
                              PKR {srv.pricePkr.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80">
                      <span className="block text-xs text-slate-500">Booking Date &amp; Time</span>
                      <strong className="text-[#0A1628]">
                        {formatReadableDate(confirmedBooking.bookingDate)}
                      </strong>
                      <span className="block text-xs text-slate-600 mt-0.5">
                        {confirmedBooking.timeSlot}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">
                        Combined Total Estimate
                      </span>
                      <strong className="font-mono text-base text-[#0A1628] tabular-nums">
                        PKR {confirmedBooking.estimatedPricePkr.toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">Payment Method</span>
                      <strong className="text-xs font-semibold text-[#0D9488]">
                        {confirmedBooking.paymentMethod === 'cash-after-service'
                          ? 'Cash After Service'
                          : 'Safepay Online Payment (PKR)'}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">Payment Status</span>
                      <PaymentStatusBadge
                        paymentMethod={confirmedBooking.paymentMethod}
                        paymentStatus={confirmedBooking.paymentStatus}
                      />
                    </div>
                  </div>
                </div>

                {/* Customer & Location */}
                <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/90 p-5 space-y-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                    Customer &amp; Location
                  </p>
                  <div className="space-y-2.5 text-sm">
                    <div>
                      <span className="block text-xs text-slate-500">Customer Name</span>
                      <strong className="text-[#0A1628]">{confirmedBooking.customerName}</strong>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/80">
                      <div>
                        <span className="block text-xs text-slate-500">Phone</span>
                        <span className="font-mono text-xs font-semibold text-[#0A1628]">
                          {confirmedBooking.customerPhone}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs text-slate-500">Email</span>
                        <span className="text-xs font-medium text-[#0A1628] break-all">
                          {confirmedBooking.customerEmail}
                        </span>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80">
                      <span className="block text-xs text-slate-500">Service Location</span>
                      <strong className="text-xs font-semibold text-[#0A1628] block">
                        {confirmedBooking.serviceAddress}
                      </strong>
                      <span className="text-xs text-slate-600">{confirmedBooking.city}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Technician Assignment Details */}
              <div className="rounded-xl border border-slate-200/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  {confirmedBooking.assignedTechnicianName ? (
                    <TechnicianAvatar
                      name={confirmedBooking.assignedTechnicianName}
                      initials={confirmedBooking.assignedTechnicianName
                        .split(' ')
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)}
                      avatarUrl={confirmedBooking.assignedTechnicianAvatarUrl}
                      accentHue="teal"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-[#0A1628]/5 border border-slate-200 text-[#0D9488] flex items-center justify-center shrink-0">
                      <UserCheck className="w-6 h-6" />
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold text-[#0D9488]">
                      {confirmedBooking.assignedTechnicianName
                        ? confirmedBooking.technicianPreference === 'ai-recommended'
                          ? 'AI-Recommended Technician Selected (Demo Profile)'
                          : 'Preferred Technician Selected (Demo Profile)'
                        : 'Technician Assignment'}
                    </p>
                    <h2 className="text-base font-bold text-[#0A1628]">
                      {confirmedBooking.assignedTechnicianName ??
                        'Next Verified Specialist Will Be Assigned'}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {confirmedBooking.assignedTechnicianSpecialization ??
                        `A specialist for ${confirmedBooking.categoryName} in ${confirmedBooking.city} will confirm availability shortly.`}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs text-slate-500 shrink-0">
                  {confirmedBooking.assignedTechnicianId
                    ? `ID: ${confirmedBooking.assignedTechnicianId}`
                    : 'Auto-Dispatch'}
                </span>
              </div>

              {/* Problem Description & Optional Photo */}
              <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/90 p-5 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                  Submitted Problem Description
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {confirmedBooking.problemDescription}
                </p>
                {confirmedBooking.problemPhotoDataUrl && (
                  <div className="pt-2 flex items-center gap-3">
                    <img
                      src={confirmedBooking.problemPhotoDataUrl}
                      alt="Uploaded problem reference"
                      referrerPolicy="no-referrer"
                      className="w-20 h-16 rounded-lg object-cover border border-slate-200"
                    />
                    <div className="text-xs text-slate-600">
                      <p className="font-semibold text-[#0A1628]">Attached Problem Photo</p>
                      <p className="text-slate-500">{confirmedBooking.problemPhotoName}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Support Contact Strip */}
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <span className="font-semibold text-[#0A1628]">
                  Need to update your booking? Contact FIXORA Support:
                </span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
                    Sahiwal, Punjab, Pakistan
                  </span>
                  <a
                    href="tel:0303-2208208"
                    className="inline-flex items-center gap-1.5 font-mono text-[#0D9488] hover:text-[#0A1628] transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    0303-2208208
                  </a>
                  <a
                    href="mailto:saadamir818@gmail.com"
                    className="inline-flex items-center gap-1.5 text-[#0D9488] hover:text-[#0A1628] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    saadamir818@gmail.com
                  </a>
                </div>
              </div>

              {/* Required Primary Actions */}
              <div className="pt-2 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={onViewMyBookings}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>View My Bookings</span>
                </button>
                {onTrackBooking && (
                  <button
                    type="button"
                    onClick={() => onTrackBooking(confirmedBooking.id)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-teal-300 bg-teal-50/70 hover:bg-teal-100/70 text-[#0D9488] text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Route className="w-4 h-4" />
                    <span>Track Booking</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onReturnHome}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0A1628] hover:bg-[#132642] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>Return to Home</span>
                </button>
                <button
                  type="button"
                  onClick={onBackToServices}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer sm:ml-auto"
                >
                  <span>Book Another Service</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // BOOKING FORM VIEW
  // =========================================================================
  const errorCount = Object.keys(errors).length;

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Top Breadcrumb Bar */}
      <div className="bg-white border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBackToDetail}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Service Details</span>
            </button>
            <span className="text-slate-300 hidden sm:inline">·</span>
            <button
              type="button"
              onClick={onBackToServices}
              className="hidden sm:inline text-xs font-medium text-slate-600 hover:text-[#0D9488] transition-colors cursor-pointer"
            >
              Change Service
            </button>
          </div>

          <button
            type="button"
            onClick={onViewMyBookings}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>View My Bookings</span>
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        {/* Page Heading */}
        <div className="mb-6">
          <p className="text-sm font-semibold text-[#0D9488] mb-1.5">
            FIXORA Service Booking · {bookingCategoryNames}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1628]">
            {selectedServices.length > 1
              ? `Book ${selectedServices.length} Services`
              : `Book ${primaryService.title}`}
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
            Add one or more services to a single appointment, complete your location and arrival
            window, and review the combined PKR total before confirming.
          </p>
        </div>

        {/* Honest Guest / Temporary Demo Persistence Banner */}
        {!isCloudBookingEnabled && (
          <div className="mb-6 rounded-xl bg-white border border-slate-200 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-slate-600">
              <Info className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="text-[#0A1628]">
                  {IS_FIREBASE_BOOKING_CONFIGURED ? 'Sign In to Sync Bookings:' : 'Temporary Demo Mode:'}
                </strong>{' '}
                {IS_FIREBASE_BOOKING_CONFIGURED
                  ? 'Sign in to save your booking directly to your FIXORA Firestore account. Guest bookings stay in this browser only.'
                  : 'Database & customer login integration are not active yet. Submitted bookings are saved locally in this browser.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] whitespace-nowrap cursor-pointer self-start sm:self-center"
            >
              {IS_FIREBASE_BOOKING_CONFIGURED ? 'Sign In →' : 'Account Preview →'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Complete Booking Form */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 shadow-xs">
            <form onSubmit={handleSubmit} noValidate className="space-y-7">
              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-red-800"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{submitError}</p>
                </div>
              )}

              {/* Top Validation Alert Summary */}
              {submitAttempted && errorCount > 0 && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-red-800"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-red-900">
                      Please fix {errorCount} {errorCount === 1 ? 'field' : 'fields'} before
                      submitting your booking.
                    </p>
                    <p className="text-xs text-red-700 mt-0.5">
                      Required details are highlighted below with clear guidance.
                    </p>
                  </div>
                </div>
              )}

              {/* Section 1: Selected Services (Multi-Service Cart) */}
              <div className="space-y-3" data-field-error={Boolean(errors.services)}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      1. Selected Services ({selectedServices.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setAddServiceOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488]/10 hover:bg-[#0D9488]/20 text-xs font-semibold text-[#0D9488] transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{addServiceOpen ? 'Hide Service Picker' : 'Add Another Service'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onBackToServices}
                      className="text-xs font-semibold text-slate-500 hover:text-[#0A1628] cursor-pointer"
                    >
                      Catalog
                    </button>
                  </div>
                </div>

                {/* Selected Services List */}
                {selectedServices.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-red-300 bg-red-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-medium text-red-700">
                      No services selected. Add at least one service below to complete your booking.
                    </p>
                    <button
                      type="button"
                      onClick={() => setAddServiceOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Select a Service</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedServices.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#F7F9FC] border border-slate-200 px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-[#0A1628] text-teal-300 flex items-center justify-center shrink-0">
                            <Wrench className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#0A1628] truncate">
                              {idx + 1}. {item.title}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {item.categoryName} · Est. {item.estimatedDuration}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span className="font-mono text-sm font-bold text-[#0A1628] tabular-nums">
                            PKR {item.startingPricePkr.toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveService(item.id)}
                            aria-label={`Remove ${item.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {errors.services && (
                  <p className="text-xs text-red-600 font-medium">{errors.services}</p>
                )}

                {/* Combined Total Strip */}
                {selectedServices.length > 0 && (
                  <div className="rounded-xl bg-[#0A1628] text-white px-4 py-3 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <span className="text-slate-300 block">
                        Combined Total ({selectedServices.length}{' '}
                        {selectedServices.length === 1 ? 'service' : 'services'})
                      </span>
                    </div>
                    <strong className="font-mono text-base sm:text-lg font-bold text-teal-300 tabular-nums">
                      PKR {combinedTotalPkr.toLocaleString()}
                    </strong>
                  </div>
                )}

                {/* Expandable Service Picker to Add More Services */}
                {(addServiceOpen || selectedServices.length === 0) && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={servicePickerSearch}
                          onChange={(e) => setServicePickerSearch(e.target.value)}
                          placeholder="Search services to add (e.g., AC, Plumbing, Wiring)..."
                          className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                        />
                      </div>
                      <select
                        value={servicePickerCategory}
                        onChange={(e) => setServicePickerCategory(e.target.value)}
                        aria-label="Filter additional services by category"
                        className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                      >
                        <option value="all">All Categories</option>
                        {SERVICE_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white">
                      {filteredAddableServices.length === 0 ? (
                        <p className="p-4 text-center text-xs text-slate-500">
                          No matching services found. Try clearing your search filter.
                        </p>
                      ) : (
                        filteredAddableServices.map((candidate) => {
                          const isAdded = selectedServiceIds.has(candidate.id);
                          return (
                            <div
                              key={candidate.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0A1628] truncate">
                                  {candidate.title}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {candidate.categoryName} · {candidate.estimatedDuration}
                                </p>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono text-xs font-semibold text-[#0A1628] tabular-nums">
                                  PKR {candidate.startingPricePkr.toLocaleString()}
                                </span>
                                {isAdded ? (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveService(candidate.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-semibold text-[#0D9488] hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-colors cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Added</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleAddService(candidate)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0D9488] hover:bg-[#0F766E] text-[11px] font-semibold text-white transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Add</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Section 2: Customer Information */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. Customer Information
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div data-field-error={Boolean(errors.customerName)}>
                    <label
                      htmlFor="bk-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Customer Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="bk-name"
                      type="text"
                      autoComplete="name"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        clearFieldError('customerName');
                      }}
                      placeholder="e.g. Saad Mehmood"
                      aria-invalid={Boolean(errors.customerName)}
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] bg-white focus:outline-none transition-colors ${
                        errors.customerName
                          ? 'border-red-400 focus:border-red-500'
                          : 'border-slate-200 focus:border-[#0D9488]'
                      }`}
                    />
                    {errors.customerName && (
                      <p className="mt-1 text-xs text-red-600">{errors.customerName}</p>
                    )}
                  </div>

                  <div data-field-error={Boolean(errors.customerPhone)}>
                    <label
                      htmlFor="bk-phone"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="bk-phone"
                      type="tel"
                      autoComplete="tel"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        clearFieldError('customerPhone');
                      }}
                      placeholder="0303-2208208"
                      aria-invalid={Boolean(errors.customerPhone)}
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] bg-white focus:outline-none transition-colors ${
                        errors.customerPhone
                          ? 'border-red-400 focus:border-red-500'
                          : 'border-slate-200 focus:border-[#0D9488]'
                      }`}
                    />
                    {errors.customerPhone && (
                      <p className="mt-1 text-xs text-red-600">{errors.customerPhone}</p>
                    )}
                  </div>
                </div>

                <div data-field-error={Boolean(errors.customerEmail)}>
                  <label
                    htmlFor="bk-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="bk-email"
                    type="email"
                    autoComplete="email"
                    value={customerEmail}
                    onChange={(e) => {
                      setCustomerEmail(e.target.value);
                      clearFieldError('customerEmail');
                    }}
                    placeholder="name@example.com"
                    aria-invalid={Boolean(errors.customerEmail)}
                    className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] bg-white focus:outline-none transition-colors ${
                      errors.customerEmail
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-slate-200 focus:border-[#0D9488]'
                    }`}
                  />
                  {errors.customerEmail && (
                    <p className="mt-1 text-xs text-red-600">{errors.customerEmail}</p>
                  )}
                </div>
              </div>

              {/* Section 3: Location & Schedule */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  3. Location &amp; Preferred Schedule
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="bk-city"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      City / Location <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[#0D9488] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        id="bk-city"
                        value={effectiveCity}
                        onChange={(e) => onCityChange(e.target.value)}
                        className="w-full h-11 pl-9 pr-7 rounded-lg border border-slate-200 bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] cursor-pointer"
                      >
                        {SUPPORTED_CITIES.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div data-field-error={Boolean(errors.bookingDate)}>
                    <label
                      htmlFor="bk-date"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Preferred Booking Date <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="bk-date"
                        type="date"
                        min={todayIso}
                        value={bookingDate}
                        onChange={(e) => {
                          setBookingDate(e.target.value);
                          clearFieldError('bookingDate');
                        }}
                        aria-invalid={Boolean(errors.bookingDate)}
                        className={`w-full h-11 pl-9 pr-3 rounded-lg border text-sm text-[#0A1628] bg-white focus:outline-none transition-colors ${
                          errors.bookingDate
                            ? 'border-red-400 focus:border-red-500'
                            : 'border-slate-200 focus:border-[#0D9488]'
                        }`}
                      />
                    </div>
                    {errors.bookingDate && (
                      <p className="mt-1 text-xs text-red-600">{errors.bookingDate}</p>
                    )}
                  </div>
                </div>

                <div data-field-error={Boolean(errors.serviceAddress)}>
                  <label
                    htmlFor="bk-address"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Complete Service Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="bk-address"
                    type="text"
                    autoComplete="street-address"
                    value={serviceAddress}
                    onChange={(e) => {
                      setServiceAddress(e.target.value);
                      clearFieldError('serviceAddress');
                    }}
                    placeholder="House / Flat No., Street, Colony / Sector, Near Landmark"
                    aria-invalid={Boolean(errors.serviceAddress)}
                    className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] bg-white focus:outline-none transition-colors ${
                      errors.serviceAddress
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-slate-200 focus:border-[#0D9488]'
                    }`}
                  />
                  {errors.serviceAddress && (
                    <p className="mt-1 text-xs text-red-600">{errors.serviceAddress}</p>
                  )}
                </div>

                <div data-field-error={Boolean(errors.timeSlot)}>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    Available Time Slot <span className="text-red-500">*</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {AVAILABLE_TIME_SLOTS.map((slot) => {
                      const active = timeSlot === slot.label;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => {
                            setTimeSlot(slot.label);
                            clearFieldError('timeSlot');
                          }}
                          className={`py-3 px-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#0A1628] text-white border-[#0A1628]'
                              : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                          }`}
                        >
                          <div>
                            <span className="block text-xs font-semibold">{slot.label}</span>
                            <span
                              className={`block text-[11px] mt-0.5 ${
                                active ? 'text-teal-300' : 'text-slate-500'
                              }`}
                            >
                              {slot.note}
                            </span>
                          </div>
                          {active && <Check className="w-4 h-4 text-teal-300 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  {errors.timeSlot && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.timeSlot}</p>
                  )}
                </div>
              </div>

              {/* Section 4: Problem Details & Optional Photo */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  4. Problem Details &amp; Optional Photo
                </h2>

                <div data-field-error={Boolean(errors.problemDescription)}>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="bk-problem"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Problem Description <span className="text-red-500">*</span>
                    </label>
                    {bookingSource === 'ai-assistant' && initialNotes && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488]">
                        <Sparkles className="w-3 h-3" />
                        Auto-filled from AI Assistant
                      </span>
                    )}
                  </div>
                  <textarea
                    id="bk-problem"
                    rows={4}
                    value={problemDescription}
                    onChange={(e) => {
                      setProblemDescription(e.target.value);
                      clearFieldError('problemDescription');
                    }}
                    placeholder="Describe the issue clearly (e.g., AC indoor unit leaking water onto the wall, breaker tripping when motor turns on)..."
                    aria-invalid={Boolean(errors.problemDescription)}
                    className={`w-full p-3.5 rounded-lg border text-sm text-[#0A1628] bg-white focus:outline-none resize-y transition-colors ${
                      errors.problemDescription
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-slate-200 focus:border-[#0D9488]'
                    }`}
                  />
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {errors.problemDescription ? (
                        <span className="text-red-600 font-medium">
                          {errors.problemDescription}
                        </span>
                      ) : (
                        'Helps the technician bring compatible tools and spare parts.'
                      )}
                    </span>
                    <span className="font-mono tabular-nums">
                      {problemDescription.length}/1000
                    </span>
                  </div>
                </div>

                {/* Optional Photo Upload */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    Problem Photo{' '}
                    <span className="font-normal text-slate-500">(Optional · JPG, PNG, WebP up to 5 MB)</span>
                  </span>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handlePhotoSelect(e.target.files?.[0])}
                  />

                  {photoDataUrl ? (
                    <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3.5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={photoDataUrl}
                          alt="Uploaded problem preview"
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0A1628] truncate">
                            {photoName}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {photoSizeLabel} · Ready to attach
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-600 transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-[#F7F9FC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Take a live photo with your camera or upload an image of the faulty fixture,
                        leak, or appliance.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCameraModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Take Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#0D9488]" />
                          <span>Upload Photo</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {errors.photo && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.photo}</p>
                  )}
                </div>
              </div>

              {/* Section 5: Preferred Technician (Optional / AI Recommended) */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  5. Preferred Technician (Optional)
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTechPreference('auto');
                      clearFieldError('specificTechnicianId');
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      techPreference === 'auto'
                        ? 'bg-[#0A1628] text-white border-[#0A1628]'
                        : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                    }`}
                  >
                    <span className="block text-xs font-semibold">Auto-Assign</span>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        techPreference === 'auto' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Fastest available specialist
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTechPreference('ai-recommended');
                      clearFieldError('specificTechnicianId');
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      techPreference === 'ai-recommended'
                        ? 'bg-[#0A1628] text-white border-[#0A1628]'
                        : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                      <Sparkles
                        className={`w-3.5 h-3.5 ${
                          techPreference === 'ai-recommended'
                            ? 'text-teal-300'
                            : 'text-[#0D9488]'
                        }`}
                      />
                      AI Recommended
                    </span>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        techPreference === 'ai-recommended' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Best category match
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTechPreference('specific')}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      techPreference === 'specific'
                        ? 'bg-[#0A1628] text-white border-[#0A1628]'
                        : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                    }`}
                  >
                    <span className="block text-xs font-semibold">Choose Technician</span>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        techPreference === 'specific' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Pick from roster
                    </span>
                  </button>
                </div>

                {techPreference === 'ai-recommended' && (
                  <div className="rounded-xl bg-teal-50/60 border border-teal-200/80 p-4 flex items-center gap-3.5">
                    <TechnicianAvatar
                      name={aiRecommendedTech.name}
                      initials={aiRecommendedTech.initials}
                      avatarUrl={aiRecommendedTech.avatarUrl}
                      accentHue={aiRecommendedTech.accentHue}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#0D9488]">
                        AI Recommended Match · Demo Technician Profile
                      </p>
                      <p className="text-sm font-bold text-[#0A1628]">
                        {aiRecommendedTech.name}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {aiRecommendedTech.specialization}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 inline-flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span className="font-semibold text-[#0A1628]">
                          {aiRecommendedTech.rating.toFixed(1)}
                        </span>
                        <span>(Demo) · {aiRecommendedTech.experienceYears} yrs exp</span>
                      </p>
                    </div>
                  </div>
                )}

                {techPreference === 'specific' && (
                  <div data-field-error={Boolean(errors.specificTechnicianId)}>
                    <label
                      htmlFor="bk-specific-tech"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Select Technician (Demo Roster)
                    </label>
                    <select
                      id="bk-specific-tech"
                      value={specificTechnicianId}
                      onChange={(e) => {
                        setSpecificTechnicianId(e.target.value);
                        clearFieldError('specificTechnicianId');
                      }}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] cursor-pointer"
                    >
                      {SAMPLE_TECHNICIANS.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.name} — {tech.specialization} ({tech.rating.toFixed(1)}★ Demo)
                        </option>
                      ))}
                    </select>
                    {errors.specificTechnicianId && (
                      <p className="mt-1 text-xs text-red-600">{errors.specificTechnicianId}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Section 6: Payment Method */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  6. Payment Method
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Cash After Service */}
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash-after-service')}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-3 ${
                      paymentMethod === 'cash-after-service'
                        ? 'bg-[#0A1628] text-white border-[#0A1628]'
                        : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                    }`}
                  >
                    <Banknote
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        paymentMethod === 'cash-after-service'
                          ? 'text-teal-300'
                          : 'text-[#0D9488]'
                      }`}
                    />
                    <div>
                      <span className="block text-sm font-semibold">Cash After Service</span>
                      <span
                        className={`block text-xs mt-0.5 leading-relaxed ${
                          paymentMethod === 'cash-after-service'
                            ? 'text-slate-300'
                            : 'text-slate-500'
                        }`}
                      >
                        Pay directly after inspection &amp; completed work.
                      </span>
                    </div>
                  </button>

                  {/* Online Payment — Safepay Hosted Checkout */}
                  {canUseOnlinePayment ? (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('online-payment')}
                      className={`p-4 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-3 ${
                        paymentMethod === 'online-payment'
                          ? 'bg-[#0A1628] text-white border-[#0A1628]'
                          : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                      }`}
                    >
                      <CreditCard
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          paymentMethod === 'online-payment'
                            ? 'text-teal-300'
                            : 'text-[#0D9488]'
                        }`}
                      />
                      <div>
                        <span className="block text-sm font-semibold">
                          Online Payment · Safepay{' '}
                          {safepayReadiness?.environment === 'production' ? '' : '(Sandbox)'}
                        </span>
                        <span
                          className={`block text-xs mt-0.5 leading-relaxed ${
                            paymentMethod === 'online-payment'
                              ? 'text-slate-300'
                              : 'text-slate-500'
                          }`}
                        >
                          Pay PKR {combinedTotalPkr.toLocaleString()} securely via Safepay Hosted
                          Checkout.
                        </span>
                      </div>
                    </button>
                  ) : (
                    <div
                      aria-disabled="true"
                      className="p-4 rounded-xl border text-left flex items-start gap-3 bg-slate-50 text-slate-500 border-slate-200/80"
                    >
                      <CreditCard className="w-5 h-5 shrink-0 mt-0.5 text-slate-400" />
                      <div className="space-y-1">
                        <span className="block text-sm font-semibold text-slate-700">
                          Online Payment · Safepay
                        </span>
                        {loadingPaymentStatus ? (
                          <span className="block text-xs text-slate-500">
                            Checking Safepay gateway readiness...
                          </span>
                        ) : !isOnlineGatewayReady ? (
                          <span className="block text-xs text-slate-500 leading-relaxed">
                            Unavailable until server configuration is completed:{' '}
                            {safepayReadiness?.missingRequirements?.join(', ') ||
                              'Safepay API credentials missing'}
                            .
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span className="block text-xs text-slate-600 leading-relaxed">
                              Sign in to your FIXORA customer account to pay online in PKR via
                              Safepay.
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenAuth('login')}
                              className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] cursor-pointer"
                            >
                              Sign In to Pay Online →
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-70 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {paymentMethod === 'online-payment'
                          ? 'Preparing Safepay Checkout...'
                          : 'Submitting Booking Request...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {paymentMethod === 'online-payment'
                          ? `Continue to Safepay Checkout (PKR ${combinedTotalPkr.toLocaleString()})`
                          : `Confirm Service Booking (PKR ${combinedTotalPkr.toLocaleString()})`}
                      </span>
                    </>
                  )}
                </button>
                <p className="mt-2.5 text-center text-xs text-slate-500">
                  {paymentMethod === 'online-payment'
                    ? 'You will be redirected to Safepay Hosted Checkout. Booking payment is confirmed only after Safepay webhook verification.'
                    : 'No upfront payment required. Final spare parts cost (if any) is always approved with you first.'}
                </p>
              </div>
            </form>
          </div>

          {/* Right Column: Sticky Service Summary & Support Card */}
          <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
              <ServiceVisual
                categoryId={primaryService.visualTheme}
                title={primaryService.title}
                imageUrl={primaryService.imageUrl}
                className="aspect-[16/10] w-full"
              />
              <div className="p-6 space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[#0D9488]">{bookingCategoryNames}</p>
                  <h2 className="mt-1 text-lg font-bold text-[#0A1628] leading-snug">
                    {selectedServices.length > 1
                      ? `${selectedServices.length} Selected Services`
                      : primaryService.title}
                  </h2>
                </div>

                {/* Selected Services Breakdown */}
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Services Breakdown
                  </p>
                  {selectedServices.length === 0 ? (
                    <p className="text-xs text-red-600">No service selected yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedServices.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-2 text-xs"
                        >
                          <span className="text-slate-700 font-medium leading-snug">
                            {item.title}
                          </span>
                          <span className="font-mono font-semibold text-[#0A1628] shrink-0 tabular-nums">
                            PKR {item.startingPricePkr.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="py-3.5 border-y border-slate-100 space-y-2.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between gap-2">
                    <span>Selected City</span>
                    <strong className="text-[#0A1628] text-right">{effectiveCity}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Preferred Date</span>
                    <strong className="text-[#0A1628]">
                      {bookingDate ? formatReadableDate(bookingDate) : 'Not selected'}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Arrival Window</span>
                    <strong className="text-[#0A1628]">{timeSlot}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Estimated Duration</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#0A1628]">
                      <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                      {combinedDurationLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="font-semibold text-slate-700">Combined Total (PKR)</span>
                    <strong className="font-mono text-base text-[#0A1628] tabular-nums">
                      PKR {combinedTotalPkr.toLocaleString()}
                    </strong>
                  </div>
                </div>

                {/* Included Checklist Preview */}
                {primaryService.includedTasks.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#0A1628]">Included in Base Visit</p>
                    <ul className="space-y-1.5">
                      {primaryService.includedTasks.slice(0, 3).map((task) => (
                        <li key={task} className="flex items-start gap-2 text-xs text-slate-600">
                          <Check className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" />
                          <span>{task}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* FIXORA Support Details */}
                <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                  <p className="font-semibold text-[#0A1628]">FIXORA Support Desk</p>
                  <p className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                    <span>Sahiwal, Punjab, Pakistan</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                    <a
                      href="tel:0303-2208208"
                      className="font-mono hover:text-[#0D9488] transition-colors"
                    >
                      0303-2208208
                    </a>
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                    <a
                      href="mailto:saadamir818@gmail.com"
                      className="hover:text-[#0D9488] transition-colors"
                    >
                      saadamir818@gmail.com
                    </a>
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <CameraCaptureModal
        isOpen={cameraModalOpen}
        title="Take Repair Photo"
        subtitle="Capture a clear photo of the repair issue for your technician."
        onClose={() => setCameraModalOpen(false)}
        onUsePhoto={handleCameraPhotoUse}
        onFallbackUpload={() => fileInputRef.current?.click()}
      />
    </div>
  );
};
