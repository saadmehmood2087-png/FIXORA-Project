import React from 'react';
import {
  ArrowLeft,
  Calendar,
  ClipboardList,
  Clock,
  Home,
  Info,
  Mail,
  MapPin,
  Phone,
  Plus,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  formatReadableDate,
  IS_FIREBASE_BOOKING_CONFIGURED,
} from '../../services/bookingStore';
import { BookingRecord } from '../../types';
import { ServiceVisual } from '../common/ServiceVisual';

interface MyBookingsPageProps {
  bookings: BookingRecord[];
  onCancelBooking: (bookingId: string) => void;
  onBrowseServices: () => void;
  onReturnHome: () => void;
}

export const MyBookingsPage: React.FC<MyBookingsPageProps> = ({
  bookings,
  onCancelBooking,
  onBrowseServices,
  onReturnHome,
}) => {
  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Top Bar */}
      <div className="bg-white border-b border-slate-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onReturnHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Home</span>
          </button>

          <button
            type="button"
            onClick={onBrowseServices}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Book New Service</span>
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-6">
        {/* Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#0D9488] mb-1">
              Customer Bookings · Prepared for Dashboard Integration
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1628]">
              My Service Bookings
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Review your scheduled repair requests, Booking IDs, technician assignments, and
              estimated PKR pricing.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500">
            {bookings.length} {bookings.length === 1 ? 'Booking' : 'Bookings'} Recorded
          </span>
        </div>

        {/* Temporary Demo Mode Notice */}
        {!IS_FIREBASE_BOOKING_CONFIGURED && (
          <div className="rounded-xl bg-amber-50/90 border border-amber-200 px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-amber-950">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-semibold">Temporary Demo Storage:</strong> Firebase Auth
              and Firestore are not configured yet. Bookings shown here are stored locally in
              this browser only and structured for upcoming Customer and Admin Dashboard modules.
            </p>
          </div>
        )}

        {/* Empty State or Booking Cards */}
        {bookings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0A1628]/5 border border-slate-200 text-[#0D9488] flex items-center justify-center mx-auto">
              <ClipboardList className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0A1628]">No Service Bookings Yet</h2>
              <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                Choose a service from the FIXORA catalog or use the AI Repair Assistant to book
                your first home maintenance visit.
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onBrowseServices}
                className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Explore Services
              </button>
              <button
                type="button"
                onClick={onReturnHome}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Return to Home</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking) => {
              const isCancelled = booking.status === 'Cancelled';

              return (
                <article
                  key={booking.id}
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12">
                    {/* Thumbnail */}
                    <div className="md:col-span-3">
                      <ServiceVisual
                        categoryId={booking.categoryId}
                        title={booking.serviceTitle}
                        imageUrl={booking.serviceImageUrl}
                        className="aspect-[16/10] md:aspect-auto md:h-full w-full min-h-[160px]"
                      />
                    </div>

                    {/* Details */}
                    <div className="md:col-span-9 p-5 sm:p-6 flex flex-col justify-between gap-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-[#0A1628]">
                              {booking.id}
                            </span>
                            <span>·</span>
                            <span className="text-[#0D9488] font-semibold">
                              {booking.categoryName}
                            </span>
                            <span>·</span>
                            <span>Demo Record</span>
                          </div>
                          <h2 className="mt-1 text-lg font-bold text-[#0A1628]">
                            {booking.serviceTitle}
                          </h2>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border ${
                            isCancelled
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {isCancelled ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {booking.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600 pt-3 border-t border-slate-100">
                        <div className="space-y-1">
                          <span className="block text-[11px] font-semibold text-slate-400 uppercase">
                            Date &amp; Time
                          </span>
                          <p className="font-semibold text-[#0A1628] inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
                            {formatReadableDate(booking.bookingDate)}
                          </p>
                          <p>{booking.timeSlot}</p>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[11px] font-semibold text-slate-400 uppercase">
                            Location &amp; Customer
                          </span>
                          <p className="font-semibold text-[#0A1628]">{booking.customerName}</p>
                          <p className="truncate">{booking.serviceAddress}</p>
                          <p className="text-slate-500">{booking.city}</p>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[11px] font-semibold text-slate-400 uppercase">
                            Technician &amp; Estimate
                          </span>
                          <p className="font-semibold text-[#0A1628] inline-flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-[#0D9488]" />
                            {booking.assignedTechnicianName ?? 'Pending Assignment'}
                          </p>
                          <p className="font-mono font-bold text-[#0A1628] tabular-nums">
                            PKR {booking.estimatedPricePkr.toLocaleString()} ·{' '}
                            <span className="font-sans font-medium text-slate-500">
                              Cash After Service
                            </span>
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 bg-[#F7F9FC] rounded-lg px-3.5 py-2.5 border border-slate-200/70">
                        <strong className="text-[#0A1628]">Problem Note:</strong>{' '}
                        {booking.problemDescription}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-[11px] text-slate-500 font-mono">
                          Contact: {booking.customerPhone} · {booking.customerEmail}
                        </span>

                        {!isCancelled && (
                          <button
                            type="button"
                            onClick={() => onCancelBooking(booking.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-600 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel Request</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Support Footer Strip */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <span className="font-semibold text-[#0A1628]">FIXORA Booking Assistance</span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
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
      </div>
    </div>
  );
};
