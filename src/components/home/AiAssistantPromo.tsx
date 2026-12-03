import React from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  Layers,
} from 'lucide-react';

interface AiAssistantPromoProps {
  onTryAiAssistant: () => void;
  onExploreServices: () => void;
}

export const AiAssistantPromo: React.FC<AiAssistantPromoProps> = ({
  onTryAiAssistant,
  onExploreServices,
}) => {
  return (
    <section
      id="ai-assistant"
      aria-labelledby="ai-assistant-heading"
      className="py-16 sm:py-22 bg-[#0A1628] text-white relative overflow-hidden border-b border-white/10"
    >
      {/* Subtle architectural background depth */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 82% 20%, rgba(6, 182, 212, 0.16), transparent 45%), radial-gradient(circle at 12% 85%, rgba(13, 148, 136, 0.14), transparent 45%)',
        }}
        aria-hidden="true"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Value Proposition & CTA */}
          <div className="lg:col-span-6">
            <p className="text-sm font-semibold text-teal-300 mb-2.5">
              FIXORA AI Repair Assistant · Upcoming Module
            </p>
            <h2
              id="ai-assistant-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight"
            >
              Describe your home issue or share a photo for instant repair guidance
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Not sure whether a tripping switchboard needs an electrician or an appliance
              specialist? Our upcoming AI Repair Assistant will review your description or
              uploaded photo, explain the likely issue in plain language, and match you to the
              exact service category before you book.
            </p>

            {/* 3 Core Planned Capabilities */}
            <div className="mt-8 space-y-4">
              {[
                {
                  Icon: FileText,
                  title: 'Describe Symptoms in Plain English',
                  desc: 'Explain unusual noises, leaks, cooling drops, or power trips without needing technical jargon.',
                },
                {
                  Icon: Camera,
                  title: 'Upload a Photo of the Problem Area',
                  desc: 'Attach a snapshot of a damaged switch, pipe joint, or AC error code for visual context.',
                },
                {
                  Icon: Layers,
                  title: 'Smart Category & Booking Recommendation',
                  desc: 'Receive a preliminary fault summary and jump straight into booking the right technician.',
                },
              ].map(({ Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-white/8 border border-white/12 flex items-center justify-center text-cyan-300 shrink-0 mt-0.5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold text-white">
                      {title}
                    </h3>
                    <p className="mt-0.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onTryAiAssistant}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#0D9488] hover:bg-[#14B8A6] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Try AI Assistant</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onExploreServices}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-white/8 hover:bg-white/14 text-white border border-white/15 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Browse Services Manually</span>
              </button>
            </div>
          </div>

          {/* Right Column: Clean Interactive Workflow Preview Frame */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl bg-[#11223D]/90 border border-white/15 p-6 sm:p-7 shadow-2xl shadow-black/30">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      AI Diagnostic Preview
                    </p>
                    <p className="text-xs text-slate-400">
                      Concept illustration · Connects in next milestone
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-cyan-300">
                  Preview UI
                </span>
              </div>

              {/* Sample Customer Input */}
              <div className="mt-5 space-y-4">
                <div>
                  <p className="text-xs font-medium text-slate-400 mb-2">
                    Example Customer Input
                  </p>
                  <div className="rounded-xl bg-[#0A1628] border border-white/10 p-4 text-sm text-slate-200 leading-relaxed">
                    “My bedroom 1.5-ton inverter AC turns on, blows room-temperature air,
                    and water started dripping down the indoor wall after 20 minutes.”
                  </div>
                  <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-400">
                    <Camera className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>Optional attachment: indoor_unit_drip.jpg (Firebase Storage planned)</span>
                  </div>
                </div>

                {/* Sample Structured AI Output */}
                <div className="pt-4 border-t border-white/10">
                  <p className="text-xs font-medium text-teal-300 mb-2.5">
                    Planned Assistant Recommendation
                  </p>
                  <div className="rounded-xl bg-[#081324] border border-teal-400/25 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        Likely Cause: Clogged Drain Line &amp; Low Cooling Pressure
                      </span>
                      <span className="font-mono text-xs text-teal-300 tabular-nums">
                        Est. PKR 2,500
                      </span>
                    </div>

                    <ul className="space-y-2 text-xs text-slate-300">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                        <span>Recommended Trade: AC Technician (Split &amp; Inverter Master Service)</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                        <span>Suggested Prep: Turn off unit breaker until technician inspects coil</span>
                      </li>
                    </ul>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        Live AI analysis is not yet connected
                      </span>
                      <button
                        type="button"
                        onClick={onTryAiAssistant}
                        className="font-semibold text-cyan-300 hover:text-white transition-colors cursor-pointer"
                      >
                        Interactive Walkthrough →
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
