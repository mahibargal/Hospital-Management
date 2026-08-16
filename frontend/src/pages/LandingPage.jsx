import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Heart, Users, Stethoscope, Shield, ArrowRight } from 'lucide-react';
import { miscAPI } from '../services/api';

export default function LandingPage() {
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    miscAPI.hospitals()
      .then(({ data }) => setHospitals(data.data))
      .catch(() => setHospitals([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-primary-50/30 to-secondary-50/30 dark:from-slate-950 dark:via-primary-950/20 dark:to-secondary-950/20">
      <nav className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-500 flex items-center justify-center">
            <Heart className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-xl">MediCare Platform</span>
        </div>
        <Link to="/platform/login" className="btn-outline text-sm">Platform Admin</Link>
      </nav>

      <section className="max-w-7xl mx-auto px-4 py-16 text-center">
        <h1 className="text-4xl md:text-5xl font-bold text-slate-900 dark:text-white mb-4">
          Find Your Hospital
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-400 max-w-xl mx-auto mb-12">
          Select your hospital to access patient, doctor, and staff portals.
        </p>

        {loading ? (
          <div className="text-slate-400">Loading hospitals...</div>
        ) : hospitals.length === 0 ? (
          <div className="card p-8 max-w-md mx-auto text-slate-500">No hospitals available.</div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {hospitals.map((h) => (
              <Link
                key={h.id}
                to={`/${h.slug}`}
                className="card p-6 hover:shadow-lg transition-all duration-300 hover:-translate-y-1 text-left group"
              >
                <Building2 className="w-8 h-8 text-primary-500 mb-4 group-hover:scale-110 transition-transform" />
                <h3 className="font-semibold text-lg mb-1">{h.name}</h3>
                <p className="text-slate-500 text-sm mb-3">{h.address || h.slug}</p>
                <span className="text-primary-500 text-sm font-medium flex items-center gap-1">
                  Enter portal <ArrowRight className="w-4 h-4" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="max-w-7xl mx-auto px-4 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="grid md:grid-cols-3 gap-6 text-center">
          <div className="card p-6">
            <Stethoscope className="w-8 h-8 text-primary-500 mx-auto mb-3" />
            <h3 className="font-semibold">Multi-Hospital</h3>
            <p className="text-sm text-slate-500 mt-1">Each hospital runs its own branded portal</p>
          </div>
          <div className="card p-6">
            <Users className="w-8 h-8 text-secondary-500 mx-auto mb-3" />
            <h3 className="font-semibold">Role-Based Access</h3>
            <p className="text-sm text-slate-500 mt-1">Patients, doctors, reception, and admins</p>
          </div>
          <div className="card p-6">
            <Shield className="w-8 h-8 text-amber-500 mx-auto mb-3" />
            <h3 className="font-semibold">Tenant Isolation</h3>
            <p className="text-sm text-slate-500 mt-1">Secure data separation per hospital</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 text-center text-slate-500 text-sm">
        &copy; 2026 MediCare HMS. Multi-tenant Hospital Management Platform.
      </footer>
    </div>
  );
}
