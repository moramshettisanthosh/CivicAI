import { useState, type FormEvent } from 'react';
import { ArrowLeft, Building2, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VALIDATION_LIMITS, type LanguageCode } from '../types/civic';

interface AuthPageProps {
  onNavigate: (path: string) => void;
}

function AuthFrame({
  title,
  subtitle,
  onNavigate,
  children,
}: {
  title: string;
  subtitle: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex items-center gap-2 font-bold text-slate-900 text-lg cursor-pointer"
        >
          <Building2 className="w-5 h-5 text-blue-700" aria-hidden="true" />
          <span>CivicAI</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to home
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-8">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
          <p className="text-sm text-slate-600 mt-2 mb-6 leading-relaxed">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}

export function CitizenLoginPage({ onNavigate }: AuthPageProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    sendResetEmail,
    authError,
    clearAuthError,
    user,
    isAdmin,
  } = useAuth();
  const [tab, setTab] = useState<'google' | 'email'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showReset, setShowReset] = useState(false);
  const [resetSent, setResetSent] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleLogin = async () => {
    setSubmitting(true);
    setLocalError(null);
    clearAuthError();
    try {
      const { isAdmin: adminUser } = await signInWithGoogle();
      onNavigate(adminUser ? '/authority' : '/dashboard');
    } catch {
      // Displayed via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    if (!email.trim() || !password) {
      setLocalError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      const { isAdmin: adminUser } = await signInWithEmail(email.trim(), password);
      onNavigate(adminUser ? '/authority' : '/dashboard');
    } catch {
      // Displayed via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetSent(null);
    clearAuthError();
    if (!email.trim()) {
      setLocalError('Enter your registered email address to receive a password reset link.');
      return;
    }
    setSubmitting(true);
    try {
      await sendResetEmail(email.trim());
      setResetSent(`Password reset email sent to ${email.trim()}. Check your inbox.`);
    } catch {
      // Displayed via authError
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame
      title="Citizen Sign In"
      subtitle="Access your CivicAI dashboard to submit public complaints, run AI photo analysis, and track department updates."
      onNavigate={onNavigate}
    >
      {user ? (
        <div className="space-y-4">
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              Signed in as <span className="font-semibold">{user.email}</span>.
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isAdmin ? '/authority' : '/dashboard')}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Continue to dashboard
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Tabs */}
          <div className="grid grid-cols-2 border border-slate-200 rounded-lg p-1 bg-slate-50 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setTab('google');
                setShowReset(false);
                setLocalError(null);
                clearAuthError();
              }}
              className={`py-2 rounded-md transition-colors cursor-pointer ${
                tab === 'google' ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
              }`}
            >
              Google Sign-In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('email');
                setLocalError(null);
                clearAuthError();
              }}
              className={`py-2 rounded-md transition-colors cursor-pointer ${
                tab === 'email' ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
              }`}
            >
              Email &amp; Password
            </button>
          </div>

          {(localError || authError) && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
              {localError || authError}
            </div>
          )}

          {resetSent && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              {resetSent}
            </div>
          )}

          {tab === 'google' ? (
            <div className="space-y-4">
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleLogin}
                className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Signing in...' : 'Continue with Google'}</span>
              </button>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Google Sign-In is immediately active and provides instant verified email status
                  for secure Firestore access.
                </span>
              </div>
            </div>
          ) : showReset ? (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Registered email address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="citizen@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Send Reset Link
              </button>
              <button
                type="button"
                onClick={() => setShowReset(false)}
                className="w-full text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Back to password sign-in
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="citizen@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReset(true);
                      setResetSent(null);
                      setLocalError(null);
                      clearAuthError();
                    }}
                    className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Signing in...' : 'Sign In with Email'}</span>
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Note: Email/Password sign-in requires enabling the provider in Firebase Console
                (Authentication &gt; Sign-in method). Passwords are never stored in Firestore.
              </p>
            </form>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              New citizen? Register
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/authority/login')}
              className="font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Authority login
            </button>
          </div>
        </div>
      )}
    </AuthFrame>
  );
}

export function CitizenRegisterPage({ onNavigate }: AuthPageProps) {
  const { signInWithGoogle, registerWithEmail, authError, clearAuthError } = useAuth();
  const [tab, setTab] = useState<'google' | 'email'>('google');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [ward, setWard] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('en');
  const [validationError, setValidationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError('');
    clearAuthError();

    if (displayName.trim().length < 2) {
      setValidationError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (tab === 'email') {
      if (!email.trim()) {
        setValidationError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setValidationError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setValidationError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (tab === 'google') {
        await signInWithGoogle({
          displayName: displayName.trim(),
          phone: phone.trim() || undefined,
          ward: ward.trim() || undefined,
          preferredLanguage,
        });
      } else {
        await registerWithEmail({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          phone: phone.trim() || undefined,
          ward: ward.trim() || undefined,
          preferredLanguage,
        });
      }
      onNavigate('/dashboard');
    } catch {
      // Displayed via authError
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame
      title="Citizen Registration"
      subtitle="Create your citizen profile using Google Sign-In or Email & Password authentication."
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-2 border border-slate-200 rounded-lg p-1 bg-slate-50 text-xs font-semibold mb-5">
        <button
          type="button"
          onClick={() => {
            setTab('google');
            setValidationError('');
            clearAuthError();
          }}
          className={`py-2 rounded-md transition-colors cursor-pointer ${
            tab === 'google' ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
          }`}
        >
          Google Sign-In
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('email');
            setValidationError('');
            clearAuthError();
          }}
          className={`py-2 rounded-md transition-colors cursor-pointer ${
            tab === 'email' ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
          }`}
        >
          Email &amp; Password
        </button>
      </div>

      <form onSubmit={handleRegister} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Full name *
          </label>
          <input
            id="reg-name"
            type="text"
            required
            maxLength={VALIDATION_LIMITS.nameMax}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g., Ananya Rao"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </div>

        {tab === 'email' && (
          <>
            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email address *
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="citizen@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-pass" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password *
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 chars"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reg-pass2" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Confirm *
                </label>
                <input
                  id="reg-pass2"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
          </>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Phone (optional)
            </label>
            <input
              id="reg-phone"
              type="tel"
              maxLength={VALIDATION_LIMITS.phoneMax}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="reg-ward" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ward (optional)
            </label>
            <input
              id="reg-ward"
              type="text"
              maxLength={VALIDATION_LIMITS.wardMax}
              value={ward}
              onChange={(e) => setWard(e.target.value)}
              placeholder="e.g., Ward 18"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-lang" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Preferred AI Assistant language
          </label>
          <select
            id="reg-lang"
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value === 'te' ? 'te' : 'en')}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
          >
            <option value="en">English</option>
            <option value="te">Telugu (తెలుగు)</option>
          </select>
        </div>

        {(validationError || authError) && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
            {validationError || authError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>
            {submitting
              ? 'Creating account...'
              : tab === 'google'
                ? 'Verify & Register with Google'
                : 'Create Citizen Account'}
          </span>
        </button>

        <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
          Authentication is handled securely by Firebase Auth. Plaintext passwords are never stored
          in Firestore.
        </p>

        <div className="pt-4 border-t border-slate-100 text-xs text-slate-600 text-center">
          Already registered?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="font-semibold text-blue-700 hover:underline cursor-pointer"
          >
            Sign in
          </button>
        </div>
      </form>
    </AuthFrame>
  );
}
