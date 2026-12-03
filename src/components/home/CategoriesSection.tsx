import React from 'react';
import {
  ArrowRight,
  Cctv,
  Cpu,
  Droplets,
  Gauge,
  Hammer,
  PaintRoller,
  Sparkles,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';
import { SERVICE_CATEGORIES } from '../../data/sampleData';
import { CategoryId, ServiceCategory } from '../../types';

interface CategoriesSectionProps {
  activeCategory: CategoryId | 'all';
  onSelectCategory: (categoryId: CategoryId | 'all') => void;
}

const ICON_MAP: Record<ServiceCategory['iconName'], React.FC<{ className?: string }>> = {
  Zap,
  Droplets,
  Wind,
  PaintRoller,
  Hammer,
  Cpu,
  Sparkles,
  Cctv,
  Gauge,
  Sun,
};

export const CategoriesSection: React.FC<CategoriesSectionProps> = ({
  activeCategory,
  onSelectCategory,
}) => {
  const handleCategoryClick = (categoryId: CategoryId) => {
    const next = activeCategory === categoryId ? 'all' : categoryId;
    onSelectCategory(next);
    const servicesEl = document.getElementById('services');
    if (servicesEl) {
      servicesEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="categories"
      aria-labelledby="categories-heading"
      className="py-16 sm:py-20 bg-white border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#0D9488] mb-2">
              Service Categories
            </p>
            <h2
              id="categories-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1628]"
            >
              Every essential trade under one roof
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600">
              Select a category below to filter matching residential maintenance
              services and inspect starting PKR estimates.
            </p>
          </div>

          {activeCategory !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className="self-start md:self-auto text-sm font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors whitespace-nowrap cursor-pointer"
            >
              Clear category filter
            </button>
          )}
        </div>

        {/* 10 Clickable Category Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {SERVICE_CATEGORIES.map((category) => {
            const Icon = ICON_MAP[category.iconName];
            const isSelected = activeCategory === category.id;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => handleCategoryClick(category.id)}
                aria-pressed={isSelected}
                className={`group text-left p-5 rounded-xl border transition-all duration-200 flex flex-col justify-between cursor-pointer ${
                  isSelected
                    ? 'bg-[#0A1628] text-white border-[#0A1628] shadow-md'
                    : 'bg-[#F7F9FC] hover:bg-white text-[#0A1628] border-slate-200/90 hover:border-[#0D9488]/60 hover:shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div
                      className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-white text-[#0A1628] border border-slate-200/80 group-hover:bg-[#0D9488] group-hover:text-white group-hover:border-[#0D9488]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>

                    <ArrowRight
                      className={`w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 ${
                        isSelected
                          ? 'text-cyan-300'
                          : 'text-slate-400 group-hover:text-[#0D9488]'
                      }`}
                    />
                  </div>

                  <h3
                    className={`text-base font-bold tracking-tight ${
                      isSelected ? 'text-white' : 'text-[#0A1628]'
                    }`}
                  >
                    {category.name}
                  </h3>

                  <p
                    className={`mt-1.5 text-xs leading-relaxed ${
                      isSelected ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {category.shortDescription}
                  </p>
                </div>

                <div
                  className={`mt-4 pt-3 border-t text-[11px] font-mono tabular-nums ${
                    isSelected
                      ? 'border-white/10 text-teal-300'
                      : 'border-slate-200/80 text-slate-500'
                  }`}
                >
                  {category.serviceCount} sample tasks
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
