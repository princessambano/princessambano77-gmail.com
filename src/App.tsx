import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardList,
  Globe,
  Home,
  LogIn,
  LogOut,
  Map as MapIcon,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AdminManagement } from './components/AdminManagement';
import { AlertsAndNotifications } from './components/AlertsAndNotifications';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AuthScreen } from './components/AuthScreen';
import { BarangayMap } from './components/BarangayMap';
import { EvacuationDirectory, HotlinesDirectory } from './components/HotlinesAndCenters';
import { IncidentReportModal } from './components/IncidentReportModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PreparednessLibrary } from './components/PreparednessLibrary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportTracker } from './components/ReportTracker';
import {
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_DISASTER_GUIDES,
  DEFAULT_EVACUATION_CENTERS,
  DEFAULT_HAZARDS,
  DEFAULT_HOTLINES,
} from './data/barangayDefaults';
import { auth, db, handleFirestoreError, OperationType, testFirestoreConnection } from './lib/firebase';
import { TRANSLATIONS } from './lib/i18n';
import type {
  ActiveTab,
  Announcement,
  DisasterGuide,
  EmergencyHotline,
  EvacuationCenter,
  HazardZone,
  IncidentReport,
  LanguageCode,
  ResponderDirectoryEntry,
  UserNotification,
  UserProfile,
} from './types';

function loadCachedList<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportIsEmergency, setReportIsEmergency] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Public / Offline-cached Community Data
  const [announcements, setAnnouncements] = useState<Announcement[]>(() =>
    loadCachedList('anahawon_cache_announcements', DEFAULT_ANNOUNCEMENTS)
  );
  const [evacuationCenters, setEvacuationCenters] = useState<EvacuationCenter[]>(() =>
    loadCachedList('anahawon_cache_centers', DEFAULT_EVACUATION_CENTERS)
  );
  const [hazards, setHazards] = useState<HazardZone[]>(() =>
    loadCachedList('anahawon_cache_hazards', DEFAULT_HAZARDS)
  );
  const [guides, setGuides] = useState<DisasterGuide[]>(() =>
    loadCachedList('anahawon_cache_guides', DEFAULT_DISASTER_GUIDES)
  );
  const [hotlines, setHotlines] = useState<EmergencyHotline[]>(() =>
    loadCachedList('anahawon_cache_hotlines', DEFAULT_HOTLINES)
  );

  // Authenticated Role-Scoped Data
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [responders, setResponders] = useState<ResponderDirectoryEntry[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);

  const t = TRANSLATIONS[language];

  // Boot connection check & Auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setIncidents([]);
        setNotifications([]);
        setResponders([]);
        setAllUsers([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load Public Reference Collections (One-time fetch + localStorage cache for low-end phones)
  useEffect(() => {
    let active = true;
    async function loadPublicData() {
      try {
        const [centersSnap, hazardsSnap, guidesSnap, hotlinesSnap] = await Promise.all([
          getDocs(query(collection(db, 'evacuationCenters'), limit(25))),
          getDocs(query(collection(db, 'hazards'), where('active', '==', true), limit(50))),
          getDocs(query(collection(db, 'disasterGuides'), limit(10))),
          getDocs(query(collection(db, 'hotlines'), limit(25))),
        ]);

        if (!active) return;

        if (!centersSnap.empty) {
          const list = centersSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as EvacuationCenter);
          setEvacuationCenters(list);
          localStorage.setItem('anahawon_cache_centers', JSON.stringify(list));
        }
        if (!hazardsSnap.empty) {
          const list = hazardsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as HazardZone);
          setHazards(list);
          localStorage.setItem('anahawon_cache_hazards', JSON.stringify(list));
        }
        if (!guidesSnap.empty) {
          const list = guidesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as DisasterGuide);
          setGuides(list);
          localStorage.setItem('anahawon_cache_guides', JSON.stringify(list));
        }
        if (!hotlinesSnap.empty) {
          const list = hotlinesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as EmergencyHotline);
          setHotlines(list);
          localStorage.setItem('anahawon_cache_hotlines', JSON.stringify(list));
        }
      } catch {
        // Offline or initial empty state uses cached/default Barangay Anahawon data
      }
    }
    loadPublicData();

    // Live listener for active barangay alerts
    const annQuery = query(collection(db, 'announcements'), where('active', '==', true), limit(20));
    const unsubAnn = onSnapshot(
      annQuery,
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Announcement);
          setAnnouncements(list);
          localStorage.setItem('anahawon_cache_announcements', JSON.stringify(list));
        }
      },
      () => {
        // Keep cached defaults if offline
      }
    );

    return () => {
      active = false;
      unsubAnn();
    };
  }, []);

  // Subscribe to current user profile when authenticated
  const uid = firebaseUser?.uid || null;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        } else {
          setUserProfile(null);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );
    return unsubProfile;
  }, [authReady, uid]);

  // Determine effective role (including bootstrapped verified admin email)
  const effectiveRole = useMemo(() => {
    if (
      firebaseUser?.email === 'princessambano77@gmail.com' &&
      firebaseUser?.emailVerified
    ) {
      return userProfile?.role || 'admin';
    }
    return userProfile?.role || null;
  }, [firebaseUser, userProfile]);

  // Subscribe to Role-Scoped Incidents & Notifications
  useEffect(() => {
    if (!authReady || !uid || !effectiveRole) return;

    const incQuery =
      effectiveRole === 'admin' || effectiveRole === 'bdrrmc'
        ? query(collection(db, 'incidents'), limit(100))
        : effectiveRole === 'responder'
          ? query(collection(db, 'incidents'), where('assignedToUid', '==', uid), limit(50))
          : query(collection(db, 'incidents'), where('reporterId', '==', uid), limit(50));

    const unsubInc = onSnapshot(
      incQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as IncidentReport);
        list.sort((a, b) => (b.incidentDateTime || '').localeCompare(a.incidentDateTime || ''));
        setIncidents(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'incidents');
      }
    );

    const notifQuery = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid),
      limit(30)
    );
    const unsubNotif = onSnapshot(
      notifQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as UserNotification);
        setNotifications(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'notifications');
      }
    );

    return () => {
      unsubInc();
      unsubNotif();
    };
  }, [authReady, uid, effectiveRole]);

  // Load Responders & Users for Admin / BDRRMC
  useEffect(() => {
    if (!authReady || !uid || (effectiveRole !== 'admin' && effectiveRole !== 'bdrrmc')) return;
    let active = true;

    async function loadStaffData() {
      try {
        const respSnap = await getDocs(query(collection(db, 'responders'), limit(50)));
        if (active) {
          setResponders(
            respSnap.docs.map((d) => d.data() as ResponderDirectoryEntry)
          );
        }
      } catch {
        // non-blocking if empty
      }

      if (effectiveRole === 'admin') {
        try {
          const usersSnap = await getDocs(query(collection(db, 'users'), limit(100)));
          if (active) {
            setAllUsers(usersSnap.docs.map((d) => d.data() as UserProfile));
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'users');
        }
      }
    }
    loadStaffData();

    return () => {
      active = false;
    };
  }, [authReady, uid, effectiveRole]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const criticalAlert = announcements.find((a) => a.severity === 'critical') || announcements[0];

  const openReportFlow = (emergency: boolean) => {
    setReportIsEmergency(emergency);
    if (!firebaseUser) {
      setShowAuthModal(true);
      setToastMessage('Please sign in or register first so responders can track and update your report.');
      return;
    }
    setReportModalOpen(true);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('home');
  };

  const roleDisplayName =
    effectiveRole === 'admin'
      ? 'Barangay Admin'
      : effectiveRole === 'bdrrmc'
        ? 'BDRRMC Officer'
        : effectiveRole === 'responder'
          ? 'Tanod / Responder'
          : 'Resident';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 md:pb-10">
      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 no-print">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setShowAuthModal(false);
            }}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="h-8 w-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 font-display">
              {t.appName}
            </span>
          </button>

          {/* Zone 2: 5 Single-Line Nav Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
            {(
              [
                { id: 'home', label: t.navHome },
                { id: 'reports', label: t.navReports },
                { id: 'map', label: t.navMap },
                { id: 'preparedness', label: t.navGuides },
                { id: 'alerts', label: unreadCount > 0 ? `${t.navAlerts} (${unreadCount})` : t.navAlerts },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setShowAuthModal(false);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === item.id && !showAuthModal
                    ? 'border-emerald-700 text-emerald-800 font-bold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            {firebaseUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-slate-600" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Email Verification Notice (for Email/Password accounts) */}
        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm font-medium text-amber-950">
              Please verify your email address (<strong>{firebaseUser.email}</strong>) to protect
              your account.
            </p>
            <button
              type="button"
              onClick={async () => {
                await sendEmailVerification(firebaseUser);
                setToastMessage('Verification email sent. Please check your inbox.');
              }}
              className="min-h-[40px] rounded-xl bg-amber-700 px-4 text-xs font-bold text-white hover:bg-amber-800 whitespace-nowrap cursor-pointer"
            >
              Resend Verification Email
            </button>
          </div>
        )}

        {/* Toast Feedback */}
        {toastMessage && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-4 flex items-center justify-between gap-4">
            <p className="text-sm font-bold text-emerald-950">{toastMessage}</p>
            <button
              type="button"
              onClick={() => setToastMessage('')}
              className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Role Workspace Bar (Visible when authenticated) */}
        {firebaseUser && !showAuthModal && (
          <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-slate-700">
              Signed in as{' '}
              <strong className="text-slate-900">
                {userProfile?.fullName || firebaseUser.email}
              </strong>{' '}
              <span aria-hidden="true">·</span>{' '}
              <span className="font-bold text-emerald-800">{roleDisplayName}</span>
              {userProfile?.purok && (
                <>
                  {' '}
                  <span aria-hidden="true">·</span> <span>{userProfile.purok}</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(effectiveRole === 'admin' || effectiveRole === 'bdrrmc') && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('analytics')}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold border transition-colors cursor-pointer ${
                      activeTab === 'analytics'
                        ? 'bg-blue-800 text-white border-blue-800'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4" />
                    {t.navAnalytics}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('manage')}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold border transition-colors cursor-pointer ${
                      activeTab === 'manage'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                    {t.navManage}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Authentication Screen */}
        {showAuthModal ? (
          <AuthScreen
            onSuccess={() => {
              setShowAuthModal(false);
              setToastMessage('Welcome to Anahawon SafeCommunity.');
            }}
            onCancel={() => setShowAuthModal(false)}
          />
        ) : activeTab === 'home' ? (
          <div className="space-y-8">
            {/* Hero Section with Prominent Red Emergency CTA */}
            <section className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <p className="text-sm font-bold text-emerald-800">{t.barangayLabel}</p>
                <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  Fast Safety Reporting &amp; Disaster Readiness for Every Household
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                  Report emergencies directly to Barangay Tanods and BDRRMC, track response status,
                  locate open evacuation shelters, and access offline preparedness guides.
                </p>

                <div className="pt-2 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => openReportFlow(true)}
                    className="min-h-[60px] inline-flex items-center justify-center gap-3 rounded-2xl bg-red-600 px-7 text-lg font-extrabold text-white shadow-sm hover:bg-red-700 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <ShieldAlert className="w-6 h-6 shrink-0" />
                    <span>{t.reportEmergency}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openReportFlow(false)}
                    className="min-h-[60px] inline-flex items-center justify-center gap-2.5 rounded-2xl bg-blue-800 px-6 text-base font-bold text-white hover:bg-blue-900 transition-colors cursor-pointer"
                  >
                    <ClipboardList className="w-5 h-5 shrink-0" />
                    <span>{t.reportIncident}</span>
                  </button>
                </div>

                <div className="sm:hidden pt-1">
                  <PWAInstallButton />
                </div>
              </div>

              {/* Quick Barangay Status Panel */}
              <div className="lg:col-span-5 space-y-3">
                {criticalAlert && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('alerts')}
                    className={`w-full text-left rounded-2xl border p-5 transition-colors cursor-pointer ${
                      criticalAlert.severity === 'critical'
                        ? 'bg-red-50 border-red-300 hover:bg-red-100/70'
                        : 'bg-amber-50 border-amber-300 hover:bg-amber-100/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-extrabold text-red-800">
                      <AlertOctagon className="w-4 h-4" />
                      <span>LATEST BARANGAY ADVISORY · {criticalAlert.purokScope}</span>
                    </div>
                    <p className="mt-1.5 text-base font-bold text-slate-900">
                      {criticalAlert.title}
                    </p>
                    <p className="mt-1 text-sm text-slate-700 line-clamp-2">{criticalAlert.body}</p>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('map')}
                    className="min-h-[84px] rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-emerald-700 transition-colors cursor-pointer"
                  >
                    <MapIcon className="w-5 h-5 text-emerald-700" />
                    <p className="mt-2 text-sm font-bold text-slate-900">Hazard &amp; Shelter Map</p>
                    <p className="text-xs text-slate-600 font-mono-num">
                      {evacuationCenters.filter((c) => c.status === 'Open').length} Open Centers
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('preparedness')}
                    className="min-h-[84px] rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-blue-800 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-5 h-5 text-blue-800" />
                    <p className="mt-2 text-sm font-bold text-slate-900">Go-Bag &amp; Guides</p>
                    <p className="text-xs text-slate-600">Works offline</p>
                  </button>
                </div>
              </div>
            </section>

            {/* Emergency Hotlines (1-Tap Call for Seniors) */}
            <HotlinesDirectory hotlines={hotlines} />

            {/* Evacuation Centers Directory */}
            <EvacuationDirectory
              centers={evacuationCenters}
              userRole={effectiveRole}
              userUid={uid}
            />
          </div>
        ) : activeTab === 'reports' ? (
          firebaseUser ? (
            <ReportTracker
              incidents={incidents}
              responders={responders}
              userRole={effectiveRole || 'resident'}
              userUid={firebaseUser.uid}
              onNewReport={() => openReportFlow(false)}
            />
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center max-w-xl mx-auto">
              <ClipboardList className="w-10 h-10 text-emerald-700 mx-auto" />
              <h2 className="mt-3 text-xl font-bold text-slate-900">
                Sign In to Track Incident Reports
              </h2>
              <p className="mt-1.5 text-base text-slate-600">
                Your reports and status updates are protected privately under RA 10173.
              </p>
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="mt-5 min-h-[48px] rounded-xl bg-emerald-700 px-6 text-base font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                Sign In or Register
              </button>
            </div>
          )
        ) : activeTab === 'map' ? (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                Barangay Anahawon Hazard &amp; Evacuation Map
              </h2>
              <p className="text-base text-slate-600 mt-0.5">
                Tap any shelter or hazard marker to view capacity, safety advisories, and GPS directions.
              </p>
            </div>
            <BarangayMap
              evacuationCenters={evacuationCenters}
              hazards={hazards}
              incidents={incidents}
              heightClass="h-[400px] sm:h-[500px]"
            />
            <EvacuationDirectory
              centers={evacuationCenters}
              userRole={effectiveRole}
              userUid={uid}
            />
          </div>
        ) : activeTab === 'preparedness' ? (
          <PreparednessLibrary guides={guides} userRole={effectiveRole} userUid={uid} />
        ) : activeTab === 'alerts' ? (
          <AlertsAndNotifications
            announcements={announcements}
            notifications={notifications}
            userRole={effectiveRole}
            userUid={uid}
            userProfile={userProfile}
          />
        ) : activeTab === 'analytics' && (effectiveRole === 'admin' || effectiveRole === 'bdrrmc') ? (
          <AnalyticsDashboard incidents={incidents} />
        ) : activeTab === 'manage' && (effectiveRole === 'admin' || effectiveRole === 'bdrrmc') && uid ? (
          <AdminManagement
            users={allUsers}
            hazards={hazards}
            userRole={effectiveRole}
            userUid={uid}
          />
        ) : null}
      </main>

      {/* Footer with Language Switcher & RA 10173 Notice */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-8 border-t border-slate-200 mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-600 no-print">
        <p>
          Barangay Anahawon SafeCommunity · Maramag, Bukidnon · Data Privacy Act (RA 10173)
          Compliant
        </p>
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-slate-500" />
          <label htmlFor="lang-select" className="font-semibold text-slate-700">
            Language:
          </label>
          <select
            id="lang-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
          >
            <option value="en">English (Default)</option>
            <option value="fil">Filipino</option>
            <option value="ceb">Cebuano</option>
          </select>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Thumb Navigation (<= 15% combined viewport height) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center no-print"
      >
        {(
          [
            { id: 'home', label: t.navHome, icon: Home },
            { id: 'reports', label: t.navReports, icon: ClipboardList },
            { id: 'map', label: 'Map', icon: MapIcon },
            { id: 'preparedness', label: t.navGuides, icon: BookOpen },
            { id: 'alerts', label: t.navAlerts, icon: Bell },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id && !showAuthModal;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setShowAuthModal(false);
              }}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active ? 'text-emerald-700 font-bold' : 'text-slate-600'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] leading-none">{tab.label}</span>
              {tab.id === 'alerts' && unreadCount > 0 && (
                <span className="absolute top-1.5 right-3 text-[10px] font-bold text-red-600 font-mono-num">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Incident Report Modal */}
      {firebaseUser && (
        <IncidentReportModal
          isOpen={reportModalOpen}
          initialEmergency={reportIsEmergency}
          userUid={firebaseUser.uid}
          userProfile={userProfile}
          evacuationCenters={evacuationCenters}
          hazards={hazards}
          onClose={() => setReportModalOpen(false)}
          onSubmitted={(trackingCode) => {
            setReportModalOpen(false);
            setActiveTab('reports');
            setToastMessage(
              `Report ${trackingCode} submitted! Track live status updates in My Reports.`
            );
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
