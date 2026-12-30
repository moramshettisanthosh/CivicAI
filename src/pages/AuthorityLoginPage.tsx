import { useState } from 'react';
import { AlertCircle, ArrowLeft, Building2, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';

interface AuthorityLoginPageProps {
  onNavigate: (path: string) => void;
}

export function AuthorityLoginPage({ onNavigate }: AuthorityLoginPageProps) {
  const { user, isAdmin, signInWithGoogle, signOut, authError, clearAuthError } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleSignIn = async () => {
    setLoading(true);
    clearAuthError();
    try {
      const { isAdmin: admin } = await signInWithGoogle();
      if (admin) {
        onNavigate('/authority');
      }
    } catch {
      // Displayed via authError
    } finally {
      setLoading(false);
    }
  };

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
          <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-5">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Authority Sign In</h1>
          <p className="text-sm text-slate-600 mt-2 mb-6 leading-relaxed">
            Role-protected access for municipal administrators to triage complaints, assign
            departments, update resolution statuses, and monitor analytics.
          </p>

          {user && isAdmin && (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                Verified administrator session active for{' '}
                <span className="font-semibold">{user.email}</span>.
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/authority')}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Open Authority Dashboard
              </button>
            </div>
          )}

          {user && !isAdmin && (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <div className="leading-relaxed">
                  You are currently signed in as <span className="font-semibold">{user.email}</span>,
                  which is a standard Citizen account. Authority access requires the verified
                  administrator account ({BOOTSTRAPPED_ADMIN_EMAIL}) or an entry in Firestore{' '}
                  <span className="font-mono">/admins/{'{uid}'}</span>.
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                >
                  Citizen Dashboard
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                  }}
                  className="flex-1 py-2.5 px-4 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Switch account
                </button>
              </div>
            </div>
          )}

          {!user && (
            <div className="space-y-4">
              {authError && (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{loading ? 'Verifying role...' : 'Sign in with Administrator Google Account'}</span>
              </button>

              <p className="text-xs text-slate-500 leading-relaxed">
                Authorization is enforced strictly in Firestore Security Rules via verified email
                and the <span className="font-mono">/admins</span> allowlist collection—never by
                client-side flags alone.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
