import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  MessageSquare,
  Star,
  X,
} from 'lucide-react';
import {
  calculateReviewStats,
  formatPrivacyFriendlyName,
  formatReviewDate,
  REPORT_REVIEW_REASONS,
} from '../../services/reviewStore';
import { ReviewRecord } from '../../types';

interface ReviewSectionProps {
  title?: string;
  reviews: ReviewRecord[];
  emptyMessage?: string;
  compact?: boolean;
  onReportReview?: (reviewId: string, reason: string) => { error?: string };
}

export const ReviewSection: React.FC<ReviewSectionProps> = ({
  title = 'Verified Customer Reviews',
  reviews,
  emptyMessage = 'No customer reviews have been submitted yet. Completed bookings can leave a verified review from Customer Dashboard.',
  compact = false,
  onReportReview,
}) => {
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REVIEW_REASONS[0]);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const publishedReviews = useMemo(
    () => reviews.filter((r) => r.status === 'Published'),
    [reviews]
  );

  const stats = useMemo(() => calculateReviewStats(publishedReviews), [publishedReviews]);

  const handleSubmitReport = (reviewId: string) => {
    if (!onReportReview) return;
    const res = onReportReview(reviewId, selectedReason);
    if (!res.error) {
      setReportingId(null);
      setReportFeedback('Review reported and sent to FIXORA Admin moderation queue.');
      window.setTimeout(() => setReportFeedback(null), 4000);
    }
  };

  return (
    <section className={compact ? 'space-y-4' : 'bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7 space-y-5'}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className={compact ? 'text-sm font-bold text-[#0A1628]' : 'text-xl font-bold text-[#0A1628] tracking-tight'}>
            {title}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Ratings are calculated exclusively from real completed booking reviews.
          </p>
        </div>

        {stats.averageRating !== null && (
          <div className="flex items-center gap-2.5 bg-[#F7F9FC] border border-slate-200/80 rounded-xl px-3.5 py-2">
            <Star className="w-5 h-5 fill-amber-400 text-amber-400 shrink-0" />
            <div>
              <p className="font-mono text-lg font-bold text-[#0A1628] leading-none tabular-nums">
                {stats.averageRating.toFixed(1)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {stats.totalReviews} {stats.totalReviews === 1 ? 'review' : 'reviews'}
              </p>
            </div>
          </div>
        )}
      </div>

      {reportFeedback && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-900"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{reportFeedback}</span>
        </div>
      )}

      {/* Rating Breakdown (only shown when real published reviews exist) */}
      {!compact && stats.totalReviews > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 py-3 border-y border-slate-100">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = stats.distribution[star];
            const pct = Math.round((count / stats.totalReviews) * 100);
            return (
              <div key={star} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="font-mono font-semibold">{star}★</span>
                  <span className="font-mono tabular-nums">{count}</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Empty State or Review Cards */}
      {publishedReviews.length === 0 ? (
        <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 p-6 text-center space-y-2">
          <MessageSquare className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-[#0A1628]">No Verified Reviews Yet</p>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            {emptyMessage}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {publishedReviews.map((review) => (
            <article
              key={review.id}
              className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <strong className="text-[#0A1628]">
                      {formatPrivacyFriendlyName(review.customerName)}
                    </strong>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-500">{formatReviewDate(review.createdAt)}</span>
                  </div>
                  <p className="text-[11px] text-[#0D9488] font-medium mt-0.5">
                    {review.serviceTitle}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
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
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {review.comment}
              </p>

              {review.photoDataUrl && (
                <div className="pt-1">
                  <img
                    src={review.photoDataUrl}
                    alt={`Customer review photo for ${review.serviceTitle}`}
                    referrerPolicy="no-referrer"
                    className="w-28 h-20 rounded-lg object-cover border border-slate-200"
                  />
                </div>
              )}

              {onReportReview && (
                <div className="pt-1 flex items-center justify-end">
                  {reportingId === review.id ? (
                    <div className="w-full rounded-lg bg-white border border-slate-200 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#0A1628]">
                          Report inappropriate review
                        </span>
                        <button
                          type="button"
                          onClick={() => setReportingId(null)}
                          aria-label="Cancel report"
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <select
                        value={selectedReason}
                        onChange={(e) => setSelectedReason(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-[#0A1628] bg-white"
                      >
                        {REPORT_REVIEW_REASONS.map((reason) => (
                          <option key={reason} value={reason}>
                            {reason}
                          </option>
                        ))}
                      </select>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReportingId(null)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 text-[11px] font-semibold text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSubmitReport(review.id)}
                          className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Submit Report
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReportingId(review.id);
                        setSelectedReason(REPORT_REVIEW_REASONS[0]);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                    >
                      <Flag className="w-3 h-3" />
                      <span>Report</span>
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
