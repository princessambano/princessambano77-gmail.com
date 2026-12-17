import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Backpack, CheckSquare, CloudRain, Edit3, Flame, Square, Waves, Activity } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { DisasterGuide, DisasterTopic, UserRole } from '../types';

interface PreparednessLibraryProps {
  guides: DisasterGuide[];
  userRole: UserRole | null;
  userUid: string | null;
}

const TOPICS: { id: DisasterTopic; label: string; icon: React.ReactNode }[] = [
  { id: 'typhoon', label: 'Typhoon', icon: <CloudRain className="w-5 h-5" /> },
  { id: 'flood', label: 'Flood', icon: <Waves className="w-5 h-5" /> },
  { id: 'earthquake', label: 'Earthquake', icon: <Activity className="w-5 h-5" /> },
  { id: 'fire', label: 'Fire', icon: <Flame className="w-5 h-5" /> },
];

const CHECKLIST_STORAGE_KEY = 'anahawon_gobag_checklist_v1';

export const PreparednessLibrary: React.FC<PreparednessLibraryProps> = ({
  guides,
  userRole,
  userUid,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<DisasterTopic>('typhoon');
  const [phase, setPhase] = useState<'before' | 'during' | 'after' | 'gobag'>('before');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [editing, setEditing] = useState(false);
  const [editSummary, setEditSummary] = useState('');
  const [editBefore, setEditBefore] = useState('');
  const [editDuring, setEditDuring] = useState('');
  const [editAfter, setEditAfter] = useState('');
  const [editGoBag, setEditGoBag] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedItems));
    } catch {
      // ignore storage quota errors
    }
  }, [checkedItems]);

  const currentGuide =
    guides.find((g) => g.hazardType === selectedTopic) || guides[0];

  const canEdit = userRole === 'admin' || userRole === 'bdrrmc';

  const startEditing = () => {
    if (!currentGuide) return;
    setEditSummary(currentGuide.summary);
    setEditBefore(currentGuide.beforeSteps.join('\n'));
    setEditDuring(currentGuide.duringSteps.join('\n'));
    setEditAfter(currentGuide.afterSteps.join('\n'));
    setEditGoBag(currentGuide.goBagItems.join('\n'));
    setEditing(true);
    setSaveMessage('');
  };

  const handleSaveGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGuide || !userUid) return;
    setSaving(true);
    setSaveMessage('');
    const parseLines = (text: string, limit: number) =>
      text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, limit);

    try {
      await setDoc(doc(db, 'disasterGuides', currentGuide.id), {
        hazardType: currentGuide.hazardType,
        title: currentGuide.title.slice(0, 120),
        summary: editSummary.trim().slice(0, 400),
        beforeSteps: parseLines(editBefore, 20),
        duringSteps: parseLines(editDuring, 20),
        afterSteps: parseLines(editAfter, 20),
        goBagItems: parseLines(editGoBag, 30),
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
      setEditing(false);
      setSaveMessage('Disaster guide updated for all Barangay Anahawon residents.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `disasterGuides/${currentGuide.id}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleCheck = (key: string) => {
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (!currentGuide) return null;

  const activeSteps =
    phase === 'before'
      ? currentGuide.beforeSteps
      : phase === 'during'
        ? currentGuide.duringSteps
        : phase === 'after'
          ? currentGuide.afterSteps
          : currentGuide.goBagItems;

  const completedCount = activeSteps.filter(
    (_, idx) => !!checkedItems[`${currentGuide.hazardType}:${phase}:${idx}`]
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Disaster Preparedness Library</h2>
          <p className="text-base text-slate-600 mt-0.5">
            Offline-ready Before, During, and After safety steps plus interactive Go-Bag checklists.
          </p>
        </div>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={startEditing}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <Edit3 className="w-4 h-4 text-emerald-700" />
            Edit Guide (BDRRMC)
          </button>
        )}
      </div>

      {/* Topic Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {TOPICS.map((topic) => {
          const active = selectedTopic === topic.id;
          return (
            <button
              key={topic.id}
              type="button"
              onClick={() => {
                setSelectedTopic(topic.id);
                setEditing(false);
              }}
              className={`min-h-[54px] flex items-center justify-center gap-2.5 rounded-2xl border px-4 text-base font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {topic.icon}
              <span>{topic.label}</span>
            </button>
          );
        })}
      </div>

      {saveMessage && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900">
          {saveMessage}
        </div>
      )}

      {editing ? (
        <form
          onSubmit={handleSaveGuide}
          className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
        >
          <h3 className="text-xl font-bold text-slate-900">Edit {currentGuide.title}</h3>
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">Summary</label>
            <input
              type="text"
              required
              maxLength={400}
              value={editSummary}
              onChange={(e) => setEditSummary(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-4 text-base"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                Before Steps (one per line)
              </label>
              <textarea
                rows={5}
                value={editBefore}
                onChange={(e) => setEditBefore(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                During Steps (one per line)
              </label>
              <textarea
                rows={5}
                value={editDuring}
                onChange={(e) => setEditDuring(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                After Steps (one per line)
              </label>
              <textarea
                rows={5}
                value={editAfter}
                onChange={(e) => setEditAfter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                Go-Bag Checklist (one per line)
              </label>
              <textarea
                rows={5}
                value={editGoBag}
                onChange={(e) => setEditGoBag(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-[48px] px-5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 rounded-xl bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Guide'}
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
          <div>
            <h3 className="text-xl font-bold text-slate-900">{currentGuide.title}</h3>
            <p className="mt-1 text-base text-slate-600 leading-relaxed">{currentGuide.summary}</p>
          </div>

          {/* Phase Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5">
            {(
              [
                { id: 'before', label: 'Before' },
                { id: 'during', label: 'During' },
                { id: 'after', label: 'After' },
                { id: 'gobag', label: 'Go-Bag Checklist' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPhase(tab.id)}
                className={`min-h-[44px] flex-1 rounded-lg px-4 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  phase === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.id === 'gobag' && <Backpack className="w-4 h-4 inline mr-1.5 -mt-0.5" />}
                {tab.label}
              </button>
            ))}
          </div>

          {/* Checklist Progress */}
          <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
            <span>Tap items to check off your family readiness list (saved on this phone)</span>
            <span className="font-mono-num text-emerald-800">
              {completedCount}/{activeSteps.length} Checked
            </span>
          </div>

          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {activeSteps.map((step, idx) => {
              const key = `${currentGuide.hazardType}:${phase}:${idx}`;
              const checked = !!checkedItems[key];
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => toggleCheck(key)}
                    className={`w-full min-h-[56px] flex items-start gap-3.5 p-4 text-left transition-colors cursor-pointer ${
                      checked ? 'bg-emerald-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-6 h-6 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span
                      className={`text-base leading-relaxed ${
                        checked ? 'line-through text-slate-500' : 'text-slate-900 font-medium'
                      }`}
                    >
                      {step}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
