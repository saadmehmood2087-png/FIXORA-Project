import React from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  PauseCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { TechnicianApprovalStatus } from '../../types';

interface TechnicianApprovalBadgeProps {
  status: TechnicianApprovalStatus;
}

const APPROVAL_STYLES: Record<
  TechnicianApprovalStatus,
  {
    classes: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  'Pending Approval': {
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Clock,
  },
  Approved: {
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: ShieldCheck,
  },
  Rejected: {
    classes: 'bg-red-50 text-red-700 border-red-200',
    Icon: Ban,
  },
  Suspended: {
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    Icon: ShieldAlert,
  },
};

export const TechnicianApprovalBadge: React.FC<TechnicianApprovalBadgeProps> = ({
  status,
}) => {
  const { classes, Icon } = APPROVAL_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
};

interface TechnicianAvailabilityBadgeProps {
  isAvailable: boolean;
}

export const TechnicianAvailabilityBadge: React.FC<
  TechnicianAvailabilityBadgeProps
> = ({ isAvailable }) => {
  if (isAvailable) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-teal-50 text-teal-800 border-teal-200 text-xs font-semibold whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Available</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-slate-100 text-slate-700 border-slate-200 text-xs font-semibold whitespace-nowrap shrink-0">
      <PauseCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Unavailable</span>
    </span>
  );
};
