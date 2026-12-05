import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  User,
  Calendar,
  FileHeart,
  Stethoscope,
  Pill,
  CreditCard,
  FolderOpen,
  Bell,
  LogOut,
  Globe,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Odontogram } from './Odontogram';
import { PrescriptionModal } from './PrescriptionModal';
import type {
  Appointment,
  AuthUser,
  ClinicNotification,
  DentalChartEntry,
  Dentist,
  Invoice,
  MedicalRecord,
  Patient,
  PatientDocument,
  Payment,
  Prescription,
  Service,
  Treatment,
} from '../types';

interface PatientDashboardProps {
  user: AuthUser;
  services?: Service[];
  dentists?: Dentist[];
  onViewPublic: () => void;
  onLogout: () => void;
}

type PatientTab =
  | 'overview'
  | 'profile'
  | 'appointments'
  | 'medical'
  | 'treatments'
  | 'prescriptions'
  | 'billing'
  | 'documents'
  | 'notifications';

interface PatientDataPayload {
  profile: Patient;
  appointments: Appointment[];
  treatments: Treatment[];
  prescriptions: Prescription[];
  invoices: Invoice[];
  payments: Payment[];
  medicalRecords: MedicalRecord[];
  documents: PatientDocument[];
  dentalChart: DentalChartEntry[];
}

export const PatientDashboard: React.FC<PatientDashboardProps> = ({
  user,
  services = [],
  dentists = [],
  onViewPublic,
  onLogout,
}) => {
  const safeServices = Array.isArray(services) ? services : [];
  const safeDentists = Array.isArray(dentists) ? dentists : [];

  const [tab, setTab] = useState<PatientTab>('overview');
  const [data, setData] = useState<PatientDataPayload | null>(null);
  const [notifications, setNotifications] = useState<ClinicNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Profile edit state
  const [profileForm, setProfileForm] = useState<Partial<Patient>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  // New appointment state
  const [bookServiceId, setBookServiceId] = useState<number>(safeServices[0]?.id ?? 1);
  const [bookDentistId, setBookDentistId] = useState<number>(safeDentists[0]?.id ?? 1);
  const [bookDate, setBookDate] = useState('2026-12-10');
  const [bookTime, setBookTime] = useState('10:00');
  const [bookReason, setBookReason] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);

  // Reschedule modal
  const [rescheduleAppt, setRescheduleAppt] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('2026-12-12');
  const [rescheduleTime, setRescheduleTime] = useState('11:00');

  // Prescription print modal
  const [activeRx, setActiveRx] = useState<Prescription | null>(null);

  // Payment modal
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'card' | 'bank_transfer' | 'mobile_banking'>('card');

  // Document upload form
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<'xray' | 'lab_report' | 'treatment_plan' | 'consent'>('lab_report');
  const [docFile, setDocFile] = useState('');
  const [docNotes, setDocNotes] = useState('');

  useEffect(() => {
    if (safeServices.length > 0) {
      setBookServiceId((prev) => prev || safeServices[0].id);
    }
  }, [safeServices]);

  useEffect(() => {
    if (safeDentists.length > 0) {
      setBookDentistId((prev) => prev || safeDentists[0].id);
    }
  }, [safeDentists]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, notifRes] = await Promise.all([
        apiRequest<PatientDataPayload>('/api/patient/dashboard'),
        apiRequest<{ notifications?: ClinicNotification[] }>('/api/notifications'),
      ]);

      const normalizedDash: PatientDataPayload = {
        profile: dash?.profile ?? ({} as Patient),
        appointments: Array.isArray(dash?.appointments) ? dash.appointments : [],
        treatments: Array.isArray(dash?.treatments) ? dash.treatments : [],
        prescriptions: Array.isArray(dash?.prescriptions) ? dash.prescriptions : [],
        invoices: Array.isArray(dash?.invoices) ? dash.invoices : [],
        payments: Array.isArray(dash?.payments) ? dash.payments : [],
        medicalRecords: Array.isArray(dash?.medicalRecords) ? dash.medicalRecords : [],
        documents: Array.isArray(dash?.documents) ? dash.documents : [],
        dentalChart: Array.isArray(dash?.dentalChart) ? dash.dentalChart : [],
      };

      setData(normalizedDash);
      setProfileForm(normalizedDash.profile);
      setNotifications(Array.isArray(notifRes?.notifications) ? notifRes.notifications : []);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load patient records.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setBanner(null);
    try {
      await apiRequest('/api/patient/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      setBanner({ type: 'ok', text: 'Profile and emergency contact details saved.' });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBookNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingBusy(true);
    setBanner(null);
    try {
      await apiRequest('/api/patient/appointments', {
        method: 'POST',
        body: JSON.stringify({
          dentistId: bookDentistId,
          serviceId: bookServiceId,
          date: bookDate,
          startTime: bookTime,
          reason: bookReason,
        }),
      });
      setBanner({ type: 'ok', text: `Appointment requested for ${bookDate} at ${bookTime}.` });
      setBookReason('');
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Scheduling conflict.',
      });
    } finally {
      setBookingBusy(false);
    }
  };

  const handleCancelAppt = async (id: number) => {
    setBanner(null);
    try {
      await apiRequest(`/api/patient/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'cancel' }),
      });
      setBanner({ type: 'ok', text: `Appointment #${id} cancelled.` });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to cancel.',
      });
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleAppt) return;
    setBanner(null);
    try {
      await apiRequest(`/api/patient/appointments/${rescheduleAppt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'reschedule',
          date: rescheduleDate,
          startTime: rescheduleTime,
        }),
      });
      setBanner({
        type: 'ok',
        text: `Appointment rescheduled to ${rescheduleDate} at ${rescheduleTime}.`,
      });
      setRescheduleAppt(null);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Time slot unavailable.',
      });
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;
    setBanner(null);
    try {
      await apiRequest(`/api/patient/invoices/${payInvoice.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          method: payMethod,
        }),
      });
      setBanner({
        type: 'ok',
        text: `Payment of $${Number(payAmount).toFixed(2)} recorded for ${payInvoice.invoice_no}.`,
      });
      setPayInvoice(null);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Payment failed.',
      });
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      await apiRequest('/api/patient/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          doc_type: docType,
          file_name: docFile || `${docTitle.toLowerCase().replace(/\s+/g, '_')}.pdf`,
          notes: docNotes,
        }),
      });
      setBanner({ type: 'ok', text: 'Document added to your clinical record.' });
      setDocTitle('');
      setDocFile('');
      setDocNotes('');
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    }
  };

  const markNotificationRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  const safeAppointments = data?.appointments ?? [];
  const safeTreatments = data?.treatments ?? [];
  const safePrescriptions = data?.prescriptions ?? [];
  const safeInvoices = data?.invoices ?? [];
  const safePayments = data?.payments ?? [];
  const safeMedicalRecords = data?.medicalRecords ?? [];
  const safeDocuments = data?.documents ?? [];
  const safeDentalChart = data?.dentalChart ?? [];

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  const navItems: Array<{ id: PatientTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'appointments', label: 'Appointments', icon: <Calendar className="w-4 h-4" /> },
    { id: 'medical', label: 'Medical & Chart', icon: <FileHeart className="w-4 h-4" /> },
    { id: 'treatments', label: 'Treatments', icon: <Stethoscope className="w-4 h-4" /> },
    { id: 'prescriptions', label: 'Prescriptions', icon: <Pill className="w-4 h-4" /> },
    { id: 'billing', label: 'Billing & Dues', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'documents', label: 'Documents', icon: <FolderOpen className="w-4 h-4" /> },
    { id: 'notifications', label: `Notifications (${unreadCount})`, icon: <Bell className="w-4 h-4" /> },
    { id: 'profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
  ];

  const upcomingCount = safeAppointments.filter((a) =>
    ['pending', 'confirmed', 'rescheduled'].includes(a.status)
  ).length;
  const totalDue = safeInvoices.reduce((sum, inv) => sum + Number(inv.due_amount || 0), 0);
  const activeTreatments = safeTreatments.filter((t) => t.status !== 'completed').length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="px-5 py-4 border-b border-slate-200">
            <div className="text-base font-bold text-slate-900">SMILE 'n SHINE</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Patient Portal · {data?.profile?.mrn || user?.name || 'Patient'}
            </div>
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
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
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
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-sm text-slate-500">
            Patient Portal <span className="mx-1.5">/</span>{' '}
            <span className="font-semibold text-slate-900 capitalize">{tab}</span>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="font-medium text-slate-900">{user?.name || data?.profile?.name || 'Patient'}</span>
            <button
              type="button"
              onClick={() => setTab('appointments')}
              className="px-3.5 py-1.5 bg-yellow-400 text-slate-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors whitespace-nowrap"
            >
              Book Visit
            </button>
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

          {loading || !data ? (
            <div className="space-y-4">
              <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Upcoming Appointments</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {upcomingCount}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Active Treatments</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {activeTreatments}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Outstanding Balance</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        ${totalDue.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Unread Alerts</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {unreadCount}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-base font-semibold text-slate-900">Next Scheduled Visits</h3>
                        <button
                          type="button"
                          onClick={() => setTab('appointments')}
                          className="text-xs font-medium text-yellow-700 hover:underline"
                        >
                          Manage All
                        </button>
                      </div>
                      {safeAppointments.length === 0 ? (
                        <p className="text-sm text-slate-500">No appointments recorded yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {safeAppointments.slice(0, 4).map((a) => (
                            <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-medium text-slate-900">{a.service_name}</p>
                                <p className="text-xs text-slate-500">
                                  {a.dentist_name} ·{' '}
                                  <span className="font-mono">
                                    {a.appointment_date} {a.start_time}
                                  </span>
                                </p>
                              </div>
                              <span className="text-xs font-medium capitalize text-slate-700">
                                {a.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-base font-semibold text-slate-900">Recent Notifications</h3>
                        <button
                          type="button"
                          onClick={() => setTab('notifications')}
                          className="text-xs font-medium text-yellow-700 hover:underline"
                        >
                          View All
                        </button>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="text-sm text-slate-500">You are all caught up.</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {notifications.slice(0, 4).map((n) => (
                            <div key={n.id} className="py-3">
                              <p className="text-sm font-medium text-slate-900">{n.title}</p>
                              <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'profile' && (
                <form
                  onSubmit={handleSaveProfile}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Personal & Emergency Contact Details
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Medical Record Number:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {data.profile?.mrn || '-'}
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        value={profileForm.name || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                      <input
                        type="tel"
                        value={profileForm.phone || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
                      <input
                        type="date"
                        value={profileForm.dob || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, dob: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                      <input
                        type="text"
                        value={profileForm.gender || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
                      <input
                        type="text"
                        value={profileForm.blood_group || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, blood_group: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                      <input
                        type="text"
                        value={profileForm.address || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Emergency Contact Name
                      </label>
                      <input
                        type="text"
                        value={profileForm.emergency_contact_name || ''}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, emergency_contact_name: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Emergency Contact Phone
                      </label>
                      <input
                        type="tel"
                        value={profileForm.emergency_contact_phone || ''}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, emergency_contact_phone: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Insurance Provider
                      </label>
                      <input
                        type="text"
                        value={profileForm.insurance_provider || ''}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, insurance_provider: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Insurance Policy ID
                      </label>
                      <input
                        type="text"
                        value={profileForm.insurance_id || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, insurance_id: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Known Allergies
                      </label>
                      <input
                        type="text"
                        value={profileForm.allergies || ''}
                        onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Medical Conditions
                      </label>
                      <input
                        type="text"
                        value={profileForm.medical_conditions || ''}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, medical_conditions: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors"
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </form>
              )}

              {tab === 'appointments' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleBookNew}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                  >
                    <h3 className="text-base font-semibold text-slate-900">Book a New Appointment</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Service</label>
                        <select
                          value={bookServiceId}
                          onChange={(e) => setBookServiceId(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {safeServices.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} (${s.price})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Dentist</label>
                        <select
                          value={bookDentistId}
                          onChange={(e) => setBookDentistId(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {safeDentists.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                        <input
                          type="date"
                          required
                          min="2026-12-05"
                          value={bookDate}
                          onChange={(e) => setBookDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Time (HH:MM)
                        </label>
                        <input
                          type="time"
                          required
                          value={bookTime}
                          onChange={(e) => setBookTime(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={bookingBusy}
                        className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 transition-colors"
                      >
                        {bookingBusy ? 'Booking...' : 'Request Slot'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={bookReason}
                      onChange={(e) => setBookReason(e.target.value)}
                      placeholder="Optional visit reason or symptoms"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">Appointment History</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-3 px-4 font-medium">Date & Time</th>
                            <th className="py-3 px-4 font-medium">Service</th>
                            <th className="py-3 px-4 font-medium">Dentist</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                            <th className="py-3 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {safeAppointments.map((appt) => (
                            <tr key={appt.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-800">
                                {appt.appointment_date} · {appt.start_time}–{appt.end_time}
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-900">
                                {appt.service_name}
                              </td>
                              <td className="py-3 px-4 text-slate-700">{appt.dentist_name}</td>
                              <td className="py-3 px-4 capitalize text-xs font-medium text-slate-700">
                                {appt.status}
                              </td>
                              <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                                {['pending', 'confirmed', 'rescheduled'].includes(appt.status) && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRescheduleAppt(appt);
                                        setRescheduleDate(appt.appointment_date);
                                        setRescheduleTime(appt.start_time);
                                      }}
                                      className="text-xs font-medium text-yellow-700 hover:underline"
                                    >
                                      Reschedule
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCancelAppt(appt.id)}
                                      className="text-xs font-medium text-red-700 hover:underline"
                                    >
                                      Cancel
                                    </button>
                                  </>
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

              {tab === 'medical' && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <h3 className="text-base font-semibold text-slate-900 mb-3">
                      Interactive Dental Chart (Odontogram)
                    </h3>
                    <Odontogram entries={safeDentalChart} readOnly />
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <h3 className="text-base font-semibold text-slate-900 mb-3">Medical Records</h3>
                    {safeMedicalRecords.length === 0 ? (
                      <p className="text-sm text-slate-500">No medical records available.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {safeMedicalRecords.map((rec) => (
                          <div key={rec.id} className="py-3">
                            <div className="text-sm font-medium text-slate-900">{rec.title}</div>
                            <div className="text-xs text-slate-600 mt-0.5">{rec.notes}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'treatments' && (
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-base font-semibold text-slate-900 mb-3">Treatments</h3>
                  {safeTreatments.length === 0 ? (
                    <p className="text-sm text-slate-500">No treatments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {safeTreatments.map((t) => (
                        <div key={t.id} className="py-3 flex items-center justify-between">
                          <div>
                            <div className="text-sm font-medium text-slate-900">{t.title}</div>
                            <div className="text-xs text-slate-500">{t.notes}</div>
                          </div>
                          <span className="text-xs font-medium capitalize text-slate-700">{t.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'prescriptions' && (
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-base font-semibold text-slate-900 mb-3">Prescriptions</h3>
                  {safePrescriptions.length === 0 ? (
                    <p className="text-sm text-slate-500">No prescriptions found.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {safePrescriptions.map((rx) => (
                        <div key={rx.id} className="py-3 flex items-center justify-between">
                          <div>
                            <div className="text-sm font-medium text-slate-900">
                              Prescription #{rx.id}
                            </div>
                            <div className="text-xs text-slate-500">{rx.notes}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveRx(rx)}
                            className="text-xs font-medium text-yellow-700 hover:underline"
                          >
                            View / Print
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'billing' && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <h3 className="text-base font-semibold text-slate-900">Billing & Dues</h3>
                  {safeInvoices.length === 0 ? (
                    <p className="text-sm text-slate-500">No invoices available.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {safeInvoices.map((inv) => (
                        <div key={inv.id} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <div className="text-sm font-medium text-slate-900">{inv.invoice_no}</div>
                            <div className="text-xs text-slate-500">
                              Due: ${Number(inv.due_amount || 0).toFixed(2)}
                            </div>
                          </div>
                          {Number(inv.due_amount || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayInvoice(inv);
                                setPayAmount(String(inv.due_amount));
                              }}
                              className="px-3 py-1.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-lg hover:bg-yellow-500"
                            >
                              Pay Due
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {safePayments.length > 0 && (
                    <div className="pt-2 text-xs text-slate-500">
                      Total recorded payments: {safePayments.length}
                    </div>
                  )}
                </div>
              )}

              {tab === 'documents' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleUploadDoc}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                  >
                    <h3 className="text-base font-semibold text-slate-900">Upload Document</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        placeholder="Document title"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <select
                        value={docType}
                        onChange={(e) =>
                          setDocType(
                            e.target.value as 'xray' | 'lab_report' | 'treatment_plan' | 'consent'
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="lab_report">Lab Report</option>
                        <option value="xray">X-Ray</option>
                        <option value="treatment_plan">Treatment Plan</option>
                        <option value="consent">Consent</option>
                      </select>
                      <input
                        type="text"
                        value={docFile}
                        onChange={(e) => setDocFile(e.target.value)}
                        placeholder="File name (optional)"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <input
                      type="text"
                      value={docNotes}
                      onChange={(e) => setDocNotes(e.target.value)}
                      placeholder="Notes (optional)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold bg-yellow-400 text-slate-950 rounded-lg hover:bg-yellow-500"
                    >
                      Add Document
                    </button>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <h3 className="text-base font-semibold text-slate-900 mb-3">Saved Documents</h3>
                    {safeDocuments.length === 0 ? (
                      <p className="text-sm text-slate-500">No documents uploaded yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {safeDocuments.map((d) => (
                          <div key={d.id} className="py-3">
                            <div className="text-sm font-medium text-slate-900">{d.title}</div>
                            <div className="text-xs text-slate-500">{d.file_name}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'notifications' && (
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-base font-semibold text-slate-900 mb-3">Notifications</h3>
                  {notifications.length === 0 ? (
                    <p className="text-sm text-slate-500">No notifications.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {notifications.map((n) => (
                        <div key={n.id} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <div className="text-sm font-medium text-slate-900">{n.title}</div>
                            <div className="text-xs text-slate-600">{n.message}</div>
                          </div>
                          {n.is_read === 0 && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n.id)}
                              className="text-xs font-medium text-yellow-700 hover:underline whitespace-nowrap"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Reschedule Modal */}
      {rescheduleAppt && (
        <div className="fixed inset-0 bg-slate-950/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleRescheduleSubmit}
            className="bg-white border border-slate-200 rounded-xl p-5 max-w-sm w-full space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Reschedule Appointment</h3>
            <input
              type="date"
              required
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <input
              type="time"
              required
              value={rescheduleTime}
              onChange={(e) => setRescheduleTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleAppt(null)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-lg"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Modal */}
      {payInvoice && (
        <div className="fixed inset-0 bg-slate-950/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handlePaySubmit}
            className="bg-white border border-slate-200 rounded-xl p-5 max-w-sm w-full space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Pay {payInvoice.invoice_no}</h3>
            <input
              type="number"
              step="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <select
              value={payMethod}
              onChange={(e) =>
                setPayMethod(e.target.value as 'card' | 'bank_transfer' | 'mobile_banking')
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="mobile_banking">Mobile Banking</option>
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayInvoice(null)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-lg"
              >
                Pay Now
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Prescription Modal */}
      {activeRx && (
        <PrescriptionModal prescription={activeRx} onClose={() => setActiveRx(null)} />
      )}
    </div>
  );
};