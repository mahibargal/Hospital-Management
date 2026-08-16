import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHospital } from '../context/HospitalContext';
import { PageLoader } from '../components/ui/Skeleton';
import HospitalLandingContent from '../components/hospital/HospitalLandingContent';
import { doctorsAPI, miscAPI } from '../services/api';

export default function TenantLanding() {
  const { slug, hospital, loading, error } = useHospital();
  const [doctors, setDoctors] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [patientReviews, setPatientReviews] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);

  useEffect(() => {
    if (!slug || !hospital) return;
    setLoadingDoctors(true);
    Promise.all([
      doctorsAPI.list({ limit: 12 }),
      miscAPI.publicAnnouncements(slug).catch(() => ({ data: { data: [] } })),
      miscAPI.publicReviews(slug).catch(() => ({ data: { data: [] } })),
    ])
      .then(([doctorsRes, announcementsRes, reviewsRes]) => {
        setDoctors(doctorsRes.data.data || []);
        setAnnouncements(announcementsRes.data.data || []);
        setPatientReviews(reviewsRes.data.data || []);
      })
      .catch(() => {
        setDoctors([]);
        setAnnouncements([]);
        setPatientReviews([]);
      })
      .finally(() => setLoadingDoctors(false));
  }, [slug, hospital]);

  if (loading) return <PageLoader />;

  if (error || !hospital) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="card p-8 text-center">
          <h2 className="text-xl font-bold mb-2">Hospital Not Found</h2>
          <p className="text-slate-500 mb-4">The hospital "{slug}" does not exist or is inactive.</p>
          <Link to="/" className="btn-primary">Back to Hospital Finder</Link>
        </div>
      </div>
    );
  }

  return (
    <HospitalLandingContent
      hospital={hospital}
      slug={slug}
      doctors={doctors}
      announcements={announcements}
      patientReviews={patientReviews}
      loadingDoctors={loadingDoctors}
    />
  );
}
