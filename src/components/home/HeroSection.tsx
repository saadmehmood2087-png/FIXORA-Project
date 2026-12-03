import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SAMPLE_SERVICES, SERVICE_CATEGORIES, SUPPORTED_CITIES } from '../../data/sampleData';
import { CategoryId } from '../../types';
import { HeroArchitecturalShowcase } from '../common/ServiceVisual';

interface HeroSectionProps {
  searchQuery: string;
  selectedCity: string;
  onSearchChange: (query: string) => void;
  onCityChange: (city: string) => void;
  onExecuteSearch: (query: string, city: string, categoryId?: CategoryId) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  searchQuery,
  selectedCity,
  onSearchChange,
  onCityChange,
  onExecuteSearch,
}) => {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const quickSuggestions = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) {
      return SERVICE_CATEGORIES.slice(0, 5).map((cat) => ({
        label: cat.name,
        sublabel: cat.shortDescription,
        categoryId: cat.id,
      }));
    }

    const matchedCategories = SERVICE_CATEGORIES.filter(
      (cat) =>
        cat.name.toLowerCase().includes(trimmed) ||
        cat.shortDescription.toLowerCase().includes(trimmed)
    ).map((cat) => ({
      label: cat.name,
      sublabel: cat.shortDescription,
      categoryId: cat.id,
    }));

    const matchedServices = SAMPLE_SERVICES.filter(
      (srv) =>
        srv.title.toLowerCase().includes(trimmed) ||
        srv.categoryName.toLowerCase().includes(trimmed)
    ).map((srv) => ({
      label: srv.title,
      sublabel: `${srv.categoryName} · From PKR ${srv.startingPricePkr.toLocaleString()}`,
      categoryId: srv.categoryId,
    }));

    return [...matchedServices, ...matchedCategories].slice(0, 6);
  }, [searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    onExecuteSearch(searchQuery, selectedCity);
  };

  return (
    <section
      id="home"
      className="relative overflow-hidden bg-[#0A1628] text-white"
    >
      {/* Subtle ambient depth without garish neon */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 18% 12%, rgba(20, 184, 166, 0.14), transparent 46%), radial-gradient(circle at 86% 78%, rgba(6, 182, 212, 0.12), transparent 48%)',
        }}
        aria-hidden="true"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 lg:py-22">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column: Proposition & Interactive Search */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold tracking-wide text-teal-300 mb-3">
              Your Smart Home Services Marketplace.
            </p>

            <h1
              className="font-extrabold tracking-tight text-white leading-[1.08]"
              style={{ fontSize: 'clamp(2.5rem, 4.6vw, 4.15rem)' }}
            >
              Find. Book. Fix.
            </h1>

            <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              Trusted professionals for every home repair and maintenance need.
              Compare transparent PKR starting rates across electrical, plumbing,
              AC servicing, solar care, and home security.
            </p>

            {/* Primary Search & City Selector Bar */}
            <form
              onSubmit={handleSubmit}
              className="mt-8 bg-white rounded-xl p-2 shadow-xl shadow-black/25 border border-white/15"
              role="search"
              aria-label="Search home services"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                {/* Service Search Input */}
                <div className="relative sm:col-span-6">
                  <label htmlFor="hero-service-search" className="sr-only">
                    What service do you need?
                  </label>
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="hero-service-search"
                    type="text"
                    value={searchQuery}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                    onChange={(e) => {
                      onSearchChange(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="Search service (e.g. AC, Plumber, CCTV)"
                    className="w-full h-12 pl-10 pr-8 text-sm text-[#0A1628] placeholder:text-slate-400 bg-slate-50/70 hover:bg-slate-50 focus:bg-white rounded-lg border border-transparent focus:border-[#0D9488] transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Clear search query"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Instant Autocomplete Suggestions */}
                  {showSuggestions && quickSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden text-left">
                      <div className="px-3.5 py-2 border-b border-slate-100 text-[11px] font-medium text-slate-500">
                        {searchQuery.trim() ? 'Matching Services' : 'Popular Searches'}
                      </div>
                      <ul className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                        {quickSuggestions.map((item, index) => (
                          <li key={`${item.label}-${index}`}>
                            <button
                              type="button"
                              onMouseDown={() => {
                                onSearchChange(item.label);
                                setShowSuggestions(false);
                                onExecuteSearch(item.label, selectedCity, item.categoryId);
                              }}
                              className="w-full px-3.5 py-2.5 hover:bg-slate-50 text-left transition-colors cursor-pointer"
                            >
                              <p className="text-sm font-semibold text-[#0A1628] truncate">
                                {item.label}
                              </p>
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {item.sublabel}
                              </p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* City Selector */}
                <div className="relative sm:col-span-4">
                  <label htmlFor="hero-city-select" className="sr-only">
                    Select your city
                  </label>
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="hero-city-select"
                    value={selectedCity}
                    onChange={(e) => onCityChange(e.target.value)}
                    className="w-full h-12 pl-9 pr-7 text-sm text-[#0A1628] bg-slate-50/70 hover:bg-slate-50 focus:bg-white rounded-lg border border-transparent focus:border-[#0D9488] transition-colors cursor-pointer truncate"
                  >
                    <option value="">Select Your City</option>
                    {SUPPORTED_CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Primary Search Submit CTA */}
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="w-full h-12 px-4 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Search
                  </button>
                </div>
              </div>
            </form>

            {/* Quick Category Shortcut Text Links */}
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-400">
              <span className="text-slate-400">Popular:</span>
              {(['ac-technician', 'electrician', 'plumbing', 'solar-services'] as CategoryId[]).map(
                (catId, idx) => {
                  const cat = SERVICE_CATEGORIES.find((c) => c.id === catId);
                  if (!cat) return null;
                  return (
                    <React.Fragment key={cat.id}>
                      {idx > 0 && <span aria-hidden="true" className="text-slate-600">·</span>}
                      <button
                        type="button"
                        onClick={() => onExecuteSearch('', selectedCity, cat.id)}
                        className="text-slate-300 hover:text-cyan-300 underline-offset-4 hover:underline transition-colors cursor-pointer"
                      >
                        {cat.name}
                      </button>
                    </React.Fragment>
                  );
                }
              )}
            </div>

            {/* Trust Signals (Clean unboxed metadata strip — zero pills) */}
            <div className="mt-9 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs sm:text-sm text-slate-200">
              <div className="inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
                <span>Verified Professionals</span>
              </div>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
              <div className="inline-flex items-center gap-2">
                <Lock className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Secure Booking</span>
              </div>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
              <div className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                <span>Reliable Service</span>
              </div>
            </div>
          </div>

          {/* Right Column: Realistic Home & Technician Photography with Fallback */}
          <div className="lg:col-span-6 flex">
            {heroImgFailed ? (
              <HeroArchitecturalShowcase />
            ) : (
              <div className="relative w-full min-h-[380px] lg:min-h-[470px] rounded-2xl overflow-hidden bg-[#11223D] border border-white/15 shadow-2xl shadow-[#060D1A]/50 flex flex-col justify-end">
                <img
                  src="/src/assets/images/hero_home_technician_1796055870095.jpg"
                  alt="Uniformed FIXORA home services technician inspecting a residential smart thermostat with diagnostic tools in a sunlit modern living room"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                {/* Measured dark-navy contrast scrim for bottom readability */}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#060D1A]/90 via-[#0A1628]/25 to-transparent"
                  aria-hidden="true"
                />

                {/* Grounded Service Overview Strip */}
                <div className="relative z-10 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/15">
                    <span className="text-xs sm:text-sm font-semibold text-white">
                      Standardized Home Diagnostics &amp; Repair
                    </span>
                    <span className="font-mono text-xs text-cyan-300 tabular-nums">
                      10 Core Trades · Upfront PKR Rates
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-left">
                    <div>
                      <p className="text-[11px] text-slate-300">AC &amp; HVAC</p>
                      <p className="font-mono text-xs sm:text-sm font-semibold text-white tabular-nums mt-0.5">
                        From PKR 2,500
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-300">Electrical</p>
                      <p className="font-mono text-xs sm:text-sm font-semibold text-white tabular-nums mt-0.5">
                        From PKR 1,500
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-300">Plumbing</p>
                      <p className="font-mono text-xs sm:text-sm font-semibold text-white tabular-nums mt-0.5">
                        From PKR 1,400
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
