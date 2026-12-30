import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Mail, ShieldCheck, UserCircle } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { formatDateTime } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import { upsertUserProfile } from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { VALIDATION_LIMITS, type LanguageCode } from '../types/civic';

interface ProfilePageProps {
  onNavigate: (path: string) => void;
}

export function ProfilePage({ onNavigate }: ProfilePageProps) {
  const { user, profile, isAdmin, language, setLanguage, refreshProfile, resendVerificationEmail } =
    useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [ward, setWard] = useState(profile?.ward || '');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    profile?.preferredLanguage || language,
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sendingVerify, setSendingVerify] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setWard(profile.ward || '');
      setPreferredLanguage(profile.preferredLanguage);
    }
  }, [profile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    setNotice(null);
    setError(null);

    if (displayName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await upsertUserProfile({
        uid: user.uid,
        displayName: displayName.trim(),
        email: user.email,
        phone: phone.trim(),
        ward: ward.trim(),
        preferredLanguage,
        isNew: !profile,
      });
      setLanguage(preferredLanguage);
      await refreshProfile();
      setNotice('Profile saved successfully.');
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setNotice(null);
    setSendingVerify(true);
    try {
      await resendVerificationEmail();
      setNotice('Verification email sent. Check your inbox and spam folder, then sign out and back in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setSendingVerify(false);
    }
  };

  return (
    <WorkspaceShell
      route={{ page: 'profile' }}
      onNavigate={onNavigate}
      breadcrumb="Account / Profile Settings"
      title="My Profile"
    >
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              {isAdmin ? (
                <ShieldCheck className="w-6 h-6 text-blue-700" aria-hidden="true" />
              ) : (
                <UserCircle className="w-6 h-6 text-slate-600" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {profile?.displayName || user?.displayName || 'Citizen'}
              </h2>
              <p className="text-xs text-slate-500 truncate">{user?.email}</p>
            </div>
          </div>

          <dl className="space-y-3 pt-4 border-t border-slate-100 text-xs">
            <div>
              <dt className="text-slate-500">Account Role</dt>
              <dd className="font-semibold text-slate-900 mt-0.5">
                {isAdmin ? 'Authority Administrator' : 'Citizen'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Email Verification</dt>
              <dd className="mt-0.5 font-semibold">
                {user?.emailVerified ? (
                  <span className="text-emerald-700">Verified email</span>
                ) : (
                  <span className="text-amber-700">Pending verification</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Unique User ID</dt>
              <dd className="font-mono text-[11px] text-slate-700 break-all mt-0.5">{user?.uid}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Account Created</dt>
              <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                {formatDateTime(profile?.createdAt || null)}
              </dd>
            </div>
          </dl>

          {!user?.emailVerified && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs text-slate-600 leading-relaxed">
                Verify your email address to strengthen account security. Authority access also
                requires verified email status.
              </p>
              <button
                type="button"
                disabled={sendingVerify}
                onClick={handleResendVerification}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 border border-blue-200 bg-blue-50 rounded-lg hover:bg-blue-100 disabled:opacity-60 cursor-pointer"
              >
                {sendingVerify ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Resend verification email</span>
              </button>
            </div>
          )}
        </section>

        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">Edit Profile Details</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes are saved to your Firestore profile document with owner-only security rules.
            </p>
          </div>

          {notice && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Full name *
            </label>
            <input
              id="prof-name"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.nameMax}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Phone number (optional)
              </label>
              <input
                id="prof-phone"
                type="tel"
                maxLength={VALIDATION_LIMITS.phoneMax}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-ward" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Neighborhood / Ward (optional)
              </label>
              <input
                id="prof-ward"
                type="text"
                maxLength={VALIDATION_LIMITS.wardMax}
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                placeholder="e.g., Ward 18, Benz Circle"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-lang" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Preferred AI Assistant language
            </label>
            <select
              id="prof-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value === 'te' ? 'te' : 'en')}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              <option value="en">English</option>
              <option value="te">Telugu (తెలుగు)</option>
            </select>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </WorkspaceShell>
  );
}
