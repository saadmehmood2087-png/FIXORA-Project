import React from 'react';
import {
  ArrowRight,
  CalendarClock,
  ClipboardList,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { motion } from 'motion/react';

interface HowItWorksSectionProps {
  onBrowseServices: () => void;
}

interface ProcessStep {
  number: string;
  title: string;
  description: string;
  detail: string;
  Icon: React.FC<{ className?: string }>;
}

const STEPS: ProcessStep[] = [
  {
    number: '01',
    title: 'Choose Your Service',
    description:
      'Pick a residential trade or search your exact repair issue to view transparent starting rates in PKR.',
    detail: '10 core home care categories',
    Icon: ClipboardList,
  },
  {
    number: '02',
    title: 'Select a Professional',
    description:
      'Review specialist profiles, trade skills, experience, and customer feedback to pick the right fit.',
    detail: 'Structured skill & city matching',
    Icon: UserCheck,
  },
  {
    number: '03',
    title: 'Schedule Your Booking',
    description:
      'Choose your city, home address, and preferred arrival window with clear upfront scope expectations.',
    detail: 'Flexible same-day or planned slots',
    Icon: CalendarClock,
  },
  {
    number: '04',
    title: 'Get Your Problem Fixed',
    description:
      'Your technician arrives prepared with the right tools, completes the repair cleanly, and verifies safety.',
    detail: 'Post-service checklist sign-off',
    Icon: Wrench,
  },
];

export const HowItWorksSection: React.FC<HowItWorksSectionProps> = ({
  onBrowseServices,
}) => {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="py-16 sm:py-22 bg-white border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#0D9488] mb-2">
              How It Works
            </p>
            <h2
              id="how-it-works-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0A1628]"
            >
              From home repair issue to completed fix in four steps
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              FIXORA replaces guesswork and endless phone calls with a structured,
              predictable booking workflow built for busy households.
            </p>
          </div>

          <button
            type="button"
            onClick={onBrowseServices}
            className="self-start md:self-auto inline-flex items-center gap-2 text-sm font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Explore Popular Services</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* 4-Step Responsive Grid with Subtle Desktop Connector */}
        <div className="relative">
          {/* Subtle architectural horizontal guide on desktop */}
          <div
            className="hidden lg:block absolute top-11 left-12 right-12 h-px bg-gradient-to-r from-slate-200 via-[#0D9488]/40 to-slate-200"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((step, index) => {
              const Icon = step.Icon;
              return (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.35,
                    delay: index * 0.06,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="group relative bg-[#F7F9FC] hover:bg-white rounded-2xl border border-slate-200/90 hover:border-[#0D9488]/50 p-6 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#0A1628]/5"
                >
                  <div>
                    {/* Step Icon & Clean Editorial Index */}
                    <div className="flex items-center justify-between gap-4 mb-6">
                      <div className="relative z-10 w-12 h-12 rounded-xl bg-[#0A1628] group-hover:bg-[#0D9488] text-white flex items-center justify-center transition-colors duration-200 shadow-sm">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-2xl font-bold text-slate-300 group-hover:text-[#0D9488]/60 transition-colors tabular-nums">
                        {step.number}
                      </span>
                    </div>

                    {/* Step Title */}
                    <h3 className="text-lg font-bold tracking-tight text-[#0A1628]">
                      {step.number}. {step.title}
                    </h3>

                    {/* Step Explanation */}
                    <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                      {step.description}
                    </p>
                  </div>

                  {/* Subtle Footer Note */}
                  <div className="mt-6 pt-4 border-t border-slate-200/80 text-xs font-medium text-slate-500">
                    {step.detail}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
