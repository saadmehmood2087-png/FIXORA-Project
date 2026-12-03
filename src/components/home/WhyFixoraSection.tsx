import React from 'react';
import {
  BadgeCheck,
  CalendarCheck,
  Clock,
  Headphones,
  MessageSquareQuote,
  ReceiptText,
} from 'lucide-react';

interface FeatureItem {
  title: string;
  description: string;
  highlight: string;
  Icon: React.FC<{ className?: string }>;
}

const FEATURES: FeatureItem[] = [
  {
    title: 'Trusted Professionals',
    description:
      'Designed around structured technician onboarding with identity checks, skill categories, and transparent service histories.',
    highlight: 'Trade-matched specialists',
    Icon: BadgeCheck,
  },
  {
    title: 'Transparent Pricing',
    description:
      'Inspect clear starting PKR visit fees before booking, with written approval required before any replacement parts are billed.',
    highlight: 'Upfront PKR estimates',
    Icon: ReceiptText,
  },
  {
    title: 'Easy Online Booking',
    description:
      'Find your service, pick your city, and schedule a preferred time window in minutes without calling multiple local shops.',
    highlight: '4-step booking flow',
    Icon: CalendarCheck,
  },
  {
    title: 'Customer Reviews',
    description:
      'Every completed job feeds into verified customer feedback so homeowners can compare reliability before confirming.',
    highlight: 'Accountable service quality',
    Icon: MessageSquareQuote,
  },
  {
    title: 'Reliable Support',
    description:
      'Dedicated coordination support for rescheduling, service scope questions, and post-visit follow-ups across supported cities.',
    highlight: '7-day assistance hours',
    Icon: Headphones,
  },
  {
    title: 'Convenient Scheduling',
    description:
      'Book urgent weekday fixes or planned weekend maintenance windows built around your household schedule.',
    highlight: 'Morning to evening slots',
    Icon: Clock,
  },
];

export const WhyFixoraSection: React.FC = () => {
  return (
    <section
      id="about"
      aria-labelledby="why-fixora-heading"
      className="py-16 sm:py-22 bg-white border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-2xl mb-12">
          <p className="text-sm font-semibold text-[#0D9488] mb-2">
            Why Choose FIXORA
          </p>
          <h2
            id="why-fixora-heading"
            className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0A1628]"
          >
            Built to make residential repairs clear, safe, and predictable
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
            Whether it is a summer AC breakdown or routine electrical maintenance, FIXORA brings
            standardization and accountability to home services.
          </p>
        </div>

        {/* 6 Structured Feature Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(({ title, description, highlight, Icon }) => (
            <div
              key={title}
              className="group bg-[#F7F9FC] hover:bg-white rounded-2xl border border-slate-200/90 hover:border-[#0D9488]/50 p-6 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#0A1628]/5"
            >
              <div>
                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/90 group-hover:bg-[#0A1628] group-hover:border-[#0A1628] text-[#0D9488] group-hover:text-cyan-300 flex items-center justify-center transition-colors mb-5">
                  <Icon className="w-5 h-5" />
                </div>

                <h3 className="text-lg font-bold text-[#0A1628] tracking-tight">
                  {title}
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  {description}
                </p>
              </div>

              <p className="mt-5 pt-4 border-t border-slate-200/80 text-xs font-semibold text-[#0D9488]">
                {highlight}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
