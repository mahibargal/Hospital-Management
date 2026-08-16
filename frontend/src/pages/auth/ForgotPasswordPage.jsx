import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Heart, ArrowLeft } from 'lucide-react';
import { useHospital } from '../../context/HospitalContext';
import OtpFlow from '../../components/auth/OtpFlow';
import { mergeBranding, brandButtonStyle, brandLinkStyle, brandAuthVars } from '../../utils/branding';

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

export default function ForgotPasswordPage() {
  const { hospitalSlug } = useParams();
  const { hospital } = useHospital();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const lockedRole = resolveRoleFromParams(searchParams);
  const [selectedRole, setSelectedRole] = useState('patient');
  const role = lockedRole || selectedRole;
  const activeRole = roles.find((r) => r.value === role);
  const loginLink = lockedRole
    ? `/${hospitalSlug}/login?role=${role}`
    : `/${hospitalSlug}/login`;
  const branding = mergeBranding(hospital);
  const primary = branding.primaryColor;

  return (
    <div
      className="min-h-screen flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-950 auth-branded"
      style={brandAuthVars(primary, branding.secondaryColor)}
    >
      <div className="w-full max-w-md animate-slide-up">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={brandButtonStyle(primary)}>
            <Heart className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-xl">{hospital?.name || 'MediCare'}</h1>
            <p className="text-sm text-slate-500">Reset your password</p>
          </div>
        </div>

        {!lockedRole && (
          <div className="grid grid-cols-4 gap-2 mb-6">
            {roles.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setSelectedRole(r.value)}
                className={`py-2 px-2 rounded-xl text-xs font-medium transition-all ${
                  role === r.value
                    ? 'text-white shadow-lg'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                }`}
                style={role === r.value ? brandButtonStyle(primary) : undefined}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}

        <div className="card p-6">
          <p className="text-sm text-slate-500 mb-4">
            {lockedRole
              ? `Verify your registered mobile number with OTP to reset your ${activeRole?.label.toLowerCase()} portal password.`
              : 'Verify your registered mobile number with OTP to set a new password.'}
          </p>
          <OtpFlow
            role={role}
            purpose="reset_password"
            hospitalSlug={hospitalSlug}
            showPasswordFields
            submitLabel="Reset Password"
            primaryColor={primary}
            onSuccess={() => navigate(loginLink)}
          />
        </div>

        <Link
          to={loginLink}
          className="inline-flex items-center gap-2 text-sm hover:underline mt-6"
          style={brandLinkStyle(primary)}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
