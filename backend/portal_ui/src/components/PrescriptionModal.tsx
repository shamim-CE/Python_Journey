import React from 'react';
import { Printer, Download, X } from 'lucide-react';
import type { MedicationItem, Prescription } from '../types';

interface PrescriptionModalProps {
  prescription: Prescription | null;
  onClose: () => void;
}

export const PrescriptionModal: React.FC<PrescriptionModalProps> = ({ prescription, onClose }) => {
  if (!prescription) return null;

  let meds: MedicationItem[] = [];
  try {
    meds = JSON.parse(prescription.medications_json) as MedicationItem[];
  } catch {
    meds = [];
  }

  const handleDownloadTxt = () => {
    const lines = [
      "SMILE 'N SHINE DENTAL CLINIC — DIGITAL PRESCRIPTION",
      '420 Harborview Ave, Suite 300, Seattle, WA 98101 | Tel: (206) 555-0100',
      '----------------------------------------------------------------------',
      `Prescription ID: RX-${prescription.id}`,
      `Issued Date:     ${prescription.issued_date}`,
      `Valid Until:     ${prescription.valid_until || 'Standard Course'}`,
      `Patient:         ${prescription.patient_name || 'Patient'} (${prescription.patient_mrn || ''})`,
      `Prescriber:      ${prescription.dentist_name || 'Attending Dentist'} (License: ${prescription.dentist_license || 'WA-DEN'})`,
      `Diagnosis:       ${prescription.diagnosis}`,
      '',
      'MEDICATIONS:',
      ...meds.map((m, idx) => `${idx + 1}. ${m.name} — ${m.dosage} | ${m.frequency} | ${m.duration}`),
      '',
      `Clinical Instructions: ${prescription.instructions}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prescription_rx_${prescription.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 shadow-lg">
        <div className="flex items-start justify-between pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-mono text-yellow-700">SMILE 'N SHINE · RX-{prescription.id}</p>
            <h3 className="text-xl font-bold text-slate-900 mt-1">Digital Prescription</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prescription"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 no-print"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 py-4 border-b border-slate-100 text-sm">
          <div>
            <span className="text-xs text-slate-500 block">Patient</span>
            <span className="font-semibold text-slate-900">{prescription.patient_name}</span>
            <span className="block font-mono text-xs text-slate-500">{prescription.patient_mrn}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Prescribing Clinician</span>
            <span className="font-semibold text-slate-900">{prescription.dentist_name}</span>
            <span className="block font-mono text-xs text-slate-500">License {prescription.dentist_license}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Issued Date</span>
            <span className="font-mono text-slate-800 tabular-nums">{prescription.issued_date}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Diagnosis</span>
            <span className="text-slate-800 font-medium">{prescription.diagnosis}</span>
          </div>
        </div>

        <div className="py-4">
          <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Prescribed Medications
          </h4>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Medication</th>
                  <th className="py-2.5 px-3 font-medium">Dosage</th>
                  <th className="py-2.5 px-3 font-medium">Frequency</th>
                  <th className="py-2.5 px-3 font-medium">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meds.map((m, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{m.name}</td>
                    <td className="py-2.5 px-3 text-slate-700">{m.dosage}</td>
                    <td className="py-2.5 px-3 text-slate-700">{m.frequency}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600">{m.duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {prescription.instructions && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-sm text-slate-700 mb-5">
            <span className="font-semibold text-slate-900 block text-xs mb-1">Clinical Instructions</span>
            {prescription.instructions}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 no-print">
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download Copy
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print Prescription
          </button>
        </div>
      </div>
    </div>
  );
};
