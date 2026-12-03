import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  DEFAULT_CITY,
  SAMPLE_SERVICES,
  SUPPORTED_CITIES,
} from '../../data/sampleData';
import { CategoryId, ReviewRecord, ServiceItem } from '../../types';
import { calculateReviewStats } from '../../services/reviewStore';
import { ServiceVisual } from '../common/ServiceVisual';
import { ReviewSection } from '../reviews/ReviewSection';

interface ServiceDetailPageProps {
  service: ServiceItem;
  selectedCity: string;
  serviceReviews?: ReviewRecord[];
  onReportReview?: (reviewId: string, reason: string) => { error?: string };
  onCityChange: (city: string) => void;
  onBackToServices: () => void;
  onBackHome: () => void;
  onSelectCategory: (categoryId: CategoryId) => void;
  onBookService: (service: ServiceItem) => void;
  onSelectRelated: (service: ServiceItem) => void;
}

const DEFAULT_WHY_CHOOSE = [
  'Upfront starting PKR rate shown clearly before confirming an appointment',
  'Structured inspection checklist so nothing important is skipped',
  'Clean residential handling with proper insulated and diagnostic tools',
  'Transparent parts estimate provided before any replacement hardware is billed',
];

export const ServiceDetailPage: React.FC<ServiceDetailPageProps> = ({
  service,
  selectedCity,
  serviceReviews = [],
  onReportReview,
  onCityChange,
  onBackToServices,
  onBackHome,
  onSelectCategory,
  onBookService,
  onSelectRelated,
}) => {
  const effectiveCity = selectedCity || DEFAULT_CITY;
  const reviewStats = useMemo(() => calculateReviewStats(serviceReviews), [serviceReviews]);

  // Gallery slides: real service photos (when present) + FIXORA technical specification frame
  const galleryItems = useMemo(() => {
    const photos =
      service.galleryImages && service.galleryImages.length > 0
        ? service.galleryImages
        : service.imageUrl
        ? [service.imageUrl]
        : [];
    return [
      ...photos.map((url, idx) => ({
        id: `photo-${idx}`,
        type: 'photo' as const,
        url,
        label: idx === 0 ? 'Primary View' : `Detail View ${idx + 1}`,
      })),
      {
        id: 'blueprint',
        type: 'schematic' as const,
        url: undefined,
        label: 'Service Standard',
      },
    ];
  }, [service]);

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  useEffect(() => {
    setActiveSlideIndex(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [service.id]);

  const relatedServices = useMemo(() => {
    const sameCategory = SAMPLE_SERVICES.filter(
      (s) => s.id !== service.id && s.categoryId === service.categoryId
    );
    const others = SAMPLE_SERVICES.filter(
      (s) => s.id !== service.id && s.categoryId !== service.categoryId
    );
    return [...sameCategory, ...others].slice(0, 3);
  }, [service]);

  const activeSlide = galleryItems[activeSlideIndex] ?? galleryItems[0];
  const whyChoosePoints =
    service.whyChoosePoints && service.whyChoosePoints.length > 0
      ? service.whyChoosePoints
      : DEFAULT_WHY_CHOOSE;

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Top Breadcrumb Bar */}
      <div className="bg-white border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={onBackHome}
              className="hover:text-[#0A1628] transition-colors cursor-pointer"
            >
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={onBackToServices}
              className="hover:text-[#0A1628] transition-colors cursor-pointer"
            >
              Services
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => onSelectCategory(service.categoryId)}
              className="hover:text-[#0D9488] transition-colors cursor-pointer"
            >
              {service.categoryName}
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-[#0A1628] font-semibold truncate max-w-[220px] sm:max-w-none">
              {service.title}
            </span>
          </nav>

          <button
            type="button"
            onClick={onBackToServices}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Services</span>
          </button>
        </div>
      </div>

      {/* Main Split Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column: Image Gallery + What's Included + Why Choose */}
          <div className="lg:col-span-7 space-y-8">
            {/* Large Primary Image + Interactive Gallery Thumbnails */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4">
              <div className="rounded-xl overflow-hidden">
                <ServiceVisual
                  categoryId={service.visualTheme}
                  title={service.title}
                  imageUrl={activeSlide.type === 'photo' ? activeSlide.url : undefined}
                  className="aspect-[16/10] w-full"
                />
              </div>

              {galleryItems.length > 1 && (
                <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {galleryItems.map((item, idx) => {
                    const isSelected = idx === activeSlideIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveSlideIndex(idx)}
                        aria-label={`Show ${item.label}`}
                        className={`rounded-lg overflow-hidden border-2 transition-all cursor-pointer text-left ${
                          isSelected
                            ? 'border-[#0D9488] shadow-xs'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        <ServiceVisual
                          categoryId={service.visualTheme}
                          title={`${service.title} — ${item.label}`}
                          imageUrl={item.type === 'photo' ? item.url : undefined}
                          className="aspect-[4/3] w-full"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* What's Included */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7">
              <h2 className="text-xl font-bold text-[#0A1628] tracking-tight">
                What&apos;s Included
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Every visit follows a standardized checklist before job sign-off.
              </p>

              <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {service.includedTasks.map((task) => (
                  <li
                    key={task}
                    className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F9FC] border border-slate-200/70 text-sm text-slate-700"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                    <span>{task}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Why Choose This Service */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7">
              <h2 className="text-xl font-bold text-[#0A1628] tracking-tight">
                Why Choose This Service
              </h2>
              <div className="mt-5 space-y-3.5">
                {whyChoosePoints.map((point) => (
                  <div key={point} className="flex items-start gap-3 text-sm text-slate-700">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{point}</span>
                  </div>
                ))}
              </div>
            </section>
            {/* Customer Reviews Section (Real Submitted Reviews Only) */}
            <ReviewSection
              title="Customer Reviews & Ratings"
              reviews={serviceReviews}
              onReportReview={onReportReview}
              emptyMessage={`No customer reviews yet for ${service.title}. After a booking is marked Completed, customers can share a 1–5 star review and optional photo.`}
            />
          </div>

          {/* Right Column: Sticky Booking Summary & Service Overview */}
          <aside className="lg:col-span-5 lg:sticky lg:top-22">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7 shadow-sm">
              {/* Category & Real Rating Metadata */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mb-3">
                <span className="font-semibold text-[#0D9488]">
                  {service.categoryName}
                </span>
                <span aria-hidden="true">·</span>
                {reviewStats.averageRating !== null ? (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <strong className="font-mono text-[#0A1628]">
                      {reviewStats.averageRating.toFixed(1)}
                    </strong>
                    <span>
                      ({reviewStats.totalReviews}{' '}
                      {reviewStats.totalReviews === 1 ? 'verified review' : 'verified reviews'})
                    </span>
                  </span>
                ) : (
                  <span>No customer reviews yet</span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1628] leading-snug">
                {service.title}
              </h1>

              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
                {service.shortDescription}
              </p>

              {/* Key Pricing & Duration Metrics */}
              <div className="mt-6 py-5 border-y border-slate-200/90 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Starting price</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#0A1628] tabular-nums">
                    PKR {service.startingPricePkr.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Inspection &amp; base labor
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Estimated duration</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-base font-bold text-[#0A1628] tabular-nums">
                    <Clock className="w-4 h-4 text-[#0D9488]" />
                    <span>{service.estimatedDuration}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Typical residential visit
                  </p>
                </div>
              </div>

              {/* Service Location Selector */}
              <div className="mt-5">
                <label
                  htmlFor="detail-city-select"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Service Location
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#0D9488] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="detail-city-select"
                    value={effectiveCity}
                    onChange={(e) => onCityChange(e.target.value)}
                    className="w-full h-11 pl-10 pr-8 rounded-lg border border-slate-200 bg-[#F7F9FC] text-sm font-medium text-[#0A1628] focus:border-[#0D9488] cursor-pointer"
                  >
                    {SUPPORTED_CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Primary Book This Service CTA */}
              <button
                type="button"
                onClick={() => onBookService(service)}
                className="mt-6 w-full py-3.5 px-5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4" />
                <span>Book This Service</span>
              </button>

              <p className="mt-4 text-xs text-slate-500 leading-relaxed">
                Demo catalog notice: Displayed pricing, ratings, and availability are sample
                UI data. Proceeding opens our Stage-1 Booking Flow preview ready for future
                Firestore booking integration.
              </p>
            </div>
          </aside>
        </div>

        {/* Related Services */}
        <section aria-labelledby="related-services-heading" className="mt-14 pt-12 border-t border-slate-200/90">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-semibold text-[#0D9488] mb-1">
                Explore More
              </p>
              <h2
                id="related-services-heading"
                className="text-xl sm:text-2xl font-bold text-[#0A1628] tracking-tight"
              >
                Related Home Services
              </h2>
            </div>

            <button
              type="button"
              onClick={onBackToServices}
              className="text-xs sm:text-sm font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors whitespace-nowrap cursor-pointer"
            >
              View full catalog →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedServices.map((rel) => (
              <article
                key={rel.id}
                className="group bg-white rounded-2xl border border-slate-200/90 overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0D9488]/50 hover:shadow-md"
              >
                <div>
                  <ServiceVisual
                    categoryId={rel.visualTheme}
                    title={rel.title}
                    imageUrl={rel.imageUrl}
                    className="aspect-[16/10]"
                  />
                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                      <span className="font-semibold text-[#0D9488]">
                        {rel.categoryName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{rel.estimatedDuration}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0A1628] group-hover:text-[#0D9488] transition-colors">
                      {rel.title}
                    </h3>
                    <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span className="font-mono font-semibold text-[#0A1628] tabular-nums">
                        {rel.rating.toFixed(1)}
                      </span>
                      <span>Demo ({rel.reviewCount})</span>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
                  <span className="font-mono text-sm font-bold text-[#0A1628] tabular-nums">
                    PKR {rel.startingPricePkr.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectRelated(rel)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
                  >
                    <span>View Details</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
