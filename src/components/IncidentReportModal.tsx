import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  EyeOff,
  Flame,
  LocateFixed,
  ShieldAlert,
  Waves,
  Car,
  AlertTriangle,
  HelpCircle,
  X,
} from 'lucide-react';
import { BARANGAY_CENTER, PUROK_COORDINATES } from '../data/barangayDefaults';
import { db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import {
  PUROK_LIST,
  type EvacuationCenter,
  type HazardZone,
  type IncidentType,
  type PurokName,
  type UserProfile,
} from '../types';
import { BarangayMap } from './BarangayMap';

interface IncidentReportModalProps {
  isOpen: boolean;
  initialEmergency?: boolean;
  userUid: string;
  userProfile: UserProfile | null;
  evacuationCenters: EvacuationCenter[];
  hazards: HazardZone[];
  onClose: () => void;
  onSubmitted: (trackingCode: string) => void;
}

const INCIDENT_TYPES: { id: IncidentType; label: string; icon: React.ReactNode }[] = [
  { id: 'fire', label: 'Fire', icon: <Flame className="w-5 h-5" /> },
  { id: 'flood', label: 'Flood', icon: <Waves className="w-5 h-5" /> },
  { id: 'crime', label: 'Crime / Security', icon: <ShieldAlert className="w-5 h-5" /> },
  { id: 'accident', label: 'Accident', icon: <Car className="w-5 h-5" /> },
  { id: 'hazard', label: 'Road / Hazard', icon: <AlertTriangle className="w-5 h-5" /> },
  { id: 'other', label: 'Other', icon: <HelpCircle className="w-5 h-5" /> },
];

async function compressPhotoForSlowNetwork(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 960;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else resolve(file);
        },
        'image/jpeg',
        0.72
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read selected image.'));
    };
    img.src = url;
  });
}

export const IncidentReportModal: React.FC<IncidentReportModalProps> = ({
  isOpen,
  initialEmergency = false,
  userUid,
  userProfile,
  evacuationCenters,
  hazards,
  onClose,
  onSubmitted,
}) => {
  const defaultPurok: PurokName = userProfile?.purok || 'Purok 2';
  const defaultCoords = PUROK_COORDINATES[defaultPurok];

  const [type, setType] = useState<IncidentType>(initialEmergency ? 'fire' : 'hazard');
  const [isEmergency, setIsEmergency] = useState<boolean>(initialEmergency);
  const [description, setDescription] = useState('');
  const [purok, setPurok] = useState<PurokName>(defaultPurok);
  const [locationLabel, setLocationLabel] = useState(defaultCoords.landmark);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: defaultCoords.lat,
    lng: defaultCoords.lng,
  });
  const [incidentDateTime, setIncidentDateTime] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS is not supported by this browser. Tap the map to pin location.');
      return;
    }
    setGpsStatus('Locating GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(5));
        const lng = Number(position.coords.longitude.toFixed(5));
        setCoords({ lat, lng });
        setLocationLabel(`GPS Location (${lat}, ${lng})`);
        setGpsStatus('GPS location captured.');
      },
      () => {
        setCoords({ lat: BARANGAY_CENTER.lat, lng: BARANGAY_CENTER.lng });
        setGpsStatus('Unable to read GPS signal. You can tap the barangay map below to set a pin.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedDesc = description.trim();
    const trimmedLoc = locationLabel.trim();

    if (trimmedDesc.length < 5 || trimmedDesc.length > 1500) {
      setErrorMsg('Please describe the incident (5 to 1,500 characters).');
      return;
    }
    if (trimmedLoc.length < 2 || trimmedLoc.length > 200) {
      setErrorMsg('Please provide a street, landmark, or GPS location.');
      return;
    }

    setSubmitting(true);
    try {
      let photoUrl = '';
      if (photoFile) {
        try {
          const compressed = await compressPhotoForSlowNetwork(photoFile);
          const photoRef = ref(storage, `incidents/${userUid}/${Date.now()}.jpg`);
          await uploadBytes(photoRef, compressed, { contentType: 'image/jpeg' });
          photoUrl = await getDownloadURL(photoRef);
        } catch {
          // Graceful fallback if Firebase Storage rules are not yet enabled in console
          setGpsStatus('Photo upload skipped because Storage permissions are restricted; report saved.');
        }
      }

      const trackingCode = `ANW-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const reporterName = isAnonymous
        ? 'Anonymous Resident'
        : (userProfile?.fullName || 'Anahawon Resident').slice(0, 100);

      const payload: Record<string, unknown> = {
        trackingCode,
        reporterId: userUid,
        reporterName,
        isAnonymous,
        type,
        isEmergency,
        description: trimmedDesc.slice(0, 1500),
        purok,
        locationLabel: trimmedLoc.slice(0, 200),
        lat: coords.lat,
        lng: coords.lng,
        incidentDateTime: incidentDateTime.slice(0, 40),
        status: 'Pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (photoUrl && photoUrl.length <= 2048) {
        payload.photoUrl = photoUrl;
      }

      try {
        await addDoc(collection(db, 'incidents'), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'incidents');
      }

      onSubmitted(trackingCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-white">
          <div>
            <h2 id="report-modal-title" className="text-xl font-bold text-slate-900">
              {isEmergency ? 'Emergency Safety Report' : 'Submit Incident Report'}
            </h2>
            <p className="text-sm text-slate-600">
              Sent directly to Barangay Anahawon Operations &amp; Tanod Desk
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report form"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Emergency Priority Toggle */}
          <label className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50/70 p-4 cursor-pointer">
            <div>
              <span className="text-base font-bold text-red-900 block">
                Immediate Life / Property Emergency
              </span>
              <span className="text-sm text-red-800">
                Flags your report at top priority for Tanod &amp; BDRRMC dispatch.
              </span>
            </div>
            <input
              type="checkbox"
              checked={isEmergency}
              onChange={(e) => setIsEmergency(e.target.checked)}
              className="h-6 w-6 rounded border-red-400 text-red-600 focus:ring-red-600"
            />
          </label>

          {/* Incident Type Grid */}
          <div>
            <span className="block text-sm font-bold text-slate-900 mb-2.5">
              1. Incident Type
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {INCIDENT_TYPES.map((item) => {
                const active = type === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setType(item.id)}
                    className={`min-h-[54px] flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="inc-desc" className="block text-sm font-bold text-slate-900 mb-1.5">
              2. What happened? (Required)
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              required
              minLength={5}
              maxLength={1500}
              placeholder="Describe the situation, number of people affected, or immediate hazards..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3.5 text-base text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          {/* Purok, Landmark & DateTime */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inc-purok" className="block text-sm font-bold text-slate-900 mb-1.5">
                3. Purok / Zone
              </label>
              <select
                id="inc-purok"
                value={purok}
                onChange={(e) => {
                  const nextPurok = e.target.value as PurokName;
                  setPurok(nextPurok);
                  const preset = PUROK_COORDINATES[nextPurok];
                  setCoords({ lat: preset.lat, lng: preset.lng });
                  setLocationLabel(preset.landmark);
                }}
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
              <label htmlFor="inc-dt" className="block text-sm font-bold text-slate-900 mb-1.5">
                Date &amp; Time Observed
              </label>
              <input
                id="inc-dt"
                type="datetime-local"
                required
                value={incidentDateTime}
                onChange={(e) => setIncidentDateTime(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          {/* Location Landmark + GPS Button */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="inc-loc" className="text-sm font-bold text-slate-900">
                4. Exact Street / Landmark or Pin on Map
              </label>
              <button
                type="button"
                onClick={handleUseGPS}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-blue-800 px-3.5 text-xs font-bold text-white hover:bg-blue-900 cursor-pointer"
              >
                <LocateFixed className="w-4 h-4" />
                Use My GPS
              </button>
            </div>
            <input
              id="inc-loc"
              type="text"
              required
              minLength={2}
              maxLength={200}
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder="Near Barangay Hall, bridge, or house landmark"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-emerald-700 focus:outline-none"
            />
            {gpsStatus && <p className="mt-1.5 text-xs font-medium text-blue-800">{gpsStatus}</p>}
            <p className="mt-1 text-xs font-mono-num text-slate-500">
              Pinned coordinates: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </p>
            <div className="mt-3">
              <BarangayMap
                interactivePicker
                heightClass="h-[240px]"
                evacuationCenters={evacuationCenters}
                hazards={hazards}
                pinLocation={coords}
                onSelectLocation={(picked) => {
                  setCoords({ lat: picked.lat, lng: picked.lng });
                  if (picked.purok) setPurok(picked.purok);
                  setGpsStatus(`Map pin placed near ${picked.purok || purok}.`);
                }}
              />
            </div>
          </div>

          {/* Photo Upload (Compressed for low-end phones) */}
          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              5. Photo Evidence (Optional · Auto-compressed for fast upload)
            </label>
            <label className="flex items-center justify-center gap-3 min-h-[56px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
              <Camera className="w-5 h-5 text-emerald-700" />
              <span>{photoFile ? `Selected: ${photoFile.name}` : 'Take Photo or Choose Image'}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoSelect}
                className="sr-only"
              />
            </label>
            {photoPreview && (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={photoPreview}
                  alt="Incident upload preview"
                  className="h-20 w-24 object-cover rounded-xl border border-slate-200"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoFile(null);
                    setPhotoPreview('');
                  }}
                  className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Remove Photo
                </button>
              </div>
            )}
          </div>

          {/* Anonymous Reporting Option */}
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="mt-1 h-5 w-5 rounded border-slate-400 text-emerald-700 focus:ring-emerald-700"
            />
            <div>
              <span className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                <EyeOff className="w-4 h-4 text-slate-600" />
                Submit Anonymously
              </span>
              <span className="block text-xs text-slate-600 mt-0.5">
                Your name will be hidden as &ldquo;Anonymous Resident&rdquo; on dispatcher logs while
                still letting you track report updates privately.
              </span>
            </div>
          </label>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 p-4 text-sm font-medium text-red-900">
              <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[52px] flex-1 rounded-xl border border-slate-300 bg-white px-6 text-base font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`min-h-[52px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-white transition-colors disabled:opacity-60 cursor-pointer ${
                isEmergency ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>{submitting ? 'Sending Report...' : 'Submit Report'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
