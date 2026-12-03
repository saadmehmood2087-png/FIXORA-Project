import React from 'react';
import {
  AlertCircle,
  Ban,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  Navigation,
  ShieldCheck,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { BookingPaymentMethod, BookingPaymentStatus, BookingStatus } from '../../types';

interface BookingStatusBadgeProps {
  status: BookingStatus;
}

const STATUS_STYLE_MAP: Record<
  BookingStatus,
  {
    classes: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  'Pending Confirmation': {
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Clock,
  },
  Confirmed: {
    classes: 'bg-teal-50 text-teal-800 border-teal-200',
    Icon: ShieldCheck,
  },
  Assigned: {
    classes: 'bg-sky-50 text-sky-800 border-sky-200',
    Icon: UserCheck,
  },
  'On The Way': {
    classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    Icon: Navigation,
  },
  'In Progress': {
    classes: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    Icon: Wrench,
  },
  Completed: {
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: CheckCircle2,
  },
  Rescheduled: {
    classes: 'bg-teal-50 text-teal-900 border-teal-300',
    Icon: CalendarClock,
  },
  Cancelled: {
    classes: 'bg-red-50 text-red-700 border-red-200',
    Icon: XCircle,
  },
  Rejected: {
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    Icon: Ban,
  },
};

export const BookingStatusBadge: React.FC<BookingStatusBadgeProps> = ({ status }) => {
  const { classes, Icon } = STATUS_STYLE_MAP[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
};

interface PaymentStatusBadgeProps {
  paymentMethod: BookingPaymentMethod;
  paymentStatus?: BookingPaymentStatus;
}

export const PaymentStatusBadge: React.FC<PaymentStatusBadgeProps> = ({
  paymentMethod,
  paymentStatus,
}) => {
  if (paymentStatus === 'paid') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 bg-emerald-50 text-emerald-800 border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Paid (Safepay)</span>
      </span>
    );
  }

  if (paymentMethod === 'online-payment') {
    if (paymentStatus === 'failed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 bg-red-50 text-red-700 border-red-200">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Payment Failed</span>
        </span>
      );
    }
    if (paymentStatus === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 bg-slate-100 text-slate-700 border-slate-300">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Payment Cancelled</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 bg-amber-50 text-amber-800 border-amber-200">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Awaiting Payment Verification</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 bg-slate-50 text-slate-700 border-slate-200">
      <Banknote className="w-3.5 h-3.5 shrink-0 text-[#0D9488]" />
      <span>Cash After Service</span>
    </span>
  );
};
