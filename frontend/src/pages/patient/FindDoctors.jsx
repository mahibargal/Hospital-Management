import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Star, Filter, Heart } from 'lucide-react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { doctorsAPI } from '../../services/api';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/StatCard';
import { FavoriteButton } from '../../components/doctors/FavoriteButton';
import { Stethoscope } from 'lucide-react';
import { useTenantPath } from '../../hooks/useTenantPath';
import { miscAPI } from '../../services/api';

export default function FindDoctors() {
  const { tenantPath } = useTenantPath();
  const [doctors, setDoctors] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [search, setSearch] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [view, setView] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({});
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    miscAPI.specializations()
      .then(({ data }) => {
        const specs = data.data || [];
        setSpecializations(specs);
        setSpecialization((current) => (
          current && !specs.some((s) => s.name === current) ? '' : current
        ));
      })
      .catch(() => setSpecializations([]));
  }, []);

  useEffect(() => {
    setLoading(true);
    doctorsAPI.list({
      search,
      specialization,
      page,
      limit: 12,
      favorites: view === 'favorites' ? 'true' : undefined,
    })
      .then(({ data }) => {
        setDoctors(data.data);
        setPagination(data.pagination);
      })
      .catch(() => setDoctors([]))
      .finally(() => setLoading(false));
  }, [search, specialization, page, view]);

  const updateFavorite = (doctorId, isFavorite) => {
    setDoctors((prev) => prev.map((d) => (d.id === doctorId ? { ...d, is_favorite: isFavorite } : d)));
    if (view === 'favorites' && !isFavorite) {
      setDoctors((prev) => prev.filter((d) => d.id !== doctorId));
    }
  };

  return (
    <DashboardLayout title="Find Doctors">
      <div className="space-y-6 animate-fade-in">
        <div className="flex gap-2">
          {[
            { id: 'all', label: 'All Doctors' },
            { id: 'favorites', label: 'My Favorites', icon: Heart },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => { setView(id); setPage(1); }}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium ${
                view === id ? 'bg-primary-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {Icon && <Icon className={`w-4 h-4 ${view === id ? 'fill-current' : ''}`} />}
              {label}
            </button>
          ))}
        </div>

        {view === 'all' && (
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search doctors by name or specialization..."
                className="input-field pl-12"
              />
            </div>
            <div className="relative">
              <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <select
                value={specialization}
                onChange={(e) => { setSpecialization(e.target.value); setPage(1); }}
                className="input-field pl-12 pr-8 min-w-[200px]"
              >
                <option value="">All Specializations</option>
                {specializations.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
          </div>
        )}

        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="card p-6 animate-pulse"><div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-xl" /></div>
            ))}
          </div>
        ) : doctors.length === 0 ? (
          <EmptyState
            icon={view === 'favorites' ? Heart : Stethoscope}
            title={view === 'favorites' ? 'No favorite doctors yet' : 'No doctors found'}
            description={view === 'favorites' ? 'Tap the heart icon on a doctor to save them here.' : 'Try adjusting your search or filters.'}
          />
        ) : (
          <>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {doctors.map((doc) => (
                <div
                  key={doc.id}
                  className="card p-6 hover:shadow-lg transition-all duration-300 hover:-translate-y-1 cursor-pointer group relative"
                >
                  <div className="absolute top-4 right-4 z-10">
                    <FavoriteButton
                      doctorId={doc.id}
                      isFavorite={!!doc.is_favorite}
                      onChange={(val) => updateFavorite(doc.id, val)}
                      size="sm"
                    />
                  </div>
                  <div onClick={() => navigate(tenantPath(`/patient/doctors/${doc.id}`))}>
                    <div className="flex items-start gap-4">
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-xl font-bold">
                        {doc.first_name[0]}{doc.last_name[0]}
                      </div>
                      <div className="flex-1 pr-8">
                        <h3 className="font-semibold text-lg group-hover:text-primary-500 transition-colors">
                          Dr. {doc.first_name} {doc.last_name}
                        </h3>
                        <p className="text-primary-500 text-sm">{doc.specialization}</p>
                        <div className="flex items-center gap-1 mt-1">
                          <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                          <span className="text-sm font-medium">{doc.rating}</span>
                          <span className="text-xs text-slate-400">({doc.total_reviews} reviews)</span>
                        </div>
                        {(doc.bio || doc.qualification) && (
                          <p className="text-xs text-slate-500 mt-2 line-clamp-2">
                            {doc.bio || doc.qualification}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-sm text-slate-500">{doc.experience_years}+ years exp.</span>
                      <span className="font-semibold text-secondary-600">₹{doc.consultation_fee}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <Pagination page={page} totalPages={pagination.totalPages || 1} onPageChange={setPage} />
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
