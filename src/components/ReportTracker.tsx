import React, { useMemo, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  Filter,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  INCIDENT_STATUS_STEPS,
  PUROK_LIST,
  type IncidentReport,
  type IncidentStatus,
  type ResponderDirectoryEntry,
  type UserRole,
} from '../types';

interface ReportTrackerProps {
  incidents: IncidentReport[];
  responders: ResponderDirectoryEntry[];
  userRole: UserRole;
  userUid: string;
  onNewReport: () => void;
}

function getStatusTextClass(status: IncidentStatus): string {
  switch (status) {
    case 'Pending':
      return 'text-amber-800 font-bold';
    case 'Verified':
      return 'text-blue-800 font-bold';
    case 'Assigned':
      return 'text-indigo-800 font-bold';
    case 'In Progress':
      return 'text-orange-800 font-bold';
    case 'Resolved':
      return 'text-emerald-800 font-bold';
  }
}

export const ReportTracker: React.FC<ReportTrackerProps> = ({
  incidents,
  responders,
  userRole,
  userUid,
  onNewReport,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | IncidentStatus>('All');
  const [purokFilter, setPurokFilter] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [remarksInput, setRemarksInput] = useState('');
  const [assigneeUid, setAssigneeUid] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const filteredIncidents = useMemo(() => {
    return incidents.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (purokFilter !== 'All' && item.purok !== purokFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hit =
          item.trackingCode.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.locationLabel.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [incidents, statusFilter, purokFilter, searchTerm]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedId) || null,
    [incidents, selectedId]
  );

  const sendNotification = async (
    recipientUid: string,
    title: string,
    message: string,
    type: 'report_update' | 'assignment',
    relatedId: string
  ) => {
    try {
      await addDoc(collection(db, 'notifications'), {
        recipientUid,
        title: title.slice(0, 140),
        message: message.slice(0, 500),
        type,
        relatedId,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Best-effort notification dispatch
    }
  };

  const handleUpdateIncident = async (
    incident: IncidentReport,
    nextStatus: IncidentStatus,
    customAssigneeUid?: string
  ) => {
    setSavingId(incident.id);
    setFeedback('');
    try {
      const updatePayload: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };

      const trimmedRemarks = remarksInput.trim();
      if (trimmedRemarks) {
        updatePayload.remarks = trimmedRemarks.slice(0, 1000);
      }

      const targetUid = customAssigneeUid ?? assigneeUid;
      if (nextStatus === 'Assigned' && targetUid && (userRole === 'admin' || userRole === 'bdrrmc')) {
        const targetResp = responders.find((r) => r.uid === targetUid);
        updatePayload.assignedToUid = targetUid;
        updatePayload.assignedToName = targetResp?.fullName || 'Barangay Responder';
      }

      try {
        await updateDoc(doc(db, 'incidents', incident.id), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `incidents/${incident.id}`);
      }

      await sendNotification(
        incident.reporterId,
        `Report ${incident.trackingCode}: ${nextStatus}`,
        trimmedRemarks
          ? `Your ${incident.type} report status is now ${nextStatus}. Remarks: ${trimmedRemarks}`
          : `Your ${incident.type} report in ${incident.purok} has been updated to ${nextStatus}.`,
        'report_update',
        incident.id
      );

      if (nextStatus === 'Assigned' && targetUid && targetUid !== userUid) {
        await sendNotification(
          targetUid,
          `Assigned: ${incident.trackingCode} (${incident.purok})`,
          `You were assigned a ${incident.type} report at ${incident.locationLabel}.`,
          'assignment',
          incident.id
        );
      }

      setRemarksInput('');
      setFeedback(`Updated ${incident.trackingCode} to ${nextStatus}.`);
    } finally {
      setSavingId(null);
    }
  };

  const handlePublishHazardFromIncident = async (incident: IncidentReport) => {
    setSavingId(incident.id);
    setFeedback('');
    try {
      const hazardType =
        incident.type === 'flood' ||
        incident.type === 'fire' ||
        incident.type === 'crime' ||
        incident.type === 'accident'
          ? incident.type
          : 'other';

      await addDoc(collection(db, 'hazards'), {
        title: `${incident.type.toUpperCase()} Alert (${incident.purok})`.slice(0, 140),
        hazardType,
        severity: incident.isEmergency ? 'high' : 'moderate',
        purok: incident.purok,
        description: incident.description.slice(0, 500),
        lat: incident.lat,
        lng: incident.lng,
        radiusMeters: 150,
        active: true,
        sourceIncidentId: incident.id,
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Published ${incident.trackingCode} to the Barangay Hazard Map.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'hazards');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {userRole === 'resident'
              ? 'My Submitted Reports'
              : userRole === 'responder'
                ? 'Assigned Tanod / Responder Queue'
                : 'Barangay Incident Command Queue'}
          </h2>
          <p className="text-base text-slate-600 mt-0.5">
            Track live report progress from submission to resolution.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewReport}
          className="min-h-[48px] inline-flex items-center justify-center rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          + New Incident Report
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search tracking code (e.g. ANW-2026), location, or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 pl-11 pr-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              value={purokFilter}
              onChange={(e) => setPurokFilter(e.target.value)}
              aria-label="Filter reports by Purok"
              className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 focus:border-emerald-700 focus:outline-none"
            >
              <option value="All">All Puroks (1–7)</option>
              {PUROK_LIST.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {(['All', ...INCIDENT_STATUS_STEPS] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-blue-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {/* List + Detail Split */}
      {filteredIncidents.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
          <Clock className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="mt-3 text-lg font-bold text-slate-900">No incident reports found</h3>
          <p className="mt-1 text-base text-slate-600">
            {userRole === 'responder'
              ? 'No incidents are currently assigned to you.'
              : 'Submitted reports matching your filters will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Reports List */}
          <div className="lg:col-span-6 space-y-3">
            {filteredIncidents.map((inc) => {
              const isSelected = selectedIncident?.id === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(inc.id);
                    setRemarksInput(inc.remarks || '');
                    setAssigneeUid(inc.assignedToUid || '');
                  }}
                  className={`w-full text-left rounded-2xl border p-5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/50 border-emerald-700'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="font-mono-num font-bold text-slate-900">
                      {inc.trackingCode}
                      {inc.isEmergency ? ' · EMERGENCY' : ''}
                    </span>
                    <span className={getStatusTextClass(inc.status)}>{inc.status}</span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-slate-900 capitalize">
                    {inc.type} Incident
                  </h3>
                  <p className="mt-1 text-sm text-slate-700 line-clamp-2">{inc.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{inc.purok}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[200px]">{inc.locationLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{inc.reporterName}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Report Detail & Workflow Actions */}
          <div className="lg:col-span-6">
            {selectedIncident ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-mono-num font-bold text-slate-500">
                      {selectedIncident.trackingCode} · {selectedIncident.purok}
                    </p>
                    <h3 className="text-xl font-bold text-slate-900 capitalize mt-1">
                      {selectedIncident.type} Report
                    </h3>
                  </div>
                  <span className={`text-sm ${getStatusTextClass(selectedIncident.status)}`}>
                    {selectedIncident.status}
                  </span>
                </div>

                {/* 5-Stage Status Progress Bar */}
                <div>
                  <p className="text-xs font-bold text-slate-700 mb-3">Report Tracking Progress</p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {INCIDENT_STATUS_STEPS.map((step, idx) => {
                      const activeIdx = INCIDENT_STATUS_STEPS.indexOf(selectedIncident.status);
                      const completed = idx <= activeIdx;
                      return (
                        <div key={step} className="text-center">
                          <div
                            className={`h-2.5 rounded-full ${
                              completed ? 'bg-emerald-700' : 'bg-slate-200'
                            }`}
                          />
                          <span
                            className={`mt-1.5 block text-[11px] leading-tight ${
                              completed ? 'font-bold text-emerald-900' : 'text-slate-500'
                            }`}
                          >
                            {step}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 text-sm text-slate-700">
                  <p className="text-base text-slate-900 leading-relaxed">
                    {selectedIncident.description}
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-600">
                    <MapPin className="w-4 h-4 shrink-0 text-emerald-700" />
                    <span>
                      {selectedIncident.locationLabel} ({selectedIncident.lat.toFixed(4)},{' '}
                      {selectedIncident.lng.toFixed(4)})
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Reported by: <strong>{selectedIncident.reporterName}</strong> · Observed:{' '}
                    {selectedIncident.incidentDateTime.replace('T', ' ')}
                  </p>
                  {selectedIncident.assignedToName && (
                    <p className="text-xs font-semibold text-blue-800">
                      Assigned Responder: {selectedIncident.assignedToName}
                    </p>
                  )}
                  {selectedIncident.remarks && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-800">
                      <span className="font-bold">Official Remarks:</span> {selectedIncident.remarks}
                    </div>
                  )}
                </div>

                {selectedIncident.photoUrl && (
                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-1.5">Attached Photo</p>
                    <img
                      src={selectedIncident.photoUrl}
                      alt="Submitted incident evidence"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-60 object-cover rounded-xl border border-slate-200"
                    />
                  </div>
                )}

                {/* Role-Based Action Controls */}
                {(userRole === 'admin' ||
                  userRole === 'bdrrmc' ||
                  (userRole === 'responder' &&
                    selectedIncident.assignedToUid === userUid &&
                    selectedIncident.status !== 'Resolved')) && (
                  <div className="border-t border-slate-200 pt-5 space-y-4">
                    <h4 className="text-base font-bold text-slate-900">
                      Update Report Status &amp; Remarks
                    </h4>

                    <div>
                      <label
                        htmlFor="action-remarks"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Dispatcher / Responder Remarks
                      </label>
                      <textarea
                        id="action-remarks"
                        rows={2}
                        maxLength={1000}
                        placeholder="Add verification notes, dispatch details, or resolution summary..."
                        value={remarksInput}
                        onChange={(e) => setRemarksInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>

                    {(userRole === 'admin' || userRole === 'bdrrmc') && (
                      <div>
                        <label
                          htmlFor="assign-responder"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Assign Tanod / Responder
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            id="assign-responder"
                            value={assigneeUid}
                            onChange={(e) => setAssigneeUid(e.target.value)}
                            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                          >
                            <option value="">Select Responder...</option>
                            {responders.map((r) => (
                              <option key={r.uid} value={r.uid}>
                                {r.fullName} ({r.role} · {r.purok})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!assigneeUid || savingId === selectedIncident.id}
                            onClick={() => handleUpdateIncident(selectedIncident, 'Assigned')}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-800 px-4 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50 cursor-pointer"
                          >
                            <UserCheck className="w-4 h-4" />
                            Assign
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {(userRole === 'admin' || userRole === 'bdrrmc') && (
                        <button
                          type="button"
                          disabled={savingId === selectedIncident.id}
                          onClick={() => handleUpdateIncident(selectedIncident, 'Verified')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-blue-800 bg-white px-4 text-sm font-bold text-blue-800 hover:bg-blue-50 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          Verify
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingId === selectedIncident.id}
                        onClick={() => handleUpdateIncident(selectedIncident, 'In Progress')}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700 cursor-pointer"
                      >
                        <Wrench className="w-4 h-4" />
                        Mark In Progress
                      </button>
                      <button
                        type="button"
                        disabled={savingId === selectedIncident.id}
                        onClick={() => handleUpdateIncident(selectedIncident, 'Resolved')}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Mark Resolved
                      </button>
                      {(userRole === 'admin' || userRole === 'bdrrmc') && (
                        <button
                          type="button"
                          disabled={savingId === selectedIncident.id}
                          onClick={() => handlePublishHazardFromIncident(selectedIncident)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <MapPin className="w-4 h-4 text-red-600" />
                          Pin on Hazard Map
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-slate-600">
                Select a report on the left to inspect its 5-stage tracking timeline and remarks.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
