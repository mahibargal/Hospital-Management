import { Navigate, Outlet, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath, getTenantLoginPath } from '../../utils/rolePaths';
import { PageLoader } from '../ui/Skeleton';

export function ProtectedRoute({ allowedRoles }) {
  const { user, loading, isAuthenticated } = useAuth();
  const { hospitalSlug } = useParams();

  if (loading) return <PageLoader />;

  if (!isAuthenticated) {
    const loginRole = allowedRoles?.length === 1 ? allowedRoles[0] : null;
    const loginPath = hospitalSlug
      ? getTenantLoginPath(hospitalSlug, loginRole)
      : '/platform/login';
    return <Navigate to={loginPath} replace />;
  }

  const userRole = user.role === 'admin' ? 'hospital_admin' : user.role;
  const normalizedRoles = allowedRoles?.map((r) => (r === 'admin' ? 'hospital_admin' : r));

  if (normalizedRoles && !normalizedRoles.includes(userRole)) {
    return <Navigate to={getRoleHomePath(user.role, user.hospitalSlug)} replace />;
  }

  if (hospitalSlug && userRole !== 'super_admin' && user.hospitalSlug && user.hospitalSlug !== hospitalSlug) {
    return <Navigate to={getRoleHomePath(user.role, user.hospitalSlug)} replace />;
  }

  return <Outlet />;
}

export function PlatformProtectedRoute({ allowedRoles = ['super_admin'] }) {
  return <ProtectedRoute allowedRoles={allowedRoles} />;
}

export function PublicRoute({ platform = false }) {
  const { user, loading, isAuthenticated } = useAuth();
  const { hospitalSlug } = useParams();

  if (loading) return <PageLoader />;

  if (isAuthenticated) {
    if (platform && user.role === 'super_admin') {
      return <Navigate to="/platform" replace />;
    }
    if (!platform && hospitalSlug && user.hospitalSlug === hospitalSlug) {
      return <Navigate to={getRoleHomePath(user.role, hospitalSlug)} replace />;
    }
    if (!platform && !hospitalSlug) {
      return <Navigate to={getRoleHomePath(user.role, user.hospitalSlug)} replace />;
    }
  }

  return <Outlet />;
}

export function LegacyRedirect() {
  const { user, loading } = useAuth();
  const path = window.location.pathname;

  if (loading) return <PageLoader />;

  if (user?.hospitalSlug) {
    return <Navigate to={`/${user.hospitalSlug}${path}`} replace />;
  }
  if (user?.role === 'super_admin') {
    return <Navigate to="/platform" replace />;
  }
  return <Navigate to="/" replace />;
}
