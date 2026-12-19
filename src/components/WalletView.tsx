import React, {useEffect, useState} from 'react';
import {AlertCircle, ArrowDownLeft, ArrowUpRight, CheckCircle2, Upload} from 'lucide-react';
import {apiRequest, uploadImageFile} from '../lib/api';
import {formatDateTime, formatMoney, statusColorClass} from '../lib/format';

interface WalletViewProps {
  onWalletUpdated?: (wallet: Record<string, any>) => void;
}

export const WalletView: React.FC<WalletViewProps> = ({onWalletUpdated}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ledger' | 'deposit' | 'withdraw' | 'requests'>('ledger');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Deposit form
  const [depMethod, setDepMethod] = useState('');
  const [depAmount, setDepAmount] = useState('');
  const [depSender, setDepSender] = useState('');
  const [depTxId, setDepTxId] = useState('');
  const [depProof, setDepProof] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Withdrawal form
  const [wdrMethod, setWdrMethod] = useState('bKash');
  const [wdrAmount, setWdrAmount] = useState('');
  const [wdrAccount, setWdrAccount] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<any>('/api/wallet');
      setData(res);
      if (onWalletUpdated && res.wallet) onWalletUpdated(res.wallet);
      if (!depMethod && res.settings?.depositMethods?.[0]?.name) {
        setDepMethod(res.settings.depositMethods[0].name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadImageFile(file);
      setDepProof(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const submitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setToast('');
    try {
      await apiRequest('/api/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({
          method: depMethod,
          amount: Number(depAmount),
          senderNumber: depSender,
          txId: depTxId,
          proofImageUrl: depProof,
        }),
      });
      setToast('Deposit request submitted and awaiting admin verification.');
      setDepAmount('');
      setDepSender('');
      setDepTxId('');
      setDepProof('');
      setTab('requests');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deposit failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setToast('');
    try {
      await apiRequest('/api/wallet/withdrawal', {
        method: 'POST',
        body: JSON.stringify({
          method: wdrMethod,
          amount: Number(wdrAmount),
          accountNumber: wdrAccount,
        }),
      });
      setToast('Withdrawal request submitted for admin approval.');
      setWdrAmount('');
      setWdrAccount('');
      setTab('requests');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) {
    return <div className="h-64 rounded-2xl bg-[#15151B] animate-pulse" />;
  }
  if (!data) {
    return <div className="text-sm text-[#EF4444]">{error || 'Wallet unavailable.'}</div>;
  }

  const symbol = data.settings?.currencySymbol || '৳';
  const activeMethodObj = (data.settings?.depositMethods || []).find((m: any) => m.name === depMethod);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#F5F2EC]">Wallet & Ledger</h1>
        <p className="mt-1 text-sm text-[#9E9B94]">
          Every balance change is recorded in an immutable, server-verified transaction ledger.
        </p>
      </div>

      {/* Balance Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#15151B] to-[#0F0F13] p-6">
          <div className="text-xs text-[#A3A09A]">Current Balance</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[#E5C158]">
            {formatMoney(data.wallet.balance, symbol)}
          </div>
          {data.pendingWithdrawalHold > 0 && (
            <div className="mt-2 text-xs text-[#F5B041]">
              {formatMoney(data.pendingWithdrawalHold, symbol)} reserved for pending withdrawals
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
          <div className="text-xs text-[#A3A09A]">Available for Withdrawal</div>
          <div className="mt-2 font-mono-num text-2xl font-semibold text-[#F5F2EC]">
            {formatMoney(data.availableForWithdrawal, symbol)}
          </div>
          <div className="mt-2 text-xs text-[#9E9B94]">
            Min withdrawal {formatMoney(data.settings.minWithdrawal, symbol)}
          </div>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6">
          <div className="text-xs text-[#A3A09A]">Lifetime Earnings</div>
          <div className="mt-2 font-mono-num text-2xl font-semibold text-[#F5F2EC]">
            {formatMoney(data.wallet.totalEarnedTasks + data.wallet.totalEarnedReferrals, symbol)}
          </div>
          <div className="mt-2 text-xs text-[#9E9B94]">
            Tasks {formatMoney(data.wallet.totalEarnedTasks, symbol)} · Referrals{' '}
            {formatMoney(data.wallet.totalEarnedReferrals, symbol)}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0F0F13] p-1 w-fit">
        {([
          ['ledger', 'Ledger'],
          ['deposit', 'Deposit'],
          ['withdraw', 'Withdraw'],
          ['requests', 'Requests'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setError('');
              setToast('');
            }}
            className={`min-h-[40px] rounded-lg px-4 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === key ? 'bg-[#DC2626] text-white' : 'text-[#A3A09A] hover:text-[#F5F2EC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {toast && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-sm text-[#E5C158]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#FCA5A5]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#15151B]">
          {data.transactions.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">
              No transactions recorded yet. Approved deposits, task rewards, referral bonuses, and withdrawals appear here.
            </p>
          ) : (
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-white/[0.08] text-xs text-[#9E9B94]">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Reference</th>
                  <th className="px-5 py-3.5 font-medium">Description</th>
                  <th className="px-5 py-3.5 font-medium">Type</th>
                  <th className="px-5 py-3.5 font-medium text-right">Amount</th>
                  <th className="px-5 py-3.5 font-medium text-right">Balance After</th>
                  <th className="px-5 py-3.5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {data.transactions.map((tx: any) => (
                  <tr key={tx.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 font-mono-num text-xs text-[#A3A09A]">{tx.txRef}</td>
                    <td className="px-5 py-3.5 text-[#F5F2EC]">{tx.description}</td>
                    <td className="px-5 py-3.5 text-xs text-[#A3A09A]">{tx.type.replace('_', ' ')}</td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono-num font-medium ${
                        tx.direction === 'CREDIT' ? 'text-[#E5C158]' : 'text-[#EF4444]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 justify-end">
                        {tx.direction === 'CREDIT' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        )}
                        {tx.direction === 'CREDIT' ? '+' : '-'}
                        {formatMoney(tx.amount, symbol)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-[#D6D3CD]">
                      {formatMoney(tx.balanceAfter, symbol)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#9E9B94] whitespace-nowrap">
                      {formatDateTime(tx.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'deposit' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={submitDeposit} className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#F5F2EC]">Submit Deposit Request</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">Payment Method</label>
                <select
                  value={depMethod}
                  onChange={(e) => setDepMethod(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
                >
                  {(data.settings.depositMethods || []).map((m: any) => (
                    <option key={m.name} value={m.name}>
                      {m.name} ({m.type})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                  Amount (Min {symbol}{data.settings.minDeposit})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  min={data.settings.minDeposit}
                  value={depAmount}
                  onChange={(e) => setDepAmount(e.target.value)}
                  placeholder="500"
                  className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">Sender Number</label>
                <input
                  type="text"
                  required
                  value={depSender}
                  onChange={(e) => setDepSender(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">Transaction ID</label>
                <input
                  type="text"
                  required
                  value={depTxId}
                  onChange={(e) => setDepTxId(e.target.value.toUpperCase())}
                  placeholder="e.g. BL74K2Q9M1"
                  className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                Payment Proof Screenshot (Optional, max 3 MB)
              </label>
              <label className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-[#0F0F13] px-4 text-xs text-[#D6D3CD] hover:border-[#D4AF37]/50 cursor-pointer">
                <Upload className="h-4 w-4 text-[#E5C158]" />
                <span>{uploading ? 'Uploading...' : depProof ? 'Proof attached — click to replace' : 'Upload receipt screenshot'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleProofUpload}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || uploading}
              className="w-full min-h-[48px] rounded-lg bg-[#DC2626] text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Deposit Request'}
            </button>
          </form>

          <div className="lg:col-span-5 rounded-2xl border border-[#D4AF37]/25 bg-[#15151B] p-6 space-y-4 h-fit">
            <h3 className="text-base font-semibold text-[#E5C158]">Payment Account Details</h3>
            {activeMethodObj ? (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-[#9E9B94]">Method</span>
                  <span className="font-medium text-[#F5F2EC]">
                    {activeMethodObj.name} ({activeMethodObj.type})
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-[#9E9B94]">Account Number</span>
                  <span className="font-mono-num font-semibold text-[#E5C158]">
                    {activeMethodObj.accountNumber}
                  </span>
                </div>
                <p className="text-xs text-[#A3A09A] leading-relaxed">
                  {activeMethodObj.instructions}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#9E9B94]">Select a deposit method to view account details.</p>
            )}
          </div>
        </div>
      )}

      {tab === 'withdraw' && (
        <form onSubmit={submitWithdrawal} className="max-w-xl rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[#F5F2EC]">Request Withdrawal</h2>
          <p className="text-xs text-[#9E9B94]">
            Available balance: <span className="font-mono-num text-[#E5C158]">{formatMoney(data.availableForWithdrawal, symbol)}</span>
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">Payout Method</label>
              <select
                value={wdrMethod}
                onChange={(e) => setWdrMethod(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
              >
                {(data.settings.depositMethods || []).map((m: any) => (
                  <option key={m.name} value={m.name}>{m.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                Amount (Min {symbol}{data.settings.minWithdrawal})
              </label>
              <input
                type="number"
                step="0.01"
                required
                min={data.settings.minWithdrawal}
                value={wdrAmount}
                onChange={(e) => setWdrAmount(e.target.value)}
                placeholder="500"
                className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">Receiving Account Number</label>
            <input
              type="text"
              required
              value={wdrAccount}
              onChange={(e) => setWdrAccount(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-lg bg-[#DC2626] text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Withdrawal Request'}
          </button>
        </form>
      )}

      {tab === 'requests' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-5">
            <h3 className="text-base font-semibold text-[#F5F2EC] mb-4">Deposit Requests</h3>
            {data.deposits.length === 0 ? (
              <p className="text-sm text-[#9E9B94]">No deposit requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {data.deposits.map((d: any) => (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[#F5F2EC]">
                        {d.method} · <span className="font-mono-num">{d.txId}</span>
                      </div>
                      <div className="text-xs text-[#9E9B94] mt-0.5">
                        {formatDateTime(d.createdAt)}{d.adminNote ? ` · ${d.adminNote}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-medium text-[#E5C158]">
                        {formatMoney(d.amount, symbol)}
                      </div>
                      <div className={`text-xs font-medium ${statusColorClass(d.status)}`}>{d.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-5">
            <h3 className="text-base font-semibold text-[#F5F2EC] mb-4">Withdrawal Requests</h3>
            {data.withdrawals.length === 0 ? (
              <p className="text-sm text-[#9E9B94]">No withdrawal requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {data.withdrawals.map((w: any) => (
                  <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[#F5F2EC]">
                        {w.method} · <span className="font-mono-num">{w.accountNumber}</span>
                      </div>
                      <div className="text-xs text-[#9E9B94] mt-0.5">
                        {formatDateTime(w.createdAt)}{w.adminNote ? ` · ${w.adminNote}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-medium text-[#F5F2EC]">
                        {formatMoney(w.amount, symbol)}
                      </div>
                      <div className={`text-xs font-medium ${statusColorClass(w.status)}`}>{w.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
