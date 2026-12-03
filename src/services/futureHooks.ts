/**
 * Future Module Integration Blueprint (Stage 2+ Roadmap)
 * ------------------------------------------------------
 * This file defines clean integration contracts so upcoming semester milestones
 * can be added incrementally without refactoring the homepage UI:
 *
 * 1. Firebase Authentication -> src/services/authService.ts
 *    Roles: 'customer' | 'technician' | 'admin'
 * 2. Cloud Firestore -> src/services/catalogService.ts & bookingService.ts
 *    Collections: users, categories, services, technicians, bookings, reviews, notifications
 * 3. Firebase Storage -> src/services/storageService.ts
 *    Buckets: /problem-uploads/{userId}/..., /technician-avatars/{techId}/...
 * 4. AI Repair Assistant -> /api/ai/analyze-problem (text + image analysis)
 */

import { AuthModalMode, UserRole } from '../types';

export interface PlannedRouteInfo {
  path: string;
  label: string;
  stage: string;
  description: string;
}

export const PLANNED_APPLICATION_ROUTES: Record<string, PlannedRouteInfo> = {
  login: {
    path: '/auth/login',
    label: 'Account Sign In',
    stage: 'Stage 2 — Firebase Auth',
    description: 'Email/password and Google sign-in with role-based redirection.',
  },
  signup: {
    path: '/auth/signup',
    label: 'Create FIXORA Account',
    stage: 'Stage 2 — Firebase Auth',
    description: 'Customer and Technician registration stored in Firestore profiles.',
  },
  customerDashboard: {
    path: '/dashboard/customer',
    label: 'Customer Dashboard',
    stage: 'Stage 3 — Booking & Tracking',
    description: 'Manage bookings, saved addresses, invoices, and service reviews.',
  },
  technicianDashboard: {
    path: '/dashboard/technician',
    label: 'Technician Portal',
    stage: 'Stage 3 — Job Management',
    description: 'Accept requests, update job statuses, and manage service availability.',
  },
  adminDashboard: {
    path: '/dashboard/admin',
    label: 'Admin Operations',
    stage: 'Stage 4 — Administration',
    description: 'Approve technicians, manage catalog pricing, and monitor platform activity.',
  },
  aiAssistant: {
    path: '/ai-assistant',
    label: 'AI Repair Assistant',
    stage: 'Stage 4 — AI Diagnostics',
    description: 'Describe a home issue or upload a photo for preliminary analysis and category matching.',
  },
};

export function getAuthStageSummary(mode: AuthModalMode, role: UserRole): string {
  if (mode === 'login') {
    return `Prepared route ${PLANNED_APPLICATION_ROUTES.login.path} for ${role} sign-in via Firebase Authentication.`;
  }
  return `Prepared route ${PLANNED_APPLICATION_ROUTES.signup.path} to register a ${role} profile in Firestore.`;
}
