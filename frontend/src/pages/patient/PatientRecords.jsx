import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { miscAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { EmptyState } from '../../components/ui/EmptyState';
import ChangePasswordForm from '../../components/auth/ChangePasswordForm';
import { FileText } from 'lucide-react';
import { format } from 'date-fns';

export default function PatientPrescriptions() {
  const { user } = useAuth();
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const isPatient = user?.role === 'patient';

  useEffect(() => {
    miscAPI.prescriptions()
      .then(({ data }) => setPrescriptions(data.data || []))
      .catch((err) => toast.error(err.response?.data?.message || 'Failed to load prescriptions'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="Prescriptions">
      {loading ? (
        <div className="space-y-4">{[1, 2].map((i) => <div key={i} className="card h-32 animate-pulse" />)}</div>
      ) : prescriptions.length === 0 ? (
        <EmptyState icon={FileText} title="No prescriptions" description="Your prescriptions will appear here after consultations." />
      ) : (
        <div className="space-y-4 animate-fade-in">
          {prescriptions.map((pres) => (
            <div key={pres.id} className="card p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  {isPatient ? (
                    <h3 className="font-semibold">Dr. {pres.doctor_first} {pres.doctor_last}</h3>
                  ) : (
                    <h3 className="font-semibold">{pres.patient_first} {pres.patient_last}</h3>
                  )}
                  <p className="text-sm text-slate-500">{format(new Date(pres.created_at), 'MMM d, yyyy')}</p>
                </div>
                <button
                  onClick={async () => {
                    try {
                      const { data } = await miscAPI.downloadPrescriptionPdf(pres.id);
                      const url = window.URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `prescription-${pres.id}.pdf`;
                      a.click();
                      window.URL.revokeObjectURL(url);
                      toast.success('Prescription downloaded');
                    } catch {
                      toast.error('Failed to download PDF');
                    }
                  }}
                  className="btn-outline text-sm"
                >
                  Download PDF
                </button>
              </div>
              {pres.instructions && <p className="text-sm text-slate-600 mb-4">{pres.instructions}</p>}
              {pres.medicines?.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800">
                        <th className="text-left py-2">Medicine</th>
                        <th className="text-left py-2">Dosage</th>
                        <th className="text-left py-2">Schedule</th>
                        <th className="text-left py-2">Days</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pres.medicines.filter((m) => m.name).map((med, i) => (
                        <tr key={i} className="border-b border-slate-50 dark:border-slate-800/50">
                          <td className="py-2 font-medium">{med.name}</td>
                          <td className="py-2">{med.dosage}</td>
                          <td className="py-2">
                            {[med.morning && 'Morning', med.afternoon && 'Afternoon', med.night && 'Night'].filter(Boolean).join(', ')}
                          </td>
                          <td className="py-2">{med.days}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function PatientBills() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    miscAPI.invoices().then(({ data }) => setInvoices(data.data)).catch(() => toast.error('Failed to load bills')).finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="Bills & Invoices">
      {loading ? (
        <div className="space-y-4">{[1, 2].map((i) => <div key={i} className="card h-24 animate-pulse" />)}</div>
      ) : invoices.length === 0 ? (
        <EmptyState icon={FileText} title="No bills yet" description="Your invoices will appear here after consultations." />
      ) : (
        <div className="space-y-4 animate-fade-in">
          {invoices.map((inv) => (
            <div key={inv.id} className="card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="font-semibold">{inv.invoice_number}</p>
                <p className="text-sm text-slate-500">
                  Dr. {inv.doctor_first} {inv.doctor_last} • {format(new Date(inv.created_at), 'MMM d, yyyy')}
                </p>
                {inv.discount_percent > 0 && (
                  <p className="text-sm text-secondary-500">{inv.discount_percent}% loyalty discount applied</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xl font-bold">₹{inv.total_amount}</p>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${inv.status === 'paid' ? 'bg-secondary-100 text-secondary-700' : 'bg-amber-100 text-amber-700'}`}>
                  {inv.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function PatientProfile() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.profile) {
      setForm({
        firstName: user.profile.first_name || '',
        lastName: user.profile.last_name || '',
        age: user.profile.age || '',
        gender: user.profile.gender || 'male',
        phone: user.profile.phone || '',
        address: user.profile.address || '',
        bloodGroup: user.profile.blood_group || '',
        medicalHistory: user.profile.medical_history || '',
        allergies: user.profile.allergies || '',
      });
    }
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await miscAPI.updateProfile(form);
      await refreshUser();
      toast.success('Profile updated');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="My Profile">
      <div className="max-w-2xl space-y-6 animate-fade-in">
        <form onSubmit={handleSubmit} className="card p-8 space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          {[
            ['firstName', 'First Name'], ['lastName', 'Last Name'], ['age', 'Age', 'number'],
            ['phone', 'Phone'], ['address', 'Address'], ['bloodGroup', 'Blood Group'],
          ].map(([name, label, type = 'text']) => (
            <div key={name}>
              <label className="block text-sm font-medium mb-1.5">{label}</label>
              <input name={name} type={type} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} className="input-field" />
            </div>
          ))}
          <div>
            <label className="block text-sm font-medium mb-1.5">Gender</label>
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="input-field">
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1.5">Medical History</label>
          <textarea value={form.medicalHistory} onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })} className="input-field h-24" />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1.5">Allergies</label>
          <textarea value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} className="input-field h-20" />
        </div>
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Changes'}</button>
        </form>

        <ChangePasswordForm />
      </div>
    </DashboardLayout>
  );
}
