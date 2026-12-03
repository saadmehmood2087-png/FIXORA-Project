import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Star,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  AVAILABLE_TIME_SLOTS,
  canCancelBooking,
  canRescheduleBooking,
  CANCELLATION_REASONS,
  formatBookingServicesSummary,
  formatReadableDate,
  formatTimestamp,
  getBookingServices,
  getTodayLocalIsoDate,
} from '../../services/bookingStore';
import { formatPaymentMethodLabel } from '../../services/paymentService';
import { BookingRecord, BookingStatus } from '../../types';
import { ServiceVisual, TechnicianAvatar } from '../common/ServiceVisual';
import { BookingStatusBadge, PaymentStatusBadge } from './BookingStatusBadge';
import { ReviewForm, ReviewFormValues } from '../reviews/ReviewForm';

export type BookingDetailInitialTab = 'details' | 'reschedule' | 'cancel' | 'review';

interface BookingDetailModalProps {
  booking: BookingRecord | null;
  initialTab?: BookingDetailInitialTab;
  onClose: () => void;
  onCancelBooking: (
    bookingId: string,
    reason: string
  ) => Promise<{ error?: string }> | { error?: string };
  onRescheduleBooking: (
    bookingId: string,
    newDate: string,
    newSlot: string,
    note?: string
  ) => Promise<{ error?: string }> | { error?: string };
  onSubmitReview: (
    bookingId: string,
    values: ReviewFormValues
  ) => { error?: string };
  onOpenMyReviews?: () => void;
  safepayActionLoading?: boolean;
  onRefreshSafepayStatus?: (bookingId: string) => void;
  onRetrySafepayPayment?: (bookingId: string) => void;
  onSwitchToCashPayment?: (bookingId: string) => void;
}

const STATUS_TIMELINE: BookingStatus[] = [
  'Pending Confirmation',
  'Confirmed',
  'Assigned',
  'On The Way',
  'In Progress',
  'Completed',
];

export const BookingDetailModal: React.FC<BookingDetailModalProps> = ({
  booking,
  initialTab = 'details',
  onClose,
  onCancelBooking,
  onRescheduleBooking,
  onSubmitReview,
  onOpenMyReviews,
  safepayActionLoading = false,
  onRefreshSafepayStatus,
  onRetrySafepayPayment,
  onSwitchToCashPayment,
}) => {
  const [activeTab, setActiveTab] = useState<BookingDetailInitialTab>(initialTab);
  const [copiedId, setCopiedId] = useState(false);

  // Cancel workflow state
  const [selectedReason, setSelectedReason] = useState<string>(CANCELLATION_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [confirmCancelStep, setConfirmCancelStep] = useState(false);

  // Reschedule workflow state
  const todayIso = getTodayLocalIsoDate();
  const [newDate, setNewDate] = useState(booking?.bookingDate || todayIso);
  const [newTimeSlot, setNewTimeSlot] = useState(
    booking?.timeSlot || AVAILABLE_TIME_SLOTS[0].label
  );
  const [rescheduleNote, setRescheduleNote] = useState('');

  // Feedback & pending state
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!booking) return;
    setActiveTab(initialTab);
    setSelectedReason(CANCELLATION_REASONS[0]);
    setCustomReason('');
    setConfirmCancelStep(false);
    setNewDate(booking.bookingDate >= todayIso ? booking.bookingDate : todayIso);
    setNewTimeSlot(booking.timeSlot || AVAILABLE_TIME_SLOTS[0].label);
    setRescheduleNote('');
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(false);
  }, [booking?.id, initialTab, todayIso]);

  useEffect(() => {
    if (!booking) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [booking, onClose]);

  if (!booking) return null;

  const allowCancel = canCancelBooking(booking.status);
  const allowReschedule = canRescheduleBooking(booking.status);
  const allowReview = booking.status === 'Completed';
  const currentStepIdx =
    booking.status === 'Rescheduled'
      ? booking.assignedTechnicianName
        ? 2
        : 0
      : STATUS_TIMELINE.indexOf(booking.status);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(booking.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleConfirmCancellation = async () => {
    const finalReason =
      selectedReason === 'Other reason' ? customReason.trim() : selectedReason;
    if (finalReason.length < 3) {
      setActionError('Please enter a brief cancellation reason before confirming.');
      return;
    }

    setActionError(null);
    setSubmitting(true);
    try {
      const result = await Promise.resolve(onCancelBooking(booking.id, finalReason));
      if (result.error) {
        setActionError(result.error);
        return;
      }
      setConfirmCancelStep(false);
      setActiveTab('details');
      setActionSuccess('Booking has been cancelled and updated in your history.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to cancel booking right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || newDate < getTodayLocalIsoDate()) {
      setActionError('Please select today or a future date for rescheduling.');
      return;
    }
    if (!newTimeSlot) {
      setActionError('Please choose an available time slot.');
      return;
    }
    if (newDate === booking.bookingDate && newTimeSlot === booking.timeSlot) {
      setActionError('Please pick a different date or arrival window from your current slot.');
      return;
    }

    setActionError(null);
    setSubmitting(true);
    try {
      const result = await Promise.resolve(
        onRescheduleBooking(booking.id, newDate, newTimeSlot, rescheduleNote)
      );
      if (result.error) {
        setActionError(result.error);
        return;
      }
      setActiveTab('details');
      setActionSuccess(
        `Reschedule request submitted for ${formatReadableDate(newDate)} (${newTimeSlot}).`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to reschedule booking right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-detail-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#0A1628]/60 backdrop-blur-xs overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="bg-[#0A1628] text-white px-6 py-5 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="font-mono font-semibold text-cyan-300">{booking.id}</span>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Copy Booking ID"
              >
                {copiedId ? (
                  <>
                    <Check className="w-3 h-3 text-teal-300" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <span aria-hidden="true">·</span>
              <span>{booking.categoryName}</span>
            </div>
            <h2
              id="booking-detail-modal-title"
              className="mt-1 text-lg sm:text-xl font-bold text-white truncate"
            >
              {formatBookingServicesSummary(booking)}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Navigation Tabs */}
        <div className="px-6 py-3 bg-[#F7F9FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setActiveTab('details');
                setActionError(null);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'details'
                  ? 'bg-white text-[#0A1628] shadow-xs'
                  : 'text-slate-600 hover:text-[#0A1628]'
              }`}
            >
              Details
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('reschedule');
                setActionError(null);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'reschedule'
                  ? 'bg-white text-[#0A1628] shadow-xs'
                  : 'text-slate-600 hover:text-[#0A1628]'
              }`}
            >
              Reschedule
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('cancel');
                setActionError(null);
                setConfirmCancelStep(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'cancel'
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-slate-600 hover:text-red-700'
              }`}
            >
              Cancel
            </button>

            {allowReview && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('review');
                  setActionError(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'review'
                    ? 'bg-white text-[#0D9488] shadow-xs'
                    : 'text-slate-600 hover:text-[#0D9488]'
                }`}
              >
                Review
              </button>
            )}
          </div>

          <BookingStatusBadge status={booking.status} />
        </div>

        {/* Scrollable Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {actionSuccess && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {/* TAB 1: FULL BOOKING DETAILS */}
          {activeTab === 'details' && (
            <div className="space-y-5">
              {/* Visual Service Strip */}
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-full sm:w-40 shrink-0 rounded-xl overflow-hidden border border-slate-200">
                  <ServiceVisual
                    categoryId={booking.categoryId}
                    title={booking.serviceTitle}
                    imageUrl={booking.serviceImageUrl}
                    className="aspect-[4/3] w-full"
                  />
                </div>
                <div className="flex-1 space-y-2 text-xs text-slate-600">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Scheduled Date</span>
                    <strong className="text-[#0A1628]">
                      {formatReadableDate(booking.bookingDate)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Arrival Window</span>
                    <strong className="text-[#0A1628]">{booking.timeSlot}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Estimated Duration</span>
                    <strong className="text-[#0A1628]">{booking.estimatedDuration}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <span className="text-slate-500">
                      {getBookingServices(booking).length > 1 ? 'Combined Total' : 'Price Estimate'}
                    </span>
                    <strong className="font-mono text-sm text-[#0A1628] tabular-nums">
                      PKR {booking.estimatedPricePkr.toLocaleString()}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Payment Method</span>
                    <strong className="text-[#0D9488]">
                      {formatPaymentMethodLabel(booking)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Payment Status</span>
                    <PaymentStatusBadge
                      paymentMethod={booking.paymentMethod}
                      paymentStatus={booking.paymentStatus}
                    />
                  </div>
                  {booking.safepayTracker && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Safepay Tracker</span>
                      <span className="font-mono text-[11px] text-[#0A1628]">
                        {booking.safepayTracker}
                      </span>
                    </div>
                  )}
                  {booking.safepayReference && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Safepay Reference</span>
                      <span className="font-mono text-[11px] text-[#0A1628]">
                        {booking.safepayReference}
                      </span>
                    </div>
                  )}
                  {booking.paidAt && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Paid At</span>
                      <span className="font-mono text-[11px] text-emerald-700">
                        {formatTimestamp(booking.paidAt)}
                      </span>
                    </div>
                  )}
                  {booking.paymentFailureReason && (
                    <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                      {booking.paymentFailureReason}
                    </p>
                  )}
                  {booking.paymentMethod === 'online-payment' &&
                    booking.paymentStatus !== 'paid' &&
                    booking.status !== 'Cancelled' &&
                    booking.status !== 'Rejected' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {onRetrySafepayPayment && (
                          <button
                            type="button"
                            disabled={safepayActionLoading}
                            onClick={() => onRetrySafepayPayment(booking.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>Pay with Safepay</span>
                          </button>
                        )}
                        {onRefreshSafepayStatus && (
                          <button
                            type="button"
                            disabled={safepayActionLoading}
                            onClick={() => onRefreshSafepayStatus(booking.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-[#0A1628] text-[11px] font-semibold cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 text-[#0D9488]" />
                            <span>Refresh</span>
                          </button>
                        )}
                        {onSwitchToCashPayment && (
                          <button
                            type="button"
                            disabled={safepayActionLoading}
                            onClick={() => onSwitchToCashPayment(booking.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-[#0A1628] text-[11px] font-semibold cursor-pointer"
                          >
                            <Banknote className="w-3 h-3 text-[#0D9488]" />
                            <span>Switch to Cash</span>
                          </button>
                        )}
                      </div>
                    )}
                </div>
              </div>

              {/* Status Progression Bar (for active / completed / rescheduled bookings) */}
              {booking.status !== 'Cancelled' && booking.status !== 'Rejected' ? (
                <div className="pt-4 border-t border-slate-100">
                  <p className="text-xs font-semibold text-[#0A1628] mb-3">
                    Booking Status Progress
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {STATUS_TIMELINE.map((step, index) => {
                      const reached = index <= currentStepIdx;
                      return (
                        <div key={step} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              reached ? 'bg-[#0D9488]' : 'bg-slate-200'
                            }`}
                          />
                          <p
                            className={`text-[10px] sm:text-[11px] leading-tight ${
                              reached ? 'font-semibold text-[#0A1628]' : 'text-slate-400'
                            }`}
                          >
                            {step}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-red-50/70 border border-red-200 p-4 space-y-1 text-xs text-red-900">
                  <p className="font-semibold flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 text-red-600" />
                    <span>
                      {booking.status === 'Rejected' ? 'Booking Rejected' : 'Booking Cancelled'}
                    </span>
                  </p>
                  {(booking.cancellationReason || booking.rejectionReason) && (
                    <p className="text-red-800">
                      <strong>Reason:</strong>{' '}
                      {booking.status === 'Rejected'
                        ? booking.rejectionReason
                        : booking.cancellationReason}
                    </p>
                  )}
                </div>
              )}

              {/* Pending Reschedule Banner */}
              {booking.rescheduleRequest && booking.status !== 'Cancelled' && (
                <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-4 text-xs text-teal-950 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5 text-[#0D9488]">
                    <CalendarClock className="w-4 h-4" />
                    <span>Reschedule Request Logged ({booking.rescheduleRequest.status})</span>
                  </p>
                  <p>
                    Updated preference:{' '}
                    <strong>{formatReadableDate(booking.rescheduleRequest.requestedDate)}</strong> ·{' '}
                    <strong>{booking.rescheduleRequest.requestedTimeSlot}</strong>
                  </p>
                  {booking.rescheduleRequest.note && (
                    <p className="text-slate-700">Note: {booking.rescheduleRequest.note}</p>
                  )}
                </div>
              )}

              {/* Customer, Location & Technician Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-xs">
                <div className="space-y-2">
                  <p className="font-semibold text-[#0A1628]">Customer &amp; Location</p>
                  <p className="text-slate-700 font-medium">{booking.customerName}</p>
                  <p className="text-slate-600 font-mono">{booking.customerPhone}</p>
                  <p className="text-slate-600 break-all">{booking.customerEmail}</p>
                  <p className="text-slate-700 pt-1">
                    {booking.serviceAddress}, <span className="font-medium">{booking.city}</span>
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-semibold text-[#0A1628]">Technician Assignment</p>
                  {booking.assignedTechnicianName ? (
                    <div className="flex items-center gap-3">
                      <TechnicianAvatar
                        name={booking.assignedTechnicianName}
                        initials={booking.assignedTechnicianName
                          .split(' ')
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)}
                        avatarUrl={booking.assignedTechnicianAvatarUrl}
                        accentHue="teal"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-[#0A1628]">{booking.assignedTechnicianName}</p>
                        <p className="text-slate-600">
                          {booking.assignedTechnicianSpecialization}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 text-slate-600">
                      <UserCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <p>
                        A verified specialist for {booking.categoryName} in {booking.city} will be
                        assigned upon confirmation.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Selected Services Breakdown */}
              {(() => {
                const serviceItems = getBookingServices(booking);
                return (
                  <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/90 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0A1628]">
                        Selected Services ({serviceItems.length})
                      </span>
                      <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                        Total: PKR {booking.estimatedPricePkr.toLocaleString()}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {serviceItems.map((srv, idx) => (
                        <div
                          key={`${srv.serviceId}-${idx}`}
                          className="flex items-start justify-between gap-2 bg-white border border-slate-200/80 rounded-lg px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0A1628]">{srv.serviceTitle}</p>
                            <p className="text-[11px] text-slate-500">
                              {srv.categoryName} · {srv.estimatedDuration}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-[#0A1628] shrink-0 tabular-nums">
                            PKR {srv.pricePkr.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Problem Description & Photo */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
                <p className="font-semibold text-[#0A1628]">Problem Description</p>
                <p className="text-slate-700 leading-relaxed bg-[#F7F9FC] border border-slate-200/80 rounded-xl p-3.5">
                  {booking.problemDescription}
                </p>
                {booking.problemPhotoDataUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={booking.problemPhotoDataUrl}
                      alt="Attached booking photo"
                      referrerPolicy="no-referrer"
                      className="w-20 h-16 rounded-lg object-cover border border-slate-200"
                    />
                    <div className="text-slate-600">
                      <p className="font-semibold text-[#0A1628]">Attached Problem Photo</p>
                      <p className="text-slate-500">{booking.problemPhotoName}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Completed Booking Review Summary or CTA */}
              {booking.status === 'Completed' && (
                <div className="pt-4 border-t border-slate-100">
                  {booking.reviewSubmitted ? (
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-emerald-900">Your Service Review</p>
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600">
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                          {booking.reviewSubmitted.rating}/5
                        </span>
                      </div>
                      <p className="text-slate-700">{booking.reviewSubmitted.comment}</p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F7F9FC] border border-slate-200 p-4">
                      <div>
                        <p className="text-xs font-semibold text-[#0A1628]">
                          Service Completed — Share Your Feedback
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Rate this visit to prepare your review for the FIXORA Reviews module.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('review')}
                        className="px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Write a Review
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Support Strip */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
                  Sahiwal, Punjab, Pakistan
                </span>
                <div className="flex items-center gap-4">
                  <a
                    href="tel:0303-2208208"
                    className="inline-flex items-center gap-1 font-mono text-[#0D9488] hover:text-[#0A1628]"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    0303-2208208
                  </a>
                  <a
                    href="mailto:saadamir818@gmail.com"
                    className="inline-flex items-center gap-1 text-[#0D9488] hover:text-[#0A1628]"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    saadamir818@gmail.com
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: REQUEST RESCHEDULING */}
          {activeTab === 'reschedule' && (
            <div className="space-y-4">
              {!allowReschedule ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-2 text-sm text-slate-700">
                  <p className="font-semibold text-[#0A1628] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Rescheduling Not Available
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {booking.status === 'Completed'
                      ? 'This booking has already been completed and cannot be rescheduled.'
                      : booking.status === 'Cancelled'
                      ? 'Cancelled bookings cannot be rescheduled. Please create a new service booking instead.'
                      : 'This booking is currently In Progress. Please call FIXORA Support at 0303-2208208 if you need urgent schedule changes.'}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitReschedule} className="space-y-4">
                  <div className="rounded-xl bg-[#F7F9FC] border border-slate-200 p-4 text-xs text-slate-600">
                    <p className="font-semibold text-[#0A1628]">Current Schedule</p>
                    <p className="mt-1">
                      {formatReadableDate(booking.bookingDate)} · {booking.timeSlot}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="resched-date"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      New Preferred Date <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="resched-date"
                        type="date"
                        min={todayIso}
                        value={newDate}
                        onChange={(e) => {
                          setNewDate(e.target.value);
                          setActionError(null);
                        }}
                        className="w-full h-11 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700 mb-2">
                      New Time Slot <span className="text-red-500">*</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {AVAILABLE_TIME_SLOTS.map((slot) => {
                        const selected = newTimeSlot === slot.label;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => {
                              setNewTimeSlot(slot.label);
                              setActionError(null);
                            }}
                            className={`py-2.5 px-3 rounded-lg border text-xs font-semibold text-left transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#0A1628] text-white border-[#0A1628]'
                                : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                            }`}
                          >
                            {slot.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="resched-note"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Optional Note for Technician
                    </label>
                    <textarea
                      id="resched-note"
                      rows={2}
                      value={rescheduleNote}
                      onChange={(e) => setRescheduleNote(e.target.value)}
                      placeholder="Any helpful timing note..."
                      className="w-full p-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('details')}
                      className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Submit Reschedule Request</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB 3: CANCEL BOOKING (WITH CONFIRMATION STEP & REASON) */}
          {activeTab === 'cancel' && (
            <div className="space-y-4">
              {!allowCancel ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-2 text-sm text-slate-700">
                  <p className="font-semibold text-[#0A1628] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Cancellation Restricted
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {booking.status === 'Completed'
                      ? 'Completed bookings cannot be cancelled.'
                      : booking.status === 'Cancelled'
                      ? 'This booking has already been cancelled.'
                      : 'Bookings that are already In Progress cannot be self-cancelled online. Please call FIXORA Support at 0303-2208208 for assistance.'}
                  </p>
                </div>
              ) : !confirmCancelStep ? (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Please let us know why you need to cancel{' '}
                    <strong className="text-[#0A1628]">{booking.serviceTitle}</strong> (
                    <span className="font-mono">{booking.id}</span>).
                  </p>

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-700">
                      Cancellation Reason <span className="text-red-500">*</span>
                    </span>
                    {CANCELLATION_REASONS.map((reason) => (
                      <label
                        key={reason}
                        className={`flex items-center gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                          selectedReason === reason
                            ? 'bg-red-50/60 border-red-300 text-[#0A1628] font-medium'
                            : 'bg-[#F7F9FC] border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="cancel-reason"
                          value={reason}
                          checked={selectedReason === reason}
                          onChange={() => {
                            setSelectedReason(reason);
                            setActionError(null);
                          }}
                          className="accent-red-600"
                        />
                        <span>{reason}</span>
                      </label>
                    ))}
                  </div>

                  {selectedReason === 'Other reason' && (
                    <div>
                      <label
                        htmlFor="custom-cancel-reason"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Please specify your reason <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        id="custom-cancel-reason"
                        rows={2}
                        value={customReason}
                        onChange={(e) => {
                          setCustomReason(e.target.value);
                          setActionError(null);
                        }}
                        placeholder="Share why you are cancelling..."
                        className="w-full p-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-red-400 resize-none"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('details')}
                      className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Keep Booking
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const finalReason =
                          selectedReason === 'Other reason'
                            ? customReason.trim()
                            : selectedReason;
                        if (finalReason.length < 3) {
                          setActionError('Please enter a reason before continuing.');
                          return;
                        }
                        setActionError(null);
                        setConfirmCancelStep(true);
                      }}
                      className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Continue to Confirm Cancellation
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-red-50 border border-red-200 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold text-red-950">
                        Confirm Booking Cancellation?
                      </h3>
                      <p className="mt-1 text-xs text-red-800 leading-relaxed">
                        You are about to cancel booking{' '}
                        <span className="font-mono font-semibold">{booking.id}</span> for{' '}
                        <strong>{booking.serviceTitle}</strong> scheduled on{' '}
                        <strong>{formatReadableDate(booking.bookingDate)}</strong>. This action
                        cannot be undone.
                      </p>
                      <p className="mt-2 text-xs text-red-900">
                        <strong>Reason:</strong>{' '}
                        {selectedReason === 'Other reason' ? customReason.trim() : selectedReason}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setConfirmCancelStep(false)}
                      className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Go Back
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleConfirmCancellation}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Yes, Cancel Booking</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: COMPLETED BOOKING REVIEW (DUPLICATE-PROTECTED) */}
          {activeTab === 'review' && allowReview && (
            <div className="space-y-4">
              {booking.reviewSubmitted ? (
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Review Already Submitted</span>
                    </p>
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      {booking.reviewSubmitted.rating}.0 / 5.0
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">
                    {booking.reviewSubmitted.comment}
                  </p>
                  {booking.reviewSubmitted.photoDataUrl && (
                    <img
                      src={booking.reviewSubmitted.photoDataUrl}
                      alt="Submitted review photo"
                      referrerPolicy="no-referrer"
                      className="w-28 h-20 rounded-lg object-cover border border-emerald-200"
                    />
                  )}
                  <p className="text-slate-600 pt-1">
                    Only one review is permitted per completed booking. You can edit or delete
                    your review from the <strong>My Reviews</strong> section.
                  </p>
                  {onOpenMyReviews && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenMyReviews();
                      }}
                      className="px-4 py-2 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Manage in My Reviews →
                    </button>
                  )}
                </div>
              ) : (
                <ReviewForm
                  serviceTitle={booking.serviceTitle}
                  technicianName={booking.assignedTechnicianName}
                  bookingId={booking.id}
                  mode="create"
                  onCancel={() => setActiveTab('details')}
                  onSubmit={(values) => {
                    const result = onSubmitReview(booking.id, values);
                    if (!result.error) {
                      setActiveTab('details');
                      setActionSuccess(
                        'Thank you! Your review has been published to Service Details and My Reviews.'
                      );
                    }
                    return result;
                  }}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
