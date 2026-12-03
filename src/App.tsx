/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { AiRepairAssistantPage } from './components/ai/AiRepairAssistantPage';
import { AiAssistantPromo } from './components/home/AiAssistantPromo';
import { CategoriesSection } from './components/home/CategoriesSection';
import { CtaSection } from './components/home/CtaSection';
import { FaqSection } from './components/home/FaqSection';
import { HeroSection } from './components/home/HeroSection';
import { HowItWorksSection } from './components/home/HowItWorksSection';
import { PopularServicesSection } from './components/home/PopularServicesSection';
import { TechniciansSection } from './components/home/TechniciansSection';
import { TestimonialsSection } from './components/home/TestimonialsSection';
import { WhyFixoraSection } from './components/home/WhyFixoraSection';
import { Footer } from './components/layout/Footer';
import { Navbar } from './components/layout/Navbar';
import {
  AiAssistantPreviewModal,
  AuthPreviewModal,
  LogoutConfirmModal,
  QuickSearchModal,
  TechnicianProfileModal,
} from './components/modals/CheckpointModals';
import { ServiceBookingPage } from './components/booking/ServiceBookingPage';
import {
  CustomerPortalPage,
  CustomerPortalTab,
} from './components/customer/CustomerPortalPage';
import { AdminDashboardPage } from './components/admin/AdminDashboardPage';
import { AdminRouteGuard } from './components/admin/AdminRouteGuard';
import { ToastContainer } from './components/notifications/ToastContainer';
import { ServiceDetailPage } from './components/services/ServiceDetailPage';
import { ServicesPage } from './components/services/ServicesPage';
import { TechnicianDashboardPage } from './components/technician/TechnicianDashboardPage';
import { BookingTrackingPage } from './components/tracking/BookingTrackingPage';
import { DEFAULT_CITY, SAMPLE_SERVICES } from './data/sampleData';
import {
  adminAssignTechnicianToBooking,
  adminUpdateBookingStatus,
  adminUpdateTechnicianApproval,
  loadAdminCategories,
  loadAdminServices,
  saveAdminCategories,
  saveAdminServices,
} from './services/adminStore';
import {
  buildCancelledBookingUpdate,
  buildRescheduledBookingUpdate,
  cancelDemoBooking,
  loadAllDemoBookings,
  loadCustomerProfile,
  persistDemoBooking,
  requestDemoReschedule,
  saveCustomerProfile,
} from './services/bookingStore';
import {
  adminDeleteReview,
  adminModerateReview,
  createCustomerReview,
  deleteCustomerReview,
  loadReviews,
  reportReview,
  updateCustomerReview,
} from './services/reviewStore';
import {
  getFirebaseAuth,
  isFirebaseConfigured,
  testFirestoreConnection,
} from './services/firebase';
import {
  AuthSessionUser,
  isAuthorizedAdminUser,
  logoutCurrentUser,
  subscribeToAuthSession,
} from './services/firebaseAuth';
import {
  createBookingInFirestore,
  getReadableFirestoreErrorMessage,
  saveCustomerProfileToFirestore,
  saveTechnicianProfileToFirestore,
  subscribeToAllBookingsForAdmin,
  subscribeToCustomerBookings,
  subscribeToCustomerProfile,
  subscribeToFirestoreTechniciansForAdmin,
  subscribeToTechnicianBookings,
  subscribeToTechnicianProfile,
  updateBookingInFirestore,
  updateTechnicianApprovalInFirestore,
} from './services/firestoreService';
import {
  dispatchBookingStatusNotifications,
  dispatchBookingSubmittedNotifications,
  dispatchTechnicianAssignedNotifications,
  markAllNotificationsAsReadInFirestore,
  markNotificationAsReadInFirestore,
  subscribeToUserNotifications,
} from './services/notificationService';
import {
  createSafepayCheckoutSession,
  fetchBookingPaymentStatus,
  switchBookingToCashAfterService,
} from './services/paymentService';
import { loadTechnicianAccounts } from './services/technicianStore';
import { ReviewFormValues } from './components/reviews/ReviewForm';
import {
  AdminReviewStatus,
  AppNotification,
  AppPageView,
  AuthModalMode,
  BookingRecord,
  BookingStatus,
  CategoryId,
  CustomerProfile,
  ReviewRecord,
  ServiceCategory,
  ServiceItem,
  TechnicianAccount,
  TechnicianApprovalStatus,
  TechnicianProfile,
  TechnicianProfileFormInput,
  ToastMessage,
  ToastVariant,
} from './types';

function isAdminRouteUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const viewParam = (params.get('view') || '').toLowerCase();
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    hash === '#admin' ||
    hash.startsWith('#admin/') ||
    hash.startsWith('#/admin') ||
    viewParam === 'admin' ||
    viewParam === 'admin-dashboard'
  );
}

function clearAdminUrlIfPresent(): void {
  if (typeof window === 'undefined' || !isAdminRouteUrl()) return;
  try {
    window.history.replaceState(null, '', '/');
  } catch {
    // Ignore history restrictions in sandboxed frames
  }
}

export interface SafepayReturnNoticeState {
  bookingId: string;
  outcome: 'success' | 'cancel' | 'failed';
  tracker?: string;
}

function extractSafepayReturnFromUrl(): SafepayReturnNoticeState | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('payment') !== 'safepay-return') return null;
  const bookingId = (params.get('bookingId') || '').trim();
  if (!bookingId) return null;
  const rawOutcome = (params.get('outcome') || 'success').toLowerCase();
  const outcome: 'success' | 'cancel' | 'failed' =
    rawOutcome === 'cancel' || rawOutcome === 'cancelled'
      ? 'cancel'
      : rawOutcome === 'failed' || rawOutcome === 'failure' || rawOutcome === 'error'
      ? 'failed'
      : 'success';
  const tracker = (params.get('tracker') || '').trim() || undefined;
  try {
    window.history.replaceState(null, '', '/');
  } catch {
    // Ignore history restrictions in sandboxed frames
  }
  return { bookingId, outcome, tracker };
}

export default function App() {
  const [safepayReturnNotice, setSafepayReturnNotice] =
    useState<SafepayReturnNoticeState | null>(() => extractSafepayReturnFromUrl());
  const [currentView, setCurrentView] = useState<AppPageView>(() =>
    isAdminRouteUrl() ? 'admin-dashboard' : safepayReturnNotice ? 'my-bookings' : 'home'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [heroSelectedCity, setHeroSelectedCity] = useState('');
  const [catalogCity, setCatalogCity] = useState(DEFAULT_CITY);
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');

  const [activeServiceDetail, setActiveServiceDetail] = useState<ServiceItem>(
    SAMPLE_SERVICES[0]
  );
  const [bookingInitialNotes, setBookingInitialNotes] = useState('');
  const [bookingSource, setBookingSource] = useState<
    'catalog' | 'service-detail' | 'ai-assistant'
  >('catalog');
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile>(() =>
    loadCustomerProfile()
  );
  const [allBookings, setAllBookings] = useState<BookingRecord[]>(() =>
    loadAllDemoBookings()
  );
  const [firestoreBookings, setFirestoreBookings] = useState<BookingRecord[]>([]);
  const [adminFirestoreBookings, setAdminFirestoreBookings] = useState<BookingRecord[]>([]);
  const [technicianJobs, setTechnicianJobs] = useState<BookingRecord[]>([]);
  const [technicians, setTechnicians] = useState<TechnicianAccount[]>(() =>
    loadTechnicianAccounts()
  );
  const [firestoreTechnicians, setFirestoreTechnicians] = useState<TechnicianAccount[]>([]);
  const [serverTechnicians, setServerTechnicians] = useState<TechnicianAccount[]>([]);
  const [technicianProfile, setTechnicianProfile] = useState<TechnicianAccount | null>(null);
  const [adminCategories, setAdminCategories] = useState<ServiceCategory[]>(() =>
    loadAdminCategories()
  );
  const [adminServices, setAdminServices] = useState<ServiceItem[]>(() =>
    loadAdminServices()
  );
  const [reviews, setReviews] = useState<ReviewRecord[]>(() =>
    loadReviews(loadAllDemoBookings())
  );
  const [customerPortalTab, setCustomerPortalTab] = useState<CustomerPortalTab>(() =>
    safepayReturnNotice ? 'bookings' : 'dashboard'
  );
  const [safepayActionLoadingId, setSafepayActionLoadingId] = useState<string | null>(null);
  const [trackedBookingId, setTrackedBookingId] = useState('');
  const [selectedTechnician, setSelectedTechnician] = useState<TechnicianProfile | null>(null);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode | null>(null);
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);
  const [pendingAdminRedirect, setPendingAdminRedirect] = useState(false);
  const [accessDeniedNotice, setAccessDeniedNotice] = useState<string | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [aiPreviewOpen, setAiPreviewOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Toast & Persistent Firestore Notification state
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [pendingCustomerBookingId, setPendingCustomerBookingId] = useState<string | null>(
    null
  );
  const [pendingAdminBookingId, setPendingAdminBookingId] = useState<string | null>(null);
  const [pendingTechJobId, setPendingTechJobId] = useState<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (variant: ToastVariant, title: string, message?: string) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, variant, title, message }, ...prev].slice(0, 4));
      const durationMs = variant === 'error' ? 6000 : 4500;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
    },
    []
  );

  const isCloudSessionActive = Boolean(isFirebaseConfigured && authUser);
  const isAdminAuthorized = isFirebaseConfigured && isAuthorizedAdminUser(authUser);
  const unreadNotificationCount = notifications.filter((n) => !n.isRead).length;

  const bookings = isCloudSessionActive
    ? firestoreBookings
    : allBookings.filter((b) => b.customerId === customerProfile.id);

  const combinedBookingsForAdmin = (() => {
    if (!isCloudSessionActive) return allBookings;
    const mergedMap = new Map<string, BookingRecord>();
    for (const b of adminFirestoreBookings) mergedMap.set(b.id, b);
    for (const b of firestoreBookings) {
      if (!mergedMap.has(b.id)) mergedMap.set(b.id, b);
    }
    for (const b of allBookings) {
      if (!mergedMap.has(b.id)) mergedMap.set(b.id, b);
    }
    return Array.from(mergedMap.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  })();

  const combinedTechniciansForAdmin = (() => {
    const mergedMap = new Map<string, TechnicianAccount>();
    for (const tech of serverTechnicians) mergedMap.set(tech.id, tech);
    for (const tech of firestoreTechnicians) mergedMap.set(tech.id, tech);
    for (const tech of technicians) {
      if (!mergedMap.has(tech.id)) mergedMap.set(tech.id, tech);
    }
    return Array.from(mergedMap.values());
  })();

  const customerReviews = reviews.filter((r) => r.customerId === customerProfile.id);

  // Intercept direct browser navigation to /admin or #admin routes
  useEffect(() => {
    const syncAdminUrlGuard = () => {
      if (isAdminRouteUrl()) {
        setCurrentView('admin-dashboard');
      }
    };
    window.addEventListener('popstate', syncAdminUrlGuard);
    window.addEventListener('hashchange', syncAdminUrlGuard);
    return () => {
      window.removeEventListener('popstate', syncAdminUrlGuard);
      window.removeEventListener('hashchange', syncAdminUrlGuard);
    };
  }, []);

  // Verify Firestore reachability on startup when Firebase environment variables are present
  useEffect(() => {
    if (isFirebaseConfigured) {
      void testFirestoreConnection();
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToAuthSession((sessionUser) => {
      setAuthUser(sessionUser);
      setAuthLoading(false);
      if (sessionUser) {
        setCustomerProfile((prev) => ({
          ...prev,
          id: sessionUser.uid,
          name: sessionUser.displayName || prev.name,
          email: sessionUser.email || prev.email,
          authMode: 'firebase-auth',
        }));
      } else {
        setFirestoreBookings([]);
        setAdminFirestoreBookings([]);
        setFirestoreTechnicians([]);
        setServerTechnicians([]);
        setTechnicianProfile(null);
        setTechnicianJobs([]);
        setNotifications([]);
        setCustomerProfile({
          ...loadCustomerProfile(),
          authMode: 'demo-local',
        });
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to Firestore customer profile & customer bookings while authenticated
  useEffect(() => {
    if (!isFirebaseConfigured || !authUser) {
      return;
    }

    const unsubscribeProfile = subscribeToCustomerProfile(
      authUser.uid,
      {
        displayName: authUser.displayName,
        email: authUser.email,
      },
      (cloudProfile) => {
        setCustomerProfile(cloudProfile);
        if (cloudProfile.city) {
          setCatalogCity(cloudProfile.city);
        }
      },
      () => {
        // Keep auth-derived profile state if Firestore profile read is denied
      }
    );

    const unsubscribeBookings = subscribeToCustomerBookings(
      authUser.uid,
      (cloudBookings) => {
        setFirestoreBookings(cloudBookings);
      },
      () => {
        // Error details are already logged via handleFirestoreError
      }
    );

    return () => {
      unsubscribeProfile();
      unsubscribeBookings();
    };
  }, [authUser?.uid, authUser?.displayName, authUser?.email]);

  // Subscribe to role-isolated persistent notifications in Firestore
  useEffect(() => {
    if (!isFirebaseConfigured || !authUser || !authUser.roleVerified) {
      setNotifications([]);
      setNotificationsLoading(false);
      return;
    }

    setNotificationsLoading(true);
    const unsubscribe = subscribeToUserNotifications(
      authUser.uid,
      authUser.role,
      authUser.roleVerified,
      (items) => {
        setNotifications(items);
        setNotificationsLoading(false);
      },
      () => {
        setNotificationsLoading(false);
      }
    );
    return unsubscribe;
  }, [authUser?.uid, authUser?.role, authUser?.roleVerified]);

  // Subscribe to all Firestore bookings & Firestore technicians for verified Admins
  useEffect(() => {
    if (!isAdminAuthorized) {
      setAdminFirestoreBookings([]);
      setFirestoreTechnicians([]);
      setServerTechnicians([]);
      return;
    }

    let cancelled = false;
    const loadServerTechnicians = async () => {
      try {
        const currentUser = getFirebaseAuth()?.currentUser;
        if (!currentUser) return;
        const idToken = await currentUser.getIdToken();
        const res = await fetch('/api/admin/technicians', {
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { technicians?: TechnicianAccount[] };
        if (!cancelled && Array.isArray(data.technicians)) {
          setServerTechnicians(data.technicians);
        }
      } catch {
        // Non-blocking Admin SDK directory fallback
      }
    };

    void loadServerTechnicians();

    const unsubAllBookings = subscribeToAllBookingsForAdmin(
      (records) => setAdminFirestoreBookings(records),
      () => {
        // Error already logged via handleFirestoreError
      }
    );

    const unsubTechs = subscribeToFirestoreTechniciansForAdmin(
      (techList) => setFirestoreTechnicians(techList),
      (err) => {
        // Reload via Admin SDK endpoint if client Firestore query hits rules lag
        void loadServerTechnicians();
        console.warn('Firestore technician listener warning:', getReadableFirestoreErrorMessage(err));
      }
    );

    return () => {
      cancelled = true;
      unsubAllBookings();
      unsubTechs();
    };
  }, [isAdminAuthorized]);

  // Subscribe to signed-in Technician's own profile document (`users/{uid}`) & assigned jobs
  useEffect(() => {
    if (!isFirebaseConfigured || !authUser || authUser.role !== 'technician') {
      setTechnicianProfile(null);
      setTechnicianJobs([]);
      return;
    }

    const unsubProfile = subscribeToTechnicianProfile(
      authUser.uid,
      {
        displayName: authUser.displayName,
        email: authUser.email,
      },
      (profile) => setTechnicianProfile(profile),
      () => {
        // Keep current technician profile state on transient error
      }
    );

    const unsubJobs = authUser.roleVerified
      ? subscribeToTechnicianBookings(
          authUser.uid,
          (jobs) => setTechnicianJobs(jobs),
          () => {
            // Error already logged via handleFirestoreError
          }
        )
      : () => {};

    return () => {
      unsubProfile();
      unsubJobs();
    };
  }, [authUser?.uid, authUser?.displayName, authUser?.email, authUser?.role, authUser?.roleVerified]);

  const handleAuthSuccess = (sessionUser: AuthSessionUser, mode: AuthModalMode) => {
    setAuthUser(sessionUser);
    setAuthModalNotice(null);
    setAccessDeniedNotice(null);
    setCustomerProfile((prev) => ({
      ...prev,
      id: sessionUser.uid,
      name: sessionUser.displayName || prev.name,
      email: sessionUser.email || prev.email,
      authMode: 'firebase-auth',
    }));

    if (mode === 'signup') {
      pushToast(
        'success',
        'Account Created',
        `Welcome to FIXORA, ${sessionUser.displayName}! Your ${sessionUser.role} account is ready.`
      );
    } else if (isAuthorizedAdminUser(sessionUser)) {
      pushToast(
        'success',
        'Admin Sign-In Successful',
        `Welcome back, ${sessionUser.displayName}. Administrator access verified.`
      );
    } else if (sessionUser.role === 'technician') {
      pushToast(
        'success',
        'Technician Sign-In Successful',
        `Welcome back, ${sessionUser.displayName}.`
      );
    } else {
      pushToast(
        'success',
        'Login Successful',
        `Welcome back, ${sessionUser.displayName}.`
      );
    }

    if (pendingAdminRedirect) {
      setPendingAdminRedirect(false);
      if (isAuthorizedAdminUser(sessionUser)) {
        const refreshedBookings = loadAllDemoBookings();
        setAllBookings(refreshedBookings);
        setTechnicians(loadTechnicianAccounts());
        setReviews(loadReviews(refreshedBookings));
        setCurrentView('admin-dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        // Trigger AdminRouteGuard's Access Denied screen and role-appropriate redirect
        setCurrentView('admin-dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (mode === 'signup' && sessionUser.role === 'technician') {
      // Open Technician Portal immediately after technician registration so profile completion is presented
      setCurrentView('technician-portal');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAuthError = (message: string, mode: AuthModalMode) => {
    pushToast('error', mode === 'signup' ? 'Signup Failed' : 'Login Failed', message);
  };

  const handleRequestLogout = () => {
    setLogoutConfirmOpen(true);
  };

  const handleCancelLogout = () => {
    if (!isLoggingOut) {
      setLogoutConfirmOpen(false);
    }
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutCurrentUser();
      setAuthUser(null);
      setFirestoreBookings([]);
      setAdminFirestoreBookings([]);
      setFirestoreTechnicians([]);
      setServerTechnicians([]);
      setTechnicianProfile(null);
      setTechnicianJobs([]);
      setNotifications([]);
      setPendingAdminRedirect(false);
      setAuthModalNotice(null);
      setAccessDeniedNotice(null);
      setCustomerProfile({
        ...loadCustomerProfile(),
        authMode: 'demo-local',
      });
      setLogoutConfirmOpen(false);
      if (isAdminRouteUrl()) {
        clearAdminUrlIfPresent();
      }
      setCurrentView('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      pushToast('success', 'Logged Out', 'You have been signed out of your FIXORA account.');
    } catch (err) {
      pushToast(
        'error',
        'Logout Failed',
        err instanceof Error ? err.message : 'Unable to sign out right now. Please try again.'
      );
    } finally {
      setIsLoggingOut(false);
    }
  };

  const navigateToServicesPage = (categoryId?: CategoryId | 'all') => {
    if (categoryId !== undefined) {
      setActiveCategory(categoryId);
      if (categoryId !== 'all') {
        setSearchQuery('');
      }
    }
    if (heroSelectedCity) {
      setCatalogCity(heroSelectedCity);
    }
    setCurrentView('services');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToAiAssistant = () => {
    setCurrentView('ai-assistant');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToHomeSection = (sectionId: string) => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        if (sectionId === 'home') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
    } else if (sectionId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenServiceDetail = (service: ServiceItem) => {
    if (heroSelectedCity) {
      setCatalogCity(heroSelectedCity);
    }
    setActiveServiceDetail(service);
    setCurrentView('service-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenBooking = (
    service: ServiceItem,
    prefilledNotes = '',
    source: 'catalog' | 'service-detail' | 'ai-assistant' = 'catalog'
  ) => {
    if (heroSelectedCity) {
      setCatalogCity(heroSelectedCity);
    }
    setActiveServiceDetail(service);
    setBookingInitialNotes(prefilledNotes);
    setBookingSource(source);
    setCurrentView('booking-preview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToCustomerPortal = (tab: CustomerPortalTab) => {
    setCustomerPortalTab(tab);
    setCurrentView(tab === 'bookings' ? 'my-bookings' : 'customer-dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToMyBookings = () => {
    navigateToCustomerPortal('bookings');
  };

  const navigateToTrackBooking = (bookingId = '') => {
    setTrackedBookingId(bookingId);
    setCurrentView('track-booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuthModal = (mode: AuthModalMode, notice: string | null = null) => {
    setAuthModalNotice(notice);
    setAuthModalMode(mode);
  };

  const handleAdminRedirectToLogin = useCallback(() => {
    clearAdminUrlIfPresent();
    setPendingAdminRedirect(true);
    setAuthModalNotice(
      'Sign in with an authorized FIXORA administrator account to access the Admin Dashboard.'
    );
    setAuthModalMode('login');
  }, []);

  const handleAdminDeniedRedirect = useCallback(
    (nonAdminRole: 'customer' | 'technician') => {
      clearAdminUrlIfPresent();
      setPendingAdminRedirect(false);
      const noticeText =
        nonAdminRole === 'technician'
          ? 'Access Denied: Technician accounts cannot open Admin Dashboard pages. Redirected to your Technician Dashboard.'
          : 'Access Denied: Customer accounts cannot open Admin Dashboard pages. Redirected to your Customer Dashboard.';
      setAccessDeniedNotice(noticeText);
      pushToast('error', 'Access Denied', noticeText);
      if (nonAdminRole === 'technician') {
        setCurrentView('technician-portal');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setCustomerPortalTab('dashboard');
        setCurrentView('customer-dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [pushToast]
  );

  const navigateToTechnicianDashboard = () => {
    if (!authUser) {
      openAuthModal(
        'login',
        'Sign in with your FIXORA technician account to open the Technician Dashboard.'
      );
      return;
    }
    setCurrentView('technician-portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToAdminDashboard = () => {
    if (!authUser) {
      handleAdminRedirectToLogin();
      return;
    }
    if (isAdminAuthorized) {
      const refreshedBookings = loadAllDemoBookings();
      setAllBookings(refreshedBookings);
      setTechnicians(loadTechnicianAccounts());
      setReviews(loadReviews(refreshedBookings));
    }
    setCurrentView('admin-dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    try {
      await markNotificationAsReadInFirestore(notificationId);
    } catch (err) {
      pushToast(
        'error',
        'Notification Update Failed',
        getReadableFirestoreErrorMessage(err)
      );
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    try {
      await markAllNotificationsAsReadInFirestore(unreadIds);
      pushToast('success', 'Notifications Cleared', 'All notifications marked as read.');
    } catch (err) {
      pushToast(
        'error',
        'Notification Update Failed',
        getReadableFirestoreErrorMessage(err)
      );
    }
  };

  const handleSelectNotification = (notification: AppNotification) => {
    if (!notification.isRead) {
      void markNotificationAsReadInFirestore(notification.id).catch(() => {
        // Non-blocking mark-as-read on navigation
      });
    }

    if (
      notification.targetView === 'admin-dashboard' ||
      notification.recipientRole === 'admin'
    ) {
      if (!isAdminAuthorized) {
        pushToast(
          'error',
          'Access Denied',
          'Administrator privileges are required to open Admin Dashboard notifications.'
        );
        return;
      }
      setPendingAdminBookingId(notification.bookingId ?? null);
      navigateToAdminDashboard();
      return;
    }

    if (
      notification.targetView === 'technician-portal' ||
      notification.recipientRole === 'technician'
    ) {
      setPendingTechJobId(notification.bookingId ?? null);
      navigateToTechnicianDashboard();
      return;
    }

    setPendingCustomerBookingId(notification.bookingId ?? null);
    navigateToCustomerPortal('bookings');
  };

  const handleBookingCreated = async (
    newBooking: BookingRecord
  ): Promise<{ error?: string }> => {
    if (isCloudSessionActive && authUser) {
      const cloudRecord: BookingRecord = {
        ...newBooking,
        customerId: authUser.uid,
        storageMode: 'firestore',
      };
      try {
        const saved = await createBookingInFirestore(cloudRecord);
        setFirestoreBookings((prev) => [
          saved,
          ...prev.filter((item) => item.id !== saved.id),
        ]);
        void dispatchBookingSubmittedNotifications(saved);
        pushToast(
          'success',
          'Booking Submitted',
          `Booking ${saved.id} for ${saved.serviceTitle} has been submitted.`
        );
        return {};
      } catch (err) {
        const errMsg = getReadableFirestoreErrorMessage(err);
        pushToast('error', 'Booking Submission Failed', errMsg);
        return { error: errMsg };
      }
    }

    persistDemoBooking({ ...newBooking, storageMode: 'demo-local' });
    setAllBookings(loadAllDemoBookings());
    pushToast(
      'success',
      'Booking Submitted',
      `Booking ${newBooking.id} for ${newBooking.serviceTitle} has been submitted.`
    );
    return {};
  };

  const handleBookingPaymentUpdated = useCallback(
    (bookingId: string, patch: Partial<BookingRecord>) => {
      setFirestoreBookings((prev) =>
        prev.map((item) => (item.id === bookingId ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const handleRefreshSafepayStatus = useCallback(
    async (bookingId: string, silent = false) => {
      if (!isCloudSessionActive || !authUser) {
        if (!silent) {
          pushToast(
            'error',
            'Sign In Required',
            'Please sign in to verify your Safepay payment status.'
          );
        }
        return null;
      }

      if (!silent) {
        setSafepayActionLoadingId(bookingId);
      }

      try {
        const statusResp = await fetchBookingPaymentStatus(bookingId);
        setFirestoreBookings((prev) =>
          prev.map((item) =>
            item.id === bookingId
              ? {
                  ...item,
                  paymentMethod: statusResp.paymentMethod,
                  paymentStatus: statusResp.paymentStatus,
                  paymentProvider: statusResp.paymentProvider as 'safepay' | undefined,
                  safepayTracker: statusResp.safepayTracker,
                  safepayReference: statusResp.safepayReference,
                  paidAt: statusResp.paidAt,
                  paymentFailureReason: statusResp.paymentFailureReason,
                }
              : item
          )
        );
        if (!silent) {
          if (statusResp.paymentStatus === 'paid') {
            pushToast(
              'success',
              'Payment Verified',
              `Booking ${bookingId} has been confirmed as Paid via Safepay webhook.`
            );
          } else if (statusResp.paymentStatus === 'pending') {
            pushToast(
              'info',
              'Awaiting Webhook Confirmation',
              `Safepay payment for ${bookingId} is still awaiting verified webhook confirmation.`
            );
          }
        }
        return statusResp;
      } catch (err) {
        if (!silent) {
          pushToast(
            'error',
            'Status Check Failed',
            err instanceof Error ? err.message : 'Unable to verify payment status.'
          );
        }
        return null;
      } finally {
        if (!silent) {
          setSafepayActionLoadingId((cur) => (cur === bookingId ? null : cur));
        }
      }
    },
    [authUser, isCloudSessionActive, pushToast]
  );

  const handleRetrySafepayPayment = useCallback(
    async (bookingId: string) => {
      if (!isCloudSessionActive || !authUser) {
        openAuthModal('login', 'Sign in to pay online via Safepay Hosted Checkout.');
        return;
      }
      setSafepayActionLoadingId(bookingId);
      try {
        const session = await createSafepayCheckoutSession(bookingId);
        setFirestoreBookings((prev) =>
          prev.map((item) =>
            item.id === bookingId
              ? {
                  ...item,
                  paymentMethod: 'online-payment',
                  paymentStatus: 'pending',
                  paymentProvider: 'safepay',
                  paymentCurrency: 'PKR',
                  safepayTracker: session.tracker,
                }
              : item
          )
        );
        window.location.assign(session.checkoutUrl);
      } catch (err) {
        pushToast(
          'error',
          'Safepay Checkout Error',
          err instanceof Error ? err.message : 'Unable to start Safepay checkout session.'
        );
        setSafepayActionLoadingId(null);
      }
    },
    [authUser, isCloudSessionActive, pushToast]
  );

  const handleSwitchToCashPayment = useCallback(
    async (bookingId: string) => {
      if (!isCloudSessionActive || !authUser) {
        openAuthModal('login', 'Sign in to update your booking payment method.');
        return;
      }
      setSafepayActionLoadingId(bookingId);
      try {
        await switchBookingToCashAfterService(bookingId);
        setFirestoreBookings((prev) =>
          prev.map((item) =>
            item.id === bookingId
              ? {
                  ...item,
                  paymentMethod: 'cash-after-service',
                  paymentStatus: 'unpaid',
                  paymentFailureReason: undefined,
                }
              : item
          )
        );
        setSafepayReturnNotice((prev) =>
          prev && prev.bookingId === bookingId ? null : prev
        );
        pushToast(
          'success',
          'Payment Method Updated',
          `Booking ${bookingId} switched to Cash After Service.`
        );
      } catch (err) {
        pushToast(
          'error',
          'Update Failed',
          err instanceof Error ? err.message : 'Unable to switch to Cash After Service.'
        );
      } finally {
        setSafepayActionLoadingId((cur) => (cur === bookingId ? null : cur));
      }
    },
    [authUser, isCloudSessionActive, pushToast]
  );

  // Verify server/Firestore payment status automatically after Safepay Hosted Checkout return
  useEffect(() => {
    if (!safepayReturnNotice || !isCloudSessionActive || !authUser) return;

    let cancelled = false;
    let timerId: number | undefined;
    let attempt = 0;
    const maxAttempts = safepayReturnNotice.outcome === 'success' ? 6 : 1;

    const verifyOnce = async () => {
      attempt += 1;
      const resp = await handleRefreshSafepayStatus(safepayReturnNotice.bookingId, true);
      if (cancelled) return;
      if (resp?.paymentStatus === 'paid') {
        pushToast(
          'success',
          'Payment Confirmed',
          `Safepay verified your payment for booking ${safepayReturnNotice.bookingId}.`
        );
        return;
      }
      if (
        safepayReturnNotice.outcome === 'success' &&
        (!resp || resp.paymentStatus === 'pending') &&
        attempt < maxAttempts
      ) {
        timerId = window.setTimeout(() => {
          void verifyOnce();
        }, 3000);
      }
    };

    void verifyOnce();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [authUser, handleRefreshSafepayStatus, isCloudSessionActive, pushToast, safepayReturnNotice]);

  const handleCancelBooking = async (
    bookingId: string,
    reason: string
  ): Promise<{ error?: string }> => {
    if (isCloudSessionActive && authUser) {
      const target = firestoreBookings.find((b) => b.id === bookingId);
      if (!target) {
        const errMsg = 'Booking record not found.';
        pushToast('error', 'Cancellation Failed', errMsg);
        return { error: errMsg };
      }
      const built = buildCancelledBookingUpdate(target, reason);
      if (built.error || !built.update) {
        if (built.error) pushToast('error', 'Cancellation Failed', built.error);
        return { error: built.error };
      }
      try {
        await updateBookingInFirestore(bookingId, built.update);
        setFirestoreBookings((prev) =>
          prev.map((item) => (item.id === bookingId ? { ...item, ...built.update } : item))
        );
        void dispatchBookingStatusNotifications({
          booking: target,
          nextStatus: 'Cancelled',
          note: reason,
          actorRole: 'customer',
        });
        pushToast('success', 'Booking Cancelled', `Booking ${bookingId} has been cancelled.`);
        return {};
      } catch (err) {
        const errMsg = getReadableFirestoreErrorMessage(err);
        pushToast('error', 'Cancellation Failed', errMsg);
        return { error: errMsg };
      }
    }

    const result = cancelDemoBooking(bookingId, reason, customerProfile.id);
    setAllBookings(loadAllDemoBookings());
    if (result.error) {
      pushToast('error', 'Cancellation Failed', result.error);
    } else {
      pushToast('success', 'Booking Cancelled', `Booking ${bookingId} has been cancelled.`);
    }
    return { error: result.error };
  };

  const handleRescheduleBooking = async (
    bookingId: string,
    newDate: string,
    newSlot: string,
    note?: string
  ): Promise<{ error?: string }> => {
    if (isCloudSessionActive && authUser) {
      const target = firestoreBookings.find((b) => b.id === bookingId);
      if (!target) {
        const errMsg = 'Booking record not found.';
        pushToast('error', 'Reschedule Failed', errMsg);
        return { error: errMsg };
      }
      const built = buildRescheduledBookingUpdate(target, newDate, newSlot, note);
      if (built.error || !built.update) {
        if (built.error) pushToast('error', 'Reschedule Failed', built.error);
        return { error: built.error };
      }
      try {
        await updateBookingInFirestore(bookingId, built.update);
        setFirestoreBookings((prev) =>
          prev.map((item) => (item.id === bookingId ? { ...item, ...built.update } : item))
        );
        void dispatchBookingStatusNotifications({
          booking: target,
          nextStatus: 'Rescheduled',
          note,
          actorRole: 'customer',
        });
        pushToast(
          'success',
          'Booking Rescheduled',
          `Booking ${bookingId} updated to ${newDate} (${newSlot}).`
        );
        return {};
      } catch (err) {
        const errMsg = getReadableFirestoreErrorMessage(err);
        pushToast('error', 'Reschedule Failed', errMsg);
        return { error: errMsg };
      }
    }

    const result = requestDemoReschedule(
      bookingId,
      newDate,
      newSlot,
      note,
      customerProfile.id
    );
    setAllBookings(loadAllDemoBookings());
    if (result.error) {
      pushToast('error', 'Reschedule Failed', result.error);
    } else {
      pushToast(
        'success',
        'Booking Rescheduled',
        `Booking ${bookingId} updated to ${newDate} (${newSlot}).`
      );
    }
    return { error: result.error };
  };

  const handleSubmitBookingReview = (
    bookingId: string,
    values: ReviewFormValues
  ) => {
    const targetBooking = bookings.find((b) => b.id === bookingId)
      ?? allBookings.find((b) => b.id === bookingId);
    if (!targetBooking) {
      const errMsg = 'Booking record not found.';
      pushToast('error', 'Review Failed', errMsg);
      return { error: errMsg };
    }
    const result = createCustomerReview({
      booking: targetBooking,
      actingCustomerId: customerProfile.id,
      rating: values.rating,
      comment: values.comment,
      photoDataUrl: values.photoDataUrl,
      photoName: values.photoName,
    });
    setReviews(result.reviews);
    setAllBookings(loadAllDemoBookings());
    if (result.error) {
      pushToast('error', 'Review Failed', result.error);
    } else {
      pushToast('success', 'Review Submitted', 'Thank you for rating your service visit.');
    }
    return { error: result.error };
  };

  const handleUpdateCustomerReview = (
    reviewId: string,
    values: ReviewFormValues
  ) => {
    const result = updateCustomerReview(reviewId, customerProfile.id, values);
    setReviews(result.reviews);
    setAllBookings(loadAllDemoBookings());
    if (result.error) {
      pushToast('error', 'Review Update Failed', result.error);
    } else {
      pushToast('success', 'Review Updated', 'Your review changes have been saved.');
    }
    return { error: result.error };
  };

  const handleDeleteCustomerReview = (reviewId: string) => {
    const result = deleteCustomerReview(reviewId, customerProfile.id);
    setReviews(result.reviews);
    setAllBookings(loadAllDemoBookings());
    if (result.error) {
      pushToast('error', 'Delete Failed', result.error);
    } else {
      pushToast('success', 'Review Deleted', 'Your review has been removed.');
    }
    return { error: result.error };
  };

  const handleReportReview = (reviewId: string, reason: string) => {
    const result = reportReview(reviewId, reason);
    setReviews(result.reviews);
    if (result.error) {
      pushToast('error', 'Report Failed', result.error);
    } else {
      pushToast('success', 'Review Reported', 'Flagged for FIXORA Admin review.');
    }
    return { error: result.error };
  };

  const handleAdminModerateReview = (reviewId: string, status: AdminReviewStatus) => {
    if (!isAdminAuthorized) return;
    setReviews(adminModerateReview(reviewId, status));
    pushToast('success', 'Review Moderated', `Review status changed to ${status}.`);
  };

  const handleAdminDeleteReview = (reviewId: string) => {
    if (!isAdminAuthorized) return;
    setReviews(adminDeleteReview(reviewId));
    setAllBookings(loadAllDemoBookings());
    pushToast('success', 'Review Removed', 'The review has been permanently deleted.');
  };

  const handleAdminUpdateBookingStatus = async (
    bookingId: string,
    status: BookingStatus,
    note?: string
  ): Promise<{ error?: string }> => {
    if (!isAdminAuthorized) {
      const errMsg = 'Unauthorized: Administrator privileges are required.';
      pushToast('error', 'Access Denied', errMsg);
      return { error: errMsg };
    }

    const target = combinedBookingsForAdmin.find((b) => b.id === bookingId);
    if (!target) {
      const errMsg = 'Booking record not found.';
      pushToast('error', 'Update Failed', errMsg);
      return { error: errMsg };
    }

    if (target.storageMode === 'firestore' && isCloudSessionActive) {
      const nowIso = new Date().toISOString();
      const trimmedNote = (note || '').trim();
      const baseHistory =
        target.statusHistory && target.statusHistory.length > 0
          ? [...target.statusHistory]
          : [{ status: 'Pending Confirmation' as const, timestamp: target.createdAt }];

      baseHistory.push({
        status,
        timestamp: nowIso,
        note: trimmedNote || `Status updated to "${status}" by FIXORA Admin.`,
      });

      const updatePayload: Partial<BookingRecord> = {
        status,
        cancellationReason:
          status === 'Cancelled'
            ? trimmedNote || target.cancellationReason || 'Cancelled by FIXORA Admin.'
            : target.cancellationReason,
        rejectionReason:
          status === 'Rejected'
            ? trimmedNote || target.rejectionReason || 'Rejected by FIXORA Admin.'
            : target.rejectionReason,
        cancelledAt: status === 'Cancelled' ? nowIso : target.cancelledAt,
        completedAt: status === 'Completed' ? nowIso : target.completedAt,
        statusHistory: baseHistory,
        updatedAt: nowIso,
      };

      try {
        await updateBookingInFirestore(bookingId, updatePayload);
        setAdminFirestoreBookings((prev) =>
          prev.map((item) => (item.id === bookingId ? { ...item, ...updatePayload } : item))
        );
        setFirestoreBookings((prev) =>
          prev.map((item) => (item.id === bookingId ? { ...item, ...updatePayload } : item))
        );
        void dispatchBookingStatusNotifications({
          booking: target,
          nextStatus: status,
          note: trimmedNote,
          actorRole: 'admin',
        });
        pushToast(
          'success',
          `Booking ${status}`,
          `Booking ${bookingId} updated to ${status}. Customer notified.`
        );
        return {};
      } catch (err) {
        const errMsg = getReadableFirestoreErrorMessage(err);
        pushToast('error', 'Status Update Failed', errMsg);
        return { error: errMsg };
      }
    }

    const result = adminUpdateBookingStatus(bookingId, status, note);
    setAllBookings(result.allBookings);
    if (result.error) {
      pushToast('error', 'Status Update Failed', result.error);
    } else {
      pushToast('success', `Booking ${status}`, `Booking ${bookingId} updated to ${status}.`);
    }
    return { error: result.error };
  };

  const handleAdminAssignTechnician = async (
    bookingId: string,
    technician: TechnicianAccount
  ): Promise<{ error?: string }> => {
    if (!isAdminAuthorized) {
      const errMsg = 'Unauthorized: Administrator privileges are required.';
      pushToast('error', 'Access Denied', errMsg);
      return { error: errMsg };
    }

    if (technician.approvalStatus !== 'Approved') {
      const errMsg = 'Only approved technicians can be assigned to customer bookings.';
      pushToast('error', 'Assignment Failed', errMsg);
      return { error: errMsg };
    }

    const target = combinedBookingsForAdmin.find((b) => b.id === bookingId);
    if (!target) {
      const errMsg = 'Booking record not found.';
      pushToast('error', 'Assignment Failed', errMsg);
      return { error: errMsg };
    }

    if (target.storageMode === 'firestore' && isCloudSessionActive) {
      const nowIso = new Date().toISOString();
      const baseHistory =
        target.statusHistory && target.statusHistory.length > 0
          ? [...target.statusHistory]
          : [{ status: 'Pending Confirmation' as const, timestamp: target.createdAt }];

      if (!baseHistory.some((h) => h.status === 'Confirmed')) {
        baseHistory.push({
          status: 'Confirmed',
          timestamp: nowIso,
          note: 'Booking confirmed by FIXORA Admin.',
        });
      }

      const nextStatus: BookingStatus =
        target.status === 'Pending Confirmation' ||
        target.status === 'Confirmed' ||
        target.status === 'Rescheduled'
          ? 'Assigned'
          : target.status;

      baseHistory.push({
        status: 'Assigned',
        timestamp: nowIso,
        note: `${technician.fullName} assigned by FIXORA Admin.`,
      });

      const updatePayload: Partial<BookingRecord> = {
        status: nextStatus,
        assignedTechnicianId: technician.id,
        assignedTechnicianName: technician.fullName,
        assignedTechnicianSpecialization: technician.specialization,
        assignedTechnicianAvatarUrl: technician.photoDataUrl,
        assignedTechnicianRating: technician.rating,
        assignedTechnicianSkills: technician.skills,
        statusHistory: baseHistory,
        updatedAt: nowIso,
      };

      try {
        await updateBookingInFirestore(bookingId, updatePayload);
        setAdminFirestoreBookings((prev) =>
          prev.map((item) => (item.id === bookingId ? { ...item, ...updatePayload } : item))
        );
        setFirestoreBookings((prev) =>
          prev.map((item) => (item.id === bookingId ? { ...item, ...updatePayload } : item))
        );
        void dispatchTechnicianAssignedNotifications(target, technician);
        pushToast(
          'success',
          'Technician Assigned',
          `${technician.fullName} assigned to booking ${bookingId}. Customer and technician notified.`
        );
        return {};
      } catch (err) {
        const errMsg = getReadableFirestoreErrorMessage(err);
        pushToast('error', 'Assignment Failed', errMsg);
        return { error: errMsg };
      }
    }

    const result = adminAssignTechnicianToBooking(bookingId, technician);
    setAllBookings(result.allBookings);
    if (result.error) {
      pushToast('error', 'Assignment Failed', result.error);
    } else {
      pushToast(
        'success',
        'Technician Assigned',
        `${technician.fullName} assigned to booking ${bookingId}.`
      );
    }
    return { error: result.error };
  };

  const handleTechnicianUpdateJobStatus = async (
    bookingId: string,
    status: BookingStatus,
    note?: string
  ): Promise<{ error?: string }> => {
    if (
      !isCloudSessionActive ||
      !authUser ||
      !authUser.roleVerified ||
      authUser.role !== 'technician'
    ) {
      const errMsg = 'Verified technician authentication is required to update job status.';
      pushToast('error', 'Access Denied', errMsg);
      return { error: errMsg };
    }

    if (
      status !== 'Confirmed' &&
      status !== 'On The Way' &&
      status !== 'In Progress' &&
      status !== 'Completed'
    ) {
      const errMsg = `Technicians cannot set booking status to "${status}".`;
      pushToast('error', 'Update Not Allowed', errMsg);
      return { error: errMsg };
    }

    const target = technicianJobs.find(
      (b) => b.id === bookingId && b.assignedTechnicianId === authUser.uid
    );
    if (!target) {
      const errMsg = 'Assigned job not found for your account.';
      pushToast('error', 'Update Failed', errMsg);
      return { error: errMsg };
    }

    if (
      target.status === 'Pending Confirmation' ||
      target.status === 'Completed' ||
      target.status === 'Cancelled' ||
      target.status === 'Rejected'
    ) {
      const errMsg = `Cannot modify booking with status "${target.status}".`;
      pushToast('error', 'Update Not Allowed', errMsg);
      return { error: errMsg };
    }

    const nowIso = new Date().toISOString();
    const trimmedNote = (note || '').trim();
    const baseHistory =
      target.statusHistory && target.statusHistory.length > 0
        ? [...target.statusHistory]
        : [{ status: target.status, timestamp: target.createdAt }];

    baseHistory.push({
      status,
      timestamp: nowIso,
      note: trimmedNote || `Status updated to "${status}" by ${authUser.displayName}.`,
    });

    const updatePayload: Partial<BookingRecord> = {
      status,
      completedAt: status === 'Completed' ? nowIso : target.completedAt,
      statusHistory: baseHistory,
      updatedAt: nowIso,
    };

    try {
      await updateBookingInFirestore(bookingId, updatePayload);
      setTechnicianJobs((prev) =>
        prev.map((item) => (item.id === bookingId ? { ...item, ...updatePayload } : item))
      );
      void dispatchBookingStatusNotifications({
        booking: target,
        nextStatus: status,
        note: trimmedNote,
        actorRole: 'technician',
        actorName: authUser.displayName,
      });
      pushToast(
        'success',
        `Job ${status}`,
        `Booking ${bookingId} updated to ${status}. Customer notified.`
      );
      return {};
    } catch (err) {
      const errMsg = getReadableFirestoreErrorMessage(err);
      pushToast('error', 'Job Update Failed', errMsg);
      return { error: errMsg };
    }
  };

  const handleSaveTechnicianProfile = async (
    input: TechnicianProfileFormInput
  ): Promise<{ error?: string; profile?: TechnicianAccount }> => {
    if (!isCloudSessionActive || !authUser || authUser.role !== 'technician') {
      const errMsg = 'You must be signed in with a technician account to save your profile.';
      pushToast('error', 'Profile Save Failed', errMsg);
      return { error: errMsg };
    }

    try {
      const saved = await saveTechnicianProfileToFirestore(authUser.uid, input);
      setTechnicianProfile(saved);
      setCustomerProfile((prev) => ({
        ...prev,
        id: authUser.uid,
        name: saved.fullName,
        phone: saved.phone,
        email: saved.email || prev.email,
        city: saved.city,
        address: saved.workingArea || prev.address,
        authMode: 'firebase-auth',
        updatedAt: saved.updatedAt,
      }));
      pushToast(
        'success',
        'Technician Profile Saved',
        saved.approvalStatus === 'Pending Approval'
          ? 'Your profile & skills are saved and visible to FIXORA Admin for verification.'
          : 'Your technician profile & availability have been updated.'
      );
      return { profile: saved };
    } catch (err) {
      const errMsg = getReadableFirestoreErrorMessage(err);
      pushToast('error', 'Profile Save Failed', errMsg);
      return { error: errMsg };
    }
  };

  const handleAdminSyncTechnicianByEmail = async (
    email: string
  ): Promise<{ error?: string }> => {
    if (!isAdminAuthorized) {
      const errMsg = 'Unauthorized: Administrator privileges are required.';
      pushToast('error', 'Access Denied', errMsg);
      return { error: errMsg };
    }

    const currentUser = getFirebaseAuth()?.currentUser;
    if (!currentUser) {
      const errMsg = 'Admin session not found. Please sign in again.';
      pushToast('error', 'Sync Failed', errMsg);
      return { error: errMsg };
    }

    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/admin/technicians/sync-by-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ email }),
      });
      const payload = (await res.json()) as {
        error?: string;
        technician?: TechnicianAccount;
        createdFirestoreDoc?: boolean;
      };
      if (!res.ok || !payload.technician) {
        const errMsg = payload.error || 'Unable to synchronize technician account.';
        pushToast('error', 'Sync Failed', errMsg);
        return { error: errMsg };
      }

      const syncedTech = payload.technician;
      setServerTechnicians((prev) => [
        syncedTech,
        ...prev.filter((item) => item.id !== syncedTech.id),
      ]);
      pushToast(
        'success',
        'Technician Account Synced',
        `${syncedTech.email || syncedTech.fullName} is now synchronized in the Technician directory.`
      );
      return {};
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unable to sync technician account.';
      pushToast('error', 'Sync Failed', errMsg);
      return { error: errMsg };
    }
  };

  const handleAdminUpdateTechnicianApproval = async (
    technicianId: string,
    status: TechnicianApprovalStatus,
    note?: string
  ): Promise<{ error?: string }> => {
    if (!isAdminAuthorized) {
      const errMsg = 'Unauthorized: Administrator privileges are required.';
      pushToast('error', 'Access Denied', errMsg);
      return { error: errMsg };
    }

    const cloudTech =
      firestoreTechnicians.find((t) => t.id === technicianId) ??
      serverTechnicians.find((t) => t.id === technicianId);

    if (cloudTech && isCloudSessionActive) {
      const updatedFields: Partial<TechnicianAccount> = {
        approvalStatus: status,
        isAvailable: status !== 'Suspended' && status !== 'Rejected',
        approvalNote: note?.trim() || `Status updated to "${status}" by FIXORA Admin.`,
        updatedAt: new Date().toISOString(),
      };

      try {
        await updateTechnicianApprovalInFirestore(technicianId, status, note);
        setFirestoreTechnicians((prev) =>
          prev.map((item) => (item.id === technicianId ? { ...item, ...updatedFields } : item))
        );
        setServerTechnicians((prev) =>
          prev.map((item) => (item.id === technicianId ? { ...item, ...updatedFields } : item))
        );
        pushToast(
          'success',
          'Technician Updated',
          `${cloudTech.fullName} status changed to "${status}".`
        );
        return {};
      } catch (clientErr) {
        // Fallback to server Admin SDK endpoint if Firestore client rules haven't been published yet
        try {
          const currentUser = getFirebaseAuth()?.currentUser;
          if (currentUser) {
            const idToken = await currentUser.getIdToken();
            const res = await fetch(
              `/api/admin/technicians/${encodeURIComponent(technicianId)}/approval`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ approvalStatus: status, note }),
              }
            );
            const data = (await res.json()) as { error?: string };
            if (res.ok) {
              setServerTechnicians((prev) =>
                prev.map((item) =>
                  item.id === technicianId ? { ...item, ...updatedFields } : item
                )
              );
              setFirestoreTechnicians((prev) =>
                prev.map((item) =>
                  item.id === technicianId ? { ...item, ...updatedFields } : item
                )
              );
              pushToast(
                'success',
                'Technician Updated',
                `${cloudTech.fullName} status changed to "${status}".`
              );
              return {};
            }
            const errMsg = data.error || getReadableFirestoreErrorMessage(clientErr);
            pushToast('error', 'Update Failed', errMsg);
            return { error: errMsg };
          }
        } catch {
          // Fall through to surface readable client error
        }

        const errMsg = getReadableFirestoreErrorMessage(clientErr);
        pushToast('error', 'Update Failed', errMsg);
        return { error: errMsg };
      }
    }

    const result = adminUpdateTechnicianApproval(technicianId, status, note);
    setTechnicians(result.accounts);
    if (result.error) {
      pushToast('error', 'Update Failed', result.error);
    } else {
      pushToast('success', 'Technician Updated', `Technician status changed to "${status}".`);
    }
    return { error: result.error };
  };

  const handleAdminSaveCategories = (updated: ServiceCategory[]) => {
    if (!isAdminAuthorized) return;
    saveAdminCategories(updated);
    setAdminCategories(updated);
    pushToast('success', 'Categories Saved', 'Service categories have been updated.');
  };

  const handleAdminSaveServices = (updated: ServiceItem[]) => {
    if (!isAdminAuthorized) return;
    saveAdminServices(updated);
    setAdminServices(updated);
    pushToast('success', 'Services Saved', 'Service catalog has been updated.');
  };

  const handleSaveCustomerProfile = async (
    updatedProfile: CustomerProfile
  ): Promise<{ error?: string }> => {
    if (isCloudSessionActive && authUser) {
      try {
        // Preserve non-admin role field when saving basic profile edits
        const saved = await saveCustomerProfileToFirestore(
          authUser.uid,
          {
            ...updatedProfile,
            id: authUser.uid,
            email: authUser.email || updatedProfile.email,
            authMode: 'firebase-auth',
          },
          authUser.role === 'technician' ? 'technician' : 'customer'
        );
        setCustomerProfile(saved);
        if (saved.city) {
          setCatalogCity(saved.city);
        }
        pushToast('success', 'Profile Saved', 'Your profile and address have been updated.');
        return {};
      } catch (err) {
        const errMsg = getReadableFirestoreErrorMessage(err);
        pushToast('error', 'Profile Save Failed', errMsg);
        return { error: errMsg };
      }
    }

    const saved = saveCustomerProfile(updatedProfile);
    setCustomerProfile(saved);
    if (saved.city) {
      setCatalogCity(saved.city);
    }
    pushToast('success', 'Profile Saved', 'Your profile and address have been updated.');
    return {};
  };

  const handleCityChangeFromCatalog = (city: string) => {
    setCatalogCity(city);
    setHeroSelectedCity(city);
  };

  const handleExecuteHeroSearch = (
    query: string,
    city: string,
    categoryId?: CategoryId
  ) => {
    setSearchQuery(query);
    setHeroSelectedCity(city);
    if (city) {
      setCatalogCity(city);
    }
    if (categoryId) {
      setActiveCategory(categoryId);
    } else if (query.trim()) {
      setActiveCategory('all');
    }
    document.getElementById('services')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleQuickSearchSelect = (query: string) => {
    setSearchQuery(query);
    setActiveCategory('all');
    setCurrentView('services');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#0A1628]">
      {/* Sticky Top Navigation */}
      <Navbar
        activeView={currentView}
        customerName={customerProfile.name}
        authUser={authUser}
        authLoading={authLoading}
        bookingCount={bookings.length}
        notifications={notifications}
        unreadNotificationCount={unreadNotificationCount}
        notificationsLoading={notificationsLoading}
        onSelectNotification={handleSelectNotification}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onNavigateHomeSection={navigateToHomeSection}
        onNavigateServices={() => navigateToServicesPage()}
        onNavigateAiAssistant={navigateToAiAssistant}
        onNavigateCustomerDashboard={() => navigateToCustomerPortal('dashboard')}
        onNavigateMyBookings={() => navigateToCustomerPortal('bookings')}
        onNavigateTrackBooking={() => navigateToTrackBooking('')}
        onNavigateCustomerProfile={() => navigateToCustomerPortal('profile')}
        onNavigateTechnicianDashboard={navigateToTechnicianDashboard}
        onNavigateAdminDashboard={navigateToAdminDashboard}
        onOpenSearch={() => setSearchModalOpen(true)}
        onOpenAuth={(mode) => openAuthModal(mode)}
        onLogout={handleRequestLogout}
      />

      {/* Real-Time Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {accessDeniedNotice && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 px-4 sm:px-6 lg:px-8 py-3"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
              <span className="font-medium">{accessDeniedNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setAccessDeniedNotice(null)}
              aria-label="Dismiss access denied notice"
              className="p-1 rounded-md text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Active Page View */}
      <main className="flex-1">
        {currentView === 'home' && (
          <>
            {/* 1. Hero Section */}
            <HeroSection
              searchQuery={searchQuery}
              selectedCity={heroSelectedCity}
              onSearchChange={setSearchQuery}
              onCityChange={(city) => {
                setHeroSelectedCity(city);
                if (city) setCatalogCity(city);
              }}
              onExecuteSearch={handleExecuteHeroSearch}
            />

            {/* 2. Service Categories */}
            <CategoriesSection
              activeCategory={activeCategory}
              onSelectCategory={(cat) => {
                setActiveCategory(cat);
                if (cat !== 'all') {
                  setSearchQuery('');
                }
              }}
            />

            {/* 3. Popular Services */}
            <PopularServicesSection
              activeCategory={activeCategory}
              searchQuery={searchQuery}
              selectedCity={heroSelectedCity}
              onSelectCategory={setActiveCategory}
              onResetFilters={handleResetFilters}
              onViewService={handleOpenServiceDetail}
              onBrowseCatalog={() => navigateToServicesPage()}
            />

            {/* 4. How It Works */}
            <HowItWorksSection onBrowseServices={() => navigateToServicesPage()} />

            {/* 5. Featured Technicians */}
            <TechniciansSection
              onViewProfile={(tech) => setSelectedTechnician(tech)}
            />

            {/* 6. AI Repair Assistant Promo */}
            <AiAssistantPromo
              onTryAiAssistant={navigateToAiAssistant}
              onExploreServices={() => navigateToServicesPage()}
            />

            {/* 7. Why Choose FIXORA */}
            <WhyFixoraSection />

            {/* 8. Customer Testimonials */}
            <TestimonialsSection />

            {/* 9. FAQ Accordion */}
            <FaqSection />

            {/* 10. Book a Service Call-to-Action & Quick Support */}
            <CtaSection
              onBookService={() => navigateToServicesPage()}
              onOpenAuth={(mode) => setAuthModalMode(mode)}
            />
          </>
        )}

        {currentView === 'services' && (
          <ServicesPage
            searchQuery={searchQuery}
            selectedCity={catalogCity}
            activeCategory={activeCategory}
            onSearchChange={setSearchQuery}
            onCityChange={handleCityChangeFromCatalog}
            onSelectCategory={setActiveCategory}
            onViewDetails={handleOpenServiceDetail}
            onBookNow={(service) => handleOpenBooking(service, '', 'catalog')}
            onBackHome={() => navigateToHomeSection('home')}
          />
        )}

        {currentView === 'service-detail' && (
          <ServiceDetailPage
            service={activeServiceDetail}
            selectedCity={catalogCity}
            serviceReviews={reviews.filter((r) => r.serviceId === activeServiceDetail.id)}
            onReportReview={handleReportReview}
            onCityChange={handleCityChangeFromCatalog}
            onBackToServices={() => navigateToServicesPage()}
            onBackHome={() => navigateToHomeSection('home')}
            onSelectCategory={(catId) => navigateToServicesPage(catId)}
            onBookService={(service) => handleOpenBooking(service, '', 'service-detail')}
            onSelectRelated={handleOpenServiceDetail}
          />
        )}

        {currentView === 'booking-preview' && (
          <ServiceBookingPage
            service={activeServiceDetail}
            availableServices={adminServices.length > 0 ? adminServices : SAMPLE_SERVICES}
            selectedCity={catalogCity}
            customerProfile={customerProfile}
            initialNotes={bookingInitialNotes}
            bookingSource={bookingSource}
            onCityChange={handleCityChangeFromCatalog}
            onBookingCreated={handleBookingCreated}
            onBookingPaymentUpdated={handleBookingPaymentUpdated}
            onViewMyBookings={navigateToMyBookings}
            onTrackBooking={(id) => navigateToTrackBooking(id)}
            onReturnHome={() => navigateToHomeSection('home')}
            onBackToDetail={() => setCurrentView('service-detail')}
            onBackToServices={() => navigateToServicesPage()}
            onOpenAuth={(mode) => setAuthModalMode(mode)}
          />
        )}

        {(currentView === 'customer-dashboard' || currentView === 'my-bookings') && (
          <CustomerPortalPage
            activeTab={customerPortalTab}
            onChangeTab={navigateToCustomerPortal}
            profile={customerProfile}
            bookings={bookings}
            customerReviews={customerReviews}
            onSaveProfile={handleSaveCustomerProfile}
            onCancelBooking={handleCancelBooking}
            onRescheduleBooking={handleRescheduleBooking}
            onSubmitReview={handleSubmitBookingReview}
            onUpdateReview={handleUpdateCustomerReview}
            onDeleteReview={handleDeleteCustomerReview}
            onBookService={() => navigateToServicesPage()}
            onTrackBooking={(id) => navigateToTrackBooking(id || '')}
            onOpenAiAssistant={navigateToAiAssistant}
            onReturnHome={() => navigateToHomeSection('home')}
            onOpenAuth={(mode) => openAuthModal(mode)}
            initialSelectedBookingId={pendingCustomerBookingId}
            onConsumeSelectedBooking={() => setPendingCustomerBookingId(null)}
            safepayReturnNotice={safepayReturnNotice}
            safepayActionLoadingId={safepayActionLoadingId}
            onDismissSafepayNotice={() => setSafepayReturnNotice(null)}
            onRefreshSafepayStatus={(bookingId) => void handleRefreshSafepayStatus(bookingId)}
            onRetrySafepayPayment={(bookingId) => void handleRetrySafepayPayment(bookingId)}
            onSwitchToCashPayment={(bookingId) => void handleSwitchToCashPayment(bookingId)}
          />
        )}

        {currentView === 'track-booking' && (
          <BookingTrackingPage
            initialBookingId={trackedBookingId}
            customerProfile={customerProfile}
            customerBookings={bookings}
            onOpenMyBookings={navigateToMyBookings}
            onBookService={() => navigateToServicesPage()}
            onReturnHome={() => navigateToHomeSection('home')}
          />
        )}

        {currentView === 'technician-portal' && (
          <TechnicianDashboardPage
            authUser={authUser}
            technicianProfile={technicianProfile}
            jobs={technicianJobs}
            initialSelectedJobId={pendingTechJobId}
            onConsumeSelectedJob={() => setPendingTechJobId(null)}
            onSaveProfile={handleSaveTechnicianProfile}
            onUpdateJobStatus={handleTechnicianUpdateJobStatus}
            onOpenLogin={() =>
              openAuthModal(
                'login',
                'Sign in with your FIXORA technician account to view your assigned jobs.'
              )
            }
            onReturnHome={() => navigateToHomeSection('home')}
          />
        )}

        {currentView === 'admin-dashboard' && (
          <AdminRouteGuard
            authUser={authUser}
            authLoading={authLoading}
            isFirebaseReady={isFirebaseConfigured}
            onRedirectToLogin={handleAdminRedirectToLogin}
            onRedirectToUserDashboard={handleAdminDeniedRedirect}
          >
            <AdminDashboardPage
              allBookings={combinedBookingsForAdmin}
              customerProfile={customerProfile}
              technicians={combinedTechniciansForAdmin}
              categories={adminCategories}
              services={adminServices}
              reviews={reviews}
              onUpdateBookingStatus={handleAdminUpdateBookingStatus}
              onAssignTechnician={handleAdminAssignTechnician}
              onUpdateTechnicianApproval={handleAdminUpdateTechnicianApproval}
              onSyncTechnicianByEmail={
                isCloudSessionActive ? handleAdminSyncTechnicianByEmail : undefined
              }
              onSaveCategories={handleAdminSaveCategories}
              onSaveServices={handleAdminSaveServices}
              onModerateReview={handleAdminModerateReview}
              onDeleteReview={handleAdminDeleteReview}
              onTrackBooking={(id) => navigateToTrackBooking(id)}
              onReturnHome={() => navigateToHomeSection('home')}
              initialSelectedBookingId={pendingAdminBookingId}
              onConsumeSelectedBooking={() => setPendingAdminBookingId(null)}
            />
          </AdminRouteGuard>
        )}

        {currentView === 'ai-assistant' && (
          <AiRepairAssistantPage
            onBackHome={() => navigateToHomeSection('home')}
            onViewServiceDetails={handleOpenServiceDetail}
            onBookRecommendedService={(service, bookingDesc) =>
              handleOpenBooking(service, bookingDesc, 'ai-assistant')
            }
          />
        )}
      </main>

      {/* Footer */}
      <Footer
        onSelectCategory={(cat) => {
          setActiveCategory(cat);
          setSearchQuery('');
        }}
        onNavigateServices={() => navigateToServicesPage()}
        onNavigateAiAssistant={navigateToAiAssistant}
        onNavigateHomeSection={navigateToHomeSection}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
      />

      {/* Interactive Modals */}
      <TechnicianProfileModal
        technician={selectedTechnician}
        technicianReviews={
          selectedTechnician
            ? reviews.filter((r) => r.technicianId === selectedTechnician.id)
            : []
        }
        onReportReview={handleReportReview}
        onClose={() => setSelectedTechnician(null)}
        onExploreCategory={(catId) => navigateToServicesPage(catId)}
      />

      <AiAssistantPreviewModal
        isOpen={aiPreviewOpen}
        onClose={() => setAiPreviewOpen(false)}
        onJumpToCategory={(catId) => navigateToServicesPage(catId)}
      />

      <AuthPreviewModal
        mode={authModalMode}
        contextMessage={authModalNotice}
        onClose={() => {
          setAuthModalMode(null);
          setAuthModalNotice(null);
          setPendingAdminRedirect(false);
        }}
        onSwitchMode={(mode) => setAuthModalMode(mode)}
        onAuthSuccess={handleAuthSuccess}
        onAuthError={handleAuthError}
      />

      <QuickSearchModal
        isOpen={searchModalOpen}
        initialQuery={searchQuery}
        onClose={() => setSearchModalOpen(false)}
        onSelectQuery={handleQuickSearchSelect}
      />

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        isLoading={isLoggingOut}
        onCancel={handleCancelLogout}
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
}
