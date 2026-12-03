import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FAQ_ITEMS } from '../../data/sampleData';
import { FaqItem } from '../../types';

type FaqFilter = 'All' | FaqItem['category'];

const FAQ_FILTERS: FaqFilter[] = [
  'All',
  'Booking',
  'Pricing & Payment',
  'Technicians',
  'Cancellations',
  'Services',
];

export const FaqSection: React.FC = () => {
  const [activeFilter, setActiveFilter] = useState<FaqFilter>('All');
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  const filteredFaqs = useMemo(() => {
    if (activeFilter === 'All') return FAQ_ITEMS;
    return FAQ_ITEMS.filter((item) => item.category === activeFilter);
  }, [activeFilter]);

  const handleFilterChange = (filter: FaqFilter) => {
    setActiveFilter(filter);
    const nextList =
      filter === 'All'
        ? FAQ_ITEMS
        : FAQ_ITEMS.filter((item) => item.category === filter);
    setOpenId(nextList[0]?.id ?? null);
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="py-16 sm:py-22 bg-white border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Intro & Interactive Topic Filter */}
          <div className="lg:col-span-4">
            <p className="text-sm font-semibold text-[#0D9488] mb-2">
              Frequently Asked Questions
            </p>
            <h2
              id="faq-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1628]"
            >
              Clear answers before you book
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Learn how FIXORA handles PKR pricing, technician onboarding, scheduling,
              cancellations, and our upcoming AI Repair Assistant.
            </p>

            {/* Interactive Category Filter Buttons */}
            <div
              role="group"
              aria-label="Filter FAQ by topic"
              className="mt-6 flex flex-wrap gap-2"
            >
              {FAQ_FILTERS.map((filter) => {
                const isActive = activeFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => handleFilterChange(filter)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-[#0A1628] text-white'
                        : 'bg-[#F7F9FC] text-slate-600 hover:text-[#0A1628] border border-slate-200/90 hover:border-[#0D9488]/50'
                    }`}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Expandable Accordion */}
          <div className="lg:col-span-8 divide-y divide-slate-200 border-y border-slate-200">
            {filteredFaqs.map((faq) => {
              const isOpen = openId === faq.id;
              return (
                <div key={faq.id} className="py-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${faq.id}`}
                    onClick={() => setOpenId(isOpen ? null : faq.id)}
                    className="w-full py-5 text-left flex items-start justify-between gap-4 group cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#0D9488] mb-1">
                        {faq.category}
                      </p>
                      <span className="text-base sm:text-lg font-bold text-[#0A1628] group-hover:text-[#0D9488] transition-colors">
                        {faq.question}
                      </span>
                    </div>

                    <span
                      className={`mt-1 w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isOpen
                          ? 'bg-[#0A1628] text-white'
                          : 'bg-[#F7F9FC] text-slate-600 group-hover:bg-slate-200/70'
                      }`}
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {isOpen && (
                    <div
                      id={`faq-panel-${faq.id}`}
                      className="pb-5 pr-12 text-sm sm:text-base text-slate-600 leading-relaxed"
                    >
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
