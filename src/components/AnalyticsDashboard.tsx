import React, { useMemo } from 'react';
import { jsPDF } from 'jspdf';
import { BarChart3, Download, FileText } from 'lucide-react';
import { PUROK_LIST, type IncidentReport, type IncidentType } from '../types';

interface AnalyticsDashboardProps {
  incidents: IncidentReport[];
}

const TYPE_LABELS: { id: IncidentType; label: string; color: string }[] = [
  { id: 'fire', label: 'Fire', color: '#DC2626' },
  { id: 'flood', label: 'Flood', color: '#0284C7' },
  { id: 'crime', label: 'Crime', color: '#7C3AED' },
  { id: 'accident', label: 'Accident', color: '#D97706' },
  { id: 'hazard', label: 'Hazard', color: '#0B6E4F' },
  { id: 'other', label: 'Other', color: '#475569' },
];

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ incidents }) => {
  const byType = useMemo(() => {
    const counts: Record<IncidentType, number> = {
      fire: 0,
      flood: 0,
      crime: 0,
      accident: 0,
      hazard: 0,
      other: 0,
    };
    incidents.forEach((i) => {
      counts[i.type] = (counts[i.type] || 0) + 1;
    });
    return TYPE_LABELS.map((t) => ({ ...t, count: counts[t.id] }));
  }, [incidents]);

  const byPurok = useMemo(() => {
    return PUROK_LIST.map((purok) => ({
      purok,
      count: incidents.filter((i) => i.purok === purok).length,
    }));
  }, [incidents]);

  const byMonth = useMemo(() => {
    const map = new Map<string, number>();
    incidents.forEach((inc) => {
      const ym = inc.incidentDateTime ? inc.incidentDateTime.slice(0, 7) : 'Unknown';
      map.set(ym, (map.get(ym) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, count]) => ({ month, count }));
  }, [incidents]);

  const resolvedCount = incidents.filter((i) => i.status === 'Resolved').length;
  const maxType = Math.max(1, ...byType.map((x) => x.count));
  const maxPurok = Math.max(1, ...byPurok.map((x) => x.count));
  const maxMonth = Math.max(1, ...byMonth.map((x) => x.count));

  const exportCsv = () => {
    const headers = [
      'Tracking Code',
      'Type',
      'Emergency',
      'Status',
      'Purok',
      'Location',
      'Date Observed',
      'Reporter',
      'Assigned Responder',
      'Description',
    ];
    const escapeCell = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = incidents.map((i) =>
      [
        i.trackingCode,
        i.type,
        i.isEmergency ? 'YES' : 'NO',
        i.status,
        i.purok,
        i.locationLabel,
        i.incidentDateTime,
        i.reporterName,
        i.assignedToName || 'Unassigned',
        i.description,
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anahawon-incidents-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Anahawon SafeCommunity — Incident Analytics Report', 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Barangay Anahawon, Maramag, Bukidnon | Generated: ${new Date().toLocaleString()}`,
      14,
      25
    );
    doc.text(
      `Total Reports: ${incidents.length} | Resolved: ${resolvedCount} | Active: ${incidents.length - resolvedCount}`,
      14,
      32
    );

    let y = 44;
    doc.setFontSize(12);
    doc.text('Incidents by Type', 14, y);
    y += 7;
    doc.setFontSize(10);
    byType.forEach((t) => {
      doc.text(`${t.label}: ${t.count}`, 18, y);
      y += 6;
    });

    y += 4;
    doc.setFontSize(12);
    doc.text('Incidents by Purok / Zone', 14, y);
    y += 7;
    doc.setFontSize(10);
    byPurok.forEach((p) => {
      doc.text(`${p.purok}: ${p.count}`, 18, y);
      y += 6;
    });

    y += 6;
    doc.setFontSize(12);
    doc.text('Recent Reports Summary', 14, y);
    y += 7;
    doc.setFontSize(9);
    incidents.slice(0, 15).forEach((inc) => {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
      const line = `${inc.trackingCode} | ${inc.type.toUpperCase()} | ${inc.purok} | ${inc.status} | ${inc.locationLabel.slice(0, 38)}`;
      doc.text(line, 14, y);
      y += 6;
    });

    doc.save(`anahawon-safety-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Safety Analytics &amp; Reports</h2>
          <p className="text-base text-slate-600 mt-0.5">
            Incident breakdown by type, month, and Purok with CSV and PDF export.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={exportCsv}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={exportPdf}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-800 px-4 text-sm font-bold text-white hover:bg-blue-900 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500">Total Reports</p>
          <p className="mt-1 text-3xl font-bold font-mono-num text-slate-900">{incidents.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500">Resolved</p>
          <p className="mt-1 text-3xl font-bold font-mono-num text-emerald-700">{resolvedCount}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500">Active / Open</p>
          <p className="mt-1 text-3xl font-bold font-mono-num text-amber-700">
            {incidents.length - resolvedCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500">Emergency Flagged</p>
          <p className="mt-1 text-3xl font-bold font-mono-num text-red-700">
            {incidents.filter((i) => i.isEmergency).length}
          </p>
        </div>
      </div>

      {incidents.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
          <BarChart3 className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="mt-3 text-lg font-bold text-slate-900">No incident data to chart yet</h3>
          <p className="mt-1 text-sm text-slate-600">
            Charts will populate automatically as incident reports are recorded.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* By Type */}
          <div className="rounded-2xl bg-white border border-slate-200 p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4">Incidents by Type</h3>
            <div className="space-y-3">
              {byType.map((item) => (
                <div key={item.id}>
                  <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                    <span>{item.label}</span>
                    <span className="font-mono-num font-bold text-slate-900">{item.count}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(item.count / maxType) * 100}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* By Purok */}
          <div className="rounded-2xl bg-white border border-slate-200 p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4">Incidents by Purok / Zone</h3>
            <div className="space-y-3">
              {byPurok.map((item) => (
                <div key={item.purok}>
                  <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                    <span>{item.purok}</span>
                    <span className="font-mono-num font-bold text-slate-900">{item.count}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-800"
                      style={{ width: `${(item.count / maxPurok) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* By Month */}
          <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between">
            <h3 className="text-base font-bold text-slate-900 mb-4">Monthly Trend</h3>
            <div className="flex items-end justify-between gap-2 h-48 pt-6 border-b border-slate-200">
              {byMonth.map((m) => {
                const hPct = Math.max(8, Math.round((m.count / maxMonth) * 100));
                return (
                  <div key={m.month} className="flex-1 flex flex-col items-center justify-end h-full">
                    <span className="text-xs font-mono-num font-bold text-slate-800 mb-1">
                      {m.count}
                    </span>
                    <div
                      className="w-full max-w-[38px] rounded-t-lg bg-emerald-700"
                      style={{ height: `${hPct}%` }}
                    />
                    <span className="mt-2 text-[11px] font-mono-num text-slate-600 truncate">
                      {m.month}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
