import React, { useState } from 'react';
import { ArrowUpRight, Briefcase, MapPin, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { SAMPLE_TECHNICIANS } from '../../data/sampleData';
import { TechnicianProfile } from '../../types';

interface TechniciansSectionProps {
  onViewProfile: (technician: TechnicianProfile) => void;
}

const PortraitFrame: React.FC<{ technician: TechnicianProfile }> = ({ technician }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const fallbackGradients: Record<TechnicianProfile['accentHue'], string> = {
    teal: 'from-[#0A1628] via-[#0F2F3D] to-[#0D9488]',
    cyan: 'from-[#0A1628] via-[#0E314A] to-[#0891B2]',
    navy: 'from-[#071120] via-[#122645] to-[#1E3A66]',
    slate: 'from-[#0C1829] via-[#1B2D45] to-[#0F766E]',
  };

  if (!technician.avatarUrl || imgFailed) {
    return (
      <div
        className={`relative aspect-[4/3] w-full bg-gradient-to-br ${fallbackGradients[technician.accentHue]} flex flex-col items-center justify-center text-white`}
      >
        <span
          className="text-3xl font-bold tracking-tight"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {technician.initials}
        </span>
        <span className="mt-1 text-xs text-slate-300">Sample Technician Profile</span>
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0A1628]">
      <img
        src={technician.avatarUrl}
        alt={`${technician.name} — ${technician.specialization}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#0A1628]/65 via-transparent to-transparent"
        aria-hidden="true"
      />
      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-white/90">
        <span className="inline-flex items-center gap-1 font-medium">
          <MapPin className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          {technician.city}
        </span>
        <span className="font-mono text-[11px] text-teal-200">Sample Profile</span>
      </div>
    </div>
  );
};

export const TechniciansSection: React.FC<TechniciansSectionProps> = ({
  onViewProfile,
}) => {
  return (
    <section
      id="technicians"
      aria-labelledby="technicians-heading"
      className="py-16 sm:py-22 bg-[#F7F9FC] border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#0D9488] mb-2">
              Featured Technicians
            </p>
            <h2
              id="technicians-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0A1628]"
            >
              Skilled specialists ready for every home trade
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Preview how technician credentials, experience, and starting visit fees appear on
              FIXORA. Profiles shown below are demo data for UI demonstration.
            </p>
          </div>

          <p className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Demo Profiles · Database Integration Planned
          </p>
        </div>

        {/* 4 Responsive Technician Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {SAMPLE_TECHNICIANS.map((tech, index) => (
            <motion.article
              key={tech.id}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.35,
                delay: index * 0.06,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="group bg-white rounded-2xl border border-slate-200/90 overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0D9488]/50 hover:shadow-lg hover:shadow-[#0A1628]/6"
            >
              <div>
                <PortraitFrame technician={tech} />

                <div className="p-5">
                  <h3 className="text-lg font-bold text-[#0A1628] tracking-tight group-hover:text-[#0D9488] transition-colors">
                    {tech.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 leading-snug">
                    {tech.specialization}
                  </p>

                  {/* Experience & Demo Rating (Clean Unboxed Metadata) */}
                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Briefcase className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                      {tech.experienceYears} yrs exp
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                      <strong className="font-mono text-[#0A1628]">
                        {tech.rating.toFixed(1)}
                      </strong>
                      <span className="text-slate-500">Demo</span>
                    </span>
                  </div>

                  {/* Primary Trade Skills (Quiet Inline List) */}
                  <p className="mt-3 text-xs text-slate-500 leading-relaxed line-clamp-2">
                    {tech.skills.join(' · ')}
                  </p>
                </div>
              </div>

              {/* Card Footer: Starting Fee + View Profile */}
              <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-slate-500">Visit starting at</p>
                  <p className="font-mono text-base font-bold text-[#0A1628] tabular-nums">
                    PKR {tech.startingPricePkr.toLocaleString()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onViewProfile(tech)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>View Profile</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
};
