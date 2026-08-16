import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Users, Stethoscope, Calendar, DollarSign, XCircle, CheckCircle, UserPlus, Building2, Trash2, Pencil, Plus, Megaphone, Shield, Settings, Lock, Palette, Upload, ImageIcon } from 'lucide-react';
import ChangePasswordForm from '../../components/auth/ChangePasswordForm';
import HospitalBrandingPanel from '../../components/auth/HospitalBrandingPanel';
import HospitalLandingContent from '../../components/hospital/HospitalLandingContent';
import LandingPageSettingsForm from '../../components/admin/LandingPageSettingsForm';
import { mergeBranding, resolveAssetUrl } from '../../utils/branding';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { StatCard, Badge, Pagination } from '../../components/ui/StatCard';
import { dashboardAPI, adminAPI, miscAPI } from '../../services/api';
import { DashboardSkeleton } from '../../components/ui/Skeleton';
import { useHospital } from '../../context/HospitalContext';

const COLORS = ['#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardAPI.admin()
      .then(({ data: res }) => setData(res.data))
      .catch(() => toast.error('Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <DashboardLayout title="Hospital Admin Dashboard"><DashboardSkeleton /></DashboardLayout>;

  const stats = data?.stats || {};
  const charts = data?.charts || {};

  const revenueData = (charts.monthlyRevenue || []).map((r) => ({
    month: new Date(r.month).toLocaleDateString('en', { month: 'short' }),
    revenue: parseFloat(r.revenue),
  })).reverse();

  const growthData = (charts.patientGrowth || []).map((r) => ({
    month: new Date(r.month).toLocaleDateString('en', { month: 'short' }),
    patients: parseInt(r.count, 10),
  })).reverse();

  const deptData = (charts.doctorPerformance || []).slice(0, 5).map((d) => ({
    name: `Dr. ${d.first_name}`,
    appointments: parseInt(d.appointments, 10),
  }));

  return (
    <DashboardLayout title="Hospital Admin Dashboard">
      <div className="space-y-8 animate-fade-in">
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <StatCard title="Doctors" value={stats.total_doctors || 0} icon={Stethoscope} color="primary" />
          <StatCard title="Patients" value={stats.total_patients || 0} icon={Users} color="secondary" />
          <StatCard title="Today" value={stats.today_appointments || 0} icon={Calendar} color="amber" />
          <StatCard title="Completed" value={stats.completed || 0} icon={CheckCircle} color="secondary" />
          <StatCard title="Cancelled" value={stats.cancelled || 0} icon={XCircle} color="rose" />
          <StatCard title="Revenue" value={`₹${stats.total_revenue || 0}`} icon={DollarSign} color="primary" />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-6">
            <h3 className="font-semibold mb-4">Monthly Revenue</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={revenueData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#0EA5E9" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card p-6">
            <h3 className="font-semibold mb-4">Patient Growth</h3>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={growthData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Line type="monotone" dataKey="patients" stroke="#10B981" strokeWidth={3} dot={{ fill: '#10B981' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6">
          <h3 className="font-semibold mb-4">Doctor Performance</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={deptData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} width={100} />
              <Tooltip />
              <Bar dataKey="appointments" fill="#10B981" radius={[0, 8, 8, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </DashboardLayout>
  );
}

export function AdminSettingsPage() {
  const { refreshHospital } = useHospital() || {};
  const [tab, setTab] = useState('hospital');
  const [hospital, setHospital] = useState({});
  const [branding, setBranding] = useState({});
  const [loyaltyRules, setLoyaltyRules] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [brandingPreview, setBrandingPreview] = useState('login');
  const [landingAnnouncements, setLandingAnnouncements] = useState([]);
  const [loyaltyForm, setLoyaltyForm] = useState({ doctorId: '', visitThreshold: '5', discountPercent: '10' });
  const [announcementForm, setAnnouncementForm] = useState({ title: '', content: '', isActive: true });

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      adminAPI.hospital(),
      adminAPI.loyaltyRules(),
      adminAPI.announcements(),
      adminAPI.auditLogs(30),
      adminAPI.doctors(),
    ])
      .then(([h, lr, an, al, doc]) => {
        const hospitalData = h.data.data || {};
        setHospital(hospitalData);
        setBranding(mergeBranding(hospitalData));
        setLoyaltyRules(lr.data.data || []);
        setAnnouncements(an.data.data || []);
        setAuditLogs(al.data.data || []);
        setDoctors(doc.data.data || []);
        if (hospitalData.slug) {
          miscAPI.publicAnnouncements(hospitalData.slug)
            .then(({ data }) => setLandingAnnouncements(data.data || []))
            .catch(() => setLandingAnnouncements([]));
        }
      })
      .catch(() => toast.error('Failed to load settings'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadAll(); }, []);

  const syncBrandingEverywhere = () => {
    loadAll();
    refreshHospital?.();
  };

  const saveHospital = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminAPI.updateHospital({
        name: hospital.name,
        address: hospital.address,
        phone: hospital.phone,
        email: hospital.email,
        timezone: hospital.timezone,
      });
      toast.success('Hospital details saved');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const saveBranding = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await adminAPI.updateHospitalBranding(branding);
      setBranding(mergeBranding(data.data));
      toast.success('Branding saved');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save branding');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      await adminAPI.uploadHospitalLogo(file);
      toast.success('Logo uploaded');
      syncBrandingEverywhere();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload logo');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCover(true);
    try {
      await adminAPI.uploadHospitalCover(file);
      toast.success('Cover photo uploaded');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload cover photo');
    } finally {
      setUploadingCover(false);
    }
  };

  const addLoyaltyRule = async (e) => {
    e.preventDefault();
    try {
      await adminAPI.createLoyaltyRule({
        doctorId: loyaltyForm.doctorId,
        visitThreshold: parseInt(loyaltyForm.visitThreshold, 10),
        discountPercent: parseFloat(loyaltyForm.discountPercent),
      });
      toast.success('Discount rule added');
      setLoyaltyForm({ doctorId: '', visitThreshold: '5', discountPercent: '10' });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add rule');
    }
  };

  const addAnnouncement = async (e) => {
    e.preventDefault();
    try {
      await adminAPI.createAnnouncement(announcementForm);
      toast.success('Announcement published');
      setAnnouncementForm({ title: '', content: '', isActive: true });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to publish');
    }
  };

  const tabs = [
    { id: 'hospital', label: 'Hospital Info', icon: Building2 },
    { id: 'branding', label: 'Branding', icon: Palette },
    { id: 'loyalty', label: 'Discount Rules', icon: DollarSign },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'audit', label: 'Audit Logs', icon: Shield },
    { id: 'security', label: 'Security', icon: Lock },
  ];

  if (loading) {
    return (
      <DashboardLayout title="System Settings">
        <div className="space-y-4">{[1, 2, 3].map((i) => <div key={i} className="card h-24 animate-pulse" />)}</div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="System Settings">
      <div className="flex flex-wrap gap-2 mb-6 animate-fade-in">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium ${
              tab === id ? 'bg-primary-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {tab === 'hospital' && (
        <form onSubmit={saveHospital} className="card p-6 max-w-2xl space-y-4 animate-fade-in">
          <h3 className="font-semibold flex items-center gap-2"><Settings className="w-5 h-5" /> Hospital Details</h3>
          {[
            ['name', 'Hospital Name'], ['address', 'Address'], ['phone', 'Phone'], ['email', 'Email'], ['timezone', 'Timezone'],
          ].map(([key, label]) => (
            <div key={key}>
              <label className="block text-sm font-medium mb-1.5">{label}</label>
              <input
                value={hospital[key] || ''}
                onChange={(e) => setHospital({ ...hospital, [key]: e.target.value })}
                className="input-field"
              />
            </div>
          ))}
          <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Changes'}</button>
        </form>
      )}

      {tab === 'branding' && (
        <div className="grid xl:grid-cols-2 gap-6 animate-fade-in">
          <div className="space-y-6">
            <div className="card p-6 space-y-5">
              <h3 className="font-semibold flex items-center gap-2"><Palette className="w-5 h-5" /> Login Page Branding</h3>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Hospital Logo</label>
                  <div className="flex items-center gap-4">
                    <div className="h-20 w-20 rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden">
                      {resolveAssetUrl(branding.logoUrl) ? (
                        <img src={resolveAssetUrl(branding.logoUrl)} alt="Logo preview" className="max-h-full max-w-full object-contain p-2" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-slate-400" />
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="btn-secondary cursor-pointer inline-flex items-center gap-2">
                        <Upload className="w-4 h-4" />
                        {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploadingLogo} onChange={handleLogoUpload} />
                      </label>
                      {branding.logoUrl && (
                        <button
                          type="button"
                          className="text-sm text-rose-500 hover:underline block"
                          onClick={async () => {
                            await adminAPI.removeHospitalLogo();
                            toast.success('Logo removed');
                            syncBrandingEverywhere();
                          }}
                        >
                          Remove logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Login Cover Photo</label>
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 h-28 overflow-hidden flex items-center justify-center">
                    {resolveAssetUrl(branding.coverImageUrl) ? (
                      <img src={resolveAssetUrl(branding.coverImageUrl)} alt="Cover preview" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-sm text-slate-400 px-4 text-center">Wide hospital photo for login page</span>
                    )}
                  </div>
                  <div className="flex gap-3 mt-3">
                    <label className="btn-secondary cursor-pointer inline-flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      {uploadingCover ? 'Uploading...' : 'Upload Cover'}
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploadingCover} onChange={handleCoverUpload} />
                    </label>
                    {branding.coverImageUrl && (
                      <button
                        type="button"
                        className="text-sm text-rose-500 hover:underline"
                        onClick={async () => {
                          await adminAPI.removeHospitalCover();
                          setBranding((prev) => ({ ...prev, coverImageUrl: null }));
                          toast.success('Cover photo removed');
                          loadAll();
                        }}
                      >
                        Remove cover
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={saveBranding} className="card p-6 space-y-4">
              <h3 className="font-semibold">Login Page Text & Colors</h3>
              {[
                ['welcomeTitle', 'Welcome Title'],
                ['welcomeSubtitle', 'Welcome Subtitle'],
                ['tagline', 'Footer Tagline'],
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="block text-sm font-medium mb-1.5">{label}</label>
                  <input
                    value={branding[key] || ''}
                    onChange={(e) => setBranding({ ...branding, [key]: e.target.value })}
                    className="input-field"
                  />
                </div>
              ))}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Primary Color</label>
                  <input
                    type="color"
                    value={branding.primaryColor || '#0ea5e9'}
                    onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Secondary Color</label>
                  <input
                    type="color"
                    value={branding.secondaryColor || '#0369a1'}
                    onChange={(e) => setBranding({ ...branding, secondaryColor: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 cursor-pointer"
                  />
                </div>
              </div>
              <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Login Branding'}</button>
            </form>

            <LandingPageSettingsForm
              branding={branding}
              setBranding={setBranding}
              doctors={doctors}
              saving={saving}
              onSubmit={saveBranding}
              onRefresh={syncBrandingEverywhere}
            />
          </div>

          <div className="card p-4 overflow-hidden">
            <div className="flex flex-wrap gap-2 mb-3 px-2">
              {[
                { id: 'login', label: 'Login Preview' },
                { id: 'landing', label: 'Landing Preview' },
              ].map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBrandingPreview(id)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                    brandingPreview === id ? 'bg-primary-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {brandingPreview === 'login' ? (
              <HospitalBrandingPanel
                hospital={{ name: hospital.name, branding }}
                footerText={branding.tagline}
                compact={false}
                className="min-h-[520px] rounded-2xl"
              />
            ) : (
              <div className="max-h-[720px] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                <HospitalLandingContent
                  hospital={{ ...hospital, branding }}
                  slug={hospital.slug || 'preview'}
                  doctors={doctors}
                  announcements={landingAnnouncements}
                  preview
                />
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="space-y-6 animate-fade-in">
          <form onSubmit={addLoyaltyRule} className="card p-6 space-y-4">
            <h3 className="font-semibold">Add Loyalty Discount Rule</h3>
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Doctor</label>
                <select
                  value={loyaltyForm.doctorId}
                  onChange={(e) => setLoyaltyForm({ ...loyaltyForm, doctorId: e.target.value })}
                  className="input-field"
                  required
                >
                  <option value="">Select doctor</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>Dr. {d.first_name} {d.last_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">After visits</label>
                <input type="number" min="1" value={loyaltyForm.visitThreshold} onChange={(e) => setLoyaltyForm({ ...loyaltyForm, visitThreshold: e.target.value })} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Discount %</label>
                <input type="number" min="1" max="100" value={loyaltyForm.discountPercent} onChange={(e) => setLoyaltyForm({ ...loyaltyForm, discountPercent: e.target.value })} className="input-field" required />
              </div>
            </div>
            <button type="submit" className="btn-primary">Add Rule</button>
          </form>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="text-left py-3 px-4">Doctor</th>
                  <th className="text-left py-3 px-4">After Visits</th>
                  <th className="text-left py-3 px-4">Discount</th>
                  <th className="text-left py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loyaltyRules.length === 0 ? (
                  <tr><td colSpan={4} className="py-6 text-center text-slate-500">No discount rules yet</td></tr>
                ) : loyaltyRules.map((rule) => (
                  <tr key={rule.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="py-3 px-4">Dr. {rule.doctor_first} {rule.doctor_last}</td>
                    <td className="py-3 px-4">{rule.visit_threshold}+ visits</td>
                    <td className="py-3 px-4">{rule.discount_percent}%</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm('Delete this rule?')) return;
                          await adminAPI.deleteLoyaltyRule(rule.id);
                          toast.success('Rule deleted');
                          loadAll();
                        }}
                        className="text-rose-500 hover:underline text-sm"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-6 animate-fade-in">
          <form onSubmit={addAnnouncement} className="card p-6 space-y-4">
            <h3 className="font-semibold">New Announcement</h3>
            <input value={announcementForm.title} onChange={(e) => setAnnouncementForm({ ...announcementForm, title: e.target.value })} className="input-field" placeholder="Title" required />
            <textarea value={announcementForm.content} onChange={(e) => setAnnouncementForm({ ...announcementForm, content: e.target.value })} className="input-field h-24" placeholder="Message for patients and staff..." required />
            <button type="submit" className="btn-primary">Publish</button>
          </form>
          <div className="space-y-3">
            {announcements.length === 0 ? (
              <div className="card p-6 text-center text-slate-500">No announcements yet</div>
            ) : announcements.map((item) => (
              <div key={item.id} className="card p-4 flex justify-between gap-4">
                <div>
                  <h4 className="font-semibold">{item.title}</h4>
                  <p className="text-sm text-slate-500 mt-1">{item.content}</p>
                  <Badge variant={item.is_active ? 'success' : 'default'} className="mt-2">{item.is_active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('Delete this announcement?')) return;
                    await adminAPI.deleteAnnouncement(item.id);
                    toast.success('Announcement deleted');
                    loadAll();
                  }}
                  className="text-rose-500 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card overflow-x-auto animate-fade-in">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800">
                <th className="text-left py-3 px-4">Time</th>
                <th className="text-left py-3 px-4">User</th>
                <th className="text-left py-3 px-4">Action</th>
                <th className="text-left py-3 px-4">Entity</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr><td colSpan={4} className="py-6 text-center text-slate-500">No audit logs yet — actions will appear here</td></tr>
              ) : auditLogs.map((log) => (
                <tr key={log.id} className="border-b border-slate-50 dark:border-slate-800/50">
                  <td className="py-3 px-4 text-slate-500">{new Date(log.created_at).toLocaleString()}</td>
                  <td className="py-3 px-4">{log.user_email || '—'}</td>
                  <td className="py-3 px-4 capitalize">{log.action}</td>
                  <td className="py-3 px-4">{log.entity_type || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'security' && (
        <div className="max-w-md animate-fade-in">
          <ChangePasswordForm />
        </div>
      )}
    </DashboardLayout>
  );
}

export function AdminDoctorsPage() {
  const [doctors, setDoctors] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionKey, setActionKey] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    email: '', password: '', firstName: '', lastName: '', phone: '',
    specializationId: '', consultationFee: '500', bio: '',
  });

  const loadDoctors = () => {
    adminAPI.doctors()
      .then(({ data }) => setDoctors(data.data))
      .catch(() => toast.error('Failed to load doctors'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDoctors();
    miscAPI.specializations()
      .then(({ data }) => setSpecializations(data.data))
      .catch(() => toast.error('Failed to load specializations'));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await adminAPI.createDoctor({
        ...form,
        consultationFee: form.consultationFee ? parseFloat(form.consultationFee) : 500,
      });
      toast.success(`Doctor added! Login ID: ${data.data.loginId}`);
      setForm({ email: '', password: '', firstName: '', lastName: '', phone: '', specializationId: '', consultationFee: '500', bio: '' });
      setShowForm(false);
      loadDoctors();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create doctor');
    } finally {
      setSubmitting(false);
    }
  };

  const runAction = async (doctor, type, fn, confirmMsg, successMsg) => {
    if (!window.confirm(confirmMsg)) return;
    const key = `${doctor.id}-${type}`;
    setActionKey(key);
    try {
      await fn(doctor.id);
      toast.success(successMsg);
      loadDoctors();
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${type} doctor`);
    } finally {
      setActionKey(null);
    }
  };

  const handleActivate = (doctor) => runAction(
    doctor,
    'activate',
    adminAPI.activateDoctor,
    `Activate Dr. ${doctor.first_name} ${doctor.last_name}? They will be able to log in and accept appointments.`,
    'Doctor activated'
  );

  const handleDeactivate = (doctor) => runAction(
    doctor,
    'deactivate',
    adminAPI.deactivateDoctor,
    `Set Dr. ${doctor.first_name} ${doctor.last_name} as inactive? They will not be able to log in.`,
    'Doctor set to inactive'
  );

  const handleDelete = (doctor) => runAction(
    doctor,
    'delete',
    adminAPI.deleteDoctor,
    `Permanently delete Dr. ${doctor.first_name} ${doctor.last_name}? This cannot be undone.`,
    'Doctor deleted permanently'
  );

  return (
    <DashboardLayout title="Manage Doctors">
      <div className="space-y-6 animate-fade-in">
        <div className="flex justify-between items-center">
          <p className="text-slate-500">Add doctors and share their login email and password with them.</p>
          <button type="button" onClick={() => setShowForm(!showForm)} className="btn-primary flex items-center gap-2">
            <UserPlus className="w-4 h-4" />
            {showForm ? 'Cancel' : 'Add Doctor'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="card p-6 space-y-4 max-w-2xl">
            <h3 className="font-semibold">New Doctor</h3>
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
              <label className="block text-sm font-medium mb-1.5">Login Email (ID) *</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" required placeholder="dr.name@hospital.com" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Initial Password *</label>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="input-field" required minLength={6} autoComplete="new-password" />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Specialization *</label>
                <select value={form.specializationId} onChange={(e) => setForm({ ...form, specializationId: e.target.value })} className="input-field" required>
                  <option value="">Select specialization</option>
                  {specializations.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Consultation Fee (₹)</label>
                <input type="number" value={form.consultationFee} onChange={(e) => setForm({ ...form, consultationFee: e.target.value })} className="input-field" min="0" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Description (shown to patients)</label>
              <textarea
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="input-field min-h-[100px]"
                placeholder="Doctor bio visible on the patient booking page"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Creating...' : 'Create Doctor'}
            </button>
          </form>
        )}

        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400">Loading...</div>
          ) : doctors.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No doctors yet. Add your first doctor above.</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <th className="text-left p-4 font-medium">Doctor</th>
                  <th className="text-left p-4 font-medium">Login Email</th>
                  <th className="text-left p-4 font-medium">Specialization</th>
                  <th className="text-left p-4 font-medium">Fee</th>
                  <th className="text-left p-4 font-medium">Status</th>
                  <th className="text-right p-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map((d) => (
                  <tr key={d.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="p-4 font-medium">Dr. {d.first_name} {d.last_name}</td>
                    <td className="p-4 text-slate-600">{d.email}</td>
                    <td className="p-4">{d.specialization || '—'}</td>
                    <td className="p-4">₹{d.consultation_fee}</td>
                    <td className="p-4">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${d.is_active !== false ? 'bg-secondary-100 text-secondary-700' : 'bg-slate-100 text-slate-600'}`}>
                        {d.is_active !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleActivate(d)}
                          disabled={d.is_active !== false || actionKey === `${d.id}-activate`}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-secondary-100 text-secondary-700 hover:bg-secondary-200 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Active
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeactivate(d)}
                          disabled={d.is_active === false || actionKey === `${d.id}-deactivate`}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-amber-100 text-amber-700 hover:bg-amber-200 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Inactive
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(d)}
                          disabled={actionKey === `${d.id}-delete`}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export function AdminAnalyticsPage() {
  return <AdminDashboard />;
}

export function AdminPatientsPage() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 0 });

  const loadPatients = (q = search, pageNum = page) => {
    setLoading(true);
    adminAPI.patients({
      q: q.trim() || undefined,
      page: pageNum,
      limit: 15,
    })
      .then(({ data }) => {
        setPatients(data.data || []);
        setPagination(data.pagination || { page: pageNum, limit: 15, total: 0, totalPages: 0 });
      })
      .catch(() => toast.error('Failed to load patients'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPatients(search, page);
  }, [page]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadPatients(search, 1);
  };

  const rangeStart = pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(page * pagination.limit, pagination.total);

  return (
    <DashboardLayout title="Manage Patients">
      <form onSubmit={handleSearch} className="flex gap-2 mb-6 animate-fade-in">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input-field flex-1"
          placeholder="Search by name, email, or phone..."
        />
        <button type="submit" className="btn-primary">Search</button>
      </form>

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="card h-20 animate-pulse" />)}</div>
      ) : patients.length === 0 ? (
        <div className="card p-8 text-center text-slate-500 animate-fade-in">
          <Users className="w-12 h-12 mx-auto mb-4 text-secondary-300" />
          <p>No patients found.</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500 mb-3">
            Showing {rangeStart}–{rangeEnd} of {pagination.total} patients
          </p>
          <div className="card overflow-x-auto animate-fade-in">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="text-left py-3 px-4">Patient</th>
                  <th className="text-left py-3 px-4">Contact</th>
                  <th className="text-left py-3 px-4">Age / Gender</th>
                  <th className="text-left py-3 px-4">Blood Group</th>
                  <th className="text-left py-3 px-4">Visits</th>
                  <th className="text-left py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="py-3 px-4 font-medium">{p.first_name} {p.last_name}</td>
                    <td className="py-3 px-4">
                      <p>{p.email}</p>
                      <p className="text-slate-500">{p.phone}</p>
                    </td>
                    <td className="py-3 px-4">{p.age} / {p.gender}</td>
                    <td className="py-3 px-4">{p.blood_group || '—'}</td>
                    <td className="py-3 px-4">{p.visit_count}</td>
                    <td className="py-3 px-4">
                      <Badge variant={p.is_active ? 'success' : 'danger'}>{p.is_active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={pagination.totalPages || 1}
            onPageChange={setPage}
          />
        </>
      )}
    </DashboardLayout>
  );
}

export function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    setLoading(true);
    adminAPI.departments()
      .then(({ data }) => setDepartments(data.data || []))
      .catch(() => toast.error('Failed to load departments'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const resetForm = () => {
    setForm({ name: '', description: '' });
    setEditing(null);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) {
        await adminAPI.updateDepartment(editing.id, form);
        toast.success('Department updated');
      } else {
        await adminAPI.createDepartment(form);
        toast.success('Department created');
      }
      resetForm();
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (dept) => {
    setEditing(dept);
    setForm({ name: dept.name, description: dept.description || '' });
    setShowForm(true);
  };

  const handleDelete = async (dept) => {
    if (!window.confirm(`Remove department "${dept.name}"?`)) return;
    try {
      const { data } = await adminAPI.deleteDepartment(dept.id);
      toast.success(data.message || 'Department removed');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    }
  };

  return (
    <DashboardLayout title="Departments">
      <div className="flex justify-between items-center mb-6 animate-fade-in">
        <p className="text-sm text-slate-500">Organize doctors into hospital departments.</p>
        <button type="button" onClick={() => { resetForm(); setShowForm(true); }} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Add Department
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="card p-6 mb-6 space-y-4 animate-fade-in">
          <h3 className="font-semibold">{editing ? 'Edit Department' : 'New Department'}</h3>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field" placeholder="Department name *" required />
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field h-20" placeholder="Description (optional)" />
          <div className="flex gap-3">
            <button type="button" onClick={resetForm} className="btn-outline">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="card h-20 animate-pulse" />)}</div>
      ) : departments.length === 0 ? (
        <div className="card p-8 text-center text-slate-500 animate-fade-in">
          <Building2 className="w-12 h-12 mx-auto mb-4 text-secondary-300" />
          <p>No departments yet. Add your first department above.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4 animate-fade-in">
          {departments.map((dept) => (
            <div key={dept.id} className="card p-6">
              <div className="flex justify-between items-start gap-3 mb-2">
                <div>
                  <h3 className="font-semibold flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary-500" />
                    {dept.name}
                  </h3>
                  {dept.description && <p className="text-sm text-slate-500 mt-1">{dept.description}</p>}
                </div>
                <Badge variant={dept.is_active ? 'success' : 'default'}>{dept.is_active ? 'Active' : 'Inactive'}</Badge>
              </div>
              <p className="text-sm text-slate-500 mb-4">{dept.doctor_count || 0} doctor(s) assigned</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => startEdit(dept)} className="btn-outline text-sm flex items-center gap-1">
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button type="button" onClick={() => handleDelete(dept)} className="btn-outline text-sm text-rose-500 flex items-center gap-1">
                  <Trash2 className="w-3 h-3" /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function AdminReceptionistsPage() {
  const [receptionists, setReceptionists] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionKey, setActionKey] = useState(null);
  const [updatingDoctorId, setUpdatingDoctorId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 0 });
  const [form, setForm] = useState({
    email: '', password: '', firstName: '', lastName: '', phone: '', doctorId: '',
  });

  const loadReceptionists = (q = search, pageNum = page) => {
    setLoading(true);
    adminAPI.receptionists({
      q: q.trim() || undefined,
      page: pageNum,
      limit: 15,
    })
      .then(({ data }) => {
        setReceptionists(data.data || []);
        setPagination(data.pagination || { page: pageNum, limit: 15, total: 0, totalPages: 0 });
      })
      .catch(() => toast.error('Failed to load receptionists'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    adminAPI.doctors()
      .then(({ data }) => setDoctors(data.data || []))
      .catch(() => toast.error('Failed to load doctors'));
  }, []);

  useEffect(() => {
    loadReceptionists(search, page);
  }, [page]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadReceptionists(search, 1);
  };

  const reload = () => loadReceptionists(search, page);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await adminAPI.createReceptionist(form);
      toast.success(`Receptionist added! Login: ${data.data.loginId}`);
      setForm({ email: '', password: '', firstName: '', lastName: '', phone: '', doctorId: '' });
      setShowForm(false);
      setPage(1);
      loadReceptionists(search, 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create receptionist');
    } finally {
      setSubmitting(false);
    }
  };

  const runAction = async (receptionist, type, fn, confirmMsg, successMsg) => {
    if (!window.confirm(confirmMsg)) return;
    setActionKey(`${receptionist.id}-${type}`);
    try {
      await fn(receptionist.id);
      toast.success(successMsg);
      reload();
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${type} receptionist`);
    } finally {
      setActionKey(null);
    }
  };

  const handleDoctorChange = async (receptionist, doctorId) => {
    if (!doctorId || doctorId === receptionist.doctor_id) return;
    setUpdatingDoctorId(receptionist.id);
    try {
      await adminAPI.updateReceptionist(receptionist.id, { doctorId });
      toast.success(`Assigned doctor updated for ${receptionist.first_name}`);
      reload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update assigned doctor');
    } finally {
      setUpdatingDoctorId(null);
    }
  };

  return (
    <DashboardLayout title="Receptionists">
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <p className="text-slate-500">Manage reception staff and assign them to doctors.</p>
          <button type="button" onClick={() => setShowForm(!showForm)} className="btn-primary flex items-center gap-2">
            <UserPlus className="w-4 h-4" />
            {showForm ? 'Cancel' : 'Add Receptionist'}
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field flex-1 max-w-md"
            placeholder="Search by name, email, phone, or doctor..."
          />
          <button type="submit" className="btn-primary">Search</button>
        </form>

        {showForm && (
          <form onSubmit={handleSubmit} className="card p-6 space-y-4 max-w-2xl">
            <h3 className="font-semibold">New Receptionist</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">First Name *</label>
                <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Last Name *</label>
                <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Email *</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Password *</label>
                <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="input-field" required minLength={6} autoComplete="new-password" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Phone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Assigned Doctor *</label>
                <select value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value })} className="input-field" required>
                  <option value="">Select doctor</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>Dr. {d.first_name} {d.last_name} — {d.specialization}</option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Creating...' : 'Create Receptionist'}</button>
          </form>
        )}

        {loading ? (
          <div className="card h-48 animate-pulse" />
        ) : receptionists.length === 0 ? (
          <div className="card p-8 text-center text-slate-500">No receptionists yet.</div>
        ) : (
          <>
            <p className="text-sm text-slate-500">
              Showing {pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1}
              –{Math.min(page * pagination.limit, pagination.total)} of {pagination.total} receptionists
            </p>
            <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="text-left p-4">Name</th>
                  <th className="text-left p-4">Email</th>
                  <th className="text-left p-4">Assigned Doctor</th>
                  <th className="text-left p-4">Status</th>
                  <th className="text-right p-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {receptionists.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="p-4 font-medium">{r.first_name} {r.last_name}</td>
                    <td className="p-4">{r.email}</td>
                    <td className="p-4 min-w-[220px]">
                      <select
                        value={r.doctor_id || ''}
                        onChange={(e) => handleDoctorChange(r, e.target.value)}
                        disabled={updatingDoctorId === r.id || doctors.length === 0}
                        className="input-field py-2 text-sm"
                      >
                        <option value="">Select doctor</option>
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            Dr. {d.first_name} {d.last_name}{d.specialization ? ` — ${d.specialization}` : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-4">
                      <Badge variant={r.is_active ? 'success' : 'default'}>{r.is_active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => runAction(r, 'activate', adminAPI.activateReceptionist, `Activate ${r.first_name}?`, 'Activated')} disabled={r.is_active || actionKey === `${r.id}-activate`} className="px-2 py-1 text-xs rounded-lg bg-secondary-100 text-secondary-700 disabled:opacity-40">Active</button>
                        <button type="button" onClick={() => runAction(r, 'deactivate', adminAPI.deactivateReceptionist, `Deactivate ${r.first_name}?`, 'Deactivated')} disabled={!r.is_active || actionKey === `${r.id}-deactivate`} className="px-2 py-1 text-xs rounded-lg bg-amber-100 text-amber-700 disabled:opacity-40">Inactive</button>
                        <button type="button" onClick={() => runAction(r, 'delete', adminAPI.deleteReceptionist, `Delete ${r.first_name} permanently?`, 'Deleted')} disabled={actionKey === `${r.id}-delete`} className="px-2 py-1 text-xs rounded-lg bg-rose-100 text-rose-700 disabled:opacity-40">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Pagination
              page={page}
              totalPages={pagination.totalPages || 1}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

export function CalendarPage() {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
    import('../../services/api').then(({ miscAPI }) => {
      miscAPI.calendar({ startDate: start, endDate: end }).then(({ data }) => setEvents(data.data));
    });
  }, []);

  const statusColors = {
    scheduled: 'bg-primary-100 text-primary-700',
    confirmed: 'bg-secondary-100 text-secondary-700',
    completed: 'bg-slate-100 text-slate-700',
    cancelled: 'bg-rose-100 text-rose-700',
    in_progress: 'bg-amber-100 text-amber-700',
  };

  return (
    <DashboardLayout title="Calendar">
      <div className="space-y-3 animate-fade-in">
        {events.length === 0 ? (
          <div className="card p-8 text-center text-slate-500">No appointments this month</div>
        ) : events.map((ev) => (
          <div key={ev.id} className="card p-4 flex items-center gap-4">
            <div className="text-center min-w-[60px]">
              <p className="text-2xl font-bold">{new Date(ev.appointment_date).getDate()}</p>
              <p className="text-xs text-slate-500">{ev.appointment_time?.substring(0, 5)}</p>
            </div>
            <div className="flex-1">
              <p className="font-medium">Dr. {ev.doctor_first} {ev.doctor_last}</p>
              <p className="text-sm text-slate-500">{ev.patient_first} {ev.patient_last}</p>
            </div>
            <span className={`text-xs px-2.5 py-1 rounded-full ${statusColors[ev.status] || statusColors.scheduled}`}>{ev.status}</span>
          </div>
        ))}
      </div>
    </DashboardLayout>
  );
}
