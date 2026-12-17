import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { PUROK_LIST, type PurokName, type UserProfile } from '../types';

interface AuthScreenProps {
  onSuccess: () => void;
  onCancel?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess, onCancel }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [purok, setPurok] = useState<PurokName>('Purok 1');
  const [phone, setPhone] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [providerHelp, setProviderHelp] = useState(false);
  const [pendingGoogleProfile, setPendingGoogleProfile] = useState<{
    uid: string;
    email: string;
    name: string;
  } | null>(null);

  const createProfileDocument = async (params: {
    uid: string;
    email: string;
    fullName: string;
    purok: PurokName;
    phone?: string;
    isVerifiedBootstrappedAdmin: boolean;
  }) => {
    const cleanName = params.fullName.trim().slice(0, 100);
    const cleanPhone = params.phone?.trim().slice(0, 30) || '';
    const profilePayload: Record<string, unknown> = {
      uid: params.uid,
      fullName: cleanName.length >= 2 ? cleanName : 'Anahawon Resident',
      email: params.email.trim().slice(0, 160),
      purok: params.purok,
      role: params.isVerifiedBootstrappedAdmin ? 'admin' : 'resident',
      privacyConsentAccepted: true,
      privacyConsentAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanPhone) {
      profilePayload.phone = cleanPhone;
    }

    try {
      await setDoc(doc(db, 'users', params.uid), profilePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${params.uid}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setProviderHelp(false);

    if (mode === 'register') {
      if (fullName.trim().length < 2 || fullName.trim().length > 100) {
        setErrorMsg('Please enter your full name (2 to 100 characters).');
        return;
      }
      if (!consentAccepted) {
        setErrorMsg('Please accept the Data Privacy Act (RA 10173) notice before registering.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onSuccess();
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Email verification dispatch is best-effort
        }
        await createProfileDocument({
          uid: cred.user.uid,
          email: cred.user.email || email.trim(),
          fullName: fullName.trim(),
          purok,
          phone,
          isVerifiedBootstrappedAdmin: false,
        });
        onSuccess();
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderHelp(true);
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in the Firebase Console for this project.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg('Incorrect email or password. Please check and try again.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('An account with this email already exists. Please sign in instead.');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Please choose a stronger password (at least 6 characters).');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setProviderHelp(false);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      let existingSnap;
      try {
        existingSnap = await getDoc(doc(db, 'users', user.uid));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }

      if (existingSnap && existingSnap.exists()) {
        onSuccess();
        return;
      }

      // Ask for RA 10173 consent + Purok before creating new Google user profile
      setPendingGoogleProfile({
        uid: user.uid,
        email: user.email || '',
        name: user.displayName || 'Anahawon Resident',
      });
      setFullName(user.displayName || '');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user') {
        setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteGoogleRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleProfile) return;
    if (!consentAccepted) {
      setErrorMsg('Please accept the Data Privacy Act (RA 10173) notice to continue.');
      return;
    }
    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const currentUser = auth.currentUser;
      const isBootstrappedAdmin =
        currentUser?.email === 'princessambano77@gmail.com' && currentUser?.emailVerified === true;
      await createProfileDocument({
        uid: pendingGoogleProfile.uid,
        email: pendingGoogleProfile.email,
        fullName: fullName.trim(),
        purok,
        phone,
        isVerifiedBootstrappedAdmin: isBootstrappedAdmin,
      });
      setPendingGoogleProfile(null);
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setLoading(false);
    }
  };

  if (pendingGoogleProfile) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-white border border-slate-200 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <UserCheck className="w-7 h-7 text-emerald-700 shrink-0" />
          <h2 className="text-2xl font-bold text-slate-900">Complete Resident Registration</h2>
        </div>
        <p className="mt-2 text-base text-slate-600">
          Confirm your Purok and accept our RA 10173 privacy notice so Barangay Anahawon responders
          can assist you accurately.
        </p>

        <form onSubmit={handleCompleteGoogleRegistration} className="mt-6 space-y-5">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="g-fullname">
              Full Name (Required)
            </label>
            <input
              id="g-fullname"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="g-purok">
                Purok / Zone (Required)
              </label>
              <select
                id="g-purok"
                value={purok}
                onChange={(e) => setPurok(e.target.value as PurokName)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none"
              >
                {PUROK_LIST.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="g-phone">
                Mobile Number (Optional)
              </label>
              <input
                id="g-phone"
                type="tel"
                maxLength={30}
                placeholder="0917-000-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 leading-relaxed">
            <p className="font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Data Privacy Notice (Republic Act No. 10173)
            </p>
            <p className="mt-1.5">
              Barangay Anahawon collects only your name, email, Purok, and optional contact number
              solely for emergency response, incident verification, and official safety alerts. Your
              personal contact details are visible only to authorized Barangay Administrators and are
              never sold or shared publicly.
            </p>
            <label className="mt-3 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-emerald-700 focus:ring-emerald-700"
              />
              <span className="text-sm font-semibold text-slate-900">
                I have read and agree to the collection and processing of my necessary data under RA 10173.
              </span>
            </label>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm font-medium text-red-800">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[52px] rounded-xl bg-emerald-700 px-6 text-base font-bold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? 'Saving Account...' : 'Complete Registration'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto rounded-2xl bg-white border border-slate-200 p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {mode === 'login' ? 'Sign In to SafeCommunity' : 'Resident Registration'}
          </h2>
          <p className="mt-1 text-base text-slate-600">
            Barangay Anahawon Safety &amp; Disaster Portal
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Back
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1.5">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setErrorMsg('');
          }}
          className={`min-h-[44px] rounded-lg text-base font-semibold transition-colors cursor-pointer ${
            mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setErrorMsg('');
          }}
          className={`min-h-[44px] rounded-lg text-base font-semibold transition-colors cursor-pointer ${
            mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Register
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {mode === 'register' && (
          <>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="auth-name">
                Full Name (Required)
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                placeholder="Juan Dela Cruz"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="auth-purok">
                  Purok / Zone (Required)
                </label>
                <select
                  id="auth-purok"
                  value={purok}
                  onChange={(e) => setPurok(e.target.value as PurokName)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none"
                >
                  {PUROK_LIST.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="auth-phone">
                  Mobile Number (Optional)
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  maxLength={30}
                  placeholder="0917-000-0000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="auth-email">
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="auth-email"
              type="email"
              required
              maxLength={160}
              placeholder="resident@anahawon.ph"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-slate-300 pl-11 pr-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5" htmlFor="auth-password">
            Password
          </label>
          <div className="relative">
            <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-slate-300 pl-11 pr-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>
        </div>

        {mode === 'register' && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 leading-relaxed">
            <p className="font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              Data Privacy Act (RA 10173) Consent Notice
            </p>
            <p className="mt-1.5">
              We collect only minimal information required for incident reporting and community
              safety coordination (Name, Email, Purok, and optional Mobile Number). Barangay staff
              roles are assigned exclusively by verified Barangay Administrators.
            </p>
            <label className="mt-3 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-emerald-700 focus:ring-emerald-700"
              />
              <span className="text-sm font-semibold text-slate-900">
                I consent to the collection of this information in compliance with RA 10173.
              </span>
            </label>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-900">
            <div className="flex items-start gap-2.5 font-semibold">
              <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {providerHelp && (
              <ol className="mt-2.5 ml-7 list-decimal space-y-1 text-xs text-red-800">
                <li>Open Firebase Console → Build → Authentication → Sign-in method.</li>
                <li>Click <strong>Add new provider</strong> and enable <strong>Email/Password</strong>.</li>
                <li>Or use <strong>Continue with Google</strong> below right away.</li>
              </ol>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[52px] rounded-xl bg-emerald-700 px-6 text-base font-bold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {loading
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : 'Create Resident Account'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-semibold text-slate-500">OR</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        className="w-full min-h-[52px] flex items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-6 text-base font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
      >
        <CheckCircle2 className="w-5 h-5 text-blue-700" />
        <span>Continue with Google</span>
      </button>
    </div>
  );
};

export type { UserProfile };
