import React, {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {formatDateTime, formatMoney, safeHref, statusColorClass} from '../../lib/format';

export const AdminFinanceTab: React.FC<{currencySymbol: string}> = ({currencySymbol}) => {
  const [section, setSection] = useState<'deposits' | 'withdrawals' | 'ledger' | 'referrals'>('deposits');
  const [deposits, setDeposits] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAll = async () => {
    const [dRes, wRes, tRes, rRes] = await Promise.all([
      apiRequest<any>('/api/admin/deposits'),
      apiRequest<any>('/api/admin/withdrawals'),
      apiRequest<any>('/api/admin/transactions'),
      apiRequest<any>('/api/admin/referrals'),
    ]);
    setDeposits(dRes.deposits || []);
    setWithdrawals(wRes.withdrawals || []);
    setTransactions(tRes.transactions || []);
    setReferrals(rRes.referrals || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const reviewDeposit = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/api/admin/deposits/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({decision}),
      });
      setMsg(`Deposit ${decision.toLowerCase()}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Action failed.');
    }
  };

  const reviewWithdrawal = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/api/admin/withdrawals/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({decision}),
      });
      setMsg(`Withdrawal ${decision.toLowerCase()}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Action failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0F0F13] p-1 w-fit">
        {([
          ['deposits', `Deposits (${deposits.filter((d) => d.status === 'PENDING').length})`],
          ['withdrawals', `Withdrawals (${withdrawals.filter((w) => w.status === 'PENDING').length})`],
          ['ledger', `Ledger (${transactions.length})`],
          ['referrals', `Referrals (${referrals.length})`],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setSection(k);
              setMsg('');
              setErr('');
            }}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
              section === k ? 'bg-[#DC2626] text-white' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-2.5 text-xs text-[#E5C158]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-2.5 text-xs text-[#FCA5A5]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {section === 'deposits' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] divide-y divide-white/[0.06]">
          {deposits.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">No deposit requests yet.</p>
          ) : (
            deposits.map((d) => (
              <div key={d.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#F5F2EC]">
                    {d.userName} ({d.userCode}) ·{' '}
                    <span className="font-mono-num text-[#E5C158]">{formatMoney(d.amount, currencySymbol)}</span>
                  </div>
                  <div className="text-xs text-[#9E9B94]">
                    {d.method} · Sender {d.senderNumber} · TX <span className="font-mono-num text-[#F5F2EC]">{d.txId}</span> ·{' '}
                    <span className={statusColorClass(d.status)}>{d.status}</span>
                  </div>
                  {safeHref(d.proofImageUrl) && (
                    <a href={safeHref(d.proofImageUrl)!} target="_blank" rel="noopener noreferrer" className="text-xs text-[#E5C158] hover:underline">
                      View payment proof
                    </a>
                  )}
                </div>
                {d.status === 'PENDING' && (
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={() => reviewDeposit(d.id, 'APPROVED')} className="min-h-[38px] rounded-lg bg-[#D4AF37] px-4 text-xs font-semibold text-[#08080A] cursor-pointer">
                      Approve
                    </button>
                    <button type="button" onClick={() => reviewDeposit(d.id, 'REJECTED')} className="min-h-[38px] rounded-lg border border-[#DC2626]/40 px-4 text-xs text-[#FCA5A5] cursor-pointer">
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {section === 'withdrawals' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] divide-y divide-white/[0.06]">
          {withdrawals.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">No withdrawal requests yet.</p>
          ) : (
            withdrawals.map((w) => (
              <div key={w.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#F5F2EC]">
                    {w.userName} ({w.userCode}) ·{' '}
                    <span className="font-mono-num text-[#E5C158]">{formatMoney(w.amount, currencySymbol)}</span>
                  </div>
                  <div className="text-xs text-[#9E9B94]">
                    {w.method} · Account <span className="font-mono-num text-[#F5F2EC]">{w.accountNumber}</span> ·{' '}
                    {formatDateTime(w.createdAt)} · <span className={statusColorClass(w.status)}>{w.status}</span>
                  </div>
                </div>
                {w.status === 'PENDING' && (
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={() => reviewWithdrawal(w.id, 'APPROVED')} className="min-h-[38px] rounded-lg bg-[#D4AF37] px-4 text-xs font-semibold text-[#08080A] cursor-pointer">
                      Approve & Debit
                    </button>
                    <button type="button" onClick={() => reviewWithdrawal(w.id, 'REJECTED')} className="min-h-[38px] rounded-lg border border-[#DC2626]/40 px-4 text-xs text-[#FCA5A5] cursor-pointer">
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {section === 'ledger' && (
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#15151B]">
          {transactions.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">No ledger entries yet.</p>
          ) : (
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-white/[0.08] text-[#9E9B94]">
                <tr>
                  <th className="px-4 py-3 font-medium">Ref</th>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium text-right">After</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-mono-num text-[#9E9B94]">{t.txRef}</td>
                    <td className="px-4 py-3 text-[#F5F2EC]">
                      {t.userName} <span className="font-mono-num text-[#9E9B94]">({t.userCode})</span>
                    </td>
                    <td className="px-4 py-3 text-[#A3A09A]">{t.type}</td>
                    <td className="px-4 py-3 text-[#D6D3CD] max-w-xs truncate">{t.description}</td>
                    <td className={`px-4 py-3 text-right font-mono-num font-medium ${t.direction === 'CREDIT' ? 'text-[#E5C158]' : 'text-[#EF4444]'}`}>
                      {t.direction === 'CREDIT' ? '+' : '-'}{formatMoney(t.amount, currencySymbol)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-[#D6D3CD]">
                      {formatMoney(t.balanceAfter, currencySymbol)}
                    </td>
                    <td className="px-4 py-3 text-[#9E9B94] whitespace-nowrap">{formatDateTime(t.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === 'referrals' && (
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#15151B]">
          {referrals.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">No referrals recorded yet.</p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-white/[0.08] text-[#9E9B94]">
                <tr>
                  <th className="px-4 py-3 font-medium">Referrer Code</th>
                  <th className="px-4 py-3 font-medium">Invited Member</th>
                  <th className="px-4 py-3 font-medium text-right">Bonus</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono-num text-[#E5C158]">{r.referrerCode}</td>
                    <td className="px-4 py-3 text-[#F5F2EC]">{r.referredUserName} ({r.referredUserCode})</td>
                    <td className="px-4 py-3 text-right font-mono-num text-[#E5C158]">{formatMoney(r.bonusAmount, currencySymbol)}</td>
                    <td className={`px-4 py-3 font-medium ${statusColorClass(r.status)}`}>{r.status}</td>
                    <td className="px-4 py-3 text-[#9E9B94]">{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
