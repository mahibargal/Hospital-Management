import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useHospital } from '../../context/HospitalContext';
import { getRoleHomePath, getTenantLoginPath } from '../../utils/rolePaths';
import { validateMobileNumber } from '../../utils/phone';
import { mergeBranding, brandButtonStyle, brandLinkStyle, brandAuthVars } from '../../utils/branding';
import HospitalBrandingPanel from '../../components/auth/HospitalBrandingPanel';

export default function TenantRegisterPage() {
  const { hospitalSlug } = useParams();
  const { hospital, error } = useHospital();
  const [form, setForm] = useState({
    email: '', password: '', confirmPassword: '',
    firstName: '', lastName: '', age: '', gender: 'male',
    phone: '', address: '', bloodGroup: '', medicalHistory: '',
  });
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    const phoneError = validateMobileNumber(form.phone);
    if (phoneError) {
      toast.error(phoneError);
      return;
    }
    setLoading(true);
    try {
      const user = await register({
        email: form.email,
        password: form.password,
        role: 'patient',
        hospitalSlug,
        profile: {
          firstName: form.firstName,
          lastName: form.lastName,
          age: parseInt(form.age, 10) || null,
          gender: form.gender,
          phone: form.phone,
          address: form.address,
          bloodGroup: form.bloodGroup,
          medicalHistory: form.medicalHistory,
        },
      });
      toast.success('Registration successful!');
      navigate(getRoleHomePath(user.role, hospitalSlug));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  if (error || !hospital) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="card p-8 text-center">
          <h2 className="text-xl font-bold mb-2">Hospital Not Found</h2>
          <Link to="/" className="btn-primary mt-4 inline-block">Back</Link>
        </div>
      </div>
    );
  }

  const branding = mergeBranding(hospital);
  const primary = branding.primaryColor;
  const secondary = branding.secondaryColor;

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:block lg:w-1/2">
        <HospitalBrandingPanel
          hospital={hospital}
          footerText="Create your patient account in minutes."
        />
      </div>

      <div
        className="flex-1 flex items-center justify-center p-4 lg:p-8 bg-slate-50 dark:bg-slate-950 auth-branded overflow-y-auto"
        style={brandAuthVars(primary, secondary)}
      >
        <div className="w-full max-w-2xl animate-slide-up">
          <div className="lg:hidden mb-6">
            <HospitalBrandingPanel hospital={hospital} compact />
          </div>

          <div className="card p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold">Patient Registration</h2>
              <p className="text-slate-500 text-sm">Register at {hospital.name}</p>
            </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">First Name</label>
              <input name="firstName" value={form.firstName} onChange={handleChange} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Last Name</label>
              <input name="lastName" value={form.lastName} onChange={handleChange} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Email</label>
              <input name="email" type="email" value={form.email} onChange={handleChange} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Phone</label>
              <input
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={form.phone}
                onChange={handleChange}
                className="input-field"
                placeholder="10-digit mobile number"
                required
                minLength={10}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Age</label>
              <input name="age" type="number" value={form.age} onChange={handleChange} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Gender</label>
              <select name="gender" value={form.gender} onChange={handleChange} className="input-field">
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Blood Group</label>
              <select name="bloodGroup" value={form.bloodGroup} onChange={handleChange} className="input-field">
                <option value="">Select</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Hospital</label>
              <input value={hospital.name} className="input-field bg-slate-50 dark:bg-slate-800" disabled readOnly />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Address</label>
            <input name="address" value={form.address} onChange={handleChange} className="input-field" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Medical History</label>
            <textarea name="medicalHistory" value={form.medicalHistory} onChange={handleChange} className="input-field h-20" />
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Password</label>
              <input name="password" type="password" value={form.password} onChange={handleChange} className="input-field" required minLength={8} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Confirm Password</label>
              <input name="confirmPassword" type="password" value={form.confirmPassword} onChange={handleChange} className="input-field" required />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 font-medium rounded-xl transition-all duration-200 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            style={brandButtonStyle(primary)}
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-6">
          Already have an account? <Link to={getTenantLoginPath(hospitalSlug, 'patient')} className="font-medium hover:underline" style={brandLinkStyle(primary)}>Sign In as Patient</Link>
        </p>
          </div>
        </div>
      </div>
    </div>
  );
}
