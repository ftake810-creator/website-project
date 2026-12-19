import React, {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, Phone, User} from 'lucide-react';
import {apiRequest, setAuthToken} from '../lib/api';
import {ASSETS} from '../lib/assets';
import {PWAInstallButton} from './PWAWidgets';

interface AuthScreenProps {
  onAuthenticated: (payload: {
    user: Record<string, any>;
    wallet: Record<string, any>;
    badge: {title: string; subtitle: string} | null;
  }) => void;
  publicStats?: {
    totalMembers: number;
    publishedVideos: number;
    activeTasks: number;
    publishedPosts: number;
  };
  referralBonusAmount?: number;
  currencySymbol?: string;
}

type Mode = 'login' | 'register' | 'forgot';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  publicStats,
  referralBonusAmount = 50,
  currencySymbol = '৳',
}) => {
  const [mode, setMode] = useState<Mode>('login');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(true);

  // Forgot password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      setReferralCode(ref.toUpperCase());
      setMode('register');
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const data = await apiRequest<any>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({identifier, password}),
      });
      setAuthToken(data.token);
      onAuthenticated({user: data.user, wallet: data.wallet, badge: data.badge});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const data = await apiRequest<any>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          username,
          email,
          phone,
          password: regPassword,
          referralCode: referralCode.trim() || undefined,
          ageVerified18Plus: ageConfirmed,
        }),
      });
      setAuthToken(data.token);
      onAuthenticated({user: data.user, wallet: data.wallet, badge: data.badge});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const data = await apiRequest<any>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({email: forgotEmail}),
      });
      setResetSent(true);
      setSuccessMsg(
        data.previewCode
          ? `${data.message} Preview reset code: ${data.previewCode}`
          : data.message
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const data = await apiRequest<any>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({email: forgotEmail, code: resetCode, newPassword}),
      });
      setSuccessMsg(data.message);
      setResetSent(false);
      setMode('login');
      setIdentifier(forgotEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#08080A] grid lg:grid-cols-12 items-stretch">
      {/* Left luxury editorial hero column */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden p-12 border-r border-white/[0.08]">
        <img
          src={ASSETS.heroLounge}
          alt="POM POM GROUP private members club"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080A] via-[#08080A]/65 to-[#08080A]/70" />

        <div className="relative z-10 flex items-center gap-4">
          <img
            src={ASSETS.emblem}
            alt="POM POM GROUP"
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-xl border border-[#D4AF37]/40 object-cover"
          />
          <div>
            <div className="font-display text-xl font-bold tracking-[0.16em] text-[#E5C158]">
              POM POM GROUP
            </div>
            <div className="text-xs text-[#A3A09A]">Official 18+ Community Platform</div>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1 className="font-display text-4xl xl:text-5xl font-bold leading-tight text-[#F5F2EC] text-balance">
            Private Community. Verified Wallet. Real Governance.
          </h1>
          <p className="mt-5 text-base text-[#D6D3CD] leading-relaxed">
            Access member-only video releases, official announcements, verified reward tasks,
            referral tracking, and an auditable transaction ledger managed under Super Admin oversight.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/15 pt-6">
            <div>
              <div className="font-mono-num text-2xl font-semibold text-[#E5C158]">
                {publicStats?.totalMembers ?? 0}
              </div>
              <div className="mt-1 text-xs text-[#A3A09A]">Registered members</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl font-semibold text-[#F5F2EC]">
                {publicStats?.activeTasks ?? 0}
              </div>
              <div className="mt-1 text-xs text-[#A3A09A]">Active tasks</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl font-semibold text-[#F5F2EC]">
                {currencySymbol}{referralBonusAmount}
              </div>
              <div className="mt-1 text-xs text-[#A3A09A]">Referral reward</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-[#9E9B94]">
          <span>Adults 18+ Only · Secure Server-Verified Ledger</span>
          <span>POM POM GROUP</span>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="lg:col-span-5 flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md">
          {/* Mobile brand header */}
          <div className="flex items-center justify-between mb-8 lg:hidden">
            <div className="flex items-center gap-3">
              <img
                src={ASSETS.emblem}
                alt="POM POM GROUP"
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-xl border border-[#D4AF37]/40 object-cover"
              />
              <div>
                <div className="font-display text-lg font-bold tracking-[0.12em] text-[#E5C158]">
                  POM POM GROUP
                </div>
                <div className="text-[11px] text-[#9E9B94]">Official 18+ Community</div>
              </div>
            </div>
            <PWAInstallButton compact />
          </div>

          {/* Segmented mode switch */}
          <div className="mb-7 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#0F0F13] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setSuccessMsg('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login' || mode === 'forgot'
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[#A3A09A] hover:text-[#F5F2EC]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setSuccessMsg('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[#A3A09A] hover:text-[#F5F2EC]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#FCA5A5]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF4444]" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-sm text-[#E5C158]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-2xl font-semibold text-[#F5F2EC]">Member Sign In</h2>
                <p className="mt-1 text-sm text-[#9E9B94]">
                  Sign in using your registered email or phone number.
                </p>
              </div>

              <div className="pt-2">
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                  Email or Phone Number
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or 017XXXXXXXX"
                    className="w-full min-h-[46px] rounded-lg border border-white/10 bg-[#0F0F13] pl-10 pr-4 text-sm text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[46px] rounded-lg border border-white/10 bg-[#0F0F13] pl-10 pr-11 text-sm text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#9E9B94] hover:text-[#F5F2EC] cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setResetSent(false);
                    setError('');
                    setSuccessMsg('');
                  }}
                  className="text-xs font-medium text-[#E5C158] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-lg bg-[#DC2626] px-4 py-3 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <h2 className="text-2xl font-semibold text-[#F5F2EC]">Join POM POM GROUP</h2>
                <p className="mt-1 text-sm text-[#9E9B94]">
                  Create your verified member account to receive a unique User ID and referral link.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#D6D3CD]">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] pl-9 pr-3 text-sm text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#D6D3CD]">Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="member_name"
                    className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#D6D3CD]">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] pl-9 pr-3 text-sm text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#D6D3CD]">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] pl-9 pr-3 text-sm text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#D6D3CD]">
                  Password (8+ characters)
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create strong password"
                    className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] pl-9 pr-11 text-sm text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#9E9B94] hover:text-[#F5F2EC] cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#D6D3CD]">
                  Referral Code (Optional)
                </label>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder="Enter friend's referral code"
                  className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#0F0F13] px-3 text-sm font-mono-num text-[#F5F2EC] placeholder:text-[#66635E] focus:border-[#D4AF37]"
                />
              </div>

              <label className="flex items-start gap-2.5 pt-1 text-xs text-[#A3A09A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={ageConfirmed}
                  onChange={(e) => setAgeConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#DC2626]"
                />
                <span>
                  I confirm that I am 18 years of age or older and agree to follow POM POM GROUP community guidelines.
                </span>
              </label>

              <button
                type="submit"
                disabled={loading || !ageConfirmed}
                className="w-full min-h-[48px] rounded-lg bg-[#DC2626] px-4 py-3 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading ? 'Creating account...' : 'Create Account'}
              </button>

              <p className="text-[11px] leading-relaxed text-[#9E9B94]">
                The designated Primary Admin phone number receives Super Admin access only after completing secure phone OTP verification inside Account settings.
              </p>
            </form>
          )}

          {mode === 'forgot' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-semibold text-[#F5F2EC]">Reset Password</h2>
                <p className="mt-1 text-sm text-[#9E9B94]">
                  Request a 6-digit recovery code for your account email.
                </p>
              </div>

              {!resetSent ? (
                <form onSubmit={handleForgotSend} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                      Account Email
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full min-h-[46px] rounded-lg border border-white/10 bg-[#0F0F13] pl-10 pr-4 text-sm text-[#F5F2EC] focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded-lg bg-[#DC2626] py-3 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? 'Sending...' : 'Send Reset Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetConfirm} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                      6-Digit Reset Code
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9B94]" />
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="w-full min-h-[46px] rounded-lg border border-white/10 bg-[#0F0F13] pl-10 pr-4 text-sm font-mono-num tracking-widest text-[#F5F2EC] focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#D6D3CD]">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-[46px] rounded-lg border border-white/10 bg-[#0F0F13] px-4 text-sm text-[#F5F2EC] focus:border-[#D4AF37]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded-lg bg-[#DC2626] py-3 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-xs font-medium text-[#A3A09A] hover:text-[#F5F2EC] cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          )}

          <div className="hidden lg:block mt-6">
            <PWAInstallButton />
          </div>
        </div>
      </div>
    </div>
  );
};
