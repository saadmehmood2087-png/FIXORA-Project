import React, { useState } from 'react';
import {
  Cctv,
  Cpu,
  Droplets,
  Gauge,
  Hammer,
  PaintRoller,
  ShieldCheck,
  Sparkles,
  Sun,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import { CategoryId } from '../../types';

interface ServiceVisualProps {
  categoryId: CategoryId;
  title: string;
  imageUrl?: string;
  className?: string;
}

const CATEGORY_VISUAL_CONFIG: Record<
  CategoryId,
  {
    bgFrom: string;
    bgTo: string;
    accent: string;
    specCode: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  'ac-technician': {
    bgFrom: '#0A1628',
    bgTo: '#0F3D4C',
    accent: '#22D3EE',
    specCode: 'HVAC · SPLIT & INVERTER',
    Icon: Wind,
  },
  electrician: {
    bgFrom: '#0A1628',
    bgTo: '#142A4F',
    accent: '#14B8A6',
    specCode: 'ELECTRICAL · 220V / UPS',
    Icon: Zap,
  },
  plumbing: {
    bgFrom: '#0B1A2E',
    bgTo: '#0E4454',
    accent: '#38BDF8',
    specCode: 'PLUMBING · SANITARY',
    Icon: Droplets,
  },
  'solar-services': {
    bgFrom: '#0A1628',
    bgTo: '#123A42',
    accent: '#2DD4BF',
    specCode: 'SOLAR · HYBRID ARRAY',
    Icon: Sun,
  },
  'cctv-installation': {
    bgFrom: '#081221',
    bgTo: '#162C47',
    accent: '#06B6D4',
    specCode: 'SECURITY · HD / IP CCTV',
    Icon: Cctv,
  },
  'appliance-repair': {
    bgFrom: '#0B172A',
    bgTo: '#13354A',
    accent: '#14B8A6',
    specCode: 'APPLIANCES · DIAGNOSTICS',
    Icon: Cpu,
  },
  painting: {
    bgFrom: '#0D1B30',
    bgTo: '#18364A',
    accent: '#22D3EE',
    specCode: 'FINISHING · INTERIOR & EXTERIOR',
    Icon: PaintRoller,
  },
  carpentry: {
    bgFrom: '#0B1626',
    bgTo: '#1D2F45',
    accent: '#2DD4BF',
    specCode: 'WOODWORK · FITTINGS',
    Icon: Hammer,
  },
  'cleaning-services': {
    bgFrom: '#0A192C',
    bgTo: '#0E424D',
    accent: '#22D3EE',
    specCode: 'HOME CARE · SANITIZATION',
    Icon: Sparkles,
  },
  'generator-repair': {
    bgFrom: '#091526',
    bgTo: '#172E44',
    accent: '#14B8A6',
    specCode: 'BACKUP POWER · ATS & TUNE-UP',
    Icon: Gauge,
  },
};

/**
 * Resilient Visual Frame for Service Cards.
 * Automatically displays high-resolution photography when `imageUrl` is provided
 * (for future Firebase Storage / CMS assets) and falls back cleanly to a
 * tailored architectural technical illustration so zero broken images ever appear.
 */
export const ServiceVisual: React.FC<ServiceVisualProps> = ({
  categoryId,
  title,
  imageUrl,
  className = 'aspect-[4/3]',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const config = CATEGORY_VISUAL_CONFIG[categoryId];
  const IconComponent = config.Icon;

  const showPhoto = Boolean(imageUrl) && !imgFailed;

  return (
    <div
      className={`relative overflow-hidden bg-[#0A1628] select-none ${className}`}
      style={{
        background: `linear-gradient(135deg, ${config.bgFrom} 0%, ${config.bgTo} 100%)`,
      }}
    >
      {showPhoto ? (
        <>
          {!imgLoaded && (
            <div className="absolute inset-0 bg-[#11223D] animate-pulse" aria-hidden="true" />
          )}
          <img
            src={imageUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03] ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0A1628]/70 via-[#0A1628]/15 to-transparent"
            aria-hidden="true"
          />
        </>
      ) : (
        <div className="relative w-full h-full flex flex-col justify-between p-5">
          {/* Precision architectural grid + residential elevation backdrop */}
          <svg
            viewBox="0 0 400 300"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="absolute inset-0 w-full h-full opacity-90 transition-transform duration-500 group-hover:scale-[1.03]"
            aria-hidden="true"
          >
            <defs>
              <pattern
                id={`grid-${categoryId}`}
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 28 0 L 0 0 0 28"
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="0.8"
                />
              </pattern>
              <radialGradient id={`glow-${categoryId}`} cx="78%" cy="22%" r="65%">
                <stop offset="0%" stopColor={config.accent} stopOpacity="0.28" />
                <stop offset="100%" stopColor={config.bgFrom} stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="400" height="300" fill={`url(#grid-${categoryId})`} />
            <rect width="400" height="300" fill={`url(#glow-${categoryId})`} />

            {/* Subtle architectural home elevation blueprint lines */}
            <path
              d="M210 225V128L285 78L360 128V225"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.5"
            />
            <path
              d="M196 138L285 78L374 138"
              stroke={config.accent}
              strokeOpacity="0.55"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <rect
              x="245"
              y="148"
              width="34"
              height="38"
              rx="2"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />
            <rect
              x="294"
              y="148"
              width="34"
              height="77"
              rx="2"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />
            <line
              x1="40"
              y1="225"
              x2="375"
              y2="225"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            {/* Category-specific technical focal rings */}
            <circle
              cx="96"
              cy="132"
              r="54"
              stroke={config.accent}
              strokeOpacity="0.25"
              strokeWidth="1.2"
            />
            <circle
              cx="96"
              cy="132"
              r="36"
              fill="rgba(255,255,255,0.06)"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.2"
            />
          </svg>

          {/* Top quiet technical label */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="font-mono text-[11px] tracking-wider text-cyan-200/80">
              {config.specCode}
            </span>
          </div>

          {/* Focal trade emblem */}
          <div className="relative z-10 flex items-center gap-4 my-auto pl-2">
            <div className="w-14 h-14 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 flex items-center justify-center text-cyan-300 shadow-lg shadow-black/20">
              <IconComponent className="w-7 h-7" />
            </div>
            <div className="hidden sm:block max-w-[190px]">
              <div className="h-1 w-10 rounded-full bg-teal-400/80 mb-2" />
              <p className="text-xs text-slate-300 leading-relaxed">
                Standardized residential inspection & repair checklist
              </p>
            </div>
          </div>

          {/* Bottom architectural baseline */}
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-300/80 border-t border-white/10 pt-2.5">
            <span>FIXORA Home Care Standard</span>
            <span className="font-mono text-teal-300">Sample Catalog</span>
          </div>
        </div>
      )}
    </div>
  );
};

interface TechnicianAvatarProps {
  name: string;
  initials: string;
  avatarUrl?: string;
  accentHue: 'teal' | 'cyan' | 'navy' | 'slate';
}

export const TechnicianAvatar: React.FC<TechnicianAvatarProps> = ({
  name,
  initials,
  avatarUrl,
  accentHue,
}) => {
  const [failed, setFailed] = useState(false);

  const palettes = {
    teal: 'from-[#0A1628] via-[#0F2F3D] to-[#0D9488]',
    cyan: 'from-[#0A1628] via-[#0E314A] to-[#0891B2]',
    navy: 'from-[#071120] via-[#122645] to-[#1E3A66]',
    slate: 'from-[#0C1829] via-[#1B2D45] to-[#0F766E]',
  };

  if (avatarUrl && !failed) {
    return (
      <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-[#0A1628] shrink-0 border border-slate-200">
        <img
          src={avatarUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden shrink-0 bg-gradient-to-br ${palettes[accentHue]} flex items-center justify-center border border-white/10`}
      aria-label={`${name} sample technician avatar`}
    >
      <svg
        viewBox="0 0 96 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 w-full h-full opacity-35"
        aria-hidden="true"
      >
        <circle cx="48" cy="36" r="16" stroke="white" strokeWidth="1.2" />
        <path
          d="M22 86C24.5 68 35 60 48 60C61 60 71.5 68 74 86"
          stroke="white"
          strokeWidth="1.2"
        />
        <path d="M12 12H84V84H12V12Z" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      </svg>
      <span
        className="relative z-10 text-2xl font-bold tracking-tight text-white"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {initials}
      </span>
    </div>
  );
};

/**
 * Hero Architectural Residence & Smart Home Maintenance Visual Showcase
 * Designed for crisp 1440px visual presence with zero external URL dependency.
 */
export const HeroArchitecturalShowcase: React.FC = () => {
  return (
    <div className="relative w-full h-full min-h-[380px] lg:min-h-[460px] rounded-2xl overflow-hidden bg-[#0A1628] border border-white/12 shadow-2xl shadow-[#060D1A]/40 flex flex-col justify-between p-6 sm:p-8">
      {/* Rich architectural residential cross-section & lighting composition */}
      <svg
        viewBox="0 0 640 480"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 w-full h-full object-cover"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="heroSky" x1="0" y1="0" x2="640" y2="480" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#071120" />
            <stop offset="55%" stopColor="#0F2542" />
            <stop offset="100%" stopColor="#0C3B49" />
          </linearGradient>
          <radialGradient id="heroGlow" cx="76%" cy="28%" r="55%">
            <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.34" />
            <stop offset="60%" stopColor="#06B6D4" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#071120" stopOpacity="0" />
          </radialGradient>
          <pattern id="heroBlueprint" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M32 0H0V32" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          </pattern>
        </defs>

        <rect width="640" height="480" fill="url(#heroSky)" />
        <rect width="640" height="480" fill="url(#heroBlueprint)" />
        <rect width="640" height="480" fill="url(#heroGlow)" />

        {/* Modern 2-story contemporary residence architectural elevation */}
        {/* Ground plane */}
        <line x1="48" y1="368" x2="592" y2="368" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />

        {/* Main structural volume */}
        <rect
          x="128"
          y="206"
          width="368"
          height="162"
          fill="rgba(255,255,255,0.04)"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.5"
        />
        {/* Upper contemporary cantilevered volume */}
        <rect
          x="184"
          y="112"
          width="284"
          height="94"
          fill="rgba(20,184,166,0.08)"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.5"
        />
        {/* Rooftop solar array profile */}
        <path
          d="M214 112L242 94H372L346 112"
          fill="rgba(34,211,238,0.18)"
          stroke="#22D3EE"
          strokeWidth="1.8"
        />
        <line x1="256" y1="94" x2="232" y2="112" stroke="#22D3EE" strokeOpacity="0.65" />
        <line x1="296" y1="94" x2="272" y2="112" stroke="#22D3EE" strokeOpacity="0.65" />
        <line x1="336" y1="94" x2="312" y2="112" stroke="#22D3EE" strokeOpacity="0.65" />

        {/* Large architectural glass windows with warm interior ambient illumination */}
        <rect
          x="156"
          y="236"
          width="112"
          height="96"
          fill="rgba(34,211,238,0.12)"
          stroke="rgba(255,255,255,0.32)"
          strokeWidth="1.4"
        />
        <line x1="212" y1="236" x2="212" y2="332" stroke="rgba(255,255,255,0.22)" />
        <rect
          x="294"
          y="236"
          width="72"
          height="132"
          fill="rgba(255,255,255,0.06)"
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="1.4"
        />
        <rect
          x="390"
          y="236"
          width="82"
          height="64"
          fill="rgba(20,184,166,0.14)"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.4"
        />
        {/* Upper floor panoramic glass */}
        <rect
          x="210"
          y="134"
          width="148"
          height="52"
          fill="rgba(255,255,255,0.07)"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.4"
        />
        <rect
          x="382"
          y="134"
          width="62"
          height="24"
          rx="3"
          fill="rgba(34,211,238,0.24)"
          stroke="#22D3EE"
          strokeWidth="1.4"
        />

        {/* Smart Home Service Telemetry Nodes (clean geometric pins, no pulsing dots) */}
        {/* Solar Node */}
        <line x1="296" y1="94" x2="296" y2="62" stroke="#22D3EE" strokeDasharray="3 3" />
        <circle cx="296" cy="94" r="5" fill="#0A1628" stroke="#22D3EE" strokeWidth="2" />

        {/* HVAC Split Unit Node */}
        <line x1="444" y1="146" x2="508" y2="146" stroke="#14B8A6" strokeDasharray="3 3" />
        <circle cx="444" cy="146" r="5" fill="#0A1628" stroke="#14B8A6" strokeWidth="2" />

        {/* Electrical / Plumbing Core Node */}
        <line x1="156" y1="284" x2="96" y2="284" stroke="#38BDF8" strokeDasharray="3 3" />
        <circle cx="156" cy="284" r="5" fill="#0A1628" stroke="#38BDF8" strokeWidth="2" />
      </svg>

      {/* Top row: Subtle architectural header */}
      <div className="relative z-10 flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5 text-white">
          <div className="w-8 h-8 rounded-lg bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-white tracking-tight">
              Complete Home Care Coverage
            </p>
            <p className="text-[11px] text-slate-300">
              10 Specialized Residential Trades
            </p>
          </div>
        </div>
        <span className="font-mono text-xs text-cyan-300 tabular-nums whitespace-nowrap">
          PKR Transparent Rates
        </span>
      </div>

      {/* Bottom structured info strip anchored cleanly at the base */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 mt-auto pt-36">
        <div className="rounded-xl bg-[#071120]/85 backdrop-blur-md border border-white/12 p-3.5">
          <div className="flex items-center gap-2 text-teal-300 text-xs font-medium mb-1">
            <Wind className="w-3.5 h-3.5 shrink-0" />
            <span>HVAC & Cooling</span>
          </div>
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            From PKR 2,500
          </p>
        </div>

        <div className="rounded-xl bg-[#071120]/85 backdrop-blur-md border border-white/12 p-3.5">
          <div className="flex items-center gap-2 text-cyan-300 text-xs font-medium mb-1">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>Electrical & Solar</span>
          </div>
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            From PKR 1,500
          </p>
        </div>

        <div className="rounded-xl bg-[#071120]/85 backdrop-blur-md border border-white/12 p-3.5">
          <div className="flex items-center gap-2 text-teal-300 text-xs font-medium mb-1">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Plumbing & Security</span>
          </div>
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            From PKR 1,400
          </p>
        </div>
      </div>
    </div>
  );
};
