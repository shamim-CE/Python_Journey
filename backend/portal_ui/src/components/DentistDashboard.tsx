import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Users,
  ClipboardPlus,
  Grid2x2Check,
  Stethoscope,
  Pill,
  CalendarPlus,
  Globe,
  LogOut,
  Search,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Odontogram } from './Odontogram';
import { PrescriptionModal } from './PrescriptionModal';
import type {
  Appointment,
  AuthUser,
  DentalChartEntry,
  Dentist,
  MedicalRecord,
  MedicationItem,
  Patient,
  PatientDocument,
  Prescription,
  Service,
  ToothCondition,
  Treatment,
} from '../types';

interface DentistDashboardProps {
  user: AuthUser;
  onViewPublic: () => void;
  onLogout: () => void;
}

type DentistTab =
  | 'schedule'
  | 'patients'
  | 'examination'
  | 'odontogram'
  | 'treatments'
  | 'prescriptions'
  | 'followup';

interface DentistDashPayload {
  dentist: Dentist | null;
  appointments: Appointment[];
  patients: Patient[];
  services: Service[];
  treatments: Treatment[];
  prescriptions: Prescription[];
}

interface PatientFullPayload {
  patient: Patient;
  dentalChart: DentalChartEntry[];
  medicalRecords: MedicalRecord[];
  treatments: Treatment[];
  prescriptions: Prescription[];
  documents: PatientDocument[];
}

export const DentistDashboard: React.FC<DentistDashboardProps> = ({
  user,
  onViewPublic,
  onLogout,
}) => {
  const [tab, setTab] = useState<DentistTab>('schedule');
  const [dash, setDash] = useState<DentistDashPayload | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<number>(1);
  const [patientFull, setPatientFull] = useState<PatientFullPayload | null>(null);
  const [patientSearch, setPatientSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeRx, setActiveRx] = useState<Prescription | null>(null);

  // Examination form
  const [examComplaint, setExamComplaint] = useState('');
  const [examSymptoms, setExamSymptoms] = useState('');
  const [examDiagnosis, setExamDiagnosis] = useState('');
  const [examFindings, setExamFindings] = useState('');
  const [examPlan, setExamPlan] = useState('');
  const [examFollowNotes, setExamFollowNotes] = useState('');

  // Treatment form
  const [trtServiceId, setTrtServiceId] = useState<number>(1);
  const [trtTitle, setTrtTitle] = useState('');
  const [trtTeeth, setTrtTeeth] = useState('');
  const [trtCost, setTrtCost] = useState('165');
  const [trtStatus, setTrtStatus] = useState<'planned' | 'in_progress' | 'completed'>('planned');
  const [trtNotes, setTrtNotes] = useState('');
  const [trtFollowDate, setTrtFollowDate] = useState('');

  // Prescription form
  const [rxDiagnosis, setRxDiagnosis] = useState('');
  const [rxInstructions, setRxInstructions] = useState('');
  const [rxValidUntil, setRxValidUntil] = useState('2026-12-15');
  const [rxMeds, setRxMeds] = useState<MedicationItem[]>([
    { name: 'Amoxicillin 500mg', dosage: '1 capsule', frequency: 'Every 8 hours', duration: '7 days' },
  ]);

  // Follow-up appointment form
  const [fuServiceId, setFuServiceId] = useState<number>(1);
  const [fuDate, setFuDate] = useState('2026-12-04');
  const [fuTime, setFuTime] = useState('10:00');
  const [fuReason, setFuReason] = useState('Post-treatment clinical follow-up');

  const loadDash = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DentistDashPayload>('/api/dentist/dashboard');
      setDash(res);
      if (res.patients.length > 0) {
        setSelectedPatientId((prev) => (res.patients.some((p) => p.id === prev) ? prev : res.patients[0].id));
      }
      if (res.services.length > 0) {
        setTrtServiceId(res.services[0].id);
        setFuServiceId(res.services[0].id);
      }
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load clinical dashboard.' });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPatientFull = useCallback(async (pid: number) => {
    if (!pid) return;
    try {
      const res = await apiRequest<PatientFullPayload>(`/api/dentist/patients/${pid}/full`);
      setPatientFull(res);
    } catch {
      // ignore initial race
    }
  }, []);

  useEffect(() => {
    loadDash();
  }, [loadDash]);

  useEffect(() => {
    if (selectedPatientId) {
      loadPatientFull(selectedPatientId);
    }
  }, [selectedPatientId, loadPatientFull]);

  const handleAppointmentStatus = async (id: number, status: string) => {
    setBanner(null);
    try {
      await apiRequest(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setBanner({ type: 'ok', text: `Appointment #${id} marked as ${status}.` });
      await loadDash();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  const handleSaveTooth = async (toothNumber: number, condition: ToothCondition, surface: string, notes: string) => {
    setBanner(null);
    try {
      await apiRequest(`/api/dentist/dental-chart/${selectedPatientId}`, {
        method: 'PUT',
        body: JSON.stringify({ tooth_number: toothNumber, condition, surface, notes }),
      });
      setBanner({ type: 'ok', text: `Tooth #${toothNumber} updated to ${condition.replace('_', ' ')}.` });
      await loadPatientFull(selectedPatientId);
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not update tooth chart.' });
    }
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      await apiRequest('/api/dentist/examinations', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: selectedPatientId,
          dentist_id: dash?.dentist?.id,
          chief_complaint: examComplaint,
          symptoms: examSymptoms,
          diagnosis: examDiagnosis,
          examination_findings: examFindings,
          treatment_plan: examPlan,
          follow_up_notes: examFollowNotes,
        }),
      });
      setBanner({ type: 'ok', text: 'Dental examination findings saved to patient medical record.' });
      setExamComplaint('');
      setExamSymptoms('');
      setExamDiagnosis('');
      setExamFindings('');
      setExamPlan('');
      setExamFollowNotes('');
      await loadPatientFull(selectedPatientId);
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save examination.' });
    }
  };

  const handleCreateTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const svc = dash?.services.find((s) => s.id === trtServiceId);
    try {
      await apiRequest('/api/dentist/treatments', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: selectedPatientId,
          dentist_id: dash?.dentist?.id,
          service_id: trtServiceId,
          title: trtTitle || svc?.name || 'Clinical Treatment',
          category: svc?.category || 'General',
          tooth_numbers: trtTeeth,
          cost: Number(trtCost || svc?.price || 0),
          duration_minutes: svc?.duration_minutes || 45,
          status: trtStatus,
          clinical_notes: trtNotes,
          follow_up_date: trtFollowDate,
        }),
      });
      setBanner({ type: 'ok', text: 'Treatment plan saved and patient notified.' });
      setTrtTitle('');
      setTrtTeeth('');
      setTrtNotes('');
      await Promise.all([loadDash(), loadPatientFull(selectedPatientId)]);
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create treatment plan.' });
    }
  };

  const handleUpdateTreatmentStatus = async (t: Treatment, newStatus: 'planned' | 'in_progress' | 'completed') => {
    setBanner(null);
    try {
      await apiRequest(`/api/dentist/treatments/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          clinical_notes: t.clinical_notes,
          follow_up_date: t.follow_up_date,
        }),
      });
      setBanner({ type: 'ok', text: `Treatment "${t.title}" marked ${newStatus.replace('_', ' ')}.` });
      await Promise.all([loadDash(), loadPatientFull(selectedPatientId)]);
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleCreateRx = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      await apiRequest('/api/dentist/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: selectedPatientId,
          dentist_id: dash?.dentist?.id,
          diagnosis: rxDiagnosis,
          medications: rxMeds.filter((m) => m.name.trim()),
          instructions: rxInstructions,
          valid_until: rxValidUntil,
        }),
      });
      setBanner({ type: 'ok', text: 'Digital prescription issued and sent to patient portal.' });
      setRxDiagnosis('');
      setRxInstructions('');
      await Promise.all([loadDash(), loadPatientFull(selectedPatientId)]);
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to issue prescription.' });
    }
  };

  const handleScheduleFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      await apiRequest('/api/admin/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: selectedPatientId,
          dentist_id: dash?.dentist?.id || 1,
          service_id: fuServiceId,
          appointment_date: fuDate,
          start_time: fuTime,
          reason: fuReason,
          status: 'confirmed',
        }),
      });
      setBanner({ type: 'ok', text: `Follow-up visit scheduled for ${fuDate} at ${fuTime}.` });
      await loadDash();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Conflict detected for follow-up slot.' });
    }
  };

  const todayStr = '2026-11-23';
  const todaysAppointments = dash?.appointments.filter((a) => a.appointment_date === todayStr) ?? [];
  const filteredPatients =
    dash?.patients.filter(
      (p) =>
        p.name.toLowerCase().includes(patientSearch.toLowerCase()) ||
        p.mrn.toLowerCase().includes(patientSearch.toLowerCase())
    ) ?? [];

  const navItems: Array<{ id: DentistTab; label: string; icon: React.ReactNode }> = [
    { id: 'schedule', label: "Today's Schedule", icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'patients', label: 'Patient Records', icon: <Users className="w-4 h-4" /> },
    { id: 'examination', label: 'Dental Exam', icon: <ClipboardPlus className="w-4 h-4" /> },
    { id: 'odontogram', label: 'Odontogram (32)', icon: <Grid2x2Check className="w-4 h-4" /> },
    { id: 'treatments', label: 'Treatment Plans', icon: <Stethoscope className="w-4 h-4" /> },
    { id: 'prescriptions', label: 'Prescriptions', icon: <Pill className="w-4 h-4" /> },
    { id: 'followup', label: 'Schedule Follow-Up', icon: <CalendarPlus className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="px-5 py-4 border-b border-slate-200">
            <div className="text-base font-bold text-slate-900">SMILE 'n SHINE</div>
            <div className="text-xs text-slate-500 mt-0.5">Clinician Workspace</div>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-yellow-50 text-yellow-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-slate-200 flex lg:flex-col gap-1.5">
          <button
            type="button"
            onClick={onViewPublic}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <Globe className="w-4 h-4" />
            Public Clinic Website
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-slate-500">
            Clinician Portal <span className="mx-1.5">/</span>{' '}
            <span className="font-semibold text-slate-900 capitalize">{tab}</span>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs text-slate-500">Active Patient:</label>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
            >
              {dash?.patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.mrn})
                </option>
              ))}
            </select>
            <span className="text-xs font-medium text-slate-700 hidden sm:inline">{user.name}</span>
          </div>
        </header>

        <main className="p-6 max-w-6xl w-full space-y-6">
          {banner && (
            <div
              className={`px-4 py-3 rounded-lg border text-sm flex items-center justify-between ${
                banner.type === 'ok'
                  ? 'bg-yellow-50 border-yellow-300 text-yellow-900'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              <span>{banner.text}</span>
              <button type="button" onClick={() => setBanner(null)} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {loading || !dash ? (
            <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : (
            <>
              {tab === 'schedule' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Today's Queue ({todayStr})</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {todaysAppointments.length}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Total Scheduled</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {dash.appointments.length}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Active Treatment Plans</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {dash.treatments.filter((t) => t.status !== 'completed').length}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Prescriptions Issued</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {dash.prescriptions.length}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-base font-semibold text-slate-900">
                        Daily & Upcoming Chairside Appointments
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-3 px-4 font-medium">Date & Time</th>
                            <th className="py-3 px-4 font-medium">Patient</th>
                            <th className="py-3 px-4 font-medium">Procedure</th>
                            <th className="py-3 px-4 font-medium">Reason / Notes</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                            <th className="py-3 px-4 font-medium text-right">Chair Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dash.appointments.map((appt) => (
                            <tr key={appt.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-800">
                                {appt.appointment_date} · {appt.start_time}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-slate-900">{appt.patient_name}</div>
                                <div className="font-mono text-xs text-slate-500">{appt.patient_mrn}</div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">{appt.service_name}</td>
                              <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">{appt.reason}</td>
                              <td className="py-3 px-4 capitalize text-xs font-medium text-slate-700">{appt.status}</td>
                              <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPatientId(appt.patient_id);
                                    setTab('odontogram');
                                  }}
                                  className="text-xs font-medium text-yellow-700 hover:underline"
                                >
                                  Open Chart
                                </button>
                                {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() => handleAppointmentStatus(appt.id, 'completed')}
                                    className="text-xs font-medium text-slate-900 hover:underline"
                                  >
                                    Mark Completed
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'patients' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={patientSearch}
                        onChange={(e) => setPatientSearch(e.target.value)}
                        placeholder="Search by patient name or MRN..."
                        className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
                      />
                    </div>
                    <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                      {filteredPatients.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPatientId(p.id)}
                          className={`w-full text-left p-3 rounded-lg transition-colors ${
                            selectedPatientId === p.id ? 'bg-yellow-50 text-yellow-900' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-medium text-sm text-slate-900">{p.name}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {p.mrn} · {p.phone}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    {patientFull ? (
                      <>
                        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                          <div>
                            <div className="font-mono text-xs text-yellow-700">{patientFull.patient.mrn}</div>
                            <h3 className="text-xl font-bold text-slate-900">{patientFull.patient.name}</h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              DOB: {patientFull.patient.dob || '—'} · Blood Group: {patientFull.patient.blood_group || '—'} · {patientFull.patient.insurance_provider || 'Self-pay'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setTab('odontogram')}
                            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                          >
                            Open Odontogram
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="text-xs text-slate-500 block">Known Allergies</span>
                            <span className="font-semibold text-red-700">{patientFull.patient.allergies}</span>
                          </div>
                          <div>
                            <span className="text-xs text-slate-500 block">Medical Conditions</span>
                            <span className="font-medium text-slate-900">{patientFull.patient.medical_conditions}</span>
                          </div>
                        </div>

                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                            Recent Clinical Examinations
                          </h4>
                          {patientFull.medicalRecords.length === 0 ? (
                            <p className="text-xs text-slate-500">No examination records logged yet.</p>
                          ) : (
                            <div className="space-y-3">
                              {patientFull.medicalRecords.map((rec) => (
                                <div key={rec.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                                  <div className="flex justify-between font-mono text-slate-500">
                                    <span>{rec.visit_date}</span>
                                    <span>{rec.dentist_name}</span>
                                  </div>
                                  <div className="font-semibold text-slate-900">{rec.diagnosis}</div>
                                  <div className="text-slate-600">{rec.examination_findings}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-slate-500">Select a patient to view records.</p>
                    )}
                  </div>
                </div>
              )}

              {tab === 'examination' && (
                <form onSubmit={handleSaveExam} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Record Dental Examination</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Patient: <span className="font-semibold text-slate-800">{patientFull?.patient.name}</span> ({patientFull?.patient.mrn}) · Allergies: {patientFull?.patient.allergies}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Chief Complaint</label>
                      <input
                        type="text"
                        required
                        value={examComplaint}
                        onChange={(e) => setExamComplaint(e.target.value)}
                        placeholder="e.g. Spontaneous throbbing pain in lower right quadrant"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Reported Symptoms</label>
                      <input
                        type="text"
                        value={examSymptoms}
                        onChange={(e) => setExamSymptoms(e.target.value)}
                        placeholder="e.g. Percussion tenderness, thermal sensitivity"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Diagnosis</label>
                      <input
                        type="text"
                        required
                        value={examDiagnosis}
                        onChange={(e) => setExamDiagnosis(e.target.value)}
                        placeholder="e.g. Reversible pulpitis, tooth #19"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Follow-Up Notes</label>
                      <input
                        type="text"
                        value={examFollowNotes}
                        onChange={(e) => setExamFollowNotes(e.target.value)}
                        placeholder="e.g. Re-evaluate vitality in 14 days"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Examination & Radiograph Findings</label>
                    <textarea
                      rows={3}
                      value={examFindings}
                      onChange={(e) => setExamFindings(e.target.value)}
                      placeholder="Probing depths, EPT response, mobility, periapical findings..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Proposed Treatment Plan</label>
                    <textarea
                      rows={2}
                      value={examPlan}
                      onChange={(e) => setExamPlan(e.target.value)}
                      placeholder="Recommended clinical procedures and sequence..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    className="px-5 py-2.5 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                  >
                    Save Examination Record
                  </button>
                </form>
              )}

              {tab === 'odontogram' && (
                <div className="space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 flex items-center justify-between">
                    <div className="text-sm font-medium text-slate-900">
                      Charting for: {patientFull?.patient.name} <span className="font-mono text-xs text-slate-500">({patientFull?.patient.mrn})</span>
                    </div>
                    <div className="text-xs text-red-700 font-medium">
                      Allergies: {patientFull?.patient.allergies}
                    </div>
                  </div>
                  <Odontogram
                    entries={patientFull?.dentalChart ?? []}
                    onSaveTooth={handleSaveTooth}
                  />
                </div>
              )}

              {tab === 'treatments' && (
                <div className="space-y-6">
                  <form onSubmit={handleCreateTreatment} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">
                      Create Treatment Plan for {patientFull?.patient.name}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Base Service</label>
                        <select
                          value={trtServiceId}
                          onChange={(e) => {
                            const id = Number(e.target.value);
                            setTrtServiceId(id);
                            const s = dash.services.find((x) => x.id === id);
                            if (s) setTrtCost(String(s.price));
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {dash.services.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} (${s.price})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Treatment Title</label>
                        <input
                          type="text"
                          value={trtTitle}
                          onChange={(e) => setTrtTitle(e.target.value)}
                          placeholder="e.g. Zirconia Crown #14"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Tooth Number(s)</label>
                        <input
                          type="text"
                          value={trtTeeth}
                          onChange={(e) => setTrtTeeth(e.target.value)}
                          placeholder="#14, #15"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Estimated Cost ($)</label>
                        <input
                          type="number"
                          value={trtCost}
                          onChange={(e) => setTrtCost(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Stage</label>
                        <select
                          value={trtStatus}
                          onChange={(e) => setTrtStatus(e.target.value as 'planned' | 'in_progress' | 'completed')}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="planned">Planned</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Follow-Up Date</label>
                        <input
                          type="date"
                          value={trtFollowDate}
                          onChange={(e) => setTrtFollowDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Notes & Observations</label>
                      <input
                        type="text"
                        value={trtNotes}
                        onChange={(e) => setTrtNotes(e.target.value)}
                        placeholder="Procedural observations, anesthesia type, material shade..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                    >
                      Save Treatment Plan
                    </button>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">Treatment Queue & Clinical Notes</h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {dash.treatments.map((t) => (
                        <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {t.title} · <span className="font-normal text-slate-600">{t.patient_name}</span>
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              Teeth: <span className="font-mono">{t.tooth_numbers || 'N/A'}</span> · Fee:{' '}
                              <span className="font-mono">${t.cost.toFixed(2)}</span> · {t.clinical_notes}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={t.status}
                              onChange={(e) =>
                                handleUpdateTreatmentStatus(
                                  t,
                                  e.target.value as 'planned' | 'in_progress' | 'completed'
                                )
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
                            >
                              <option value="planned">Planned</option>
                              <option value="in_progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'prescriptions' && (
                <div className="space-y-6">
                  <form onSubmit={handleCreateRx} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">
                      Issue Digital Prescription for {patientFull?.patient.name}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Diagnosis</label>
                        <input
                          type="text"
                          required
                          value={rxDiagnosis}
                          onChange={(e) => setRxDiagnosis(e.target.value)}
                          placeholder="e.g. Acute apical periodontitis (#14)"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Valid Until</label>
                        <input
                          type="date"
                          value={rxValidUntil}
                          onChange={(e) => setRxValidUntil(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-700">Medications</span>
                        <button
                          type="button"
                          onClick={() =>
                            setRxMeds([...rxMeds, { name: '', dosage: '', frequency: '', duration: '' }])
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-yellow-700 hover:underline"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Medication
                        </button>
                      </div>
                      {rxMeds.map((med, idx) => (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
                          <input
                            type="text"
                            required
                            placeholder="Medication name"
                            value={med.name}
                            onChange={(e) => {
                              const next = [...rxMeds];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setRxMeds(next);
                            }}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-2"
                          />
                          <input
                            type="text"
                            placeholder="Dosage"
                            value={med.dosage}
                            onChange={(e) => {
                              const next = [...rxMeds];
                              next[idx] = { ...next[idx], dosage: e.target.value };
                              setRxMeds(next);
                            }}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Frequency"
                            value={med.frequency}
                            onChange={(e) => {
                              const next = [...rxMeds];
                              next[idx] = { ...next[idx], frequency: e.target.value };
                              setRxMeds(next);
                            }}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              placeholder="Duration"
                              value={med.duration}
                              onChange={(e) => {
                                const next = [...rxMeds];
                                next[idx] = { ...next[idx], duration: e.target.value };
                                setRxMeds(next);
                              }}
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                            {rxMeds.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setRxMeds(rxMeds.filter((_, i) => i !== idx))}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Instructions</label>
                      <input
                        type="text"
                        value={rxInstructions}
                        onChange={(e) => setRxInstructions(e.target.value)}
                        placeholder="Take with food; avoid alcohol; complete full course"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                    >
                      Issue Digital Prescription
                    </button>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {dash.prescriptions.map((rx) => (
                      <div key={rx.id} className="p-4 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-mono text-slate-500">
                            RX-{rx.id} · {rx.issued_date} · {rx.patient_name} ({rx.patient_mrn})
                          </div>
                          <div className="text-sm font-semibold text-slate-900 mt-0.5">{rx.diagnosis}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveRx(rx)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                        >
                          Print / View
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'followup' && (
                <form onSubmit={handleScheduleFollowup} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-2xl">
                  <h3 className="text-lg font-bold text-slate-900">
                    Schedule Follow-Up Visit for {patientFull?.patient.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Booking checks your clinic hours and prevents double-booking automatically.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Procedure</label>
                      <select
                        value={fuServiceId}
                        onChange={(e) => setFuServiceId(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {dash.services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Follow-Up Date</label>
                      <input
                        type="date"
                        required
                        value={fuDate}
                        onChange={(e) => setFuDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Start Time</label>
                      <input
                        type="time"
                        required
                        value={fuTime}
                        onChange={(e) => setFuTime(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Follow-Up Purpose</label>
                    <input
                      type="text"
                      required
                      value={fuReason}
                      onChange={(e) => setFuReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                  >
                    Confirm Follow-Up Appointment
                  </button>
                </form>
              )}
            </>
          )}
        </main>
      </div>

      <PrescriptionModal prescription={activeRx} onClose={() => setActiveRx(null)} />
    </div>
  );
};
