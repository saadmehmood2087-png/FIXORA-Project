import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MessageSquare,
  Pencil,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { formatReadableDate } from '../../services/bookingStore';
import {
  canCustomerEditReview,
  formatReviewDate,
} from '../../services/reviewStore';
import { BookingRecord, ReviewRecord } from '../../types';
import { ReviewForm, ReviewFormValues } from './ReviewForm';

interface MyReviewsSectionProps {
  customerId: string;
  customerBookings: BookingRecord[];
  customerReviews: ReviewRecord[];
  onCreateReview: (bookingId: string, values: ReviewFormValues) => { error?: string };
  onUpdateReview: (reviewId: string, values: ReviewFormValues) => { error?: string };
  onDeleteReview: (reviewId: string) => { error?: string };
}

export const MyReviewsSection: React.FC<MyReviewsSectionProps> = ({
  customerId,
  customerBookings,
  customerReviews,
  onCreateReview,
  onUpdateReview,
  onDeleteReview,
}) => {
  const [creatingBooking, setCreatingBooking] = useState<BookingRecord | null>(null);
  const [editingReview, setEditingReview] = useState<ReviewRecord | null>(null);
  const [confirmDeleteReview, setConfirmDeleteReview] = useState<ReviewRecord | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Completed bookings owned by this customer that do NOT yet have a review
  const eligibleBookingsToReview = useMemo(() => {
    const reviewedBookingIds = new Set(customerReviews.map((r) => r.bookingId));
    return customerBookings.filter(
      (b) =>
        b.customerId === customerId &&
        b.status === 'Completed' &&
        !reviewedBookingIds.has(b.id)
    );
  }, [customerBookings, customerReviews, customerId]);

  const showBanner = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => setBanner(null), 4000);
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteReview) return;
    const res = onDeleteReview(confirmDeleteReview.id);
    setConfirmDeleteReview(null);
    if (res.error) {
      showBanner('error', res.error);
    } else {
      showBanner('success', 'Your review has been deleted.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">My Reviews</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review completed home service bookings, update your feedback, or remove past reviews.
        </p>
      </div>

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 flex items-center gap-2.5 text-xs ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Completed Bookings Awaiting Customer Review */}
      {eligibleBookingsToReview.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3.5">
          <div>
            <h2 className="text-base font-bold text-[#0A1628]">
              Ready to Review ({eligibleBookingsToReview.length})
            </h2>
            <p className="text-xs text-slate-500">
              These completed bookings are eligible for a verified customer review.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {eligibleBookingsToReview.map((booking) => (
              <div
                key={booking.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#0A1628]">{booking.id}</span> ·{' '}
                    {formatReadableDate(booking.bookingDate)}
                  </p>
                  <p className="text-sm font-bold text-[#0A1628]">{booking.serviceTitle}</p>
                  {booking.assignedTechnicianName && (
                    <p className="text-xs text-slate-600">
                      Technician: {booking.assignedTechnicianName}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCreatingBooking(booking)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>Write Review</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Submitted Reviews List */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-[#0A1628]">
          Your Submitted Reviews ({customerReviews.length})
        </h2>

        {customerReviews.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2.5">
            <MessageSquare className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-base font-bold text-[#0A1628]">No reviews submitted yet</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Once a service booking is marked Completed, you can submit a 1–5 star rating,
              written feedback, and an optional photo right from here or from My Bookings.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {customerReviews.map((review) => {
              const canEdit = canCustomerEditReview(review, customerId);
              return (
                <article
                  key={review.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-[#0A1628]">
                          {review.bookingId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatReviewDate(review.createdAt)}</span>
                        {review.technicianName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Technician: {review.technicianName}</span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-0.5 text-base font-bold text-[#0A1628]">
                        {review.serviceTitle}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="inline-flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${
                              s <= review.rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-xs font-bold text-[#0A1628] tabular-nums">
                        {review.rating.toFixed(1)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                          review.status === 'Published'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : review.status === 'Hidden'
                            ? 'bg-slate-100 text-slate-600 border-slate-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {review.status}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-[#F7F9FC] border border-slate-200/70 rounded-xl p-3.5">
                    {review.comment}
                  </p>

                  {review.photoDataUrl && (
                    <div>
                      <img
                        src={review.photoDataUrl}
                        alt={`Your review photo for ${review.serviceTitle}`}
                        referrerPolicy="no-referrer"
                        className="w-28 h-20 rounded-lg object-cover border border-slate-200"
                      />
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      {review.status === 'Hidden'
                        ? 'Hidden by moderation — editing disabled.'
                        : 'Visible on Service Detail and Technician Profile pages.'}
                    </span>

                    <div className="flex items-center gap-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditingReview(review)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReview(review)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE REVIEW MODAL */}
      {creatingBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Write service review"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreatingBooking(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto">
            <div className="bg-[#0A1628] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Write a Service Review</h2>
              <button
                type="button"
                onClick={() => setCreatingBooking(null)}
                aria-label="Close review modal"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <ReviewForm
                serviceTitle={creatingBooking.serviceTitle}
                technicianName={creatingBooking.assignedTechnicianName}
                bookingId={creatingBooking.id}
                mode="create"
                onCancel={() => setCreatingBooking(null)}
                onSubmit={(values) => {
                  const res = onCreateReview(creatingBooking.id, values);
                  if (!res.error) {
                    setCreatingBooking(null);
                    showBanner('success', 'Your review has been published!');
                  }
                  return res;
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* EDIT REVIEW MODAL */}
      {editingReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit service review"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingReview(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto">
            <div className="bg-[#0A1628] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Edit Your Review</h2>
              <button
                type="button"
                onClick={() => setEditingReview(null)}
                aria-label="Close edit review modal"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <ReviewForm
                serviceTitle={editingReview.serviceTitle}
                technicianName={editingReview.technicianName}
                bookingId={editingReview.bookingId}
                mode="edit"
                initialValues={{
                  rating: editingReview.rating,
                  comment: editingReview.comment,
                  photoDataUrl: editingReview.photoDataUrl,
                  photoName: editingReview.photoName,
                }}
                onCancel={() => setEditingReview(null)}
                onSubmit={(values) => {
                  const res = onUpdateReview(editingReview.id, values);
                  if (!res.error) {
                    setEditingReview(null);
                    showBanner('success', 'Your review changes have been saved.');
                  }
                  return res;
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* DELETE REVIEW CONFIRMATION MODAL */}
      {confirmDeleteReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete review"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteReview(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-[#0A1628]">Delete Your Review?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will permanently remove your review for{' '}
              <strong className="text-[#0A1628]">{confirmDeleteReview.serviceTitle}</strong> (
              <span className="font-mono">{confirmDeleteReview.bookingId}</span>) from FIXORA.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteReview(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Delete Review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
