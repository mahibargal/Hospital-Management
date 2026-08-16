import { useState } from 'react';
import { Link, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useHospital } from '../../context/HospitalContext';
import { getRoleHomePath } from '../../utils/rolePaths';
import { mergeBranding, brandButtonStyle, brandLinkStyle, brandAuthVars } from '../../utils/branding';
import OtpFlow from '../../components/auth/OtpFlow';
import HospitalBrandingPanel from '../../components/auth/HospitalBrandingPanel';

const roles = [
  { value: 'patient', label: 'Patient' },
  { value: 'doctor', label: 'Doctor' },
  { value: 'receptionist', label: 'Receptionist' },
  { value: 'hospital_admin', label: 'Admin' },
];

function resolveRoleFromParams(searchParams) {
  const roleParam = searchParams.get('role');
  return roles.some((r) => r.value === roleParam) ? roleParam : null;
}

const demoCredentials = {
  'city-care': {
    patient: 'patient@city-care.com',
    doctor: 'dr.john@city-care.com',
    receptionist: 'reception1@city-care.com',
    hospital_admin: 'admin@city-care.com',
  },
  'metro-health': {
    patient: 'patient@metro-health.com',
    doctor: 'dr.alex@metro-health.com',
    receptionist: 'reception1@metro-health.com',
    hospital_admin: 'admin@metro-health.com',
  },
};

const demoPhones = {
  'city-care': {
    patient: '+91-9000000030',
    doctor: '+91-9000000011',
    receptionist: '+91-9000000021',
    hospital_admin: '+91-9000000001',
  },
  'metro-health': {
    patient: '+91-9000000040',
    doctor: '+91-9000000013',
    receptionist: '+91-9000000023',
    hospital_admin: '+91-9000000002',
  },
};

export default function TenantLoginPage() {
  const { hospitalSlug } = useParams();
  const { hospital, error } = useHospital();
  const [searchParams] = useSearchParams();
  const lockedRole = resolveRoleFromParams(searchParams);
  const [selectedRole, setSelectedRole] = useState('patient');
  const role = lockedRole || selectedRole;
  const [loginMode, setLoginMode] = useState('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login, setSession } = useAuth();
  const navigate = useNavigate();

  const fillDemo = () => {
    const creds = demoCredentials[hospitalSlug] || demoCredentials['city-care'];
    setEmail(creds[role] || '');
    setPassword('Password@123');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password, role, hospitalSlug);
      toast.success('Welcome back!');
      navigate(getRoleHomePath(user.role, hospitalSlug));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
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

  const hospitalName = hospital.name;
  const phones = demoPhones[hospitalSlug] || demoPhones['city-care'];
  const demoPhone = phones[role];
  const activeRole = roles.find((r) => r.value === role);
  const branding = mergeBranding(hospital);
  const primary = branding.primaryColor;
  const secondary = branding.secondaryColor;

  const activeToggleClass = 'text-white shadow-lg';
  const inactiveToggleClass = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:block lg:w-1/2">
        <HospitalBrandingPanel
          hospital={hospital}
          footerText={
            loginMode === 'otp'
              ? `Demo mobile (${role}): ${demoPhone || 'add phone in profile'}`
              : 'Demo password: Password@123'
          }
        />
      </div>

      <div
        className="flex-1 flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-950 auth-branded"
        style={brandAuthVars(primary, secondary)}
      >
        <div className="w-full max-w-md animate-slide-up">
          <div className="lg:hidden mb-8">
            <HospitalBrandingPanel hospital={hospital} compact />
          </div>

          <h2 className="text-2xl font-bold mb-2">Sign In</h2>
          <p className="text-slate-500 mb-8">
            {lockedRole
              ? `Enter your credentials for the ${activeRole?.label} portal`
              : 'Choose your role and enter your credentials'}
          </p>

          {!lockedRole && (
            <div className="grid grid-cols-4 gap-2 mb-6">
              {roles.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setSelectedRole(r.value)}
                  className={`py-2 px-3 rounded-xl text-xs font-medium transition-all ${
                    role === r.value ? activeToggleClass : inactiveToggleClass
                  }`}
                  style={role === r.value ? brandButtonStyle(primary) : undefined}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 mb-6">
            <button
              type="button"
              onClick={() => setLoginMode('password')}
              className={`py-2 px-3 rounded-xl text-sm font-medium transition-all ${
                loginMode === 'password' ? activeToggleClass : inactiveToggleClass
              }`}
              style={loginMode === 'password' ? brandButtonStyle(primary) : undefined}
            >
              Email & Password
            </button>
            <button
              type="button"
              onClick={() => setLoginMode('otp')}
              className={`py-2 px-3 rounded-xl text-sm font-medium transition-all ${
                loginMode === 'otp' ? activeToggleClass : inactiveToggleClass
              }`}
              style={loginMode === 'otp' ? brandButtonStyle(primary) : undefined}
            >
              Mobile OTP
            </button>
          </div>

          {loginMode === 'otp' ? (
            <OtpFlow
              role={role}
              purpose="login"
              hospitalSlug={hospitalSlug}
              submitLabel="Verify & Sign In"
              primaryColor={primary}
              onSuccess={async (data) => {
                setSession(data.token, data.user);
                toast.success('Welcome back!');
                navigate(getRoleHomePath(data.user.role, hospitalSlug));
              }}
            />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field pr-12"
                    required
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <button type="button" onClick={fillDemo} className="text-sm hover:underline" style={brandLinkStyle(primary)}>Fill demo credentials</button>
              <div className="flex justify-end">
                <Link to={`/${hospitalSlug}/forgot-password?role=${role}`} className="text-sm hover:underline" style={brandLinkStyle(primary)}>
                  Forgot password?
                </Link>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 font-medium rounded-xl transition-all duration-200 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                style={brandButtonStyle(primary)}
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {role === 'patient' ? (
            <p className="text-center text-sm text-slate-500 mt-6">
              Don&apos;t have an account?{' '}
              <Link to={`/${hospitalSlug}/register`} className="font-medium hover:underline" style={brandLinkStyle(primary)}>
                Register as Patient
              </Link>
            </p>
          ) : (
            <p className="text-center text-sm text-slate-500 mt-6">
              {activeRole?.label} accounts are created by your hospital administrator.
            </p>
          )}
          <p className="text-center text-sm text-slate-400 mt-2">
            <Link to={`/${hospitalSlug}`} className="hover:underline">Back to {hospitalName}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
