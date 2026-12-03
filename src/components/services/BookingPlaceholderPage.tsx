import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import { DEFAULT_CITY, SUPPORTED_CITIES } from '../../data/sampleData';
import { AuthModalMode, ServiceItem } from '../../types';
import { ServiceVisual } from '../common/ServiceVisual';

interface BookingPlaceholderPageProps {
  service: ServiceItem;
  selectedCity: string;
  initialNotes?: string;
  onCityChange: (city: string) => void;
  onBackToDetail: () => void;
  onBackToServices: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

const TIME_SLOTS = [
  '09:00 AM – 11:00 AM',
  '11:30 AM – 01:30 PM',
  '02:30 PM – 04:30 PM',
  '05:00 PM – 07:00 PM',
];

/**
 * Prepared Booking Flow Route Placeholder (/booking/:serviceId)
 * Designed so Stage 2 Firestore booking creation & status tracking
 * can plug directly into this screen without redesigning the flow.
 */
export const BookingPlaceholderPage: React.FC<BookingPlaceholderPageProps> = ({
  service,
  selectedCity,
  initialNotes = '',
  onCityChange,
  onBackToDetail,
  onBackToServices,
  onOpenAuth,
}) => {
  const effectiveCity = selectedCity || DEFAULT_CITY;
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredSlot, setPreferredSlot] = useState(TIME_SLOTS[0]);
  const [notes, setNotes] = useState(initialNotes);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setNotes(initialNotes);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [service.id, initialNotes]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      setError('Please enter your name, contact phone number, and street address.');
      return;
    }
    setError(null);
    setSubmitted(true);
  };

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Top Bar */}
      <div className="bg-white border-b border-slate-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToDetail}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Service Details</span>
          </button>

          <span className="font-mono text-xs text-slate-500">
            Route Preview: /booking/{service.id}
          </span>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        <div className="mb-7">
          <p className="text-sm font-semibold text-[#0D9488] mb-1.5">
            Booking Flow Placeholder · Ready for Stage 2 Backend
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1628]">
            Schedule Your Service Request
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
            Preview the upcoming FIXORA booking workflow. Submitting this form validates
            your input locally without creating a live database booking yet.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Booking Form Preview */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7">
            {submitted ? (
              <div className="py-6 space-y-5">
                <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 text-[#0D9488] flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#0A1628]">
                    Booking Preview Validated
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Thank you, <strong className="text-[#0A1628]">{customerName}</strong>. Your
                    request preview for <strong className="text-[#0A1628]">{service.title}</strong>{' '}
                    in <strong className="text-[#0D9488]">{effectiveCity}</strong> ({preferredSlot})
                    is ready. In the next milestone, this screen will submit directly to Cloud
                    Firestore and assign a technician.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F9FC] border border-slate-200 text-xs text-slate-600 space-y-1.5">
                  <p>
                    <strong className="text-[#0A1628]">Service:</strong> {service.title}
                  </p>
                  <p>
                    <strong className="text-[#0A1628]">Location:</strong> {address}, {effectiveCity}
                  </p>
                  <p>
                    <strong className="text-[#0A1628]">Preferred Window:</strong>{' '}
                    {preferredDate || 'Next available day'} · {preferredSlot}
                  </p>
                  <p className="font-mono">
                    <strong className="font-sans text-[#0A1628]">Estimated Base Fee:</strong> PKR{' '}
                    {service.startingPricePkr.toLocaleString()}
                  </p>
                  <div className="pt-2.5 mt-2.5 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      <strong className="text-[#0A1628]">Need help?</strong>
                    </span>
                    <a
                      href="tel:0303-2208208"
                      className="font-mono text-[#0D9488] hover:text-[#0A1628] transition-colors"
                    >
                      0303-2208208
                    </a>
                    <a
                      href="mailto:saadamir818@gmail.com"
                      className="text-[#0D9488] hover:text-[#0A1628] transition-colors"
                    >
                      saadamir818@gmail.com
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onBackToServices}
                    className="px-5 py-2.5 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Browse More Services
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="px-5 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-[#0A1628] hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Preview Account Sign Up
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="bk-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="bk-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Saad Mehmood"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488]"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Phone Number
                    </label>
                    <input
                      id="bk-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="bk-city" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      City / Location
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[#0D9488] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        id="bk-city"
                        value={effectiveCity}
                        onChange={(e) => onCityChange(e.target.value)}
                        className="w-full h-11 pl-9 pr-7 rounded-lg border border-slate-200 bg-white text-sm text-[#0A1628] focus:border-[#0D9488] cursor-pointer"
                      >
                        {SUPPORTED_CITIES.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="bk-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Preferred Date
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="bk-date"
                        type="date"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="w-full h-11 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="bk-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Street Address / Area
                  </label>
                  <input
                    id="bk-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Enter your locality or neighborhood"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488]"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    Preferred Arrival Window
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {TIME_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setPreferredSlot(slot)}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold text-left transition-colors cursor-pointer ${
                          preferredSlot === slot
                            ? 'bg-[#0A1628] text-white border-[#0A1628]'
                            : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="bk-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Problem Details (Optional)
                  </label>
                  <textarea
                    id="bk-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Share any helpful details about the repair issue..."
                    className="w-full p-3.5 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488] resize-none"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Continue Booking Preview
                </button>
              </form>
            )}
          </div>

          {/* Right: Selected Service Summary Card */}
          <aside className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
            <ServiceVisual
              categoryId={service.visualTheme}
              title={service.title}
              imageUrl={service.imageUrl}
              className="aspect-[16/10] w-full"
            />
            <div className="p-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#0D9488]">
                  {service.categoryName}
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#0A1628]">
                  {service.title}
                </h2>
              </div>

              <div className="py-3.5 border-y border-slate-100 space-y-2 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <span>Location</span>
                  <strong className="text-[#0A1628]">{effectiveCity}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>Estimated duration</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#0A1628]">
                    <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                    {service.estimatedDuration}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span>Starting estimate</span>
                  <strong className="font-mono text-base text-[#0A1628] tabular-nums">
                    PKR {service.startingPricePkr.toLocaleString()}
                  </strong>
                </div>
              </div>

              <div className="pt-3.5 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                <p className="font-semibold text-[#0A1628]">FIXORA Support</p>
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

              <p className="text-xs text-slate-500 leading-relaxed">
                This booking placeholder is prepared for Stage 2 Firebase Auth &amp; Firestore
                booking persistence. No real payment or technician dispatch occurs yet.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
