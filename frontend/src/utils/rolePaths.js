const ROLE_PATH_SUFFIX = {
  patient: '/patient',
  doctor: '/doctor',
  receptionist: '/reception',
  hospital_admin: '/admin',
  admin: '/admin',
  super_admin: '/platform',
};

export function getRoleHomePath(role, hospitalSlug) {
  const normalizedRole = role === 'admin' ? 'hospital_admin' : role;
  if (normalizedRole === 'super_admin') return '/platform';
  const suffix = ROLE_PATH_SUFFIX[normalizedRole] || '/';
  if (hospitalSlug) return `/${hospitalSlug}${suffix}`;
  return suffix;
}

export function getPlatformHomePath() {
  return '/platform';
}

export function getTenantLoginPath(hospitalSlug, role) {
  const base = hospitalSlug ? `/${hospitalSlug}/login` : '/login';
  if (!role) return base;
  const normalized = role === 'admin' ? 'hospital_admin' : role;
  return `${base}?role=${encodeURIComponent(normalized)}`;
}

/** Landing "Sign In" — patient login, or role home if already authenticated. */
export function getPatientSignInDestination(hospitalSlug, user) {
  if (user?.hospitalSlug) {
    return getRoleHomePath(user.role, user.hospitalSlug);
  }
  return getTenantLoginPath(hospitalSlug, 'patient');
}

/** Landing "Book Appointment" — find doctors if patient session, else patient login. */
export function getPatientBookDestination(hospitalSlug, user) {
  if (user?.role === 'patient' && user?.hospitalSlug === hospitalSlug) {
    return `/${hospitalSlug}/patient/doctors`;
  }
  return getTenantLoginPath(hospitalSlug, 'patient');
}

export function getTenantRegisterPath(hospitalSlug, role = 'patient') {
  const base = hospitalSlug ? `/${hospitalSlug}/register` : '/register';
  if (!role || role === 'patient') return base;
  return `${base}?role=${encodeURIComponent(role)}`;
}

export function prefixPath(path, hospitalSlug) {
  if (!hospitalSlug || path.startsWith('/platform')) return path;
  if (path.startsWith(`/${hospitalSlug}/`)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `/${hospitalSlug}${clean}`;
}

export function getSlugFromPathname(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  const reserved = ['platform', 'login', 'register', 'patient', 'doctor', 'reception', 'admin'];
  if (segments.length > 0 && !reserved.includes(segments[0])) {
    return segments[0];
  }
  return null;
}
