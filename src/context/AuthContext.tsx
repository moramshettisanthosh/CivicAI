import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  googleProvider,
  testConnection,
} from '../lib/firebase';
import {
  checkAdminDocExists,
  fetchUserProfile,
  listNotifications,
  upsertUserProfile,
} from '../lib/complaintsService';
import type { LanguageCode, UserProfile } from '../types/civic';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  language: LanguageCode;
  unreadNotifications: number;
  refreshUnreadCount: () => Promise<void>;
  setLanguage: (lang: LanguageCode) => void;
  signInWithGoogle: (registrationMeta?: {
    displayName?: string;
    phone?: string;
    ward?: string;
    preferredLanguage?: LanguageCode;
  }) => Promise<{ isAdmin: boolean }>;
  signInWithEmail: (email: string, password: string) => Promise<{ isAdmin: boolean }>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
    ward?: string;
    preferredLanguage: LanguageCode;
  }) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapAuthError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method). Please enable it there or continue with Google Sign-In.';
  }
  if (msg.includes('email-already-in-use')) {
    return 'An account with this email address already exists. Try signing in instead.';
  }
  if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
    return 'Invalid email address or password. Please verify your credentials.';
  }
  if (msg.includes('weak-password')) {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (msg.includes('popup-closed-by-user')) {
    return 'Sign-in window was closed before completing authentication.';
  }
  if (msg.includes('popup-blocked')) {
    return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (msg.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  return msg || 'Unable to complete authentication.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadAccountState = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setIsAdmin(false);
      setUnreadNotifications(0);
      return;
    }

    const emailMatch =
      firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
    const adminDoc = emailMatch ? true : await checkAdminDocExists(firebaseUser.uid);
    setIsAdmin(adminDoc);

    try {
      let existing = await fetchUserProfile(firebaseUser.uid);
      if (!existing && firebaseUser.email) {
        await upsertUserProfile({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || 'Citizen',
          email: firebaseUser.email,
          preferredLanguage: 'en',
          isNew: true,
        });
        existing = await fetchUserProfile(firebaseUser.uid);
      }
      setProfile(existing);
      if (existing?.preferredLanguage) {
        setLanguageState(existing.preferredLanguage);
      }
    } catch (err) {
      console.error('Failed to load user profile:', err);
    }

    try {
      const notes = await listNotifications(firebaseUser.uid);
      setUnreadNotifications(notes.filter((n) => !n.read).length);
    } catch {
      setUnreadNotifications(0);
    }
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const notes = await listNotifications(auth.currentUser.uid);
      setUnreadNotifications(notes.filter((n) => !n.read).length);
    } catch {
      // Ignore quietly
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadAccountState(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadAccountState]);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      if (user && profile) {
        void upsertUserProfile({
          uid: user.uid,
          displayName: profile.displayName,
          email: profile.email,
          phone: profile.phone,
          ward: profile.ward,
          preferredLanguage: lang,
          isNew: false,
        }).catch(() => {});
      }
    },
    [user, profile],
  );

  const signInWithGoogle = useCallback(
    async (registrationMeta?: {
      displayName?: string;
      phone?: string;
      ward?: string;
      preferredLanguage?: LanguageCode;
    }) => {
      setAuthError(null);
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const signedInUser = result.user;

        if (signedInUser.email) {
          const existing = await fetchUserProfile(signedInUser.uid);
          const lang = registrationMeta?.preferredLanguage || existing?.preferredLanguage || 'en';
          await upsertUserProfile({
            uid: signedInUser.uid,
            displayName:
              registrationMeta?.displayName || existing?.displayName || signedInUser.displayName || 'Citizen',
            email: signedInUser.email,
            phone: registrationMeta?.phone ?? existing?.phone,
            ward: registrationMeta?.ward ?? existing?.ward,
            preferredLanguage: lang,
            isNew: !existing,
          });
          setLanguageState(lang);
        }

        await loadAccountState(signedInUser);
        const emailMatch =
          signedInUser.emailVerified &&
          signedInUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
        const adminStatus = emailMatch ? true : await checkAdminDocExists(signedInUser.uid);
        return { isAdmin: adminStatus };
      } catch (error) {
        const message = mapAuthError(error);
        setAuthError(message);
        throw new Error(message);
      }
    },
    [loadAccountState],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await loadAccountState(cred.user);
        const emailMatch =
          cred.user.emailVerified &&
          cred.user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
        const adminStatus = emailMatch ? true : await checkAdminDocExists(cred.user.uid);
        return { isAdmin: adminStatus };
      } catch (error) {
        const message = mapAuthError(error);
        setAuthError(message);
        throw new Error(message);
      }
    },
    [loadAccountState],
  );

  const registerWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      phone?: string;
      ward?: string;
      preferredLanguage: LanguageCode;
    }) => {
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
        await updateProfile(cred.user, { displayName: params.displayName.trim() });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Email verification dispatch is best-effort depending on Firebase template config
        }
        await upsertUserProfile({
          uid: cred.user.uid,
          displayName: params.displayName.trim(),
          email: params.email.trim(),
          phone: params.phone?.trim(),
          ward: params.ward?.trim(),
          preferredLanguage: params.preferredLanguage,
          isNew: true,
        });
        await loadAccountState(cred.user);
      } catch (error) {
        const message = mapAuthError(error);
        setAuthError(message);
        throw new Error(message);
      }
    },
    [loadAccountState],
  );

  const sendResetEmail = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      const message = mapAuthError(error);
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No active signed-in user.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
    setProfile(null);
    setIsAdmin(false);
    setUnreadNotifications(0);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadAccountState(auth.currentUser);
  }, [loadAccountState]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        language,
        unreadNotifications,
        refreshUnreadCount,
        setLanguage,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendResetEmail,
        resendVerificationEmail,
        signOut,
        refreshProfile,
        authError,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
