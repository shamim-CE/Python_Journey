export type UserRole = 'admin' | 'dentist' | 'receptionist' | 'patient';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  name: string;
  phone: string;
  status: string;
  patientId?: number | null;
  dentistId?: number | null;
  staffId?: number | null;
}

export interface Dentist {
  id: number;
  user_id: number | null;
  name: string;
  title: string;
  specialization: string;
  qualifications: string;
  license_no: string;
  experience_years: number;
  bio: string;
  avatar_url: string;
  consultation_fee: number;
  working_days: string; // comma-separated e.g. "Mon,Tue,Wed,Thu,Fri"
  start_time: string;   // "09:00"
  end_time: string;     // "17:00"
  holiday_dates: string; // comma-separated YYYY-MM-DD
  active: number;
}

export interface Service {
  id: number;
  name: string;
  category: string;
  description: string;
  duration_minutes: number;
  price: number;
  active: number;
}

export interface Patient {
  id: number;
  user_id: number | null;
  mrn: string;
  name: string;
  email: string;
  phone: string;
  dob: string;
  gender: string;
  blood_group: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  allergies: string;
  medical_conditions: string;
  dental_history: string;
  insurance_provider: string;
  insurance_id: string;
  created_at: string;
}

export interface StaffMember {
  id: number;
  user_id: number | null;
  name: string;
  role_title: string;
  department: string;
  phone: string;
  email: string;
  shift: string;
  salary: number;
  hire_date: string;
  status: string;
}

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rescheduled';

export interface Appointment {
  id: number;
  patient_id: number;
  dentist_id: number;
  service_id: number;
  appointment_date: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  reason: string;
  notes: string;
  created_at: string;
  patient_name?: string;
  patient_phone?: string;
  patient_mrn?: string;
  dentist_name?: string;
  dentist_specialization?: string;
  service_name?: string;
  service_price?: number;
  service_duration?: number;
}

export interface Treatment {
  id: number;
  patient_id: number;
  dentist_id: number;
  appointment_id: number | null;
  service_id: number | null;
  title: string;
  category: string;
  tooth_numbers: string;
  cost: number;
  duration_minutes: number;
  status: 'planned' | 'in_progress' | 'completed';
  clinical_notes: string;
  follow_up_date: string;
  created_at: string;
  patient_name?: string;
  dentist_name?: string;
  service_name?: string;
}

export interface MedicationItem {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export interface Prescription {
  id: number;
  patient_id: number;
  dentist_id: number;
  treatment_id: number | null;
  diagnosis: string;
  medications_json: string;
  instructions: string;
  issued_date: string;
  valid_until: string;
  patient_name?: string;
  patient_mrn?: string;
  dentist_name?: string;
  dentist_license?: string;
}

export interface InvoiceItem {
  description: string;
  qty: number;
  unit_price: number;
  total: number;
}

export interface Invoice {
  id: number;
  invoice_no: string;
  patient_id: number;
  appointment_id: number | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid_amount: number;
  due_amount: number;
  status: 'unpaid' | 'partial' | 'paid';
  issued_date: string;
  due_date: string;
  items_json: string;
  patient_name?: string;
  patient_mrn?: string;
}

export interface Payment {
  id: number;
  invoice_id: number;
  patient_id: number;
  amount: number;
  method: 'cash' | 'card' | 'bank_transfer' | 'mobile_banking';
  reference_no: string;
  paid_at: string;
  recorded_by: string;
  invoice_no?: string;
  patient_name?: string;
}

export interface MedicalRecord {
  id: number;
  patient_id: number;
  dentist_id: number;
  visit_date: string;
  chief_complaint: string;
  symptoms: string;
  diagnosis: string;
  examination_findings: string;
  treatment_plan: string;
  follow_up_notes: string;
  patient_name?: string;
  dentist_name?: string;
}

export type ToothCondition =
  | 'healthy'
  | 'caries'
  | 'filled'
  | 'crown'
  | 'root_canal'
  | 'missing'
  | 'implant'
  | 'bridge'
  | 'extraction_needed';

export interface DentalChartEntry {
  id?: number;
  patient_id: number;
  tooth_number: number; // 1-32 Universal Numbering
  condition: ToothCondition;
  surface: string;
  notes: string;
  updated_by: string;
  updated_at: string;
}

export interface InventoryItem {
  id: number;
  item_code: string;
  name: string;
  category: 'equipment' | 'medicine' | 'consumable';
  quantity: number;
  unit: string;
  reorder_level: number;
  unit_cost: number;
  supplier: string;
  expiry_date: string;
  last_restocked: string;
}

export interface Expense {
  id: number;
  title: string;
  category: 'salaries' | 'supplies' | 'utilities' | 'maintenance' | 'equipment' | 'rent';
  amount: number;
  expense_date: string;
  vendor: string;
  notes: string;
  recorded_by: string;
}

export interface ClinicNotification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: 'appointment' | 'billing' | 'followup' | 'system';
  is_read: number;
  created_at: string;
}

export interface PatientDocument {
  id: number;
  patient_id: number;
  uploaded_by: string;
  title: string;
  doc_type: 'xray' | 'lab_report' | 'treatment_plan' | 'consent';
  file_name: string;
  file_size: string;
  notes: string;
  uploaded_at: string;
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  user_name: string;
  role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export interface ContactInquiry {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}
