import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Users, Stethoscope, UserPlus, LogOut, Heart } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { platformAPI } from '../../services/api';
import { StatCard } from '../../components/ui/StatCard';
import { DashboardSkeleton } from '../../components/ui/Skeleton';
import ChangePasswordForm from '../../components/auth/ChangePasswordForm';

function PlatformLayout({ children, title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/platform/login');
  };

  const profileName = user?.profile
    ? `${user.profile.first_name || ''} ${user.profile.last_name || ''}`.trim()
    : user?.email;

  return (
    <div className="min-h-screen flex">
      <aside className="w-72 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800 flex flex-col">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-700 flex items-center justify-center">
              <Heart className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg">Platform</h1>
              <p className="text-xs text-slate-500">Super Admin</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          <Link to="/platform" className="sidebar-link"><Building2 className="w-5 h-5" /> Dashboard</Link>
          <Link to="/platform/hospitals" className="sidebar-link"><Building2 className="w-5 h-5" /> Hospitals</Link>
          <Link to="/platform/hospital-admins" className="sidebar-link"><Users className="w-5 h-5" /> Hospital Admins</Link>
          <Link to="/platform/profile" className="sidebar-link"><Users className="w-5 h-5" /> Account</Link>
        </nav>
        <div className="p-4 border-t border-slate-100 dark:border-slate-800">
          <p className="text-sm font-medium truncate px-4">{profileName}</p>
          <button onClick={handleLogout} className="sidebar-link w-full mt-2 text-rose-500">
            <LogOut className="w-5 h-5" /> Logout
          </button>
        </div>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-lg border-b px-8 py-4">
          <h2 className="text-xl font-semibold">{title}</h2>
        </header>
        <main className="flex-1 p-8 overflow-auto">{children}</main>
      </div>
    </div>
  );
}

export default function PlatformDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    platformAPI.dashboard()
      .then(({ data: res }) => setData(res.data))
      .catch(() => toast.error('Failed to load platform dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PlatformLayout title="Platform Dashboard"><DashboardSkeleton /></PlatformLayout>;

  return (
    <PlatformLayout title="Platform Dashboard">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in">
        <StatCard title="Hospitals" value={data?.total_hospitals || 0} icon={Building2} color="primary" />
        <StatCard title="Hospital Admins" value={data?.total_hospital_admins || 0} icon={Users} color="secondary" />
        <StatCard title="Total Doctors" value={data?.total_doctors || 0} icon={Stethoscope} color="amber" />
        <StatCard title="Total Patients" value={data?.total_patients || 0} icon={UserPlus} color="rose" />
      </div>
      <div className="grid md:grid-cols-2 gap-6 mt-8">
        <Link to="/platform/hospitals" className="card p-6 hover:shadow-md transition-shadow">
          <Building2 className="w-8 h-8 text-primary-500 mb-3" />
          <h3 className="font-semibold">Manage Hospitals</h3>
          <p className="text-sm text-slate-500 mt-1">Create and view hospital tenants</p>
        </Link>
        <Link to="/platform/hospital-admins" className="card p-6 hover:shadow-md transition-shadow">
          <Users className="w-8 h-8 text-secondary-500 mb-3" />
          <h3 className="font-semibold">Hospital Admins</h3>
          <p className="text-sm text-slate-500 mt-1">Provision admin accounts for hospitals</p>
        </Link>
      </div>
    </PlatformLayout>
  );
}

export function PlatformHospitalsPage() {
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', address: '', phone: '', email: '' });

  const load = () => {
    platformAPI.hospitals()
      .then(({ data }) => setHospitals(data.data))
      .catch(() => toast.error('Failed to load hospitals'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await platformAPI.createHospital(form);
      toast.success(`Hospital created! Slug: ${data.data.slug}`);
      setForm({ name: '', address: '', phone: '', email: '' });
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create hospital');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PlatformLayout title="Hospitals">
      <div className="space-y-6 animate-fade-in">
        <div className="flex justify-between items-center">
          <p className="text-slate-500">Create and manage hospital tenants.</p>
          <button type="button" onClick={() => setShowForm(!showForm)} className="btn-primary flex items-center gap-2">
            <Building2 className="w-4 h-4" />
            {showForm ? 'Cancel' : 'Add Hospital'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="card p-6 space-y-4 max-w-2xl">
            <h3 className="font-semibold">New Hospital</h3>
            <div>
              <label className="block text-sm font-medium mb-1.5">Name *</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field" required />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Phone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Address</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="input-field" />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Creating...' : 'Create Hospital'}
            </button>
          </form>
        )}

        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400">Loading...</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 dark:bg-slate-900/50">
                  <th className="text-left p-4 font-medium">Name</th>
                  <th className="text-left p-4 font-medium">Slug</th>
                  <th className="text-left p-4 font-medium">Doctors</th>
                  <th className="text-left p-4 font-medium">Patients</th>
                  <th className="text-left p-4 font-medium">Portal</th>
                </tr>
              </thead>
              <tbody>
                {hospitals.map((h) => (
                  <tr key={h.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="p-4 font-medium">{h.name}</td>
                    <td className="p-4 text-slate-600">{h.slug}</td>
                    <td className="p-4">{h.doctor_count || 0}</td>
                    <td className="p-4">{h.patient_count || 0}</td>
                    <td className="p-4">
                      <Link to={`/${h.slug}`} className="text-primary-500 hover:underline">/{h.slug}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </PlatformLayout>
  );
}

export function PlatformHospitalAdminsPage() {
  const [admins, setAdmins] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    hospitalId: '', email: '', password: '', firstName: '', lastName: '', phone: '',
  });

  const load = () => {
    Promise.all([platformAPI.hospitalAdmins(), platformAPI.hospitals()])
      .then(([admRes, hospRes]) => {
        setAdmins(admRes.data.data);
        setHospitals(hospRes.data.data);
        if (hospRes.data.data.length > 0 && !form.hospitalId) {
          setForm((f) => ({ ...f, hospitalId: hospRes.data.data[0].id }));
        }
      })
      .catch(() => toast.error('Failed to load data'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await platformAPI.createHospitalAdmin(form);
      toast.success(`Admin created! Login: ${data.data.loginId}`);
      setForm({ hospitalId: hospitals[0]?.id || '', email: '', password: '', firstName: '', lastName: '', phone: '' });
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create admin');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PlatformLayout title="Hospital Admins">
      <div className="space-y-6 animate-fade-in">
        <div className="flex justify-between items-center">
          <p className="text-slate-500">Create hospital admin accounts for each tenant.</p>
          <button type="button" onClick={() => setShowForm(!showForm)} className="btn-primary flex items-center gap-2" disabled={hospitals.length === 0}>
            <UserPlus className="w-4 h-4" />
            {showForm ? 'Cancel' : 'Add Admin'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="card p-6 space-y-4 max-w-2xl">
            <h3 className="font-semibold">New Hospital Admin</h3>
            <div>
              <label className="block text-sm font-medium mb-1.5">Hospital *</label>
              <select value={form.hospitalId} onChange={(e) => setForm({ ...form, hospitalId: e.target.value })} className="input-field" required>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>{h.name} ({h.slug})</option>
                ))}
              </select>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">First Name *</label>
                <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Last Name *</label>
                <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="input-field" required />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Email *</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Password *</label>
              <input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="input-field" required minLength={6} />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Creating...' : 'Create Admin'}
            </button>
          </form>
        )}

        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400">Loading...</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 dark:bg-slate-900/50">
                  <th className="text-left p-4 font-medium">Name</th>
                  <th className="text-left p-4 font-medium">Email</th>
                  <th className="text-left p-4 font-medium">Hospital</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="p-4 font-medium">{a.first_name} {a.last_name}</td>
                    <td className="p-4 text-slate-600">{a.email}</td>
                    <td className="p-4">
                      {a.hospital_name}
                      <span className="text-slate-400 text-xs block">/{a.hospital_slug}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </PlatformLayout>
  );
}

export { PlatformLayout };

export function PlatformProfilePage() {
  const { user } = useAuth();

  return (
    <PlatformLayout title="Account & Security">
      <div className="max-w-md space-y-6 animate-fade-in">
        <div className="card p-6">
          <p className="text-sm text-slate-500">Login ID</p>
          <p className="font-medium">{user?.email}</p>
          <p className="text-sm text-slate-500 mt-3">Platform super admin</p>
        </div>
        <ChangePasswordForm />
      </div>
    </PlatformLayout>
  );
}
