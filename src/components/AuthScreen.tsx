import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import {
  loginWithEmail,
  registerWithEmail,
  sendResetPassword,
  signInWithGooglePopupOrRedirect,
} from '../services/firebase';

type AuthMode = 'login' | 'signup' | 'reset';

interface AuthScreenProps {
  onContinueOffline: () => void;
  existingCustomerCount?: number;
}

export function AuthScreen({
  onContinueOffline,
  existingCustomerCount = 0,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setGoogleBusy(true);
    try {
      const user = await signInWithGooglePopupOrRedirect();
      if (!user) {
        setNotice('Redirecting to Google sign-in...');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (mode === 'signup') {
        await registerWithEmail(name, email, password);
      } else if (mode === 'login') {
        await loginWithEmail(email, password);
      } else {
        await sendResetPassword(email);
        setNotice(
          'Password reset email sent. Check your inbox (and spam folder) to set a new password.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  return (
    <div
      className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-8"
      style={{
        paddingTop: 'max(2rem, env(safe-area-inset-top))',
        paddingBottom: 'max(2rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 flex items-center justify-center shadow-sm mb-3">
            <img
              src="/icon.svg"
              alt="Easy Business"
              className="w-8 h-8 rounded-lg"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Easy Business
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {mode === 'login' && 'Sign in to access your billing ledger & team workspace'}
            {mode === 'signup' && 'Create your account to sync customers across devices'}
            {mode === 'reset' && 'Enter your account email to receive a reset link'}
          </p>
        </div>

        {/* Mode Toggle */}
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {/* Error / Success feedback */}
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {mode !== 'reset' && (
          <div className="mb-4 space-y-4">
            <button
              type="button"
              disabled={busy || googleBusy}
              onClick={() => void handleGoogleSignIn()}
              data-testid="google-signin-button"
              className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 transition-colors shadow-xs cursor-pointer"
            >
              {googleBusy ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
              ) : (
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4-3.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                  />
                </svg>
              )}
              <span>{googleBusy ? 'Connecting Google...' : 'Continue with Google'}</span>
            </button>

            <div className="relative flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Or continue with email
              </span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kashif Ahmed"
                  autoComplete="name"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="w-full min-h-[46px] rounded-xl bg-slate-900 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login' && (busy ? 'Signing in...' : 'Sign In')}
            {mode === 'signup' && (busy ? 'Creating account...' : 'Create Account')}
            {mode === 'reset' && (busy ? 'Sending link...' : 'Send Reset Link')}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full min-h-[40px] text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Back to Sign In
            </button>
          )}
        </form>

        {/* Partner hint + offline fallback */}
        <div className="mt-6 pt-5 border-t border-slate-100 space-y-3">
          <p className="text-xs text-slate-500 text-center leading-relaxed">
            Invited as a partner? Sign up or log in using the exact email address your business owner added.
          </p>
          <button
            type="button"
            onClick={onContinueOffline}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-sm font-medium flex items-center justify-center gap-2 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <WifiOff className="w-4 h-4 text-slate-500" />
            <span>
              Continue Offline (Local Only)
              {existingCustomerCount > 0 ? ` — ${existingCustomerCount} saved` : ''}
            </span>
          </button>
        </div>
      </div>

      <p className="mt-5 text-xs text-slate-400">
        Easy Business • Cloud-ready billing &amp; customer ledger
      </p>
    </div>
  );
}
