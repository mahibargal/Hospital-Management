import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSlugFromPathname, prefixPath } from '../utils/rolePaths';

export function useTenantPath() {
  const { hospitalSlug } = useParams();
  const { user } = useAuth();
  const slug = hospitalSlug || user?.hospitalSlug || getSlugFromPathname(window.location.pathname);
  const tenantPath = useCallback((path) => prefixPath(path, slug), [slug]);
  return { slug, tenantPath };
}
