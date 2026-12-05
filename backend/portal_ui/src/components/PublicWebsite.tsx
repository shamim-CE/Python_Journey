import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  MapPin,
  Phone,
  Mail,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  X,
  Building2,
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AuthUser, Dentist, Service } from '../types';

interface PublicWebsiteProps {
  services?: Service[];
  dentists?: Dentist[];
  currentUser: AuthUser | null;
  onLoginSuccess: (user: AuthUser) => void;
  onOpenPortal: () => void;
}

interface TreatmentGroup {
  category: string;
  note?: string;
  wide?: boolean;
  items: string[];
}

interface TimeSlot {
  time: string;
  endTime: string;
  available: boolean;
}

const TREATMENT_GROUPS: TreatmentGroup[] = [
  {
    category: 'General & Preventive Care',
    items: ['Consultation', 'Scaling', 'Polishing', 'Tooth Whitening (Both Jaws)'],
  },
  {
    category: 'Filling',
    note: 'Per tooth',
    wide: true,
    items: [
      'Zinc Oxide Eugenol Filling',
      'Zinc Oxide Eugenol + Ca(OH)2',
      'Silver Amalgam',
      'Autocured Glass Ionomer',
      'Light-Cured Glass Ionomer',
      'Light-Cured Composite',
      'Median Diastema Closure',
      'Miracle Mix',
    ],
  },
  {
    category: 'Crown or Cap',
    wide: true,
    items: [
      'Porcelain Crown',
      'Wisdom Tooth Crown',
      'Porcelain Crown with Pin or Post Retention',
      'Porcelain Crown with Cast Core',
      'Zirconium Crown',
      'Temporary Crown',
      'Crown Removal (Per Tooth)',
    ],
  },
  {
    category: 'Root Canal Treatment',
    note: 'Per tooth',
    items: [
      'Baby Tooth Pulpectomy',
      'Baby Tooth Pulpotomy',
      'Permanent Tooth (1-7)',
      'Wisdom Tooth',
      'RCT with Endomotor',
    ],
  },
  {
    category: 'Extraction',
    items: [
      'Milk Tooth (Per Tooth)',
      'Anterior Tooth (1-5)',
      'Posterior Tooth (6-7)',
      'Wisdom Tooth (8) Normal',
      'Surgical Extraction',
    ],
  },
  {
    category: 'Denture or Artificial Tooth',
    items: ['Acrylic Denture', 'Flexible Denture', 'Complete Denture (28 Teeth)'],
  },
  {
    category: 'Surgical Procedures',
    items: [
      'Operculectomy (Per Tooth)',
      'Apicectomy with RCT',
      'Pocket Curettage (Per Tooth)',
      'Abscess Drainage',
      'Cyst Enucleation',
    ],
  },
  {
    category: 'Orthodontic Treatment',
    items: ['Fixed Braces', 'Braces Removal', 'Retainer (Both Jaws)'],
  },
  {
    category: 'Dental Implant',
    note: 'Per tooth - Osstem, South Korea',
    wide: true,
    items: ['Implant with PFM Crown', 'Implant with Zirconia Crown'],
  },
];

const PATIENT_EXPERIENCE = [
  {
    title: 'Evening care, every single day',
    tag: 'Open daily - 7:00 PM to 10:00 PM',
    text: 'We are open seven days a week in the evening, so you can come in after work, school, or college without taking time off or waiting for the weekend.',
  },
  {
    title: 'A clear plan before anything begins',
    tag: 'Consultation first',
    text: 'Every visit starts with a proper check-up. Your dentist explains what is happening with your teeth, walks you through the options, and agrees the plan with you before treatment starts.',
  },
  {
    title: 'Gentle, comfortable care for all ages',
    tag: 'Children and adults',
    text: 'From a child first visit to restoring a complete smile, we take time to keep you relaxed, use clean sterilised instruments for every patient, and follow up until you are comfortable.',
  },
];

const DEFAULT_SLOTS: TimeSlot[] = [
  { time: '19:00', endTime: '19:30', available: true },
  { time: '19:30', endTime: '20:00', available: true },
  { time: '20:00', endTime: '20:30', available: true },
  { time: '20:30', endTime: '21:00', available: true },
  { time: '21:00', endTime: '21:30', available: true },
  { time: '21:30', endTime: '22:00', available: true },
];

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  services: rawServices,
  dentists: rawDentists,
  currentUser,
  onLoginSuccess,
  onOpenPortal,
}) => {
  const services = Array.isArray(rawServices) ? rawServices : [];
  const dentists = Array.isArray(rawDentists) ? rawDentists : [];

  const firstService = services.length > 0 ? services[0] : undefined;
  const firstDentist = dentists.length > 0 ? dentists[0] : undefined;

  const [selectedServiceId, setSelectedServiceId] = useState<number>(firstService?.id ?? 1);
  const [selectedDentistId, setSelectedDentistId] = useState<number>(firstDentist?.id ?? 1);
  const [bookingDate, setBookingDate] = useState<string>('2026-12-05');
  const [slots, setSlots] = useState<TimeSlot[]>(DEFAULT_SLOTS);
  const [slotsLoading, setSlotsLoading] = useState<boolean>(false);
  const [slotsReason, setSlotsReason] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [patientName, setPatientName] = useState<string>(currentUser?.name || '');
  const [patientEmail, setPatientEmail] = useState<string>(currentUser?.email || '');
  const [patientPhone, setPatientPhone] = useState<string>(currentUser?.phone || '');
  const [bookingReason, setBookingReason] = useState<string>('');
  const [bookingSubmitting, setBookingSubmitting] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string>('');
  const [bookingConfirmation, setBookingConfirmation] = useState<{
    id?: number;
    mrn?: string;
    date?: string;
    startTime?: string;
    serviceName?: string;
    message?: string;
  } | null>(null);

  const [contactName, setContactName] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [contactSubject, setContactSubject] = useState<string>('');
  const [contactMessage, setContactMessage] = useState<string>('');
  const [contactSubmitting, setContactSubmitting] = useState<boolean>(false);
  const [contactFeedback, setContactFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [regName, setRegName] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regPhone, setRegPhone] = useState<string>('');
  const [regGender, setRegGender] = useState<string>('Prefer not to say');
  const [regPassword, setRegPassword] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);
  const [suiteImgFailed, setSuiteImgFailed] = useState<boolean>(false);

  const selectedService = services.find((s) => s.id === selectedServiceId);
  const selectedDuration = selectedService?.duration_minutes ?? 45;
  const lastFetchedKeyRef = useRef<string>('');

  useEffect(() => {
    if (currentUser) {
      setPatientName((prev) => prev || currentUser.name || '');
      setPatientEmail((prev) => prev || currentUser.email || '');
      setPatientPhone((prev) => prev || currentUser.phone || '');
    }
  }, [currentUser]);

  useEffect(() => {
    if (services.length > 0 && !services.some((s) => s.id === selectedServiceId)) {
      setSelectedServiceId(services[0].id);
    }
  }, [services, selectedServiceId]);

  useEffect(() => {
    if (dentists.length > 0 && !dentists.some((d) => d.id === selectedDentistId)) {
      setSelectedDentistId(dentists[0].id);
    }
  }, [dentists, selectedDentistId]);

  useEffect(() => {
    if (!selectedDentistId || !bookingDate) return;

    const fetchKey = `${selectedDentistId}-${bookingDate}-${selectedDuration}`;
    if (lastFetchedKeyRef.current === fetchKey) return;
    lastFetchedKeyRef.current = fetchKey;

    let active = true;
    setSlotsLoading(true);
    setSlotsReason('');
    setSelectedTime('');

    const query = `/api/portal/availability?dentistId=${encodeURIComponent(
      String(selectedDentistId)
    )}&date=${encodeURIComponent(bookingDate)}&duration=${encodeURIComponent(String(selectedDuration))}`;

    apiRequest<{
      available?: boolean;
      reason?: string;
      slots?: TimeSlot[];
    }>(query)
      .then((res) => {
        if (!active) return;
        const safeSlots = Array.isArray(res?.slots) ? res.slots : [];
        setSlots(safeSlots.length > 0 ? safeSlots : DEFAULT_SLOTS);
        if (res?.available === false && res?.reason) {
          setSlotsReason(res.reason);
        }
      })
      .catch(() => {
        if (!active) return;
        setSlots(DEFAULT_SLOTS);
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDentistId, bookingDate, selectedDuration]);

  const jumpToBooking = (opts: { serviceId?: number; dentistId?: number; reason?: string }) => {
    if (opts.serviceId) setSelectedServiceId(opts.serviceId);
    if (opts.dentistId) setSelectedDentistId(opts.dentistId);
    if (opts.reason) setBookingReason(opts.reason);
    setBookingConfirmation(null);
    document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError('');
    if (!selectedTime) {
      setBookingError('Please select an available time slot.');
      return;
    }
    setBookingSubmitting(true);
    try {
      const res = await apiRequest<any>('/api/portal/book-appointment', {
        method: 'POST',
        body: JSON.stringify({
          name: patientName,
          patient_name: patientName,
          email: patientEmail,
          phone: patientPhone,
          dentistId: selectedDentistId,
          dentist_id: selectedDentistId,
          serviceId: selectedServiceId,
          date: bookingDate,
          appointment_date: bookingDate,
          startTime: selectedTime,
          appointment_time: selectedTime,
          reason: bookingReason,
          notes: bookingReason || 'Booked via Patient Portal',
        }),
      });

      setBookingConfirmation({
        id: res?.id ?? res?.appointment_id,
        mrn: res?.mrn ?? (res?.patient_id ? `PT-${res.patient_id}` : undefined),
        date: res?.date ?? bookingDate,
        startTime: res?.startTime ?? selectedTime,
        serviceName: res?.serviceName ?? selectedService?.name ?? (bookingReason || 'Dental Consultation'),
        message: res?.message,
      });
      setSlots((prev) => prev.map((s) => (s.time === selectedTime ? { ...s, available: false } : s)));
      setSelectedTime('');
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Could not complete booking.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactFeedback(null);
    setContactSubmitting(true);
    try {
      const res = await apiRequest<{ message?: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          subject: contactSubject,
          message: contactMessage,
        }),
      });
      setContactFeedback({ type: 'ok', text: res?.message || 'Inquiry sent successfully.' });
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      setContactFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send inquiry.',
      });
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<any>('/api/portal/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, username: loginEmail, password: loginPassword }),
      });
      if (res?.token) setAuthToken(res.token);
      if (res?.redirect_url) {
        window.location.href = res.redirect_url;
        return;
      }
      const userObj: AuthUser = res?.user || {
        id: res?.user_id ?? 1,
        name: res?.name || loginEmail,
        email: res?.email || loginEmail,
        role: res?.role || 'admin',
      };
      setAuthModalOpen(false);
      onLoginSuccess(userObj);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<any>('/api/portal/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          phone: regPhone,
          gender: regGender,
          password: regPassword,
        }),
      });
      if (res?.token) setAuthToken(res.token);
      const userObj: AuthUser = res?.user || {
        id: res?.patient?.id ?? res?.id ?? 1,
        name: res?.patient?.name || regName,
        email: res?.patient?.email || regEmail,
        phone: res?.patient?.phone || regPhone,
        role: 'patient',
      };
      setAuthModalOpen(false);
      onLoginSuccess(userObj);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a href="#top" className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            SMILE &apos;n SHINE
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#services" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Services
            </a>
            <a href="#dentists" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Dentists
            </a>
            <a href="#about" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#contact" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Contact
            </a>
            {currentUser ? (
              <button
                type="button"
                onClick={onOpenPortal}
                className="text-yellow-700 hover:text-yellow-800 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                  setAuthModalOpen(true);
                }}
                className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Admin Login
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {!currentUser && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                  setAuthModalOpen(true);
                }}
                className="hidden sm:inline-flex px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Patient Register
              </button>
            )}
            <button
              type="button"
              onClick={() => jumpToBooking({})}
              className="px-4 py-2 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 whitespace-nowrap shrink-0"
            >
              Book Appointment
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
                <div className="space-y-5">
                  <p className="text-xs font-medium text-yellow-700">
                    SMILE &apos;n SHINE Dental Care - Open Daily 7:00 PM to 10:00 PM
                  </p>
                  <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
                    Precision dental care and transparent clinical coordination.
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    Book your appointment online, register as a new patient, or sign in to access clinical management tools.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => jumpToBooking({})}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 whitespace-nowrap"
                  >
                    Book Appointment
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentUser) {
                        onOpenPortal();
                      } else {
                        setAuthMode('register');
                        setAuthError('');
                        setAuthModalOpen(true);
                      }
                    }}
                    className="px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    {currentUser ? 'Go to Dashboard' : 'Patient Registration'}
                  </button>
                  {!currentUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setAuthError('');
                        setAuthModalOpen(true);
                      }}
                      className="px-4 py-3 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                    >
                      Admin Login
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[320px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  {heroImgFailed ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-yellow-50">
                      <Building2 className="w-10 h-10 text-yellow-700 mb-3" />
                      <p className="text-sm font-semibold text-slate-800">SMILE &apos;n SHINE Dental Clinic</p>
                      <p className="text-xs text-slate-500 mt-1">Modern Dental Care & Clinical Suite</p>
                    </div>
                  ) : (
                    <img
                      src="/portal/images/hero_dental_clinic_1795462300183.jpg"
                      alt="SMILE n SHINE dental clinic reception and modern clinical treatment suite"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 bg-slate-50">
              <div className="p-5 flex items-start gap-3">
                <Calendar className="w-5 h-5 text-yellow-700 mt-1 shrink-0" />
                <div>
                  <div className="font-mono text-2xl font-semibold text-slate-900">Schedule</div>
                  <div className="text-xs text-slate-600 mt-1">Evening clinic hours</div>
                </div>
              </div>
              <div className="p-5">
                <div className="font-mono text-2xl font-semibold text-slate-900">Open Everyday</div>
                <div className="text-xs text-slate-600 mt-1">Seven days a week</div>
              </div>
              <div className="p-5">
                <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">7:00 PM</div>
                <div className="text-xs text-slate-600 mt-1">Opening time</div>
              </div>
              <div className="p-5">
                <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">10:00 PM</div>
                <div className="text-xs text-slate-600 mt-1">Closing time</div>
              </div>
            </div>
          </div>
        </section>

        <section id="services" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium text-yellow-700 mb-2">Clinical Treatments</p>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                Transparent dental procedures with live chairside availability.
              </h2>
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              Every treatment begins with a consultation and a clear explanation of your options. Please ask our front desk about fees for your specific case.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {TREATMENT_GROUPS.map((group, index) => (
              <div
                key={group.category}
                className={`bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between hover:border-slate-300 ${
                  group.wide ? 'lg:col-span-2' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-4 text-xs text-slate-500 mb-3">
                    <span className="font-mono tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                    {group.note && <span>{group.note}</span>}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">{group.category}</h3>
                  <ul className={`mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm text-slate-600 ${group.wide ? 'sm:grid-cols-2' : ''}`}>
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-yellow-600 mt-0.5 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-end pt-5 mt-5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => jumpToBooking({ reason: group.category })}
                    className="text-sm font-medium text-yellow-700 hover:text-yellow-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    Book This Treatment
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {dentists.length > 0 && (
          <section id="dentists" className="bg-white border-y border-slate-200">
            <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
              <div className="mb-10">
                <p className="text-xs font-medium text-yellow-700">Clinical Team</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {dentists.map((doc) => (
                  <div
                    key={doc.id}
                    className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-square bg-slate-200 overflow-hidden">
                        {doc.avatar_url ? (
                          <img
                            src={doc.avatar_url}
                            alt={doc.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-slate-200 text-slate-600 text-2xl font-bold">
                            {(doc.name || 'DR')
                              .split(' ')
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((n) => n[0])
                              .join('')}
                          </div>
                        )}
                      </div>
                      <div className="p-6">
                        <p className="text-xs text-slate-500">
                          {doc.experience_years} yrs experience - {doc.license_no}
                        </p>
                        <h3 className="text-lg font-bold text-slate-900 mt-1">{doc.name}</h3>
                        <p className="text-sm font-medium text-yellow-700 mt-0.5">{doc.specialization}</p>
                        <p className="text-xs text-slate-500 mt-1">{doc.qualifications}</p>
                        <p className="text-sm text-slate-600 mt-3 leading-relaxed">{doc.bio}</p>
                      </div>
                    </div>

                    <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-600">
                        <span className="block font-medium text-slate-900">{doc.working_days}</span>
                        <span className="font-mono tabular-nums">
                          {doc.start_time} - {doc.end_time}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToBooking({ dentistId: doc.id })}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        Book Doctor
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section id="about" className="max-w-7xl mx-auto px-6 py-16 lg:py-20 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {suiteImgFailed ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                    <ShieldCheck className="w-10 h-10 text-yellow-700 mb-3" />
                    <p className="text-sm font-semibold text-slate-800">SMILE &apos;n SHINE Treatment Suite</p>
                  </div>
                ) : (
                  <img
                    src="/portal/images/about_dental_suite_1795462301274.jpg"
                    alt="SMILE n SHINE dental treatment suite"
                    referrerPolicy="no-referrer"
                    onError={() => setSuiteImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
              <div>
                <p className="text-xs font-medium text-yellow-700 mb-2">About SMILE &apos;n SHINE - Founded 2020</p>
                <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                  Complete family dental care under one roof since 2020.
                </h2>
                <p className="text-sm text-slate-600 mt-4 leading-relaxed">
                  Founded in 2020, SMILE &apos;n SHINE is a full-service dental clinic caring for children and adults. We are open every day from 7:00 PM to 10:00 PM.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Our Mission</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    To help every patient keep a healthy, confident smile for life through preventive care and honest advice.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Our Facilities</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Modern dental chairs, endomotor root canal care, restorations, crowns, dentures, braces, and implants.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-6">
              <p className="text-xs font-medium text-yellow-700 mb-1">The SMILE &apos;n SHINE Experience</p>
              <h3 className="text-2xl font-bold text-slate-900">What patients experience in our suites</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {PATIENT_EXPERIENCE.map((item) => (
                <div key={item.title} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-base font-semibold text-slate-900">{item.title}</p>
                    <p className="text-sm text-slate-600 leading-relaxed mt-2">{item.text}</p>
                  </div>
                  <div className="pt-4 mt-5 border-t border-slate-100">
                    <p className="text-xs font-medium text-yellow-700">{item.tag}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="booking" className="bg-white border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5 space-y-4">
                <p className="text-xs font-medium text-yellow-700">Online Appointment Booking</p>
                <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                  Book an appointment directly into a specialist&apos;s calendar.
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Select a dentist, date, and time slot, and submit your details to schedule your visit.
                </p>
              </div>

              <div className="lg:col-span-7">
                {bookingConfirmation ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 space-y-4">
                    <div className="flex items-center gap-2.5 text-emerald-800 font-semibold">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>{bookingConfirmation.message || 'Appointment booked successfully!'}</span>
                    </div>
                    <div className="text-sm text-emerald-900 space-y-1">
                      {bookingConfirmation.mrn && (
                        <p>
                          Patient ID / MRN: <strong>{bookingConfirmation.mrn}</strong>
                        </p>
                      )}
                      <p>
                        Date: <strong>{bookingConfirmation.date}</strong> - Time: <strong>{bookingConfirmation.startTime}</strong>
                      </p>
                      <p>
                        Treatment / Reason: <strong>{bookingConfirmation.serviceName}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBookingConfirmation(null)}
                      className="px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
                    >
                      Book Another Appointment
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleBookAppointment} className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-5">
                    {bookingError && (
                      <div className="flex items-center gap-2 p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{bookingError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient Name *</label>
                        <input
                          type="text"
                          required
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                          placeholder="Full name"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number *</label>
                        <input
                          type="tel"
                          required
                          value={patientPhone}
                          onChange={(e) => setPatientPhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email (Optional)</label>
                        <input
                          type="email"
                          value={patientEmail}
                          onChange={(e) => setPatientEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Dentist</label>
                        <select
                          value={selectedDentistId}
                          onChange={(e) => setSelectedDentistId(Number(e.target.value))}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        >
                          {dentists.length > 0 ? (
                            dentists.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} ({d.specialization})
                              </option>
                            ))
                          ) : (
                            <option value={1}>Primary Dentist</option>
                          )}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Appointment Date *</label>
                        <input
                          type="date"
                          required
                          value={bookingDate}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Treatment / Reason</label>
                        <input
                          type="text"
                          value={bookingReason}
                          onChange={(e) => setBookingReason(e.target.value)}
                          placeholder="e.g., Consultation, Scaling, Toothache"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">Available Time Slots *</label>
                      {slotsLoading ? (
                        <p className="text-xs text-slate-500">Checking available slots...</p>
                      ) : slotsReason ? (
                        <p className="text-xs text-amber-700 mb-2">{slotsReason}</p>
                      ) : null}

                      <div className="flex flex-wrap gap-2">
                        {slots.map((slot) => {
                          const isSelected = selectedTime === slot.time;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => setSelectedTime(slot.time)}
                              className={`px-3 py-1.5 text-xs font-mono rounded-lg border ${
                                !slot.available
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through'
                                  : isSelected
                                  ? 'bg-yellow-400 text-slate-950 border-yellow-500 font-semibold'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {slot.time}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={bookingSubmitting}
                      className="w-full sm:w-auto px-6 py-2.5 text-sm font-semibold text-slate-950 bg-yellow-400 rounded-lg hover:bg-yellow-500 disabled:opacity-60"
                    >
                      {bookingSubmitting ? 'Booking...' : 'Confirm Appointment'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        <section id="contact" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-medium text-yellow-700">Contact Us</p>
              <h2 className="text-2xl font-bold text-slate-900">Have a question before your visit?</h2>
              <p className="text-sm text-slate-600">
                Send a message to our clinic desk and we will get back to you promptly.
              </p>
              <div className="space-y-2.5 text-sm text-slate-700 pt-2">
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-yellow-700" />
                  <span>Open Daily: 7:00 PM to 10:00 PM</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-yellow-700" />
                  <span>care@smilenshine.dental</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-yellow-700" />
                  <span>SMILE &apos;n SHINE Dental Clinic</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form onSubmit={handleContactSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                {contactFeedback && (
                  <div
                    className={`p-3 text-sm rounded-lg border ${
                      contactFeedback.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    {contactFeedback.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your name *"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Your email *"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={3}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={contactSubmitting}
                  className="px-5 py-2 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60"
                >
                  {contactSubmitting ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                    authMode === 'login' ? 'bg-yellow-400 text-slate-950' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Admin Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                    authMode === 'register' ? 'bg-yellow-400 text-slate-950' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Patient Registration
                </button>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {authError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {authError}
              </div>
            )}

            {authMode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Username or Email</label>
                  <input
                    type="text"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="admin@smilenshine.com"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 text-sm font-semibold bg-yellow-400 text-slate-950 rounded-lg hover:bg-yellow-500 disabled:opacity-60"
                >
                  {authLoading ? 'Signing in...' : 'Sign In as Admin'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Patient full name"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                    <select
                      value={regGender}
                      onChange={(e) => setRegGender(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option value="Prefer not to say">Prefer not to say</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password (Optional)</label>
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create password"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 text-sm font-semibold bg-yellow-400 text-slate-950 rounded-lg hover:bg-yellow-500 disabled:opacity-60"
                >
                  {authLoading ? 'Registering...' : 'Complete Patient Registration'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};