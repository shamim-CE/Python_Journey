import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Briefcase,
  CalendarCheck,
  Sparkles,
  Pill,
  Receipt,
  Wallet,
  Package,
  BarChart3,
  ShieldAlert,
  Globe,
  LogOut,
  Search,
  Download,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PrescriptionModal } from './PrescriptionModal';
import type {
  ActivityLog,
  Appointment,
  AuthUser,
  ContactInquiry,
  Dentist,
  Expense,
  InventoryItem,
  Invoice,
  Patient,
  Payment,
  Prescription,
  Service,
  StaffMember,
  Treatment,
} from '../types';

interface AdminDashboardProps {
  user: AuthUser;
  onViewPublic: () => void;
  onLogout: () => void;
}

type AdminTab =
  | 'overview'
  | 'patients'
  | 'appointments'
  | 'dentists'
  | 'staff'
  | 'services'
  | 'prescriptions'
  | 'billing'
  | 'expenses'
  | 'inventory'
  | 'reports'
  | 'security';

interface OverviewPayload {
  kpis: {
    totalPatients: number;
    totalDentists: number;
    totalAppointments: number;
    pendingAppointments: number;
    totalRevenue: number;
    pendingDues: number;
    totalExpenses: number;
    lowStockCount: number;
  };
  recentAppointments: Appointment[];
  recentLogs: ActivityLog[];
}

interface ReportPayload {
  period: string;
  dateFilter: string;
  revenue: number;
  expenses: number;
  netIncome: number;
  appointmentsByStatus: Array<{ status: string; count: number }>;
  paymentMethods: Array<{ method: string; total: number; count: number }>;
  topServices: Array<{ name: string; bookings: number; potential_revenue: number }>;
  expenseByCategory: Array<{ category: string; total: number }>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  onViewPublic,
  onLogout,
}) => {
  const isAdmin = user.role === 'admin';
  const [tab, setTab] = useState<AdminTab>('overview');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [dentists, setDentists] = useState<Dentist[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'monthly' | 'yearly'>('monthly');

  // Search & filters
  const [patientSearch, setPatientSearch] = useState('');
  const [apptStatusFilter, setApptStatusFilter] = useState('all');

  // Forms
  const [newPatient, setNewPatient] = useState({ name: '', email: '', phone: '', dob: '', allergies: 'None reported' });
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [newDentist, setNewDentist] = useState({
    name: '',
    title: 'Attending Dentist',
    specialization: '',
    qualifications: 'DDS',
    license_no: '',
    consultation_fee: '130',
    working_days: 'Mon,Tue,Wed,Thu,Fri',
    start_time: '09:00',
    end_time: '17:00',
    holiday_dates: '',
  });
  const [editingDentist, setEditingDentist] = useState<Dentist | null>(null);
  const [newStaff, setNewStaff] = useState({
    name: '',
    role_title: '',
    department: 'Patient Reception',
    phone: '',
    email: '',
    shift: 'Day (09:00 - 17:00)',
    salary: '4500',
  });
  const [newService, setNewService] = useState({
    name: '',
    category: 'Preventive',
    description: '',
    duration_minutes: '45',
    price: '180',
  });
  const [newInvoice, setNewInvoice] = useState({
    patient_id: 1,
    description: 'Dental Consultation & Radiographs',
    unit_price: '165',
    discount: '0',
    due_date: '2026-12-10',
  });
  const [payForm, setPayForm] = useState<{ invoiceId: number | null; amount: string; method: string; ref: string }>({
    invoiceId: null,
    amount: '',
    method: 'card',
    ref: '',
  });
  const [newExpense, setNewExpense] = useState({
    title: '',
    category: 'supplies',
    amount: '',
    expense_date: '2026-11-23',
    vendor: '',
  });
  const [newInvItem, setNewInvItem] = useState({
    item_code: '',
    name: '',
    category: 'consumable',
    quantity: '20',
    unit: 'boxes',
    reorder_level: '10',
    unit_cost: '25',
    supplier: '',
    expiry_date: '2028-01-01',
  });
  const [activeRx, setActiveRx] = useState<Prescription | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const requests: Promise<unknown>[] = [
        apiRequest<OverviewPayload>('/api/admin/overview'),
        apiRequest<{ patients: Patient[] }>('/api/admin/patients'),
        apiRequest<{ dentists: Dentist[] }>('/api/admin/dentists'),
        apiRequest<{ appointments: Appointment[] }>('/api/admin/appointments'),
        apiRequest<{ services: Service[] }>('/api/admin/services'),
        apiRequest<{ invoices: Invoice[]; payments: Payment[] }>('/api/admin/invoices'),
        apiRequest<{ items: InventoryItem[] }>('/api/admin/inventory'),
        apiRequest<{ inquiries: ContactInquiry[] }>('/api/admin/inquiries'),
      ];

      if (isAdmin) {
        requests.push(
          apiRequest<{ staff: StaffMember[] }>('/api/admin/staff'),
          apiRequest<{ treatments: Treatment[] }>('/api/admin/treatments'),
          apiRequest<{ prescriptions: Prescription[] }>('/api/admin/prescriptions'),
          apiRequest<{ expenses: Expense[] }>('/api/admin/expenses'),
          apiRequest<{ logs: ActivityLog[] }>('/api/admin/activity-logs'),
          apiRequest<ReportPayload>(`/api/admin/reports?period=${reportPeriod}`)
        );
      }

      const results = await Promise.all(requests);
      setOverview(results[0] as OverviewPayload);
      setPatients((results[1] as { patients: Patient[] }).patients);
      setDentists((results[2] as { dentists: Dentist[] }).dentists);
      setAppointments((results[3] as { appointments: Appointment[] }).appointments);
      setServices((results[4] as { services: Service[] }).services);
      const billing = results[5] as { invoices: Invoice[]; payments: Payment[] };
      setInvoices(billing.invoices);
      setPayments(billing.payments);
      setInventory((results[6] as { items: InventoryItem[] }).items);
      setInquiries((results[7] as { inquiries: ContactInquiry[] }).inquiries);

      if (isAdmin) {
        setStaff((results[8] as { staff: StaffMember[] }).staff);
        setTreatments((results[9] as { treatments: Treatment[] }).treatments);
        setPrescriptions((results[10] as { prescriptions: Prescription[] }).prescriptions);
        setExpenses((results[11] as { expenses: Expense[] }).expenses);
        setLogs((results[12] as { logs: ActivityLog[] }).logs);
        setReport(results[13] as ReportPayload);
      }
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load clinic operations data.' });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, reportPeriod]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      await apiRequest('/api/admin/patients', {
        method: 'POST',
        body: JSON.stringify(newPatient),
      });
      setNewPatient({ name: '', email: '', phone: '', dob: '', allergies: 'None reported' });
      setBanner({ type: 'ok', text: 'Patient record created.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create patient.' });
    }
  };

  const handleSaveEditPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPatient) return;
    try {
      await apiRequest(`/api/admin/patients/${editingPatient.id}`, {
        method: 'PUT',
        body: JSON.stringify(editingPatient),
      });
      setEditingPatient(null);
      setBanner({ type: 'ok', text: 'Patient record updated.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleDeletePatient = async (id: number) => {
    try {
      await apiRequest(`/api/admin/patients/${id}`, { method: 'DELETE' });
      setBanner({ type: 'ok', text: `Patient #${id} deleted.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleApptStatus = async (id: number, status: string) => {
    setBanner(null);
    try {
      await apiRequest(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setBanner({ type: 'ok', text: `Appointment #${id} updated to ${status}.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  const handleAddDentist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/dentists', {
        method: 'POST',
        body: JSON.stringify({ ...newDentist, consultation_fee: Number(newDentist.consultation_fee) }),
      });
      setNewDentist({
        name: '',
        title: 'Attending Dentist',
        specialization: '',
        qualifications: 'DDS',
        license_no: '',
        consultation_fee: '130',
        working_days: 'Mon,Tue,Wed,Thu,Fri',
        start_time: '09:00',
        end_time: '17:00',
        holiday_dates: '',
      });
      setBanner({ type: 'ok', text: 'Dentist profile and schedule created.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add dentist.' });
    }
  };

  const handleUpdateDentistSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDentist) return;
    try {
      await apiRequest(`/api/admin/dentists/${editingDentist.id}`, {
        method: 'PUT',
        body: JSON.stringify(editingDentist),
      });
      setEditingDentist(null);
      setBanner({ type: 'ok', text: 'Dentist schedule and holidays updated.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update schedule.' });
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({ ...newStaff, salary: Number(newStaff.salary) }),
      });
      setNewStaff({
        name: '',
        role_title: '',
        department: 'Patient Reception',
        phone: '',
        email: '',
        shift: 'Day (09:00 - 17:00)',
        salary: '4500',
      });
      setBanner({ type: 'ok', text: 'Staff member added.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add staff.' });
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/services', {
        method: 'POST',
        body: JSON.stringify({
          ...newService,
          duration_minutes: Number(newService.duration_minutes),
          price: Number(newService.price),
        }),
      });
      setNewService({ name: '', category: 'Preventive', description: '', duration_minutes: '45', price: '180' });
      setBanner({ type: 'ok', text: 'Service added to clinic catalog.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add service.' });
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/invoices', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: Number(newInvoice.patient_id),
          discount: Number(newInvoice.discount || 0),
          due_date: newInvoice.due_date,
          items: [{ description: newInvoice.description, qty: 1, unit_price: Number(newInvoice.unit_price) }],
        }),
      });
      setBanner({ type: 'ok', text: 'Invoice generated and posted to patient account.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to generate invoice.' });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payForm.invoiceId) return;
    try {
      await apiRequest('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoice_id: payForm.invoiceId,
          amount: Number(payForm.amount),
          method: payForm.method,
          reference_no: payForm.ref,
        }),
      });
      setPayForm({ invoiceId: null, amount: '', method: 'card', ref: '' });
      setBanner({ type: 'ok', text: 'Payment recorded successfully.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to record payment.' });
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...newExpense, amount: Number(newExpense.amount) }),
      });
      setNewExpense({ title: '', category: 'supplies', amount: '', expense_date: '2026-11-23', vendor: '' });
      setBanner({ type: 'ok', text: 'Expense entry logged.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to log expense.' });
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/inventory', {
        method: 'POST',
        body: JSON.stringify({
          ...newInvItem,
          quantity: Number(newInvItem.quantity),
          reorder_level: Number(newInvItem.reorder_level),
          unit_cost: Number(newInvItem.unit_cost),
        }),
      });
      setNewInvItem({
        item_code: '',
        name: '',
        category: 'consumable',
        quantity: '20',
        unit: 'boxes',
        reorder_level: '10',
        unit_cost: '25',
        supplier: '',
        expiry_date: '2028-01-01',
      });
      setBanner({ type: 'ok', text: 'Inventory item added.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add item.' });
    }
  };

  const handleRestock = async (item: InventoryItem, delta: number) => {
    try {
      await apiRequest(`/api/admin/inventory/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          quantity: Math.max(0, item.quantity + delta),
          reorder_level: item.reorder_level,
          unit_cost: item.unit_cost,
          supplier: item.supplier,
          expiry_date: item.expiry_date,
        }),
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Stock update failed.' });
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const snapshot = await apiRequest<Record<string, unknown>>('/api/admin/backup');
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `harborview_dental_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBanner({ type: 'ok', text: 'Database JSON backup downloaded and logged.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Backup failed.' });
    }
  };

  const handleVerifyRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiRequest<{ message: string }>('/api/admin/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      setBanner({ type: 'ok', text: res.message });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Invalid backup file.' });
    }
  };

  const exportReportCsv = () => {
    if (!report) return;
    const rows = [
      ['Period', report.period],
      ['Filter', report.dateFilter],
      ['Revenue', String(report.revenue)],
      ['Expenses', String(report.expenses)],
      ['Net Income', String(report.netIncome)],
      [],
      ['Top Services', 'Bookings', 'Projected Revenue'],
      ...report.topServices.map((s) => [s.name, String(s.bookings), String(s.potential_revenue)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `harborview_report_${report.period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const allNavItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; adminOnly?: boolean }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'patients', label: 'Patients', icon: <Users className="w-4 h-4" /> },
    { id: 'appointments', label: 'Appointments', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'dentists', label: 'Dentists & Schedules', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'staff', label: 'Staff', icon: <Briefcase className="w-4 h-4" />, adminOnly: true },
    { id: 'services', label: 'Services & Treatments', icon: <Sparkles className="w-4 h-4" />, adminOnly: true },
    { id: 'prescriptions', label: 'Prescriptions', icon: <Pill className="w-4 h-4" />, adminOnly: true },
    { id: 'billing', label: 'Billing & Payments', icon: <Receipt className="w-4 h-4" /> },
    { id: 'expenses', label: 'Expenses', icon: <Wallet className="w-4 h-4" />, adminOnly: true },
    { id: 'inventory', label: 'Inventory', icon: <Package className="w-4 h-4" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" />, adminOnly: true },
    { id: 'security', label: 'Logs & Backup', icon: <ShieldAlert className="w-4 h-4" />, adminOnly: true },
  ];
  const navItems = allNavItems.filter((item) => isAdmin || !item.adminOnly);

  const filteredPatients = patients.filter(
    (p) =>
      p.name.toLowerCase().includes(patientSearch.toLowerCase()) ||
      p.mrn.toLowerCase().includes(patientSearch.toLowerCase()) ||
      p.phone.includes(patientSearch)
  );

  const filteredAppointments = appointments.filter(
    (a) => apptStatusFilter === 'all' || a.status === apptStatusFilter
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="px-5 py-4 border-b border-slate-200">
            <div className="text-base font-bold text-slate-900">SMILE 'n SHINE</div>
            <div className="text-xs text-slate-500 mt-0.5 capitalize">
              {user.role} Operations Console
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
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-sm text-slate-500">
            Clinic Operations <span className="mx-1.5">/</span>{' '}
            <span className="font-semibold text-slate-900 capitalize">{tab}</span>
          </div>
          <div className="text-xs text-slate-600">
            Signed in as <span className="font-semibold text-slate-900">{user.name}</span> ({user.role})
          </div>
        </header>

        <main className="p-6 max-w-7xl w-full space-y-6">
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

          {loading || !overview ? (
            <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Total Patients</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {overview.kpis.totalPatients}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{overview.kpis.totalDentists} active dentists</div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Appointments</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {overview.kpis.totalAppointments}
                      </div>
                      <div className="text-xs text-amber-700 mt-1">{overview.kpis.pendingAppointments} pending review</div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Collected Revenue</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        ${overview.kpis.totalRevenue.toFixed(2)}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Dues: <span className="font-mono">${overview.kpis.pendingDues.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Low-Stock Alerts</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        {overview.kpis.lowStockCount}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">Items at or below reorder</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="text-base font-semibold text-slate-900">Recent Clinic Appointments</h3>
                        <button
                          type="button"
                          onClick={() => setTab('appointments')}
                          className="text-xs font-medium text-yellow-700 hover:underline"
                        >
                          Manage Queue
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {overview.recentAppointments.map((a) => (
                          <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
                            <div>
                              <div className="font-medium text-slate-900">
                                {a.patient_name} · <span className="text-slate-600 font-normal">{a.service_name}</span>
                              </div>
                              <div className="text-xs text-slate-500">
                                {a.dentist_name} · <span className="font-mono">{a.appointment_date} {a.start_time}</span>
                              </div>
                            </div>
                            <span className="text-xs font-medium capitalize text-slate-700">{a.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200">
                        <h3 className="text-base font-semibold text-slate-900">Contact Inquiries ({inquiries.length})</h3>
                      </div>
                      {inquiries.length === 0 ? (
                        <p className="p-5 text-sm text-slate-500">No contact inquiries yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {inquiries.slice(0, 5).map((inq) => (
                            <div key={inq.id} className="p-4 text-sm">
                              <div className="font-semibold text-slate-900">{inq.subject}</div>
                              <div className="text-xs text-slate-500">
                                {inq.name} ({inq.email})
                              </div>
                              <p className="text-xs text-slate-600 mt-1">{inq.message}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'patients' && (
                <div className="space-y-6">
                  <form onSubmit={handleAddPatient} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">Register New Patient</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                      <input
                        type="text"
                        required
                        placeholder="Full Name"
                        value={newPatient.name}
                        onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="email"
                        required
                        placeholder="Email"
                        value={newPatient.email}
                        onChange={(e) => setNewPatient({ ...newPatient, email: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="tel"
                        required
                        placeholder="Phone"
                        value={newPatient.phone}
                        onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="date"
                        value={newPatient.dob}
                        onChange={(e) => setNewPatient({ ...newPatient, dob: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                      >
                        Add Patient
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                      <h3 className="text-base font-semibold text-slate-900">Patient Directory ({filteredPatients.length})</h3>
                      <div className="relative w-64">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={patientSearch}
                          onChange={(e) => setPatientSearch(e.target.value)}
                          placeholder="Search name, MRN, phone..."
                          className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-3 px-4 font-medium">MRN</th>
                            <th className="py-3 px-4 font-medium">Name</th>
                            <th className="py-3 px-4 font-medium">Contact</th>
                            <th className="py-3 px-4 font-medium">Allergies</th>
                            <th className="py-3 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredPatients.map((p) => (
                            <tr key={p.id}>
                              <td className="py-3 px-4 font-mono text-xs text-slate-700">{p.mrn}</td>
                              <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                              <td className="py-3 px-4 text-xs text-slate-600">
                                {p.email} · {p.phone}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-700">{p.allergies}</td>
                              <td className="py-3 px-4 text-right space-x-3">
                                <button
                                  type="button"
                                  onClick={() => setEditingPatient(p)}
                                  className="text-xs font-medium text-yellow-700 hover:underline"
                                >
                                  Edit
                                </button>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePatient(p.id)}
                                    className="text-xs font-medium text-red-700 hover:underline"
                                  >
                                    Delete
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

              {tab === 'appointments' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <h3 className="text-base font-semibold text-slate-900">Appointment Queue</h3>
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {['all', 'pending', 'confirmed', 'completed', 'cancelled'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setApptStatusFilter(st)}
                          className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                            apptStatusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Date & Time</th>
                          <th className="py-3 px-4 font-medium">Patient</th>
                          <th className="py-3 px-4 font-medium">Dentist</th>
                          <th className="py-3 px-4 font-medium">Service</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAppointments.map((a) => (
                          <tr key={a.id}>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-800">
                              {a.appointment_date} · {a.start_time}–{a.end_time}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {a.patient_name} <span className="font-mono text-xs text-slate-500">({a.patient_mrn})</span>
                            </td>
                            <td className="py-3 px-4 text-slate-700">{a.dentist_name}</td>
                            <td className="py-3 px-4 text-slate-700">{a.service_name}</td>
                            <td className="py-3 px-4 capitalize text-xs font-medium text-slate-700">{a.status}</td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              {a.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => handleApptStatus(a.id, 'confirmed')}
                                  className="text-xs font-medium text-yellow-700 hover:underline"
                                >
                                  Approve
                                </button>
                              )}
                              {['pending', 'confirmed', 'rescheduled'].includes(a.status) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApptStatus(a.id, 'completed')}
                                    className="text-xs font-medium text-slate-800 hover:underline"
                                  >
                                    Complete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleApptStatus(a.id, 'cancelled')}
                                    className="text-xs font-medium text-red-700 hover:underline"
                                  >
                                    Reject / Cancel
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
              )}

              {tab === 'dentists' && (
                <div className="space-y-6">
                  {isAdmin && (
                    <form onSubmit={handleAddDentist} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                      <h3 className="text-base font-semibold text-slate-900">Add Dentist & Clinic Schedule</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          required
                          placeholder="Doctor Full Name"
                          value={newDentist.name}
                          onChange={(e) => setNewDentist({ ...newDentist, name: e.target.value })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Specialization"
                          value={newDentist.specialization}
                          onChange={(e) => setNewDentist({ ...newDentist, specialization: e.target.value })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          required
                          placeholder="License Number"
                          value={newDentist.license_no}
                          onChange={(e) => setNewDentist({ ...newDentist, license_no: e.target.value })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                        <input
                          type="text"
                          placeholder="Working Days (Mon,Tue...)"
                          value={newDentist.working_days}
                          onChange={(e) => setNewDentist({ ...newDentist, working_days: e.target.value })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                      >
                        Add Dentist
                      </button>
                    </form>
                  )}

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">Dentist Profiles & Schedule Availability</h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {dentists.map((d) => (
                        <div key={d.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div>
                            <div className="font-semibold text-slate-900">{d.name}</div>
                            <div className="text-xs text-yellow-700">{d.specialization} · {d.qualifications}</div>
                            <div className="text-xs text-slate-500 mt-1 font-mono">
                              Days: {d.working_days} · Hours: {d.start_time}–{d.end_time} · Holidays: {d.holiday_dates || 'None'}
                            </div>
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setEditingDentist(d)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                            >
                              Edit Schedule / Holidays
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'staff' && isAdmin && (
                <div className="space-y-6">
                  <form onSubmit={handleAddStaff} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">Add Clinic Staff Member</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Full Name"
                        value={newStaff.name}
                        onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Role Title"
                        value={newStaff.role_title}
                        onChange={(e) => setNewStaff({ ...newStaff, role_title: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="email"
                        required
                        placeholder="Email"
                        value={newStaff.email}
                        onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="number"
                        placeholder="Monthly Salary ($)"
                        value={newStaff.salary}
                        onChange={(e) => setNewStaff({ ...newStaff, salary: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                      >
                        Add Staff
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Name</th>
                          <th className="py-3 px-4 font-medium">Role & Department</th>
                          <th className="py-3 px-4 font-medium">Shift</th>
                          <th className="py-3 px-4 font-medium text-right">Monthly Salary</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {staff.map((st) => (
                          <tr key={st.id}>
                            <td className="py-3 px-4 font-medium text-slate-900">{st.name}</td>
                            <td className="py-3 px-4 text-xs text-slate-600">{st.role_title} · {st.department}</td>
                            <td className="py-3 px-4 text-xs text-slate-600">{st.shift}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">${st.salary.toFixed(2)}</td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/admin/staff/${st.id}`, { method: 'DELETE' });
                                  await loadAll();
                                }}
                                className="text-xs font-medium text-red-700 hover:underline"
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'services' && isAdmin && (
                <div className="space-y-6">
                  <form onSubmit={handleAddService} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">Add Dental Service & Pricing</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Service Name"
                        value={newService.name}
                        onChange={(e) => setNewService({ ...newService, name: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Category"
                        value={newService.category}
                        onChange={(e) => setNewService({ ...newService, category: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="number"
                        required
                        placeholder="Price ($)"
                        value={newService.price}
                        onChange={(e) => setNewService({ ...newService, price: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                      >
                        Add Service
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">Service Catalog</h3>
                    </div>
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Service</th>
                          <th className="py-3 px-4 font-medium">Category</th>
                          <th className="py-3 px-4 font-medium">Duration</th>
                          <th className="py-3 px-4 font-medium text-right">Fee</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {services.map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 px-4 font-medium text-slate-900">{s.name}</td>
                            <td className="py-3 px-4 text-xs text-slate-600">{s.category}</td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600">{s.duration_minutes}m</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">${s.price.toFixed(2)}</td>
                            <td className="py-3 px-4 text-right">
                              {s.active === 1 ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiRequest(`/api/admin/services/${s.id}`, { method: 'DELETE' });
                                    await loadAll();
                                  }}
                                  className="text-xs font-medium text-red-700 hover:underline"
                                >
                                  Deactivate
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">Inactive</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">Clinic-Wide Treatments ({treatments.length})</h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {treatments.map((t) => (
                        <div key={t.id} className="px-5 py-3 flex items-center justify-between text-sm">
                          <div>
                            <div className="font-medium text-slate-900">{t.title} — {t.patient_name}</div>
                            <div className="text-xs text-slate-500">{t.dentist_name} · Teeth: {t.tooth_numbers || 'N/A'}</div>
                          </div>
                          <div className="text-right font-mono text-xs">
                            <span className="block font-semibold text-slate-900">${t.cost.toFixed(2)}</span>
                            <span className="capitalize text-slate-500">{t.status.replace('_', ' ')}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'prescriptions' && isAdmin && (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h3 className="text-base font-semibold text-slate-900">Clinic Prescription Registry</h3>
                  </div>
                  {prescriptions.map((rx) => (
                    <div key={rx.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-mono text-slate-500">
                          RX-{rx.id} · {rx.issued_date} · {rx.patient_name} ({rx.patient_mrn})
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">{rx.diagnosis}</div>
                        <div className="text-xs text-slate-500">Prescriber: {rx.dentist_name}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveRx(rx)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg"
                      >
                        Print / View
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'billing' && (
                <div className="space-y-6">
                  <form onSubmit={handleCreateInvoice} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">Generate Patient Invoice</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                      <select
                        value={newInvoice.patient_id}
                        onChange={(e) => setNewInvoice({ ...newInvoice, patient_id: Number(e.target.value) })}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {patients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.mrn})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="Procedure description"
                        value={newInvoice.description}
                        onChange={(e) => setNewInvoice({ ...newInvoice, description: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                      />
                      <input
                        type="number"
                        required
                        placeholder="Amount ($)"
                        value={newInvoice.unit_price}
                        onChange={(e) => setNewInvoice({ ...newInvoice, unit_price: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                      >
                        Issue Invoice
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">Invoices & Collections</h3>
                    </div>
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Invoice #</th>
                          <th className="py-3 px-4 font-medium">Patient</th>
                          <th className="py-3 px-4 font-medium text-right">Total</th>
                          <th className="py-3 px-4 font-medium text-right">Due</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">{inv.invoice_no}</td>
                            <td className="py-3 px-4 text-slate-800">{inv.patient_name}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">${inv.total.toFixed(2)}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">${inv.due_amount.toFixed(2)}</td>
                            <td className="py-3 px-4 capitalize text-xs font-medium">{inv.status}</td>
                            <td className="py-3 px-4 text-right">
                              {inv.due_amount > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPayForm({
                                      invoiceId: inv.id,
                                      amount: String(inv.due_amount),
                                      method: 'card',
                                      ref: '',
                                    })
                                  }
                                  className="text-xs font-medium text-yellow-700 hover:underline"
                                >
                                  Record Payment
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">Recent Payment Transactions</h3>
                    </div>
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Date</th>
                          <th className="py-3 px-4 font-medium">Patient</th>
                          <th className="py-3 px-4 font-medium">Invoice</th>
                          <th className="py-3 px-4 font-medium">Method</th>
                          <th className="py-3 px-4 font-medium text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {payments.map((py) => (
                          <tr key={py.id}>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600">{py.paid_at.slice(0, 16)}</td>
                            <td className="py-3 px-4 text-slate-900">{py.patient_name}</td>
                            <td className="py-3 px-4 font-mono text-xs">{py.invoice_no}</td>
                            <td className="py-3 px-4 capitalize text-xs text-slate-700">{py.method.replace('_', ' ')}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">${py.amount.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'expenses' && isAdmin && (
                <div className="space-y-6">
                  <form onSubmit={handleAddExpense} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-900">Log Clinic Expense</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Expense Title"
                        value={newExpense.title}
                        onChange={(e) => setNewExpense({ ...newExpense, title: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                      />
                      <select
                        value={newExpense.category}
                        onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="supplies">Supplies</option>
                        <option value="salaries">Salaries</option>
                        <option value="utilities">Utilities</option>
                        <option value="maintenance">Maintenance</option>
                        <option value="equipment">Equipment</option>
                        <option value="rent">Rent</option>
                      </select>
                      <input
                        type="number"
                        required
                        placeholder="Amount ($)"
                        value={newExpense.amount}
                        onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                      >
                        Log Expense
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Date</th>
                          <th className="py-3 px-4 font-medium">Description</th>
                          <th className="py-3 px-4 font-medium">Category</th>
                          <th className="py-3 px-4 font-medium text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expenses.map((ex) => (
                          <tr key={ex.id}>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600">{ex.expense_date}</td>
                            <td className="py-3 px-4 font-medium text-slate-900">{ex.title}</td>
                            <td className="py-3 px-4 capitalize text-xs text-slate-600">{ex.category}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">${ex.amount.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'inventory' && (
                <div className="space-y-6">
                  {isAdmin && (
                    <form onSubmit={handleAddInventory} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                      <h3 className="text-base font-semibold text-slate-900">Add Dental Equipment / Medicine Stock</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                        <input
                          type="text"
                          required
                          placeholder="Item Code (SUP-200)"
                          value={newInvItem.item_code}
                          onChange={(e) => setNewInvItem({ ...newInvItem, item_code: e.target.value })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Item Name"
                          value={newInvItem.name}
                          onChange={(e) => setNewInvItem({ ...newInvItem, name: e.target.value })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                        />
                        <input
                          type="number"
                          required
                          placeholder="Quantity"
                          value={newInvItem.quantity}
                          onChange={(e) => setNewInvItem({ ...newInvItem, quantity: e.target.value })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                        >
                          Add Item
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Code</th>
                          <th className="py-3 px-4 font-medium">Item Name</th>
                          <th className="py-3 px-4 font-medium">Category</th>
                          <th className="py-3 px-4 font-medium text-right">Stock</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          {isAdmin && <th className="py-3 px-4 font-medium text-right">Adjust</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {inventory.map((it) => {
                          const isLow = it.quantity <= it.reorder_level;
                          return (
                            <tr key={it.id}>
                              <td className="py-3 px-4 font-mono text-xs text-slate-700">{it.item_code}</td>
                              <td className="py-3 px-4 font-medium text-slate-900">{it.name}</td>
                              <td className="py-3 px-4 capitalize text-xs text-slate-600">{it.category}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {it.quantity} {it.unit}
                              </td>
                              <td className="py-3 px-4 text-xs font-medium">
                                {isLow ? (
                                  <span className="text-red-700">Low Stock (Min {it.reorder_level})</span>
                                ) : (
                                  <span className="text-emerald-700">In Stock</span>
                                )}
                              </td>
                              {isAdmin && (
                                <td className="py-3 px-4 text-right space-x-2">
                                  <button
                                    type="button"
                                    onClick={() => handleRestock(it, 5)}
                                    className="text-xs font-medium text-yellow-700 hover:underline"
                                  >
                                    +5 Restock
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRestock(it, -1)}
                                    className="text-xs font-medium text-slate-600 hover:underline"
                                  >
                                    -1 Use
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'reports' && isAdmin && report && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['daily', 'monthly', 'yearly'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setReportPeriod(p)}
                          className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                            reportPeriod === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                          }`}
                        >
                          {p} Report
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={exportReportCsv}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      <Download className="w-4 h-4" />
                      Download CSV Report
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-200 rounded-xl bg-white divide-y md:divide-y-0 md:divide-x divide-slate-200">
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Collected Revenue ({report.dateFilter})</div>
                      <div className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1">
                        ${report.revenue.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Operating Expenses ({report.dateFilter})</div>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                        ${report.expenses.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-slate-500">Net Position</div>
                      <div
                        className={`font-mono text-2xl font-semibold tabular-nums mt-1 ${
                          report.netIncome >= 0 ? 'text-yellow-700' : 'text-red-700'
                        }`}
                      >
                        ${report.netIncome.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                      <h3 className="text-base font-semibold text-slate-900">Top Services by Booking Volume</h3>
                      {report.topServices.map((s) => (
                        <div key={s.name} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-slate-800">{s.name}</span>
                            <span className="font-mono text-slate-600 tabular-nums">
                              {s.bookings} visits · ${s.potential_revenue.toFixed(0)}
                            </span>
                          </div>
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-yellow-400 rounded-full"
                              style={{ width: `${Math.min(100, s.bookings * 25)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                      <h3 className="text-base font-semibold text-slate-900">Payment Methods Breakdown</h3>
                      {report.paymentMethods.length === 0 ? (
                        <p className="text-sm text-slate-500">No payments recorded in this period.</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {report.paymentMethods.map((pm) => (
                            <div key={pm.method} className="py-2.5 flex items-center justify-between text-sm">
                              <span className="capitalize text-slate-800">{pm.method.replace('_', ' ')}</span>
                              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                ${pm.total.toFixed(2)} ({pm.count} txns)
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'security' && isAdmin && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">Database Backup & Recovery</h3>
                      <p className="text-xs text-slate-600 mt-1">
                        Export a complete JSON snapshot of all 15+ clinic tables or verify a backup archive.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleDownloadBackup}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
                      >
                        <Download className="w-4 h-4" />
                        Download Backup JSON
                      </button>
                      <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        Verify / Restore Backup
                        <input type="file" accept=".json" onChange={handleVerifyRestore} className="hidden" />
                      </label>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="text-base font-semibold text-slate-900">System Activity Audit Logs</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-4 font-medium">Timestamp</th>
                            <th className="py-2.5 px-4 font-medium">Actor</th>
                            <th className="py-2.5 px-4 font-medium">Action</th>
                            <th className="py-2.5 px-4 font-medium">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {logs.map((lg) => (
                            <tr key={lg.id}>
                              <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{lg.created_at}</td>
                              <td className="py-2.5 px-4 font-medium text-slate-900">
                                {lg.user_name} <span className="text-slate-500">({lg.role})</span>
                              </td>
                              <td className="py-2.5 px-4 font-mono text-yellow-800">{lg.action}</td>
                              <td className="py-2.5 px-4 text-slate-700">{lg.details}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Edit Patient Modal */}
      {editingPatient && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEditPatient} className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Edit Patient {editingPatient.mrn}</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={editingPatient.name}
                onChange={(e) => setEditingPatient({ ...editingPatient, name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="tel"
                required
                value={editingPatient.phone}
                onChange={(e) => setEditingPatient({ ...editingPatient, phone: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={editingPatient.allergies}
                onChange={(e) => setEditingPatient({ ...editingPatient, allergies: e.target.value })}
                placeholder="Allergies"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPatient(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Dentist Schedule Modal */}
      {editingDentist && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateDentistSchedule} className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Schedule & Leave — {editingDentist.name}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Working Days</label>
                <input
                  type="text"
                  value={editingDentist.working_days}
                  onChange={(e) => setEditingDentist({ ...editingDentist, working_days: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Consultation Fee ($)</label>
                <input
                  type="number"
                  value={editingDentist.consultation_fee}
                  onChange={(e) => setEditingDentist({ ...editingDentist, consultation_fee: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Time</label>
                <input
                  type="time"
                  value={editingDentist.start_time}
                  onChange={(e) => setEditingDentist({ ...editingDentist, start_time: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Time</label>
                <input
                  type="time"
                  value={editingDentist.end_time}
                  onChange={(e) => setEditingDentist({ ...editingDentist, end_time: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Holiday / Leave Dates (YYYY-MM-DD, comma-separated)</label>
                <input
                  type="text"
                  value={editingDentist.holiday_dates}
                  onChange={(e) => setEditingDentist({ ...editingDentist, holiday_dates: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDentist(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
              >
                Save Schedule
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Payment Modal */}
      {payForm.invoiceId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleRecordPayment} className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Record Clinic Payment</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount ($)</label>
              <input
                type="number"
                step="0.01"
                required
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="cash">Cash</option>
                <option value="card">Credit / Debit Card</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="mobile_banking">Mobile Financial Services</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reference Number</label>
              <input
                type="text"
                value={payForm.ref}
                onChange={(e) => setPayForm({ ...payForm, ref: e.target.value })}
                placeholder="Transaction / Receipt ID"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayForm({ invoiceId: null, amount: '', method: 'card', ref: '' })}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500"
              >
                Confirm Payment
              </button>
            </div>
          </form>
        </div>
      )}

      <PrescriptionModal prescription={activeRx} onClose={() => setActiveRx(null)} />
    </div>
  );
};
