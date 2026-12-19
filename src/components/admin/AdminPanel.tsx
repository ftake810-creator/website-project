import React, {useEffect, useState} from 'react';
import {AlertCircle} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {formatDateTime, formatMoney} from '../../lib/format';
import {SuperAdminBadge} from '../SuperAdminBadge';
import {AdminContentTab} from './AdminContentTab';
import {AdminFinanceTab} from './AdminFinanceTab';
import {AdminSystemTab} from './AdminSystemTab';
import {AdminUsersTab} from './AdminUsersTab';

interface AdminPanelProps {
  user: Record<string, any>;
  currencySymbol: string;
  onSettingsUpdated?: (s: any) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  currencySymbol,
  onSettingsUpdated,
}) => {
  const [tab, setTab] = useState<'overview' | 'users' | 'content' | 'finance' | 'system'>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [error, setError] = useState('');

  const loadOverview = async () => {
    try {
      const res = await apiRequest<any>('/api/admin/overview');
      setOverview(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Admin access denied.');
    }
  };

  useEffect(() => {
    if (tab === 'overview') loadOverview();
  }, [tab]);

  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
    return (
      <div className="rounded-2xl border border-[#DC2626]/40 bg-[#DC2626]/10 p-8 text-center">
        <AlertCircle className="mx-auto mb-3 h-7 w-7 text-[#EF4444]" />
        <h2 className="text-lg font-semibold text-[#F5F2EC]">Restricted Admin Area</h2>
        <p className="mt-1 text-sm text-[#FCA5A5]">
          Only server-verified Administrators and the Primary Super Admin can access this panel.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F2EC]">Admin Governance Console</h1>
          <p className="mt-1 text-sm text-[#9E9B94]">
            Manage members, balances, tasks, videos, posts, deposits, withdrawals, and audit logs.
          </p>
        </div>
        <SuperAdminBadge role={user.role} />
      </div>

      {/* Primary Admin Navigation Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-[#D4AF37]/25 bg-[#0F0F13] p-1 w-fit">
        {([
          ['overview', 'Analytics'],
          ['users', 'Users'],
          ['content', 'Tasks & Media'],
          ['finance', 'Finance'],
          ['system', 'System'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[42px] rounded-lg px-4 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === key ? 'bg-[#D4AF37] text-[#08080A]' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 p-4 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Total Members', overview.metrics.totalUsers, `${overview.metrics.verifiedUsers} verified`],
              ['Wallet Liability', formatMoney(overview.metrics.totalWalletLiability, currencySymbol), 'Total held balance'],
              ['Approved Deposits', formatMoney(overview.metrics.totalDepositsApproved, currencySymbol), `${overview.metrics.pendingDeposits} pending`],
              ['Approved Withdrawals', formatMoney(overview.metrics.totalWithdrawalsApproved, currencySymbol), `${overview.metrics.pendingWithdrawals} pending`],
              ['Task Rewards Paid', formatMoney(overview.metrics.totalTaskRewardsPaid, currencySymbol), `${overview.metrics.pendingSubmissions} pending proofs`],
              ['Referral Bonuses', formatMoney(overview.metrics.totalReferralPaid, currencySymbol), `${overview.metrics.totalReferrals} tracked`],
              ['Published Content', `${overview.metrics.totalVideos} / ${overview.metrics.totalPosts}`, 'Videos / Posts'],
              ['Open Reports', overview.metrics.openReports, `${overview.metrics.adminsCount} admins`],
            ].map(([label, val, sub]) => (
              <div key={String(label)} className="rounded-xl border border-white/[0.08] bg-[#15151B] p-5">
                <div className="text-xs text-[#9E9B94]">{label}</div>
                <div className="mt-2 font-mono-num text-xl font-semibold text-[#E5C158]">{val}</div>
                <div className="mt-1 text-[11px] text-[#A3A09A]">{sub}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <h2 className="text-base font-semibold text-[#F5F2EC] mb-4">Recent Admin Audit Logs</h2>
            {(overview.recentLogs || []).length === 0 ? (
              <p className="text-sm text-[#9E9B94]">No administrative actions recorded yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {overview.recentLogs.map((l: any) => (
                  <div key={l.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono-num text-[#E5C158] font-medium">{l.action}</span>
                      <span className="mx-2 text-[#9E9B94]">·</span>
                      <span className="text-[#D6D3CD]">{l.details}</span>
                    </div>
                    <span className="text-[#9E9B94] whitespace-nowrap">{formatDateTime(l.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <AdminUsersTab currencySymbol={currencySymbol} currentUserRole={user.role} />
      )}
      {tab === 'content' && <AdminContentTab currencySymbol={currencySymbol} />}
      {tab === 'finance' && <AdminFinanceTab currencySymbol={currencySymbol} />}
      {tab === 'system' && <AdminSystemTab onSettingsUpdated={onSettingsUpdated} />}
    </div>
  );
};
