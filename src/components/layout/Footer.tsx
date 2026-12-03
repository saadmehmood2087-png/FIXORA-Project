import React from 'react';
import {
  Clock,
  Facebook,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  Phone,
  Twitter,
} from 'lucide-react';
import { SERVICE_CATEGORIES } from '../../data/sampleData';
import { AuthModalMode, CategoryId } from '../../types';
import { FixoraLogo } from '../common/FixoraLogo';

interface FooterProps {
  onSelectCategory: (categoryId: CategoryId) => void;
  onNavigateServices?: () => void;
  onNavigateAiAssistant?: () => void;
  onNavigateHomeSection?: (sectionId: string) => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

export const Footer: React.FC<FooterProps> = ({
  onSelectCategory,
  onNavigateServices,
  onNavigateAiAssistant,
  onNavigateHomeSection,
  onOpenAuth,
}) => {
  const handleCategoryJump = (categoryId: CategoryId) => {
    onSelectCategory(categoryId);
    if (onNavigateServices) {
      onNavigateServices();
      return;
    }
    const section = document.getElementById('services');
    section?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer className="bg-[#0A1628] text-slate-300 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <a href="#home" aria-label="FIXORA Home" className="inline-block">
              <FixoraLogo variant="light" size="md" />
            </a>
            <p className="text-sm text-slate-300 leading-relaxed max-w-sm">
              Find. Book. Fix. FIXORA is a smart home services marketplace connecting
              homeowners with dependable specialists for electrical, plumbing, HVAC,
              solar, security, and household maintenance.
            </p>

            {/* Social Media Links */}
            <div className="flex items-center gap-2.5 pt-1">
              {[
                { label: 'Facebook', href: '#contact', Icon: Facebook },
                { label: 'Instagram', href: '#contact', Icon: Instagram },
                { label: 'Twitter', href: '#contact', Icon: Twitter },
                { label: 'LinkedIn', href: '#contact', Icon: Linkedin },
              ].map(({ label, href, Icon }) => (
                <a
                  key={label}
                  href={href}
                  aria-label={`FIXORA on ${label}`}
                  className="w-10 h-10 rounded-lg bg-white/6 hover:bg-[#0D9488] text-slate-300 hover:text-white border border-white/10 flex items-center justify-center transition-colors"
                >
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-2">
            <h3 className="text-sm font-semibold text-white mb-4">Quick Links</h3>
            <ul className="space-y-2.5 text-sm">
              {[
                { label: 'Home', href: '#home', sectionId: 'home', target: 'home' as const },
                { label: 'Services Catalog', href: '#services', sectionId: 'services', target: 'services' as const },
                { label: 'How It Works', href: '#how-it-works', sectionId: 'how-it-works', target: 'home' as const },
                { label: 'Technicians', href: '#technicians', sectionId: 'technicians', target: 'home' as const },
                { label: 'AI Repair Assistant', href: '#ai-assistant', sectionId: 'ai-assistant', target: 'ai' as const },
                { label: 'Why FIXORA', href: '#about', sectionId: 'about', target: 'home' as const },
                { label: 'FAQ', href: '#faq', sectionId: 'faq', target: 'home' as const },
              ].map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    onClick={(e) => {
                      if (item.target === 'services' && onNavigateServices) {
                        e.preventDefault();
                        onNavigateServices();
                      } else if (item.target === 'ai' && onNavigateAiAssistant) {
                        e.preventDefault();
                        onNavigateAiAssistant();
                      } else if (onNavigateHomeSection) {
                        e.preventDefault();
                        onNavigateHomeSection(item.sectionId);
                      }
                    }}
                    className="text-slate-300 hover:text-cyan-300 transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="text-teal-300 hover:text-cyan-200 transition-colors cursor-pointer"
                >
                  Join as a Technician
                </button>
              </li>
            </ul>
          </div>

          {/* Service Categories */}
          <div className="lg:col-span-3">
            <h3 className="text-sm font-semibold text-white mb-4">
              Service Categories
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
              {SERVICE_CATEGORIES.map((category) => (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => handleCategoryJump(category.id)}
                    className="text-left text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    {category.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact Information */}
          <div className="lg:col-span-3">
            <h3 className="text-sm font-semibold text-white mb-4">
              Contact Information
            </h3>
            <ul className="space-y-3.5 text-sm text-slate-300">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                <span>Sahiwal, Punjab, Pakistan</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-teal-400 shrink-0" />
                <a
                  href="tel:0303-2208208"
                  className="font-mono text-xs sm:text-sm hover:text-cyan-300 transition-colors"
                >
                  0303-2208208
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-teal-400 shrink-0" />
                <a
                  href="mailto:saadamir818@gmail.com"
                  className="hover:text-cyan-300 transition-colors"
                >
                  saadamir818@gmail.com
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Clock className="w-4 h-4 text-teal-400 shrink-0" />
                <span>Mon – Sun · 08:00 AM – 10:00 PM PKT</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} FIXORA — Smart Home Services Marketplace. All rights reserved.</p>
          <p className="text-slate-400">
            Stage 1 Foundation · UI Sample Data Displayed for Demonstration
          </p>
        </div>
      </div>
    </footer>
  );
};
