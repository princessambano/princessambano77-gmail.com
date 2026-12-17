import React, { useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AlertOctagon, AlertTriangle, Bell, Check, Info, Megaphone } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AlertCategory,
  AlertSeverity,
  Announcement,
  UserNotification,
  UserProfile,
  UserRole,
} from '../types';

interface AlertsAndNotificationsProps {
  announcements: Announcement[];
  notifications: UserNotification[];
  userRole: UserRole | null;
  userUid: string | null;
  userProfile: UserProfile | null;
}

export const AlertsAndNotifications: React.FC<AlertsAndNotificationsProps> = ({
  announcements,
  notifications,
  userRole,
  userUid,
  userProfile,
}) => {
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [severity, setSeverity] = useState<AlertSeverity>('warning');
  const [category, setCategory] = useState<AlertCategory>('alert');
  const [purokScope, setPurokScope] = useState('All Puroks (1–7)');
  const [posting, setPosting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const canBroadcast = userRole === 'admin' || userRole === 'bdrrmc';

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !canBroadcast) return;
    setPosting(true);
    setStatusMessage('');
    try {
      await addDoc(collection(db, 'announcements'), {
        title: title.trim().slice(0, 160),
        body: body.trim().slice(0, 2000),
        severity,
        category,
        purokScope: purokScope.trim().slice(0, 60) || 'All Puroks (1–7)',
        authorId: userUid,
        authorName: (userProfile?.fullName || 'Barangay Official').slice(0, 100),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setBody('');
      setShowComposer(false);
      setStatusMessage('Announcement published to Barangay Anahawon residents.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'announcements');
    } finally {
      setPosting(false);
    }
  };

  const handleMarkRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), {
        read: true,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  };

  const renderSeverityMeta = (sev: AlertSeverity) => {
    if (sev === 'critical') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700">
          <AlertOctagon className="w-4 h-4" />
          CRITICAL ALERT
        </span>
      );
    }
    if (sev === 'warning') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
          <AlertTriangle className="w-4 h-4" />
          WARNING ADVISORY
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800">
        <Info className="w-4 h-4" />
        INFORMATION
      </span>
    );
  };

  return (
    <div className="space-y-8">
      {/* Personal Report & Assignment Notifications */}
      {userUid && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">My Notifications</h2>
              <p className="text-sm text-slate-600">
                Real-time status updates on your incident reports and assignments.
              </p>
            </div>
          </div>

          {notifications.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 flex items-center gap-3 text-slate-600">
              <Bell className="w-5 h-5 text-slate-400 shrink-0" />
              <span className="text-sm">
                No personal report updates yet. Updates appear here whenever responders review your reports.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl bg-white border border-slate-200 overflow-hidden">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 flex items-start justify-between gap-4 ${
                    n.read ? 'bg-white' : 'bg-blue-50/50'
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{n.title}</p>
                    <p className="text-sm text-slate-700 mt-0.5">{n.message}</p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Official Barangay Announcements & Alerts */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Barangay Alerts &amp; Announcements</h2>
            <p className="text-sm text-slate-600">
              Official advisories issued by Barangay Anahawon Admin and BDRRMC.
            </p>
          </div>
          {canBroadcast && (
            <button
              type="button"
              onClick={() => setShowComposer((v) => !v)}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-800 px-5 text-sm font-bold text-white hover:bg-blue-900 cursor-pointer shrink-0"
            >
              <Megaphone className="w-4 h-4" />
              {showComposer ? 'Close Composer' : 'Post New Alert'}
            </button>
          )}
        </div>

        {statusMessage && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900">
            {statusMessage}
          </div>
        )}

        {showComposer && canBroadcast && (
          <form
            onSubmit={handlePublishAlert}
            className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">Broadcast Barangay Advisory</h3>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">Headline</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={160}
                placeholder="e.g., Heavy Rainfall Alert for Purok 4 & 5"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-4 text-base"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as AlertSeverity)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AlertCategory)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                >
                  <option value="alert">Emergency Alert</option>
                  <option value="weather">Weather</option>
                  <option value="advisory">Safety Advisory</option>
                  <option value="community">Community</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1">Area Scope</label>
                <input
                  type="text"
                  maxLength={60}
                  value={purokScope}
                  onChange={(e) => setPurokScope(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">Message Details</label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={2000}
                placeholder="Provide clear instructions for residents..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3.5 text-base"
              />
            </div>
            <button
              type="submit"
              disabled={posting}
              className="min-h-[48px] rounded-xl bg-emerald-700 px-6 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              {posting ? 'Publishing...' : 'Publish Alert'}
            </button>
          </form>
        )}

        <div className="space-y-3">
          {announcements.map((ann) => (
            <article
              key={ann.id}
              className={`rounded-2xl border p-5 ${
                ann.severity === 'critical'
                  ? 'bg-red-50/70 border-red-300'
                  : ann.severity === 'warning'
                    ? 'bg-amber-50/60 border-amber-300'
                    : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                {renderSeverityMeta(ann.severity)}
                <span className="text-xs text-slate-600">
                  {ann.purokScope} · {ann.authorName}
                </span>
              </div>
              <h3 className="mt-2 text-lg font-bold text-slate-900">{ann.title}</h3>
              <p className="mt-1.5 text-base text-slate-800 leading-relaxed">{ann.body}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
