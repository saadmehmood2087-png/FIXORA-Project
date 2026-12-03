import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  DEFAULT_CITY,
  SAMPLE_SERVICES,
  SERVICE_CATEGORIES,
  SUPPORTED_CITIES,
} from '../../data/sampleData';
import { CategoryId, ServiceItem } from '../../types';
import { ServiceVisual } from '../common/ServiceVisual';

type PriceRangeFilter = 'all' | 'under-2000' | '2000-4500' | '4500-plus';
type RatingFilter = 'all' | '4.8' | '4.6';
type SortOption = 'popular' | 'highest-rated' | 'lowest-price';

interface ServicesPageProps {
  searchQuery: string;
  selectedCity: string;
  activeCategory: CategoryId | 'all';
  onSearchChange: (query: string) => void;
  onCityChange: (city: string) => void;
  onSelectCategory: (categoryId: CategoryId | 'all') => void;
  onViewDetails: (service: ServiceItem) => void;
  onBookNow: (service: ServiceItem) => void;
  onBackHome: () => void;
}

const PRICE_RANGES: { id: PriceRangeFilter; label: string }[] = [
  { id: 'all', label: 'All Prices' },
  { id: 'under-2000', label: 'Under PKR 2,000' },
  { id: '2000-4500', label: 'PKR 2,000 – 4,500' },
  { id: '4500-plus', label: 'PKR 4,500 & above' },
];

const RATING_OPTIONS: { id: RatingFilter; label: string }[] = [
  { id: 'all', label: 'Any Demo Rating' },
  { id: '4.8', label: '4.8★ & above (Demo)' },
  { id: '4.6', label: '4.6★ & above (Demo)' },
];

export const ServicesPage: React.FC<ServicesPageProps> = ({
  searchQuery,
  selectedCity,
  activeCategory,
  onSearchChange,
  onCityChange,
  onSelectCategory,
  onViewDetails,
  onBookNow,
  onBackHome,
}) => {
  const [priceRange, setPriceRange] = useState<PriceRangeFilter>('all');
  const [minRating, setMinRating] = useState<RatingFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const effectiveCity = selectedCity || DEFAULT_CITY;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: SAMPLE_SERVICES.length };
    for (const service of SAMPLE_SERVICES) {
      counts[service.categoryId] = (counts[service.categoryId] ?? 0) + 1;
    }
    return counts;
  }, []);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = SAMPLE_SERVICES.filter((srv) => {
      if (activeCategory !== 'all' && srv.categoryId !== activeCategory) {
        return false;
      }

      if (q) {
        const hitsText =
          srv.title.toLowerCase().includes(q) ||
          srv.categoryName.toLowerCase().includes(q) ||
          srv.shortDescription.toLowerCase().includes(q) ||
          srv.includedTasks.some((t) => t.toLowerCase().includes(q));
        if (!hitsText) return false;
      }

      if (priceRange === 'under-2000' && srv.startingPricePkr >= 2000) {
        return false;
      }
      if (
        priceRange === '2000-4500' &&
        (srv.startingPricePkr < 2000 || srv.startingPricePkr > 4500)
      ) {
        return false;
      }
      if (priceRange === '4500-plus' && srv.startingPricePkr < 4500) {
        return false;
      }

      if (minRating === '4.8' && srv.rating < 4.8) return false;
      if (minRating === '4.6' && srv.rating < 4.6) return false;

      return true;
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'highest-rated') {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.reviewCount - a.reviewCount;
      }
      if (sortBy === 'lowest-price') {
        return a.startingPricePkr - b.startingPricePkr;
      }
      return (a.popularityRank ?? 99) - (b.popularityRank ?? 99);
    });
  }, [activeCategory, searchQuery, priceRange, minRating, sortBy]);

  const hasAnyFilter =
    activeCategory !== 'all' ||
    searchQuery.trim().length > 0 ||
    priceRange !== 'all' ||
    minRating !== 'all';

  const handleClearFilters = () => {
    onSelectCategory('all');
    onSearchChange('');
    setPriceRange('all');
    setMinRating('all');
    setSortBy('popular');
  };

  const renderFiltersPanel = () => (
    <div className="space-y-6">
      {/* Categories Filter */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#0A1628]">Service Categories</h2>
          {activeCategory !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer"
            >
              All
            </button>
          )}
        </div>

        <ul className="space-y-1">
          <li>
            <button
              type="button"
              onClick={() => {
                onSelectCategory('all');
                setMobileFiltersOpen(false);
              }}
              className={`w-full px-3 py-2.5 rounded-lg text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-[#0A1628] text-white font-semibold'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>All Categories</span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  activeCategory === 'all' ? 'text-cyan-300' : 'text-slate-400'
                }`}
              >
                {categoryCounts.all}
              </span>
            </button>
          </li>

          {SERVICE_CATEGORIES.map((category) => {
            const isSelected = activeCategory === category.id;
            return (
              <li key={category.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory(category.id);
                    setMobileFiltersOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 rounded-lg text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0A1628] text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{category.name}</span>
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 ml-2 ${
                      isSelected ? 'text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    {categoryCounts[category.id] ?? 0}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Price Range Filter */}
      <div className="pt-5 border-t border-slate-200">
        <h2 className="text-sm font-bold text-[#0A1628] mb-3">
          Price Range (PKR)
        </h2>
        <div className="space-y-1.5">
          {PRICE_RANGES.map((range) => {
            const isSelected = priceRange === range.id;
            return (
              <button
                key={range.id}
                type="button"
                onClick={() => setPriceRange(range.id)}
                className={`w-full px-3 py-2 rounded-lg text-left text-xs sm:text-sm transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#0D9488]/12 text-[#0A1628] font-semibold border border-[#0D9488]/40'
                    : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                }`}
              >
                {range.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Demo Rating Filter */}
      <div className="pt-5 border-t border-slate-200">
        <h2 className="text-sm font-bold text-[#0A1628] mb-3">
          Minimum Rating (Demo)
        </h2>
        <div className="space-y-1.5">
          {RATING_OPTIONS.map((opt) => {
            const isSelected = minRating === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMinRating(opt.id)}
                className={`w-full px-3 py-2 rounded-lg text-left text-xs sm:text-sm transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#0D9488]/12 text-[#0A1628] font-semibold border border-[#0D9488]/40'
                    : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {hasAnyFilter && (
        <div className="pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={handleClearFilters}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1628] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Clear Filters</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="bg-[#F7F9FC] min-h-screen">
      {/* Services Catalog Top Header Banner */}
      <section className="bg-[#0A1628] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          {/* Breadcrumb */}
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
            <span className="text-teal-300 font-medium">Services Catalog</span>
          </div>

          <div className="max-w-3xl">
            <h1
              className="font-extrabold tracking-tight text-white leading-tight"
              style={{ fontSize: 'clamp(1.85rem, 3.6vw, 3rem)' }}
            >
              Home Repair &amp; Maintenance Services
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
              Browse all 10 residential trades with upfront starting rates in PKR,
              standardized inspection checklists, and transparent service durations.
              Demo ratings and sample catalog entries are shown for Stage 1 UI preview.
            </p>
          </div>

          {/* Search & Location Selector Bar */}
          <div className="mt-7 bg-white rounded-xl p-2 shadow-xl shadow-black/25 border border-white/15 max-w-4xl">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              {/* Search by keyword */}
              <div className="relative sm:col-span-7">
                <label htmlFor="catalog-search-input" className="sr-only">
                  Search services by name or keyword
                </label>
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="catalog-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search by service name or keyword (e.g. AC, UPS, Leak, Solar)..."
                  className="w-full h-12 pl-10 pr-9 text-sm text-[#0A1628] placeholder:text-slate-400 bg-slate-50/80 hover:bg-slate-50 focus:bg-white rounded-lg border border-transparent focus:border-[#0D9488] transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search text"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0A1628] p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* City Selector — Sahiwal, Punjab, Pakistan selected by default */}
              <div className="relative sm:col-span-5">
                <label htmlFor="catalog-city-select" className="sr-only">
                  Select city or location
                </label>
                <MapPin className="w-4 h-4 text-[#0D9488] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="catalog-city-select"
                  value={effectiveCity}
                  onChange={(e) => onCityChange(e.target.value)}
                  className="w-full h-12 pl-10 pr-8 text-sm font-medium text-[#0A1628] bg-slate-50/80 hover:bg-slate-50 focus:bg-white rounded-lg border border-transparent focus:border-[#0D9488] transition-colors cursor-pointer truncate"
                >
                  {SUPPORTED_CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Catalog Layout: Sidebar Filters + Responsive Cards Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        {/* Mobile Filter Trigger */}
        <div className="flex lg:hidden items-center justify-between gap-3 mb-5">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-[#0A1628] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#0D9488]" />
            <span>{mobileFiltersOpen ? 'Hide Filters' : 'Categories & Filters'}</span>
          </button>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>

        {/* Collapsible Mobile Filter Drawer */}
        {mobileFiltersOpen && (
          <div className="lg:hidden mb-6 bg-white rounded-2xl border border-slate-200 p-5">
            {renderFiltersPanel()}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Desktop Sidebar */}
          <aside
            aria-label="Service filters"
            className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 p-5 sticky top-22"
          >
            {renderFiltersPanel()}
          </aside>

          {/* Catalog Content */}
          <div className="lg:col-span-9">
            {/* Toolbar: Result Count + Sort Control */}
            <div className="bg-white rounded-xl border border-slate-200/90 px-4 sm:px-5 py-3.5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-slate-600">
                <span className="font-bold text-[#0A1628] tabular-nums">
                  {filteredServices.length}
                </span>{' '}
                {filteredServices.length === 1 ? 'service' : 'services'} available in{' '}
                <strong className="text-[#0D9488] font-semibold">
                  {effectiveCity}
                </strong>
                <span className="text-slate-400"> · Demo catalog</span>
              </div>

              <div className="flex items-center gap-3 self-start sm:self-auto">
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="catalog-sort-select"
                    className="text-xs font-medium text-slate-500 whitespace-nowrap"
                  >
                    Sort by
                  </label>
                  <select
                    id="catalog-sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="h-9 pl-3 pr-7 rounded-lg border border-slate-200 bg-[#F7F9FC] text-xs font-semibold text-[#0A1628] focus:border-[#0D9488] cursor-pointer"
                  >
                    <option value="popular">Popular</option>
                    <option value="highest-rated">Highest Rated</option>
                    <option value="lowest-price">Lowest Price</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Responsive Cards Grid OR Empty State */}
            {filteredServices.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredServices.map((service) => (
                  <article
                    key={service.id}
                    className="group bg-white rounded-2xl border border-slate-200/90 overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0D9488]/55 hover:shadow-lg hover:shadow-[#0A1628]/6"
                  >
                    <div>
                      <ServiceVisual
                        categoryId={service.visualTheme}
                        title={service.title}
                        imageUrl={service.imageUrl}
                        className="aspect-[4/3]"
                      />

                      <div className="p-5">
                        {/* Unboxed Metadata Line */}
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

                        <h3 className="text-base font-bold text-[#0A1628] leading-snug group-hover:text-[#0D9488] transition-colors">
                          {service.title}
                        </h3>

                        <p className="mt-2 text-sm text-slate-600 leading-relaxed line-clamp-2">
                          {service.shortDescription}
                        </p>

                        {/* Clearly Labelled Demo Rating */}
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

                    {/* Price + View Details / Book Now Actions */}
                    <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/50 space-y-3">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-slate-500">Starting from</span>
                        <span className="font-mono text-base font-bold text-[#0A1628] tabular-nums">
                          PKR {service.startingPricePkr.toLocaleString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onViewDetails(service)}
                          className="py-2.5 px-3 rounded-lg border border-slate-300 bg-white hover:border-[#0A1628] text-[#0A1628] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onBookNow(service)}
                          className="py-2.5 px-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <span>Book Now</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200/90 px-6 py-16 text-center">
                <h2 className="text-lg font-bold text-[#0A1628]">
                  No services match your selected filters
                </h2>
                <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  Try clearing your price range, rating filter, or search term to explore all
                  available sample services in {effectiveCity}.
                </p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Clear All Filters</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
