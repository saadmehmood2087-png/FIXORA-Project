/**
 * Core domain types for FIXORA — Smart Home Services Marketplace.
 * Designed to align cleanly with future Firestore collections,
 * Firebase Authentication roles, and AI Repair Assistant models.
 */

export type UserRole = 'customer' | 'technician' | 'admin';

export type CategoryId =
  | 'electrician'
  | 'plumbing'
  | 'ac-technician'
  | 'painting'
  | 'carpentry'
  | 'appliance-repair'
  | 'cleaning-services'
  | 'cctv-installation'
  | 'generator-repair'
  | 'solar-services';

export interface ServiceCategory {
  id: CategoryId;
  name: string;
  shortDescription: string;
  serviceCount: number;
  iconName:
    | 'Zap'
    | 'Droplets'
    | 'Wind'
    | 'PaintRoller'
    | 'Hammer'
    | 'Cpu'
    | 'Sparkles'
    | 'Cctv'
    | 'Gauge'
    | 'Sun';
}

export interface ServiceItem {
  id: string;
  categoryId: CategoryId;
  categoryName: string;
  title: string;
  shortDescription: string;
  startingPricePkr: number;
  rating: number;
  reviewCount: number;
  estimatedDuration: string;
  visualTheme: CategoryId;
  /** Optional photo URL — populated from generated assets or Firebase Storage */
  imageUrl?: string;
  /** Optional multi-photo gallery for the Service Details page */
  galleryImages?: string[];
  includedTasks: string[];
  /** Service-specific highlights for the Service Details page */
  whyChoosePoints?: string[];
  popularityRank?: number;
  featured: boolean;
  isSampleData: boolean;
}

export type AppPageView =
  | 'home'
  | 'services'
  | 'service-detail'
  | 'booking-preview'
  | 'customer-dashboard'
  | 'my-bookings'
  | 'track-booking'
  | 'technician-register'
  | 'technician-portal'
  | 'admin-dashboard'
  | 'ai-assistant';

export type BookingStatus =
  | 'Pending Confirmation'
  | 'Confirmed'
  | 'Assigned'
  | 'On The Way'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected'
  | 'Rescheduled';

export type BookingPaymentMethod = 'cash-after-service' | 'online-payment';

export type BookingPaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'cancelled';

export type TechnicianPreferenceMode = 'auto' | 'ai-recommended' | 'specific';

export interface BookingStatusHistoryEntry {
  status: BookingStatus;
  timestamp: string;
  note?: string;
}

export interface BookingRescheduleRequest {
  requestedDate: string;
  requestedTimeSlot: string;
  note?: string;
  requestedAt: string;
  status: 'Pending Review';
}

export interface BookingReviewDraft {
  rating: number;
  comment: string;
  photoDataUrl?: string;
  photoName?: string;
  submittedAt: string;
}

export interface BookingServiceItem {
  serviceId: string;
  serviceTitle: string;
  categoryId: CategoryId;
  categoryName: string;
  pricePkr: number;
  estimatedDuration: string;
  serviceImageUrl?: string;
}

/**
 * Unified Booking Record schema prepared for both Customer Dashboard
 * and Admin Dashboard views, as well as future Cloud Firestore `/bookings` persistence.
 */
export interface BookingRecord {
  id: string;
  customerId: string;
  serviceId: string;
  serviceTitle: string;
  categoryId: CategoryId;
  categoryName: string;
  serviceImageUrl?: string;
  services?: BookingServiceItem[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  city: string;
  serviceAddress: string;
  bookingDate: string;
  timeSlot: string;
  problemDescription: string;
  problemPhotoDataUrl?: string;
  problemPhotoName?: string;
  technicianPreference: TechnicianPreferenceMode;
  assignedTechnicianId?: string;
  assignedTechnicianName?: string;
  assignedTechnicianSpecialization?: string;
  assignedTechnicianAvatarUrl?: string;
  assignedTechnicianRating?: number;
  assignedTechnicianSkills?: string[];
  estimatedPricePkr: number;
  estimatedDuration: string;
  paymentMethod: BookingPaymentMethod;
  paymentStatus?: BookingPaymentStatus;
  paymentProvider?: 'safepay';
  paymentEnvironment?: 'sandbox' | 'production';
  paymentCurrency?: 'PKR';
  paymentAmountPkr?: number;
  safepayTracker?: string;
  safepayReference?: string;
  paidAt?: string;
  lastPaymentEventId?: string;
  paymentFailureReason?: string;
  paymentUpdatedAt?: string;
  status: BookingStatus;
  technicianAcceptedAt?: string;
  completedAt?: string;
  statusHistory?: BookingStatusHistoryEntry[];
  cancellationReason?: string;
  rejectionReason?: string;
  cancelledAt?: string;
  rescheduleRequest?: BookingRescheduleRequest;
  reviewSubmitted?: BookingReviewDraft;
  source: 'catalog' | 'service-detail' | 'ai-assistant';
  storageMode: 'demo-local' | 'firestore';
  createdAt: string;
  updatedAt: string;
}

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  authMode: 'demo-local' | 'firebase-auth';
  updatedAt: string;
}

export type AiUrgencyLevel = 'Low' | 'Medium' | 'High';

export interface AiAnalysisResult {
  possibleCause: string;
  recommendedCategoryId: CategoryId;
  recommendedCategoryName: string;
  urgencyLevel: AiUrgencyLevel;
  isSafetyCritical: boolean;
  safetyWarning: string;
  recommendedSkills: string[];
  estimatedPriceMinPkr: number;
  estimatedPriceMaxPkr: number;
  safeTroubleshootingTips: string[];
  bookingDescription: string;
}

export interface AiAnalysisResponse {
  mode: 'live' | 'demo';
  configured: boolean;
  notice?: string;
  analysis: AiAnalysisResult;
}

export interface TechnicianProfile {
  id: string;
  name: string;
  initials: string;
  specialization: string;
  categoryId: CategoryId;
  experienceYears: number;
  rating: number;
  completedJobsSample: number;
  startingPricePkr: number;
  city: string;
  bio: string;
  skills: string[];
  /** Optional portrait URL — populated from Firebase Storage in future stages */
  avatarUrl?: string;
  accentHue: 'teal' | 'cyan' | 'navy' | 'slate';
  isSampleData: boolean;
}

export type TechnicianApprovalStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Suspended';

/**
 * Firestore-compatible Technician Account schema for onboarding,
 * admin approval workflow, dashboard statistics, and job management.
 */
export interface TechnicianAccount {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  photoDataUrl?: string;
  photoName?: string;
  city: string;
  workingArea: string;
  primarySkill?: string;
  categoryIds: CategoryId[];
  skills: string[];
  specialization: string;
  experienceYears: number;
  bio: string;
  startingPricePkr: number;
  isAvailable: boolean;
  workingDays: string;
  workingHoursStart: string;
  workingHoursEnd: string;
  verificationDocName?: string;
  verificationDocType?: string;
  verificationDocSizeLabel?: string;
  verificationDocDataUrl?: string;
  approvalStatus: TechnicianApprovalStatus;
  approvalNote?: string;
  profileCompleted?: boolean;
  rating?: number;
  isDemoSeed: boolean;
  storageMode: 'demo-local' | 'firestore';
  createdAt: string;
  updatedAt: string;
}

export interface TechnicianProfileFormInput {
  fullName: string;
  phone: string;
  email: string;
  city: string;
  primarySkill: string;
  categoryIds: CategoryId[];
  skills: string[];
  experienceYears: number;
  bio: string;
  workingArea: string;
  isAvailable: boolean;
  workingDays: string;
  workingHoursStart: string;
  workingHoursEnd: string;
  startingPricePkr?: number;
}

export interface TestimonialItem {
  id: string;
  customerName: string;
  city: string;
  serviceUsed: string;
  rating: number;
  quote: string;
  outcome: string;
  isSampleData: boolean;
}

export interface FaqItem {
  id: string;
  category: 'Booking' | 'Pricing & Payment' | 'Technicians' | 'Cancellations' | 'Services';
  question: string;
  answer: string;
}

export type AuthModalMode = 'login' | 'signup';

export type AdminReviewStatus = 'Pending' | 'Published' | 'Flagged' | 'Hidden';

/**
 * Unified Firestore-compatible Review schema linking Booking, Customer,
 * Service, and Technician with moderation & reporting metadata.
 */
export interface ReviewRecord {
  id: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  city: string;
  serviceId: string;
  serviceTitle: string;
  categoryId?: CategoryId;
  technicianId?: string;
  technicianName?: string;
  rating: number;
  comment: string;
  photoDataUrl?: string;
  photoName?: string;
  status: AdminReviewStatus;
  reported?: boolean;
  reportReason?: string;
  reportedAt?: string;
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
  storageMode: 'demo-local' | 'firestore';
}

export type AdminReviewRecord = ReviewRecord;

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
}

export type NotificationType =
  | 'booking_submitted'
  | 'booking_confirmed'
  | 'technician_assigned'
  | 'booking_status_changed'
  | 'booking_completed'
  | 'booking_cancelled'
  | 'job_assigned';

export type NotificationTargetView =
  | 'my-bookings'
  | 'admin-dashboard'
  | 'technician-portal';

/**
 * Persistent role-scoped notification stored in Cloud Firestore `/notifications`.
 * Strictly isolated per recipientId and recipientRole.
 */
export interface AppNotification {
  id: string;
  /** Recipient Firebase UID for customer/technician, or 'admin' / admin UID for admin alerts */
  recipientId: string;
  recipientRole: UserRole;
  type: NotificationType;
  title: string;
  message: string;
  bookingId?: string;
  serviceTitle?: string;
  targetView: NotificationTargetView;
  isRead: boolean;
  readAt?: string;
  actorId: string;
  createdAt: string;
}

