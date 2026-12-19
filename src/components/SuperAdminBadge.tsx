import React from 'react';

interface SuperAdminBadgeProps {
  role: string;
  compact?: boolean;
}

export const SuperAdminBadge: React.FC<SuperAdminBadgeProps> = ({role, compact = false}) => {
  if (role === 'SUPER_ADMIN') {
    if (compact) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#E5C158] whitespace-nowrap">
          <span>👑 SUPER ADMIN</span>
          <span className="text-[#9E9B94] font-normal">·</span>
          <span className="text-[#DC2626] font-medium">POM POM GROUP</span>
        </span>
      );
    }
    return (
      <div className="rounded-xl border border-[#D4AF37]/40 bg-gradient-to-r from-[#D4AF37]/15 via-[#15151B] to-[#DC2626]/15 px-4 py-3">
        <div className="text-sm font-bold tracking-wider text-[#E5C158]">
          👑 SUPER ADMIN
        </div>
        <div className="font-display text-xs tracking-[0.2em] text-[#F5F2EC] mt-0.5">
          POM POM GROUP
        </div>
      </div>
    );
  }

  if (role === 'ADMIN') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-[#E5C158] whitespace-nowrap">
        <span>ADMIN</span>
        <span className="text-[#9E9B94] font-normal">·</span>
        <span className="text-[#D6D3CD] font-normal">POM POM GROUP</span>
      </span>
    );
  }

  return null;
};
