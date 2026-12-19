import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, LogOut, ShieldCheck, Upload} from 'lucide-react';
import {apiRequest, uploadImageFile} from '../lib/api';
import {formatDateTime, safeHref} from '../lib/format';
import {PWAInstallButton} from './PWAWidgets';
import {SuperAdminBadge} from './SuperAdminBadge';

interface ProfileViewProps {
  user: Record<string, any>;
  onUserUpdated: (user: Record<string, any>, badge: any) => void;
  onLogout: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({user, onUserUpdated, onLogout}) => {
  const [name, setName] = useState(user.name || '');
  const [username, setUsername] = useState(user.username || '');
  const [contactInfo, setContactInfo] = useState(user.contactInfo || '');
  const [bio, setBio] = useState(user.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  // Phone verification OTP state
  const [phoneInput, setPhoneInput] = useState(user.phone || '');
  const [otpSentInfo, setOtpSentInfo] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadImageFile(file);
      setAvatarUrl(url);
      const res = await apiRequest<any>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({avatarUrl: url}),
      });
      onUserUpdated(res.user, res.badge);
      setMsg('Profile photo updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const res = await apiRequest<any>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({name, username, contactInfo, bio, avatarUrl}),
      });
      onUserUpdated(res.user, res.badge);
      setMsg('Profile details saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendOtp = async () => {
    setOtpBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await apiRequest<any>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({phone: phoneInput}),
      });
      setOtpSentInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await apiRequest<any>('/api/auth/verify-phone', {
        method: 'POST',
        body: JSON.stringify({code: otpCode}),
      });
      onUserUpdated(res.user, res.badge);
      setOtpSentInfo('');
      setOtpCode('');
      setMsg(
        res.promotedToSuperAdmin
          ? '👑 SUPER ADMIN — POM POM GROUP role activated after secure phone verification.'
          : 'Phone number verified successfully.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwBusy(true);
    setError('');
    setMsg('');
    try {
      await apiRequest('/api/profile/change-password', {
        method: 'POST',
        body: JSON.stringify({currentPassword, newPassword}),
      });
      setCurrentPassword('');
      setNewPassword('');
      setMsg('Password changed successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setPwBusy(false);
    }
  };

  const safeAvatar = safeHref(avatarUrl);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F2EC]">Account & Verification</h1>
          <p className="mt-1 text-sm text-[#9E9B94]">
            Manage your profile, phone verification, password, and login history.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 text-xs font-semibold text-[#FCA5A5] hover:bg-[#DC2626]/20 cursor-pointer self-start"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {msg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-sm text-[#E5C158]">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#FCA5A5]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Identity & Super Admin Badge */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-[#0F0F13] flex items-center justify-center">
          {safeAvatar ? (
            <img src={safeAvatar} alt={user.name} className="h-full w-full object-cover" />
          ) : (
            <span className="font-display text-2xl font-bold text-[#E5C158]">
              {(user.name || 'M').charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="text-lg font-semibold text-[#F5F2EC]">{user.name}</div>
          <div className="text-xs text-[#9E9B94] flex flex-wrap gap-2">
            <span className="font-mono-num text-[#E5C158]">{user.userCode}</span>
            <span aria-hidden="true">·</span>
            <span>@{user.username}</span>
            <span aria-hidden="true">·</span>
            <span>{user.email}</span>
          </div>
          {user.role !== 'USER' && (
            <div className="pt-2 inline-block">
              <SuperAdminBadge role={user.role} />
            </div>
          )}
        </div>
        <label className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#0F0F13] px-4 text-xs font-medium text-[#D6D3CD] hover:border-[#D4AF37]/50 cursor-pointer whitespace-nowrap self-start sm:self-center">
          <Upload className="h-4 w-4 text-[#E5C158]" />
          <span>{uploading ? 'Uploading...' : 'Change Photo'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarUpload}
            className="hidden"
          />
        </label>
      </div>

      {/* Phone Verification Section */}
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#15151B] p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#E5C158]" />
            <h2 className="text-lg font-semibold text-[#F5F2EC]">Phone Verification</h2>
          </div>
          <span className={`text-xs font-medium ${user.phoneVerified ? 'text-[#E5C158]' : 'text-[#F5B041]'}`}>
            {user.phoneVerified ? 'Verified' : 'Unverified'}
          </span>
        </div>

        {user.phoneVerified ? (
          <p className="text-sm text-[#A3A09A]">
            Verified phone number: <span className="font-mono-num text-[#F5F2EC]">{user.phone}</span>.
            {user.role === 'SUPER_ADMIN' && ' Primary Super Admin authority is verified and active.'}
          </p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-[#A3A09A]">
              Verify your mobile phone number with a one-time 6-digit code. If this matches the designated Primary Admin number, Super Admin governance unlocks automatically after verification.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="017XXXXXXXX"
                className="flex-1 min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 font-mono-num text-sm text-[#F5F2EC]"
              />
              <button
                type="button"
                disabled={otpBusy}
                onClick={handleSendOtp}
                className="min-h-[44px] rounded-lg bg-[#D4AF37] px-5 text-sm font-semibold text-[#08080A] hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {otpBusy ? 'Sending...' : 'Send Verification Code'}
              </button>
            </div>

            {otpSentInfo && (
              <form onSubmit={handleVerifyOtp} className="space-y-3 rounded-xl border border-[#D4AF37]/30 bg-[#0F0F13] p-4">
                <p className="text-xs text-[#E5C158]">{otpSentInfo}</p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="flex-1 min-h-[44px] rounded-lg border border-white/10 bg-[#15151B] px-3 font-mono-num tracking-widest text-sm text-[#F5F2EC]"
                  />
                  <button
                    type="submit"
                    disabled={otpBusy}
                    className="min-h-[44px] rounded-lg bg-[#DC2626] px-5 text-sm font-semibold text-white hover:bg-[#B91C1C] cursor-pointer whitespace-nowrap"
                  >
                    Verify Phone
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Edit profile */}
      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[#F5F2EC]">Edit Profile</h2>
          <div>
            <label className="mb-1 block text-xs text-[#D6D3CD]">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#D6D3CD]">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#D6D3CD]">Contact Information</label>
            <input
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#D6D3CD]">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0F0F13] p-3 text-sm text-[#F5F2EC]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-lg bg-[#DC2626] text-sm font-semibold text-white hover:bg-[#B91C1C] cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <div className="space-y-6">
          <form onSubmit={handleChangePassword} className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#F5F2EC]">Change Password</h2>
            <div>
              <label className="mb-1 block text-xs text-[#D6D3CD]">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#D6D3CD]">New Password (8+ characters)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC]"
              />
            </div>
            <button
              type="submit"
              disabled={pwBusy}
              className="w-full min-h-[44px] rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-sm font-semibold text-[#E5C158] hover:bg-[#D4AF37]/20 cursor-pointer"
            >
              {pwBusy ? 'Updating...' : 'Update Password'}
            </button>
          </form>

          <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#F5F2EC]">Install Mobile App</h2>
            <p className="text-xs text-[#9E9B94]">
              Install POM POM GROUP on your Android home screen for full-screen standalone access.
            </p>
            <PWAInstallButton />
          </div>
        </div>
      </div>

      {/* Login History */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] overflow-x-auto">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-[#F5F2EC]">Recent Login History</h2>
        </div>
        {(user.loginHistory || []).length === 0 ? (
          <p className="p-6 text-sm text-[#9E9B94]">No login events recorded.</p>
        ) : (
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-white/[0.06] text-[#9E9B94]">
              <tr>
                <th className="px-5 py-3 font-medium">Timestamp</th>
                <th className="px-5 py-3 font-medium">Device / Browser</th>
                <th className="px-5 py-3 font-medium">Network Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {(user.loginHistory || []).map((ev: any, idx: number) => (
                <tr key={idx}>
                  <td className="px-5 py-3 text-[#F5F2EC] whitespace-nowrap">{formatDateTime(ev.at)}</td>
                  <td className="px-5 py-3 text-[#A3A09A] max-w-sm truncate">{ev.userAgent}</td>
                  <td className="px-5 py-3 font-mono-num text-[#9E9B94]">{ev.ipHash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
