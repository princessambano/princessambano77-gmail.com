import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Building2, PhoneCall, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { EmergencyHotline, EvacuationCenter, EvacuationStatus, UserRole } from '../types';

interface HotlinesSectionProps {
  hotlines: EmergencyHotline[];
}

export const HotlinesDirectory: React.FC<HotlinesSectionProps> = ({ hotlines }) => {
  const sorted = [...hotlines].sort((a, b) => a.priority - b.priority);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xl font-bold text-slate-900">Emergency Hotlines (Tap to Call)</h3>
        <p className="text-sm text-slate-600">
          Direct 24/7 numbers for Barangay Anahawon and Maramag emergency responders.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {sorted.map((h) => (
          <a
            key={h.id}
            href={`tel:${h.phone.replace(/[^0-9+]/g, '')}`}
            className="flex items-center justify-between gap-4 rounded-2xl bg-white border border-slate-200 p-4 hover:border-emerald-700 transition-colors min-h-[76px]"
          >
            <div className="min-w-0">
              <p className="text-base font-bold text-slate-900 truncate">{h.name}</p>
              <p className="text-xs text-slate-600 truncate">
                {h.agency} · {h.available24x7 ? '24/7' : 'Office Hours'}
              </p>
              <p className="mt-1 text-base font-mono-num font-bold text-emerald-800">{h.phone}</p>
            </div>
            <span className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-emerald-700 text-white shrink-0">
              <PhoneCall className="w-5 h-5" />
            </span>
          </a>
        ))}
      </div>
    </div>
  );
};

interface EvacuationDirectoryProps {
  centers: EvacuationCenter[];
  userRole: UserRole | null;
  userUid: string | null;
}

export const EvacuationDirectory: React.FC<EvacuationDirectoryProps> = ({
  centers,
  userRole,
  userUid,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [occInput, setOccInput] = useState<number>(0);
  const [statusInput, setStatusInput] = useState<EvacuationStatus>('Open');
  const [saving, setSaving] = useState(false);

  const canManage = userRole === 'admin' || userRole === 'bdrrmc';

  const handleSave = async (center: EvacuationCenter) => {
    if (!userUid) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'evacuationCenters', center.id), {
        currentOccupancy: Math.max(0, Math.min(center.capacity, Number(occInput) || 0)),
        status: statusInput,
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `evacuationCenters/${center.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xl font-bold text-slate-900">Evacuation Centers &amp; Capacity</h3>
        <p className="text-sm text-slate-600">
          Verified shelters across Barangay Anahawon with live occupancy counts.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {centers.map((center) => {
          const pct = Math.min(100, Math.round((center.currentOccupancy / center.capacity) * 100));
          const isEditing = editingId === center.id;
          return (
            <div
              key={center.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-800 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-900">{center.name}</h4>
                    <p className="text-xs text-slate-600">
                      {center.purok} · {center.address}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-xs font-bold whitespace-nowrap ${
                    center.status === 'Open'
                      ? 'text-emerald-800'
                      : center.status === 'Standby'
                        ? 'text-blue-800'
                        : 'text-red-700'
                  }`}
                >
                  {center.status}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    Occupancy
                  </span>
                  <span className="font-mono-num">
                    {center.currentOccupancy} / {center.capacity} ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      pct > 85 ? 'bg-red-600' : pct > 50 ? 'bg-amber-500' : 'bg-emerald-700'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <p className="text-xs text-slate-600">
                Facilities: {center.facilities.join(' · ')}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href={`tel:${center.contactNumber.replace(/[^0-9+]/g, '')}`}
                  className="text-xs font-bold text-blue-800 hover:underline"
                >
                  Focal Contact: {center.contactNumber}
                </a>
                {canManage && !isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(center.id);
                      setOccInput(center.currentOccupancy);
                      setStatusInput(center.status);
                    }}
                    className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    Update Capacity
                  </button>
                )}
              </div>

              {isEditing && (
                <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Current Evacuees
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={center.capacity}
                      value={occInput}
                      onChange={(e) => setOccInput(Number(e.target.value))}
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Center Status
                    </label>
                    <select
                      value={statusInput}
                      onChange={(e) => setStatusInput(e.target.value as EvacuationStatus)}
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                    >
                      <option value="Open">Open</option>
                      <option value="Standby">Standby</option>
                      <option value="Full">Full</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                  <div className="col-span-2 flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[40px] flex-1 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave(center)}
                      className="min-h-[40px] flex-1 rounded-lg bg-emerald-700 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      {saving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
