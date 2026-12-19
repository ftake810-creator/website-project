import React, {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, Search, Shield, X} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {formatDate, formatMoney, statusColorClass} from '../../lib/format';
import {SuperAdminBadge} from '../SuperAdminBadge';

export const AdminUsersTab: React.FC<{
  currencySymbol: string;
  currentUserRole: string;
}> = ({currencySymbol, currentUserRole}) => {
  const [users, setUsers] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [balanceTarget, setBalanceTarget] = useState<any>(null);
  const [direction, setDirection] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (search = query) => {
    setLoading(true);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<any>(`/api/admin/users${qs}`);
      setUsers(res.users || []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('');
  }, []);

  const updateStatus = async (user: any, status: 'ACTIVE' | 'SUSPENDED' | 'BANNED') => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/api/admin/users/${user.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({status}),
      });
      setMsg(`Updated ${user.name} status to ${status}.`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update status.');
    }
  };

  const toggleAdminRole = async (user: any) => {
    setErr('');
    setMsg('');
    const nextRole = user.role === 'ADMIN' ? 'USER' : 'ADMIN';
    try {
      await apiRequest(`/api/admin/users/${user.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({role: nextRole}),
      });
      setMsg(`${user.name} role updated to ${nextRole}.`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Role update failed.');
    }
  };

  const submitBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceTarget) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/api/admin/users/${balanceTarget.id}/balance`, {
        method: 'POST',
        body: JSON.stringify({direction, amount: Number(amount), reason}),
      });
      setMsg(
        `${direction === 'CREDIT' ? 'Credited' : 'Deducted'} ${formatMoney(Number(amount), currencySymbol)} for ${balanceTarget.name}.`
      );
      setBalanceTarget(null);
      setAmount('');
      setReason('');
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Balance adjustment failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          load(query);
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by User ID, name, email, username, or phone..."
            className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] pl-10 pr-4 text-sm text-[#F5F2EC]"
          />
        </div>
        <button
          type="submit"
          className="min-h-[44px] rounded-lg bg-[#DC2626] px-5 text-sm font-semibold text-white hover:bg-[#B91C1C] cursor-pointer whitespace-nowrap"
        >
          Search Users
        </button>
      </form>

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

      <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#15151B]">
        {loading ? (
          <div className="p-8 text-sm text-[#9E9B94]">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#9E9B94]">No matching users found.</div>
        ) : (
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-white/[0.08] text-[#9E9B94]">
              <tr>
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">ID & Phone</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium text-right">Balance</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#F5F2EC]">{u.name}</div>
                    <div className="text-[#9E9B94]">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 font-mono-num">
                    <div className="text-[#E5C158]">{u.userCode}</div>
                    <div className="text-[#9E9B94]">
                      {u.phone} {u.phoneVerified ? '· Verified' : '· Unverified'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {u.role === 'USER' ? (
                      <span className="text-[#A3A09A]">USER</span>
                    ) : (
                      <SuperAdminBadge role={u.role} compact />
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-medium text-[#E5C158]">
                    {formatMoney(u.balance, currencySymbol)}
                  </td>
                  <td className={`px-4 py-3 font-medium ${statusColorClass(u.status)}`}>{u.status}</td>
                  <td className="px-4 py-3 text-[#9E9B94] whitespace-nowrap">{formatDate(u.createdAt)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBalanceTarget(u);
                          setDirection('CREDIT');
                        }}
                        className="rounded-md border border-[#D4AF37]/40 px-2.5 py-1.5 text-[11px] font-medium text-[#E5C158] hover:bg-[#D4AF37]/10 cursor-pointer"
                      >
                        Balance
                      </button>
                      {!u.isPrimaryAdmin && u.role !== 'SUPER_ADMIN' && (
                        <>
                          {currentUserRole === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() => toggleAdminRole(u)}
                              className="rounded-md border border-white/15 px-2.5 py-1.5 text-[11px] text-[#D6D3CD] hover:border-[#D4AF37]/40 cursor-pointer"
                            >
                              {u.role === 'ADMIN' ? 'Remove Admin' : 'Make Admin'}
                            </button>
                          )}
                          {u.status === 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={() => updateStatus(u, 'BANNED')}
                              className="rounded-md border border-[#DC2626]/40 px-2.5 py-1.5 text-[11px] text-[#FCA5A5] hover:bg-[#DC2626]/15 cursor-pointer"
                            >
                              Block
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => updateStatus(u, 'ACTIVE')}
                              className="rounded-md border border-[#D4AF37]/40 px-2.5 py-1.5 text-[11px] text-[#E5C158] hover:bg-[#D4AF37]/10 cursor-pointer"
                            >
                              Unblock
                            </button>
                          )}
                        </>
                      )}
                      {(u.isPrimaryAdmin || u.role === 'SUPER_ADMIN') && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#9E9B94]">
                          <Shield className="h-3 w-3 text-[#E5C158]" /> Protected
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Balance Modal */}
      {balanceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-[#15151B] p-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-[#F5F2EC]">Adjust User Balance</h3>
                <p className="text-xs text-[#9E9B94]">
                  {balanceTarget.name} · Current {formatMoney(balanceTarget.balance, currencySymbol)}
                </p>
              </div>
              <button type="button" onClick={() => setBalanceTarget(null)} className="p-1 text-[#9E9B94] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitBalance} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(['CREDIT', 'DEBIT'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDirection(d)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
                      direction === d
                        ? d === 'CREDIT'
                          ? 'bg-[#D4AF37] text-[#08080A]'
                          : 'bg-[#DC2626] text-white'
                        : 'border border-white/15 text-[#A3A09A]'
                    }`}
                  >
                    {d === 'CREDIT' ? 'Add Balance (+)' : 'Deduct Balance (-)'}
                  </button>
                ))}
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount"
                className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]"
              />
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ledger audit reason (required)"
                className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-lg bg-[#DC2626] text-sm font-semibold text-white cursor-pointer"
              >
                {busy ? 'Applying...' : 'Apply Ledger Adjustment'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
