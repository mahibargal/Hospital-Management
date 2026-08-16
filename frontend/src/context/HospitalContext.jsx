import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useParams, Outlet } from 'react-router-dom';
import { miscAPI } from '../services/api';
import { PageLoader } from '../components/ui/Skeleton';

const HospitalContext = createContext(null);

/** In-memory cache: one network request per slug per page session. */
const hospitalLoadCache = new Map();

function fetchHospitalBySlug(slug, { bustCache = false } = {}) {
  if (!slug) return Promise.reject(new Error('Missing hospital slug'));

  if (bustCache) {
    hospitalLoadCache.delete(slug);
  }

  const cached = hospitalLoadCache.get(slug);
  if (cached?.data) return Promise.resolve(cached.data);
  if (cached?.promise) return cached.promise;

  const promise = miscAPI.hospitalBySlug(slug)
    .then(({ data }) => {
      const hospitalData = data.data;
      hospitalLoadCache.set(slug, { data: hospitalData, promise: null });
      return hospitalData;
    })
    .catch((err) => {
      hospitalLoadCache.delete(slug);
      throw err;
    });

  hospitalLoadCache.set(slug, { data: null, promise });
  return promise;
}

export function HospitalProvider({ children }) {
  const { hospitalSlug } = useParams();
  const [hospital, setHospital] = useState(null);
  const [loading, setLoading] = useState(!!hospitalSlug);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!hospitalSlug) {
      setHospital(null);
      setLoading(false);
      setError(null);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchHospitalBySlug(hospitalSlug)
      .then((data) => {
        if (!cancelled) setHospital(data);
      })
      .catch(() => {
        if (!cancelled) setError('Hospital not found');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hospitalSlug]);

  const refreshHospital = useCallback(() => {
    if (!hospitalSlug) return Promise.resolve(null);
    return fetchHospitalBySlug(hospitalSlug, { bustCache: true })
      .then((data) => {
        setHospital(data);
        return data;
      })
      .catch(() => null);
  }, [hospitalSlug]);

  if (loading) return <PageLoader />;

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card p-8 text-center max-w-md">
          <h1 className="text-xl font-semibold mb-2">Hospital not found</h1>
          <p className="text-slate-500 mb-4">{error}</p>
          <a href="/" className="btn-primary inline-block">Back to home</a>
        </div>
      </div>
    );
  }

  return (
    <HospitalContext.Provider value={{ slug: hospitalSlug, hospital, loading, error, refreshHospital }}>
      {children || <Outlet />}
    </HospitalContext.Provider>
  );
}

export const useHospital = () => useContext(HospitalContext);
