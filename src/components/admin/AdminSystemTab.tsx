import React, {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, Send} from 'lucide-react';
import {apiRequest} from '../../lib/api';
import {formatDateTime, statusColorClass} from '../../lib/format';
import {SuperAdminBadge} from '../SuperAdminBadge';

export const AdminSystemTab: React.FC<{onSettingsUpdated?: (s: any) => void}> = ({
  onSettingsUpdated,
}) => {
  const [section, setSection] = useState<'settings' | 'broadcast' | 'reports' | 'admins' | 'logs' | 'guide'>('settings');
  const [settings, setSettings] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [primaryPhone, setPrimaryPhone] = useState('01727936180');
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAll = async () => {
    const [sRes, rRes, aRes, lRes] = await Promise.all([
      apiRequest<any>('/api/admin/settings'),
      apiRequest<any>('/api/admin/reports'),
      apiRequest<any>('/api/admin/admins'),
      apiRequest<any>('/api/admin/logs'),
    ]);
    setSettings(sRes.settings);
    setReports(rRes.reports || []);
    setAdmins(aRes.admins || []);
    setPrimaryPhone(aRes.primaryAdminPhone || '01727936180');
    setLogs(lRes.logs || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest<any>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          currencySymbol: settings.currencySymbol,
          referralBonusAmount: Number(settings.referralBonusAmount),
          minDeposit: Number(settings.minDeposit),
          minWithdrawal: Number(settings.minWithdrawal),
          supportContact: settings.supportContact,
          announcementsBanner: settings.announcementsBanner,
          registrationOpen: settings.registrationOpen,
          ageGateEnabled: settings.ageGateEnabled,
        }),
      });
      setSettings(res.settings);
      if (onSettingsUpdated) onSettingsUpdated(res.settings);
      setMsg('Application settings saved.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed.');
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/admin/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify({title: bTitle, message: bMessage, targetUserId: 'ALL'}),
      });
      setBTitle('');
      setBMessage('');
      setMsg('Notification sent to all registered users.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Broadcast failed.');
    }
  };

  const reviewReport = async (id: string, status: 'RESOLVED' | 'DISMISSED') => {
    await apiRequest(`/api/admin/reports/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({status}),
    });
    setMsg(`Report marked ${status.toLowerCase()}.`);
    await loadAll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0F0F13] p-1 w-fit">
        {([
          ['settings', 'Settings'],
          ['broadcast', 'Broadcast'],
          ['reports', `Reports (${reports.filter((r) => r.status === 'OPEN').length})`],
          ['admins', `Admins (${admins.length})`],
          ['logs', 'Audit Logs'],
          ['guide', 'Setup & APK Guide'],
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

      {section === 'settings' && settings && (
        <form onSubmit={saveSettings} className="max-w-2xl rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#F5F2EC]">Platform & Referral Settings</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs text-[#D6D3CD]">Currency Symbol</label>
              <input value={settings.currencySymbol} onChange={(e) => setSettings({...settings, currencySymbol: e.target.value})} className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#D6D3CD]">Referral Bonus Amount</label>
              <input type="number" step="0.01" min="0" value={settings.referralBonusAmount} onChange={(e) => setSettings({...settings, referralBonusAmount: e.target.value})} className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#D6D3CD]">Minimum Deposit</label>
              <input type="number" step="0.01" min="0" value={settings.minDeposit} onChange={(e) => setSettings({...settings, minDeposit: e.target.value})} className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#D6D3CD]">Minimum Withdrawal</label>
              <input type="number" step="0.01" min="0" value={settings.minWithdrawal} onChange={(e) => setSettings({...settings, minWithdrawal: e.target.value})} className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#D6D3CD]">Support Contact</label>
            <input value={settings.supportContact} onChange={(e) => setSettings({...settings, supportContact: e.target.value})} className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#D6D3CD]">Global Announcement Banner</label>
            <input value={settings.announcementsBanner} onChange={(e) => setSettings({...settings, announcementsBanner: e.target.value})} placeholder="Optional top notice shown to signed-in members" className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
          </div>
          <div className="flex flex-wrap gap-6 pt-1 text-xs text-[#D6D3CD]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.registrationOpen} onChange={(e) => setSettings({...settings, registrationOpen: e.target.checked})} className="h-4 w-4 accent-[#DC2626]" />
              <span>Allow new registrations</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.ageGateEnabled} onChange={(e) => setSettings({...settings, ageGateEnabled: e.target.checked})} className="h-4 w-4 accent-[#DC2626]" />
              <span>Require 18+ age gate on entry</span>
            </label>
          </div>
          <button type="submit" className="min-h-[44px] rounded-lg bg-[#DC2626] px-6 text-sm font-semibold text-white cursor-pointer">
            Save Settings
          </button>
        </form>
      )}

      {section === 'broadcast' && (
        <form onSubmit={sendBroadcast} className="max-w-xl rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#F5F2EC]">Send Notification to All Users</h3>
          <input required value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Notification headline" className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]" />
          <textarea required rows={4} value={bMessage} onChange={(e) => setBMessage(e.target.value)} placeholder="Announcement message..." className="w-full rounded-lg border border-white/10 bg-[#0F0F13] p-3 text-sm text-[#F5F2EC]" />
          <button type="submit" className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-5 text-sm font-semibold text-white cursor-pointer">
            <Send className="h-4 w-4" />
            <span>Broadcast Now</span>
          </button>
        </form>
      )}

      {section === 'reports' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] divide-y divide-white/[0.06]">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">No moderation reports open.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#F5F2EC]">
                    {r.targetType} · {r.reason}
                  </div>
                  <div className="text-xs text-[#9E9B94] mt-0.5">
                    Reported by {r.reporterName} · {formatDateTime(r.createdAt)} ·{' '}
                    <span className={statusColorClass(r.status)}>{r.status}</span>
                  </div>
                </div>
                {r.status === 'OPEN' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => reviewReport(r.id, 'RESOLVED')} className="min-h-[36px] rounded-lg bg-[#D4AF37] px-3 text-xs font-semibold text-[#08080A] cursor-pointer">
                      Resolve
                    </button>
                    <button type="button" onClick={() => reviewReport(r.id, 'DISMISSED')} className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs text-[#D6D3CD] cursor-pointer">
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {section === 'admins' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-4">
          <div className="text-xs text-[#9E9B94]">
            Designated Primary Admin Phone: <span className="font-mono-num text-[#E5C158]">{primaryPhone}</span>
          </div>
          {admins.length === 0 ? (
            <p className="text-sm text-[#9E9B94]">No verified administrators yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {admins.map((a) => (
                <div key={a.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F5F2EC]">{a.name}</div>
                    <div className="text-xs text-[#9E9B94] font-mono-num">
                      {a.userCode} · {a.phone} · {a.email}
                    </div>
                  </div>
                  <SuperAdminBadge role={a.role} compact />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'logs' && (
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#15151B]">
          {logs.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#9E9B94]">No audit logs recorded yet.</p>
          ) : (
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-white/[0.08] text-[#9E9B94]">
                <tr>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 text-[#9E9B94] whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                    <td className="px-4 py-3 text-[#F5F2EC]">{l.actorName} ({l.actorRole})</td>
                    <td className="px-4 py-3 font-mono-num text-[#E5C158]">{l.action}</td>
                    <td className="px-4 py-3 text-[#D6D3CD]">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === 'guide' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-5 text-sm text-[#D6D3CD] leading-relaxed">
          <div>
            <h3 className="text-base font-semibold text-[#E5C158]">Active Backend & Database</h3>
            <p className="mt-1 text-xs text-[#A3A09A]">
              Because Firebase setup was declined during initialization, this application runs on a real Express API backend with atomic server-side persistence covering all 16 collections (`users`, `admins`, `tasks`, `task_submissions`, `videos`, `posts`, `comments`, `referrals`, `wallets`, `transactions`, `deposits`, `withdrawals`, `notifications`, `reports`, `app_settings`, `admin_logs`).
            </p>
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#F5F2EC]">Primary Super Admin Setup (01727936180)</h3>
            <ol className="mt-1 list-decimal list-inside space-y-1 text-xs text-[#A3A09A]">
              <li>Register an account using phone number <span className="font-mono-num text-[#E5C158]">01727936180</span>.</li>
              <li>Open <strong className="text-[#F5F2EC]">Profile & Verification</strong> and complete the 6-digit OTP verification.</li>
              <li>The backend verifies exclusivity and assigns <span className="text-[#E5C158]">👑 SUPER ADMIN · POM POM GROUP</span>.</li>
            </ol>
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#F5F2EC]">Android APK Packaging</h3>
            <p className="mt-1 text-xs text-[#A3A09A]">
              See <span className="font-mono-num text-[#E5C158]">SETUP_GUIDE.md</span> in the project root for full Capacitor / Bubblewrap TWA Android APK build commands and optional Firebase migration instructions.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
