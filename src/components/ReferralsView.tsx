import React, {useEffect, useState} from 'react';
import {Check, Copy, Users} from 'lucide-react';
import {apiRequest} from '../lib/api';
import {formatDateTime, formatMoney, statusColorClass} from '../lib/format';

export const ReferralsView: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    apiRequest<any>('/api/referrals')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  const copyText = async (value: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard fallback ignored
    }
  };

  if (loading) return <div className="h-56 rounded-2xl bg-[#15151B] animate-pulse" />;
  if (!data) return null;

  const referralLink = `${window.location.origin}/?ref=${encodeURIComponent(data.referralCode)}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#F5F2EC]">Referral Program</h1>
        <p className="mt-1 text-sm text-[#9E9B94]">
          Earn {formatMoney(data.referralBonusAmount, data.currencySymbol)} for each verified member who joins via your link. Duplicate network referrals are flagged automatically.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-[#D4AF37]/30 bg-[#15151B] p-6 space-y-5">
          <div>
            <div className="text-xs text-[#9E9B94]">Your Referral Code</div>
            <div className="mt-2 flex items-center gap-3">
              <div className="flex-1 min-h-[46px] rounded-lg border border-white/10 bg-[#0F0F13] px-4 flex items-center font-mono-num text-lg font-semibold tracking-widest text-[#E5C158]">
                {data.referralCode}
              </div>
              <button
                type="button"
                onClick={() => copyText(data.referralCode, 'code')}
                className="min-h-[46px] inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white hover:bg-[#B91C1C] cursor-pointer whitespace-nowrap"
              >
                {copied === 'code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied === 'code' ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs text-[#9E9B94]">Personal Referral Link</div>
            <div className="mt-2 flex items-center gap-3">
              <div className="flex-1 min-h-[46px] rounded-lg border border-white/10 bg-[#0F0F13] px-4 flex items-center font-mono-num text-xs text-[#D6D3CD] truncate">
                {referralLink}
              </div>
              <button
                type="button"
                onClick={() => copyText(referralLink, 'link')}
                className="min-h-[46px] inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 text-xs font-semibold text-[#E5C158] hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
              >
                {copied === 'link' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied === 'link' ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <Users className="h-5 w-5 text-[#E5C158]" />
            <div className="mt-3 font-mono-num text-3xl font-semibold text-[#F5F2EC]">
              {data.referrals.length}
            </div>
            <div className="mt-1 text-xs text-[#9E9B94]">Total invited members</div>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
            <div className="text-xs text-[#9E9B94]">Total Referral Earnings</div>
            <div className="mt-4 font-mono-num text-2xl font-semibold text-[#E5C158]">
              {formatMoney(data.totalEarnings, data.currencySymbol)}
            </div>
            <div className="mt-1 text-xs text-[#9E9B94]">
              Current rate {formatMoney(data.referralBonusAmount, data.currencySymbol)}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] overflow-x-auto">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-[#F5F2EC]">Referral Registration History</h2>
        </div>
        {data.referrals.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#9E9B94]">
            No referrals yet. Share your link to start earning bonuses.
          </p>
        ) : (
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-white/[0.06] text-xs text-[#9E9B94]">
              <tr>
                <th className="px-5 py-3 font-medium">Member</th>
                <th className="px-5 py-3 font-medium">User ID</th>
                <th className="px-5 py-3 font-medium text-right">Bonus</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {data.referrals.map((r: any) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 font-medium text-[#F5F2EC]">{r.referredUserName}</td>
                  <td className="px-5 py-3 font-mono-num text-xs text-[#A3A09A]">{r.referredUserCode}</td>
                  <td className="px-5 py-3 text-right font-mono-num text-[#E5C158]">
                    {formatMoney(r.bonusAmount, data.currencySymbol)}
                  </td>
                  <td className={`px-5 py-3 text-xs font-medium ${statusColorClass(r.status)}`}>{r.status}</td>
                  <td className="px-5 py-3 text-xs text-[#9E9B94]">{formatDateTime(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
