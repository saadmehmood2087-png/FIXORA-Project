import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import { AuthModalMode } from '../../types';

interface CtaSectionProps {
  onBookService: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

export const CtaSection: React.FC<CtaSectionProps> = ({
  onBookService,
  onOpenAuth,
}) => {
  const [name, setName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedContact = contactInfo.trim();

    if (!trimmedName || !trimmedContact) {
      setError('Please enter your name and an email address or phone number.');
      return;
    }

    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);
    const looksLikePhone = /^[+\d][\d\s()-]{7,}$/.test(trimmedContact);
    if (!looksLikeEmail && !looksLikePhone) {
      setError('Please enter a valid email address or Pakistani phone number.');
      return;
    }

    setError(null);
    setSubmitted(true);
  };

  return (
    <section
      id="contact"
      aria-labelledby="cta-heading"
      className="py-16 sm:py-22 bg-[#F7F9FC]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-[#0A1628] text-white border border-white/10 shadow-2xl shadow-[#0A1628]/15 p-7 sm:p-10 lg:p-14">
          {/* Measured background lighting */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 12% 18%, rgba(20, 184, 166, 0.2), transparent 48%), radial-gradient(circle at 88% 82%, rgba(6, 182, 212, 0.16), transparent 45%)',
            }}
            aria-hidden="true"
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Primary Book a Service Call-to-Action */}
            <div className="lg:col-span-7">
              <p className="text-sm font-semibold text-teal-300 mb-2.5">
                Find. Book. Fix.
              </p>
              <h2
                id="cta-heading"
                className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight"
              >
                Ready to get your home repair sorted without the hassle?
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                Explore upfront PKR service estimates across electrical, plumbing, AC, solar,
                and home maintenance, or create your account ahead of full booking launch.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={onBookService}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#0D9488] hover:bg-[#14B8A6] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Book a Service</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-white/8 hover:bg-white/14 text-white border border-white/15 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Create Free Account</span>
                </button>
              </div>

              {/* Direct Support Info Line */}
              <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-slate-300">
                <span className="inline-flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-teal-400 shrink-0" />
                  Sahiwal, Punjab, Pakistan
                </span>
                <a
                  href="tel:0303-2208208"
                  className="inline-flex items-center gap-2 font-mono hover:text-cyan-300 transition-colors"
                >
                  <Phone className="w-4 h-4 text-teal-400 shrink-0" />
                  0303-2208208
                </a>
                <a
                  href="mailto:saadamir818@gmail.com"
                  className="inline-flex items-center gap-2 hover:text-cyan-300 transition-colors"
                >
                  <Mail className="w-4 h-4 text-cyan-400 shrink-0" />
                  saadamir818@gmail.com
                </a>
              </div>
            </div>

            {/* Right Column: Validated Quick Support / Callback Inquiry Box */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white text-[#0A1628] p-6 sm:p-7 shadow-xl">
                <h3 className="text-lg font-bold text-[#0A1628]">
                  Have a service question?
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Leave a quick inquiry to test the validated contact form preview.
                </p>

                {submitted ? (
                  <div className="mt-5 p-4 rounded-xl bg-teal-50 border border-teal-200 text-sm text-[#0A1628]">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Inquiry Preview Received</p>
                        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                          Thank you, {name}. In Stage 2, this form will store support requests
                          in Firestore and notify the FIXORA operations team.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setName('');
                        setContactInfo('');
                        setMessage('');
                      }}
                      className="mt-4 text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer"
                    >
                      Send another message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleInquirySubmit} noValidate className="mt-5 space-y-3.5">
                    <div>
                      <label htmlFor="cta-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        Your Name
                      </label>
                      <input
                        id="cta-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Ayesha Khalid"
                        className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488] transition-colors"
                      />
                    </div>

                    <div>
                      <label htmlFor="cta-contact" className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone or Email
                      </label>
                      <input
                        id="cta-contact"
                        type="text"
                        value={contactInfo}
                        onChange={(e) => setContactInfo(e.target.value)}
                        placeholder="Enter your email or phone number"
                        className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488] transition-colors"
                      />
                    </div>

                    <div>
                      <label htmlFor="cta-message" className="block text-xs font-semibold text-slate-700 mb-1">
                        How can we help? (Optional)
                      </label>
                      <textarea
                        id="cta-message"
                        rows={2}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Briefly mention your repair need or city..."
                        className="w-full p-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:border-[#0D9488] transition-colors resize-none"
                      />
                    </div>

                    {error && (
                      <p role="alert" className="text-xs font-medium text-red-600">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full py-3 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Request Callback Preview
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
