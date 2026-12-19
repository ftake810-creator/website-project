import React, {useState} from 'react';
import {AlertCircle, Eye, EyeOff, Lock, Mail, Phone, User, X} from 'lucide-react';
import {apiRequest, setAuthToken} from '../../lib/api';

interface AuthModalProps {
  currentUser: Record<string, any> | null;
  onClose: () => void;
  onAuthenticated: (payload: {user: Record<string, any>; wallet: Record<string, any>}) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({currentUser, onClose, onAuthenticated}) => {
  const isGuest = Boolean(currentUser?.isGuest);
  const [mode, setMode] = useState<'login' | 'register'>(isGuest ? 'login' : 'login');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPass, setRegPass] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<any>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({identifier, password}),
      });
      setAuthToken(res.token);
      onAuthenticated({user: res.user, wallet: res.wallet});
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (isGuest) {
        const res = await apiRequest<any>('/api/auth/upgrade-guest', {
          method: 'POST',
          body: JSON.stringify({name, username, email, phone, password: regPass}),
        });
        onAuthenticated({user: res.user, wallet: {}});
      } else {
        const res = await apiRequest<any>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            username,
            email,
            phone,
            password: regPass,
            ageVerified18Plus: true,
          }),
        });
        setAuthToken(res.token);
        onAuthenticated({user: res.user, wallet: res.wallet});
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141418] p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">
              {mode === 'login' ? 'Sign In' : isGuest ? 'Save Guest Account' : 'Create Account'}
            </h2>
            <p className="mt-1 text-xs text-[#9E9EA7]">
              {isGuest && mode === 'register'
                ? 'Keep your likes, favorites, and watch history permanently.'
                : 'Access your profile, saved videos, and account controls.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-[#9E9EA7] hover:text-white cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0D0D10] p-1 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'login' ? 'bg-[#ed003b] text-white' : 'text-[#9E9EA7] hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'register' ? 'bg-[#ed003b] text-white' : 'text-[#9E9EA7] hover:text-white'
            }`}
          >
            {isGuest ? 'Upgrade Guest' : 'Register'}
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-[#ed003b]/40 bg-[#ed003b]/10 px-3.5 py-2.5 text-xs text-[#ff8aa8]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9EA7]" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Email or phone number"
                className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#0D0D10] pl-10 pr-4 text-sm text-white"
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9EA7]" />
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#0D0D10] pl-10 pr-10 text-sm text-white"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#9E9EA7] cursor-pointer"
                aria-label="Toggle password"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl bg-[#ed003b] text-sm font-semibold text-white hover:bg-[#c90032] disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9EA7]" />
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#0D0D10] pl-9 pr-3 text-sm text-white"
                />
              </div>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#0D0D10] px-3 text-sm text-white"
              />
            </div>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9EA7]" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional if phone provided)"
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#0D0D10] pl-10 pr-3 text-sm text-white"
              />
            </div>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9EA7]" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number (017XXXXXXXX)"
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#0D0D10] pl-10 pr-3 text-sm text-white"
              />
            </div>
            <input
              type={showPass ? 'text' : 'password'}
              required
              minLength={8}
              value={regPass}
              onChange={(e) => setRegPass(e.target.value)}
              placeholder="Strong password (8+ chars)"
              className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#0D0D10] px-3.5 text-sm text-white"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl bg-[#ed003b] text-sm font-semibold text-white hover:bg-[#c90032] disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Saving...' : isGuest ? 'Save Account' : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
