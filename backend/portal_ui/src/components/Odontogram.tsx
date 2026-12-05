import React, { useState } from 'react';
import type { DentalChartEntry, ToothCondition } from '../types';

interface OdontogramProps {
  entries: DentalChartEntry[];
  readOnly?: boolean;
  onSaveTooth?: (toothNumber: number, condition: ToothCondition, surface: string, notes: string) => Promise<void>;
}

const CONDITION_META: Record<
  ToothCondition,
  { label: string; short: string; fill: string; stroke: string; textClass: string }
> = {
  healthy: {
    label: 'Healthy',
    short: 'H',
    fill: '#FFFFFF',
    stroke: '#CBD5E1',
    textClass: 'text-slate-700',
  },
  caries: {
    label: 'Caries / Decay',
    short: 'C',
    fill: '#FEE2E2',
    stroke: '#DC2626',
    textClass: 'text-red-700',
  },
  filled: {
    label: 'Composite / Filled',
    short: 'F',
    fill: '#DBEAFE',
    stroke: '#2563EB',
    textClass: 'text-blue-700',
  },
  crown: {
    label: 'Crown',
    short: 'CR',
    fill: '#FEF3C7',
    stroke: '#D97706',
    textClass: 'text-amber-800',
  },
  root_canal: {
    label: 'Root Canal',
    short: 'RCT',
    fill: '#FCE7F3',
    stroke: '#DB2777',
    textClass: 'text-pink-700',
  },
  missing: {
    label: 'Missing',
    short: 'X',
    fill: '#F1F5F9',
    stroke: '#94A3B8',
    textClass: 'text-slate-500',
  },
  implant: {
    label: 'Implant',
    short: 'IMP',
    fill: '#D1FAE5',
    stroke: '#059669',
    textClass: 'text-emerald-800',
  },
  bridge: {
    label: 'Bridge',
    short: 'BR',
    fill: '#E0E7FF',
    stroke: '#4F46E5',
    textClass: 'text-indigo-700',
  },
  extraction_needed: {
    label: 'Extraction Needed',
    short: 'EXT',
    fill: '#FFEDD5',
    stroke: '#EA580C',
    textClass: 'text-orange-700',
  },
};

const UPPER_TEETH = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
const LOWER_TEETH = [32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17];

export const Odontogram: React.FC<OdontogramProps> = ({ entries, readOnly = false, onSaveTooth }) => {
  const [selectedTooth, setSelectedTooth] = useState<number>(14);
  const entryMap = new Map<number, DentalChartEntry>();
  for (const e of entries) {
    entryMap.set(e.tooth_number, e);
  }

  const current = entryMap.get(selectedTooth);
  const [condition, setCondition] = useState<ToothCondition>(current?.condition ?? 'healthy');
  const [surface, setSurface] = useState<string>(current?.surface ?? '');
  const [notes, setNotes] = useState<string>(current?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const selectTooth = (toothNum: number) => {
    setSelectedTooth(toothNum);
    const existing = entryMap.get(toothNum);
    setCondition(existing?.condition ?? 'healthy');
    setSurface(existing?.surface ?? '');
    setNotes(existing?.notes ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveTooth || readOnly) return;
    setSaving(true);
    try {
      await onSaveTooth(selectedTooth, condition, surface, notes);
    } finally {
      setSaving(false);
    }
  };

  const renderToothButton = (toothNum: number, isUpper: boolean) => {
    const entry = entryMap.get(toothNum);
    const cond: ToothCondition = entry?.condition ?? 'healthy';
    const meta = CONDITION_META[cond];
    const isSelected = selectedTooth === toothNum;
    const isMolar = [1, 2, 3, 14, 15, 16, 17, 18, 19, 30, 31, 32].includes(toothNum);

    return (
      <button
        key={toothNum}
        type="button"
        onClick={() => selectTooth(toothNum)}
        title={`Tooth #${toothNum}: ${meta.label}`}
        className={`group flex flex-col items-center p-1.5 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500 ${
          isSelected
            ? 'border-yellow-500 bg-yellow-50'
            : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
        }`}
      >
        {isUpper && (
          <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums mb-1">
            {toothNum}
          </span>
        )}
        <svg
          width={isMolar ? 34 : 28}
          height={42}
          viewBox="0 0 36 44"
          className="shrink-0"
          aria-hidden="true"
        >
          {isUpper ? (
            <path
              d="M9,4 C9,1 14,1 16,12 L20,12 C22,1 27,1 27,4 L29,22 C31,32 27,40 18,40 C9,40 5,32 7,22 Z"
              fill={meta.fill}
              stroke={isSelected ? '#CA8A04' : meta.stroke}
              strokeWidth={isSelected ? 2.2 : 1.5}
            />
          ) : (
            <path
              d="M7,22 C5,12 9,4 18,4 C27,4 31,12 29,22 L27,40 C27,43 22,43 20,32 L16,32 C14,43 9,43 9,40 Z"
              fill={meta.fill}
              stroke={isSelected ? '#CA8A04' : meta.stroke}
              strokeWidth={isSelected ? 2.2 : 1.5}
            />
          )}
          {cond === 'missing' && (
            <path d="M10,12 L26,32 M26,12 L10,32" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />
          )}
          {cond === 'implant' && (
            <path d="M14,14 H22 M14,19 H22 M14,24 H22 M18,10 V28" stroke="#059669" strokeWidth="1.6" strokeLinecap="round" />
          )}
          {cond === 'root_canal' && (
            <path d="M15,8 L18,30 L21,8" fill="none" stroke="#DB2777" strokeWidth="1.8" strokeLinecap="round" />
          )}
        </svg>
        <span className={`font-mono text-[10px] font-semibold mt-0.5 ${meta.textClass}`}>
          {meta.short}
        </span>
        {!isUpper && (
          <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums mt-0.5">
            {toothNum}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              32-Tooth Universal Odontogram
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Upper Arch (1–16) · Lower Arch (32–17) · Click any tooth to inspect or update clinical status
            </p>
          </div>
          <div className="font-mono text-xs text-slate-600 tabular-nums">
            Selected: Tooth #{selectedTooth}
          </div>
        </div>

        <div className="min-w-[680px] space-y-4">
          {/* Upper Arch */}
          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium mb-1 px-2">
              <span>Maxillary Right (Q1)</span>
              <span>Maxillary Left (Q2)</span>
            </div>
            <div className="grid grid-cols-16 gap-1">
              {UPPER_TEETH.map((t) => renderToothButton(t, true))}
            </div>
          </div>

          <div className="border-t border-dashed border-slate-200 my-2" />

          {/* Lower Arch */}
          <div>
            <div className="grid grid-cols-16 gap-1">
              {LOWER_TEETH.map((t) => renderToothButton(t, false))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium mt-1 px-2">
              <span>Mandibular Right (Q4)</span>
              <span>Mandibular Left (Q3)</span>
            </div>
          </div>
        </div>

        {/* Explicit Condition Legend */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
          {(Object.entries(CONDITION_META) as [ToothCondition, (typeof CONDITION_META)[ToothCondition]][]).map(
            ([key, info]) => (
              <div key={key} className="flex items-center gap-1.5">
                <span
                  className="inline-block w-3 h-3 rounded-sm border"
                  style={{ backgroundColor: info.fill, borderColor: info.stroke }}
                />
                <span className="font-mono text-[11px] font-medium text-slate-700">{info.short}</span>
                <span className="text-slate-500">{info.label}</span>
              </div>
            )
          )}
        </div>
      </div>

      {/* Selected Tooth Detail / Editor */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Tooth #{selectedTooth} Clinical Record
            </h4>
            <p className="text-xs text-slate-500">
              {current
                ? `Last updated by ${current.updated_by} · ${current.updated_at}`
                : 'No abnormal findings recorded (Healthy)'}
            </p>
          </div>
          <span className={`text-xs font-medium ${CONDITION_META[current?.condition ?? 'healthy'].textClass}`}>
            {CONDITION_META[current?.condition ?? 'healthy'].label}
          </span>
        </div>

        {readOnly ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">Recorded Condition</span>
              <span className="font-medium text-slate-900">
                {CONDITION_META[current?.condition ?? 'healthy'].label}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Affected Surface</span>
              <span className="font-medium text-slate-900">{current?.surface || 'N/A'}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Clinical Notes</span>
              <span className="text-slate-700">{current?.notes || 'No clinical notes recorded.'}</span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ToothCondition)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-yellow-500 focus:outline-none"
              >
                {(Object.entries(CONDITION_META) as [ToothCondition, (typeof CONDITION_META)[ToothCondition]][]).map(
                  ([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Surface (M/D/O/B/L)</label>
              <input
                type="text"
                value={surface}
                onChange={(e) => setSurface(e.target.value)}
                placeholder="e.g. DO, MO, Full"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-yellow-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observations or treatment planned"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-yellow-500 focus:outline-none"
              />
            </div>
            <div>
              <button
                type="submit"
                disabled={saving}
                className="w-full px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? 'Saving...' : `Save Tooth #${selectedTooth}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
