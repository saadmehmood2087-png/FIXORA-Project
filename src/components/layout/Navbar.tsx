import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Route,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { AuthSessionUser, isAuthorizedAdminUser } from '../../services/firebaseAuth';
import { AppNotification, AppPageView, AuthModalMode } from '../../types';
import { FixoraLogo } from '../common/FixoraLogo';
import { NotificationBell } from '../notifications/NotificationBell';

interface NavbarProps {
  activeView?: AppPageView;
  customerName?: string;
  authUser?: AuthSessionUser | null;
  authLoading?: boolean;
  bookingCount?: number;
  notifications?: AppNotification[];
  unreadNotificationCount?: number;
  notificationsLoading?: boolean;
  onSelectNotification?: (notification: AppNotification) => void;
  onMarkNotificationRead?: (notificationId: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onNavigateHomeSection?: (sectionId: string) => void;
  onNavigateServices?: () => void;
  onNavigateAiAssistant?: () => void;
  onNavigateCustomerDashboard?: () => void;
  onNavigateMyBookings?: () => void;
  onNavigateTrackBooking?: () => void;
  onNavigateCustomerProfile?: () => void;
  onNavigateTechnicianDashboard?: () => void;
  onNavigateAdminDashboard?: () => void;
  onOpenSearch: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
  onLogout?: () => void;
}

const NAV_LINKS = [
  { label: 'Home', href: '#home', sectionId: 'home', target: 'home' as const },
  { label: 'Services', href: '#services', sectionId: 'services', target: 'services' as const },
  { label: 'AI Assistant', href: '#ai-assistant', sectionId: 'ai-assistant', target: 'ai-assistant' as const },
  { label: 'How It Works', href: '#how-it-works', sectionId: 'how-it-works', target: 'home' as const },
  { label: 'Technicians', href: '#technicians', sectionId: 'technicians', target: 'home' as const },
  { label: 'About', href: '#about', sectionId: 'about', target: 'home' as const },
  { label: 'Contact', href: '#contact', sectionId: 'contact', target: 'home' as const },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeView = 'home',
  customerName = 'Customer',
  authUser = null,
  authLoading = false,
  bookingCount = 0,
  notifications = [],
  unreadNotificationCount = 0,
  notificationsLoading = false,
  onSelectNotification,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onNavigateHomeSection,
  onNavigateServices,
  onNavigateAiAssistant,
  onNavigateCustomerDashboard,
  onNavigateMyBookings,
  onNavigateTrackBooking,
  onNavigateCustomerProfile,
  onNavigateTechnicianDashboard,
  onNavigateAdminDashboard,
  onOpenSearch,
  onOpenAuth,
  onLogout,
}) => {
  const displayName = authUser?.displayName || customerName;
  const isAdminUser = isAuthorizedAdminUser(authUser);
  const isTechnicianUser = Boolean(authUser && authUser.role === 'technician');
  const roleLabel =
    authUser?.role === 'admin'
      ? 'Administrator'
      : authUser?.role === 'technician'
      ? 'Technician Account'
      : 'Customer Account';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const accountDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        accountDropdownRef.current &&
        !accountDropdownRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [accountMenuOpen]);

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    item: (typeof NAV_LINKS)[number]
  ) => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    if (item.target === 'services' && onNavigateServices) {
      e.preventDefault();
      onNavigateServices();
      return;
    }
    if (item.target === 'ai-assistant' && onNavigateAiAssistant) {
      e.preventDefault();
      onNavigateAiAssistant();
      return;
    }
    if (onNavigateHomeSection) {
      e.preventDefault();
      onNavigateHomeSection(item.sectionId);
    }
  };

  const handleLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    if (onNavigateHomeSection) {
      e.preventDefault();
      onNavigateHomeSection('home');
    }
  };

  const isServicesActive =
    activeView === 'services' ||
    activeView === 'service-detail' ||
    activeView === 'booking-preview';
  const isAiActive = activeView === 'ai-assistant';
  const isPortalActive =
    activeView === 'customer-dashboard' ||
    activeView === 'my-bookings' ||
    activeView === 'track-booking' ||
    activeView === 'technician-portal' ||
    activeView === 'admin-dashboard';

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-200 ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs'
          : 'bg-white border-b border-slate-200/70'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Zone */}
        <a
          href="#home"
          onClick={handleLogoClick}
          className="focus-visible:outline-2 focus-visible:outline-offset-4 rounded-lg shrink-0"
          aria-label="FIXORA Home"
        >
          <FixoraLogo variant="dark" size="md" />
        </a>

        {/* Primary Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-6 text-sm font-medium text-slate-600"
        >
          {NAV_LINKS.map((link) => {
            const isActive =
              (link.target === 'services' && isServicesActive) ||
              (link.target === 'ai-assistant' && isAiActive) ||
              (link.target === 'home' && link.sectionId === 'home' && activeView === 'home');

            return (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleLinkClick(e, link)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:bg-[#0D9488] after:transition-all after:duration-200 ${
                  isActive
                    ? 'text-[#0A1628] font-semibold after:w-full'
                    : 'text-slate-600 hover:text-[#0A1628] after:w-0 hover:after:w-full'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        {/* Desktop Actions + Customer Profile Menu */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search home services"
            title="Search services"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 hover:text-[#0A1628] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {authUser && onSelectNotification && onMarkNotificationRead && onMarkAllNotificationsRead && (
            <NotificationBell
              notifications={notifications}
              unreadCount={unreadNotificationCount}
              loading={notificationsLoading}
              onSelectNotification={onSelectNotification}
              onMarkAsRead={onMarkNotificationRead}
              onMarkAllAsRead={onMarkAllNotificationsRead}
              buttonSize="desktop"
            />
          )}

          {/* Customer Account / Dashboard Menu */}
          <div className="relative" ref={accountDropdownRef}>
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isPortalActive || accountMenuOpen
                  ? 'border-[#0D9488] text-[#0A1628] bg-teal-50/60'
                  : 'border-slate-200 text-[#0A1628] hover:border-slate-300 bg-white'
              }`}
            >
              <User className="w-4 h-4 text-[#0D9488]" />
              <span className="max-w-[110px] truncate">
                {authUser ? displayName : 'Dashboard'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                  accountMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Customer account menu"
                className="absolute right-0 mt-2 w-60 rounded-xl bg-white border border-slate-200 shadow-lg py-2 z-50"
              >
                <div className="px-4 py-2.5 border-b border-slate-100">
                  <p className="text-xs font-bold text-[#0A1628] truncate">{displayName}</p>
                  {authUser ? (
                    <>
                      <p className="text-[11px] text-slate-500 truncate">{authUser.email}</p>
                      <p className="text-[11px] font-medium text-[#0D9488] mt-0.5">
                        {roleLabel} · Signed In
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-500">Customer Portal · Guest Mode</p>
                  )}
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onNavigateCustomerDashboard?.();
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0A1628] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <LayoutDashboard className="w-4 h-4 text-[#0D9488]" />
                    <span>Customer Dashboard</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onNavigateMyBookings?.();
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0A1628] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ClipboardList className="w-4 h-4 text-[#0D9488]" />
                      <span>My Bookings</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {bookingCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onNavigateTrackBooking?.();
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0A1628] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <Route className="w-4 h-4 text-[#0D9488]" />
                    <span>Track Booking</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onNavigateCustomerProfile?.();
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0A1628] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <User className="w-4 h-4 text-[#0D9488]" />
                    <span>Profile &amp; Address</span>
                  </button>
                </div>

                {isTechnicianUser && onNavigateTechnicianDashboard && (
                  <div className="py-1 border-t border-slate-100">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onNavigateTechnicianDashboard();
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#0A1628] hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Briefcase className="w-4 h-4 text-[#0D9488]" />
                      <span>Technician Dashboard</span>
                    </button>
                  </div>
                )}

                {isAdminUser && onNavigateAdminDashboard && (
                  <div className="py-1 border-t border-slate-100">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onNavigateAdminDashboard();
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#0A1628] hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                      <span>Admin Dashboard</span>
                    </button>
                  </div>
                )}

                <div className="pt-1 mt-1 border-t border-slate-100 px-3 flex items-center gap-2">
                  {authUser ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onLogout?.();
                      }}
                      className="w-full py-2 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Log Out</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenAuth('login');
                        }}
                        className="flex-1 py-2 text-center text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        Login
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenAuth('signup');
                        }}
                        className="flex-1 py-2 text-center text-xs font-semibold text-white bg-[#0A1628] hover:bg-[#0D9488] rounded-lg transition-colors cursor-pointer"
                      >
                        Sign Up
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {authUser ? (
            <button
              type="button"
              onClick={() => onLogout?.()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:text-red-700 border border-slate-200 hover:border-red-200 hover:bg-red-50/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => onOpenAuth('login')}
                className="px-3 py-2 text-sm font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Login
              </button>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => onOpenAuth('signup')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0A1628] hover:bg-[#0D9488] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Sign Up
              </button>
            </>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          {authUser && onSelectNotification && onMarkNotificationRead && onMarkAllNotificationsRead && (
            <NotificationBell
              notifications={notifications}
              unreadCount={unreadNotificationCount}
              loading={notificationsLoading}
              onSelectNotification={onSelectNotification}
              onMarkAsRead={onMarkNotificationRead}
              onMarkAllAsRead={onMarkAllNotificationsRead}
              buttonSize="mobile"
            />
          )}

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search services"
            className="w-11 h-11 rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Search className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[#0A1628] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 sm:px-6 pt-3 pb-6 shadow-lg">
          <nav aria-label="Mobile navigation" className="flex flex-col divide-y divide-slate-100">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleLinkClick(e, link)}
                className={`py-3.5 text-base font-medium transition-colors ${
                  (link.target === 'services' && isServicesActive) ||
                  (link.target === 'ai-assistant' && isAiActive)
                    ? 'text-[#0D9488] font-semibold'
                    : 'text-slate-700 hover:text-[#0D9488]'
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Customer Portal Links in Mobile Menu */}
          <div className="mt-4 pt-4 border-t border-slate-200 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500 px-1 mb-2">
              {authUser ? `${roleLabel} · ${displayName}` : `Customer Portal · ${displayName}`}
            </p>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateCustomerDashboard?.();
              }}
              className={`w-full px-3.5 py-2.5 rounded-lg text-left text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                activeView === 'customer-dashboard'
                  ? 'bg-[#0A1628] text-white'
                  : 'bg-[#F7F9FC] text-[#0A1628] hover:bg-slate-100'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-[#0D9488]" />
              <span>Customer Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateMyBookings?.();
              }}
              className={`w-full px-3.5 py-2.5 rounded-lg text-left text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                activeView === 'my-bookings'
                  ? 'bg-[#0A1628] text-white'
                  : 'bg-[#F7F9FC] text-[#0A1628] hover:bg-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <ClipboardList className="w-4 h-4 text-[#0D9488]" />
                <span>My Bookings</span>
              </span>
              <span className="font-mono text-xs tabular-nums">{bookingCount}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateTrackBooking?.();
              }}
              className={`w-full px-3.5 py-2.5 rounded-lg text-left text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                activeView === 'track-booking'
                  ? 'bg-[#0A1628] text-white'
                  : 'bg-[#F7F9FC] text-[#0A1628] hover:bg-slate-100'
              }`}
            >
              <Route className="w-4 h-4 text-[#0D9488]" />
              <span>Track Booking</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateCustomerProfile?.();
              }}
              className="w-full px-3.5 py-2.5 rounded-lg text-left text-sm font-semibold bg-[#F7F9FC] text-[#0A1628] hover:bg-slate-100 flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <User className="w-4 h-4 text-[#0D9488]" />
              <span>Profile &amp; Address</span>
            </button>
            {isTechnicianUser && onNavigateTechnicianDashboard && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigateTechnicianDashboard();
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg text-left text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                  activeView === 'technician-portal'
                    ? 'bg-[#0A1628] text-white'
                    : 'bg-[#F7F9FC] text-[#0A1628] hover:bg-slate-100'
                }`}
              >
                <Briefcase className="w-4 h-4 text-[#0D9488]" />
                <span>Technician Dashboard</span>
              </button>
            )}
            {isAdminUser && onNavigateAdminDashboard && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigateAdminDashboard();
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg text-left text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                  activeView === 'admin-dashboard'
                    ? 'bg-[#0A1628] text-white'
                    : 'bg-[#F7F9FC] text-[#0A1628] hover:bg-slate-100'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                <span>Admin Dashboard</span>
              </button>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200">
            {authUser ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 px-1 truncate">
                  Signed in as <strong className="text-[#0A1628]">{authUser.email}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout?.();
                  }}
                  className="w-full py-3 px-4 text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log Out</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="w-full py-3 px-4 text-sm font-semibold text-[#0A1628] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('signup');
                  }}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#0A1628] hover:bg-[#0D9488] rounded-lg transition-colors cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

