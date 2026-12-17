import React, { useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { AlertTriangle, Database, Shield, Users } from 'lucide-react';
import {
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_DISASTER_GUIDES,
  DEFAULT_EVACUATION_CENTERS,
  DEFAULT_HAZARDS,
  DEFAULT_HOTLINES,
  PUROK_COORDINATES,
} from '../data/barangayDefaults';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  PUROK_LIST,
  type HazardSeverity,
  type HazardType,
  type HazardZone,
  type PurokName,
  type UserProfile,
  type UserRole,
} from '../types';

interface AdminManagementProps {
  users: UserProfile[];
  hazards: HazardZone[];
  userRole: UserRole;
  userUid: string;
}

export const AdminManagement: React.FC<AdminManagementProps> = ({
  users,
  hazards,
  userRole,
  userUid,
}) => {
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [hazardTitle, setHazardTitle] = useState('');
  const [hazardType, setHazardType] = useState<HazardType>('flood');
  const [hazardSeverity, setHazardSeverity] = useState<HazardSeverity>('high');
  const [hazardPurok, setHazardPurok] = useState<PurokName>('Purok 5');
  const [hazardDesc, setHazardDesc] = useState('');
  const [savingHazard, setSavingHazard] = useState(false);

  const handleRoleChange = async (targetUser: UserProfile, nextRole: UserRole) => {
    setFeedback('');
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });

      if (nextRole === 'responder' || nextRole === 'bdrrmc' || nextRole === 'admin') {
        await setDoc(doc(db, 'responders', targetUser.uid), {
          uid: targetUser.uid,
          fullName: targetUser.fullName.slice(0, 100),
          role: nextRole,
          purok: targetUser.purok,
          available: true,
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback(`Updated ${targetUser.fullName}'s role to ${nextRole}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  const handleAddHazard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHazard(true);
    setFeedback('');
    const coords = PUROK_COORDINATES[hazardPurok];
    try {
      await addDoc(collection(db, 'hazards'), {
        title: hazardTitle.trim().slice(0, 140),
        hazardType,
        severity: hazardSeverity,
        purok: hazardPurok,
        description: hazardDesc.trim().slice(0, 500),
        lat: coords.lat,
        lng: coords.lng,
        radiusMeters: 180,
        active: true,
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setHazardTitle('');
      setHazardDesc('');
      setFeedback('New hazard zone added to Barangay Anahawon map.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'hazards');
    } finally {
      setSavingHazard(false);
    }
  };

  const handleToggleHazard = async (h: HazardZone) => {
    try {
      await updateDoc(doc(db, 'hazards', h.id), {
        active: !h.active,
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hazards/${h.id}`);
    }
  };

  const handleSeedBarangayBaseline = async () => {
    setSeeding(true);
    setFeedback('');
    try {
      for (const center of DEFAULT_EVACUATION_CENTERS) {
        await setDoc(doc(db, 'evacuationCenters', center.id), {
          name: center.name,
          purok: center.purok,
          address: center.address,
          capacity: center.capacity,
          currentOccupancy: center.currentOccupancy,
          status: center.status,
          facilities: center.facilities,
          contactNumber: center.contactNumber,
          lat: center.lat,
          lng: center.lng,
          updatedBy: userUid,
          updatedAt: serverTimestamp(),
        });
      }
      for (const hotline of DEFAULT_HOTLINES) {
        await setDoc(doc(db, 'hotlines', hotline.id), {
          name: hotline.name,
          agency: hotline.agency,
          phone: hotline.phone,
          category: hotline.category,
          available24x7: hotline.available24x7,
          priority: hotline.priority,
          updatedAt: serverTimestamp(),
        });
      }
      for (const guide of DEFAULT_DISASTER_GUIDES) {
        await setDoc(doc(db, 'disasterGuides', guide.id), {
          hazardType: guide.hazardType,
          title: guide.title,
          summary: guide.summary,
          beforeSteps: guide.beforeSteps,
          duringSteps: guide.duringSteps,
          afterSteps: guide.afterSteps,
          goBagItems: guide.goBagItems,
          updatedBy: userUid,
          updatedAt: serverTimestamp(),
        });
      }
      for (const hazard of DEFAULT_HAZARDS) {
        await setDoc(doc(db, 'hazards', hazard.id), {
          title: hazard.title,
          hazardType: hazard.hazardType,
          severity: hazard.severity,
          purok: hazard.purok,
          description: hazard.description,
          lat: hazard.lat,
          lng: hazard.lng,
          radiusMeters: hazard.radiusMeters,
          active: hazard.active,
          updatedBy: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const ann of DEFAULT_ANNOUNCEMENTS) {
        await setDoc(doc(db, 'announcements', ann.id), {
          title: ann.title,
          body: ann.body,
          severity: ann.severity,
          category: ann.category,
          purokScope: ann.purokScope,
          authorId: userUid,
          authorName: ann.authorName,
          active: ann.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback('Official Barangay Anahawon baseline centers, hotlines, hazards, and guides synced to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'baseline-seed');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {userRole === 'admin' ? 'Barangay Admin & Operations Control' : 'BDRRMC Hazard Management'}
          </h2>
          <p className="text-base text-slate-600">
            Manage roles, hazard zones, and official Barangay Anahawon reference records.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSeedBarangayBaseline}
          disabled={seeding}
          className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <Database className="w-4 h-4 text-emerald-700" />
          {seeding ? 'Syncing Baseline...' : 'Sync Baseline Data to Cloud'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Barangay Admin: User & Role Management */}
      {userRole === 'admin' && (
        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-700" />
            <h3 className="text-lg font-bold text-slate-900">Registered Users &amp; Roles</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Resident / Staff</th>
                  <th className="py-3 px-4">Purok</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Assigned Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{u.fullName}</td>
                    <td className="py-3 px-4 text-slate-700">{u.purok}</td>
                    <td className="py-3 px-4 text-slate-600">{u.email}</td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        aria-label={`Role for ${u.fullName}`}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                      >
                        <option value="resident">Resident</option>
                        <option value="responder">Tanod / Responder</option>
                        <option value="bdrrmc">BDRRMC Officer</option>
                        <option value="admin">Barangay Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Hazard Map Zone Management (Admin & BDRRMC) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAddHazard}
          className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            <h3 className="text-lg font-bold text-slate-900">Add Hazard Map Zone</h3>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Zone Title</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={140}
              placeholder="e.g., Purok 4 Drainage Overflow"
              value={hazardTitle}
              onChange={(e) => setHazardTitle(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Type</label>
              <select
                value={hazardType}
                onChange={(e) => setHazardType(e.target.value as HazardType)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold"
              >
                <option value="flood">Flood</option>
                <option value="landslide">Landslide</option>
                <option value="fire">Fire</option>
                <option value="accident">Accident</option>
                <option value="roadblock">Roadblock</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Severity</label>
              <select
                value={hazardSeverity}
                onChange={(e) => setHazardSeverity(e.target.value as HazardSeverity)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold"
              >
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Purok</label>
              <select
                value={hazardPurok}
                onChange={(e) => setHazardPurok(e.target.value as PurokName)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold"
              >
                {PUROK_LIST.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Advisory Notes</label>
            <textarea
              rows={2}
              required
              minLength={3}
              maxLength={500}
              placeholder="Explain safety precautions for this zone..."
              value={hazardDesc}
              onChange={(e) => setHazardDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingHazard}
            className="w-full min-h-[46px] rounded-xl bg-amber-600 text-sm font-bold text-white hover:bg-amber-700 cursor-pointer"
          >
            {savingHazard ? 'Adding Zone...' : 'Add to Barangay Hazard Map'}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-800" />
            <h3 className="text-lg font-bold text-slate-900">Active &amp; Archived Hazard Zones</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {hazards.map((h) => (
              <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{h.title}</p>
                  <p className="text-xs text-slate-600">
                    {h.purok} · {h.hazardType.toUpperCase()} · {h.severity.toUpperCase()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleHazard(h)}
                  className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold border cursor-pointer ${
                    h.active
                      ? 'border-emerald-700 text-emerald-800 bg-emerald-50'
                      : 'border-slate-300 text-slate-600 bg-white'
                  }`}
                >
                  {h.active ? 'Active on Map' : 'Hidden'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
