import React, { useMemo } from 'react';
import { ArrowUpRight, Clock, RotateCcw, Star } from 'lucide-react';
import { SAMPLE_SERVICES, SERVICE_CATEGORIES } from '../../data/sampleData';
import { CategoryId, ServiceItem } from '../../types';
import { ServiceVisual } from '../common/ServiceVisual';

interface PopularServicesSectionProps {
  activeCategory: CategoryId | 'all';
  searchQuery: string;
  selectedCity: string;
  onSelectCategory: (categoryId: CategoryId | 'all') => void;
  onResetFilters: () => void;
  onViewService: (service: ServiceItem) => void;
  onBrowseCatalog?: () => void;
}

/**
 * Core 8 Popular Services shown by default on the homepage:
 * Electrician, Plumbing, AC Repair, Painting, Carpentry,
 * Appliance Repair, Cleaning, and CCTV Installation.
 */
const POPULAR_CATEGORY_ORDER: CategoryId[] = [
  'electrician',
  'plumbing',
  'ac-technician',
  'painting',
  'carpentry',
  'appliance-repair',
  'cleaning-services',
  'cctv-installation',
];

export const PopularServicesSection: React.FC<PopularServicesSectionProps> = ({
  activeCategory,
  searchQuery,
  selectedCity,
  onSelectCategory,
  onResetFilters,
  onViewService,
  onBrowseCatalog,
}) => {
  const [showAllCatalog, setShowAllCatalog] = React.useState(false);

  const displayedServices = useMemo(() => {
    const trimmedQuery = searchQuery.trim().toLowerCase();

    // Start from the full catalog when filtering or searching;
    // otherwise display the curated 8 popular services in exact order.
    let list: ServiceItem[];
    if (activeCategory !== 'all' || trimmedQuery || showAllCatalog) {
      list = SAMPLE_SERVICES;
    } else {
      list = POPULAR_CATEGORY_ORDER.map((catId) =>
        SAMPLE_SERVICES.find((srv) => srv.categoryId === catId)
      ).filter((item): item is ServiceItem => Boolean(item));
    }

    if (activeCategory !== 'all') {
      list = list.filter((srv) => srv.categoryId === activeCategory);
    }

    if (trimmedQuery) {
      list = list.filter(
        (srv) =>
          srv.title.toLowerCase().includes(trimmedQuery) ||
          srv.categoryName.toLowerCase().includes(trimmedQuery) ||
          srv.shortDescription.toLowerCase().includes(trimmedQuery) ||
          srv.includedTasks.some((task) => task.toLowerCase().includes(trimmedQuery))
      );
    }

    return list;
  }, [activeCategory, searchQuery, showAllCatalog]);

  const activeCategoryName = useMemo(() => {
    if (activeCategory === 'all') return null;
    return SERVICE_CATEGORIES.find((cat) => cat.id === activeCategory)?.name ?? null;
  }, [activeCategory]);

  const hasActiveFilter = activeCategory !== 'all' || searchQuery.trim().length > 0;

  return (
    <section
      id="services"
      aria-labelledby="popular-services-heading"
      className="py-16 sm:py-22 bg-[#F7F9FC] border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header + Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#0D9488] mb-2">
              Popular Services
            </p>
            <h2
              id="popular-services-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0A1628]"
            >
              Most requested home repair &amp; maintenance services
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Clear starting estimates in PKR with standardized inspection checklists.
              Ratings and pricing below are sample demo data prepared for database integration.
            </p>
          </div>

          {/* Interactive View / Filter Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            {!hasActiveFilter && (
              <div
                role="group"
                aria-label="Catalog view scope"
                className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => setShowAllCatalog(false)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    !showAllCatalog
                      ? 'bg-white text-[#0A1628] shadow-xs'
                      : 'text-slate-600 hover:text-[#0A1628]'
                  }`}
                >
                  Popular (8)
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllCatalog(true)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    showAllCatalog
                      ? 'bg-white text-[#0A1628] shadow-xs'
                      : 'text-slate-600 hover:text-[#0A1628]'
                  }`}
                >
                  All Categories (10)
                </button>
              </div>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0A1628] bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>Reset Filters</span>
              </button>
            )}

            {onBrowseCatalog && (
              <button
                type="button"
                onClick={onBrowseCatalog}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Open Full Catalog</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Active Search / City Context Summary (Clean Unboxed Metadata Line) */}
        {(hasActiveFilter || selectedCity) && (
          <div className="mb-8 pb-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold text-[#0A1628] tabular-nums">
                Showing {displayedServices.length}{' '}
                {displayedServices.length === 1 ? 'service' : 'services'}
              </span>
              {activeCategoryName && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span>
                    Category: <strong className="text-[#0A1628] font-medium">{activeCategoryName}</strong>
                  </span>
                </>
              )}
              {searchQuery.trim() && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span>
                    Search: <strong className="text-[#0A1628] font-medium">“{searchQuery.trim()}”</strong>
                  </span>
                </>
              )}
              {selectedCity && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span>
                    City: <strong className="text-[#0D9488] font-medium">{selectedCity}</strong>
                  </span>
                </>
              )}
            </div>

            {activeCategory !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectCategory('all')}
                className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer"
              >
                View all popular services
              </button>
            )}
          </div>
        )}

        {/* Services Responsive Grid or Empty State */}
        {displayedServices.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {displayedServices.map((service) => (
              <article
                key={service.id}
                className="group bg-white rounded-2xl border border-slate-200/90 overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0D9488]/50 hover:shadow-lg hover:shadow-[#0A1628]/6"
              >
                <div>
                  {/* Service Visual Header (with automatic image fallback) */}
                  <ServiceVisual
                    categoryId={service.visualTheme}
                    title={service.title}
                    imageUrl={service.imageUrl}
                    className="aspect-[4/3]"
                  />

                  {/* Card Body */}
                  <div className="p-5">
                    {/* Unboxed Metadata Row */}
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                      <span className="font-semibold text-[#0D9488]">
                        {service.categoryName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {service.estimatedDuration}
                      </span>
                    </div>

                    {/* Service Title */}
                    <h3 className="text-base font-bold text-[#0A1628] leading-snug group-hover:text-[#0D9488] transition-colors">
                      {service.title}
                    </h3>

                    {/* Short Description */}
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {service.shortDescription}
                    </p>

                    {/* Rating Placeholder Clearly Marked as Demo */}
                    <div className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                      <span className="font-mono font-semibold text-[#0A1628] tabular-nums">
                        {service.rating.toFixed(1)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>Demo rating ({service.reviewCount} sample)</span>
                    </div>
                  </div>
                </div>

                {/* Card Footer: Starting PKR Price + View Service Action */}
                <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500">Starting from</p>
                    <p className="font-mono text-base font-bold text-[#0A1628] tabular-nums">
                      PKR {service.startingPricePkr.toLocaleString()}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewService(service)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>View Service</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/90 px-6 py-14 text-center max-w-xl mx-auto">
            <h3 className="text-lg font-bold text-[#0A1628]">
              No matching services found
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              We couldn&apos;t find a sample service matching “{searchQuery.trim()}”.
              Try searching for Electrician, Plumbing, AC, Painting, or reset your filters.
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Show All Popular Services</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
