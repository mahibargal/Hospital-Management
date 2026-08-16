import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { FileText, Pencil } from 'lucide-react';
import { format } from 'date-fns';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { doctorAPI } from '../../services/api';
import { EmptyState } from '../../components/ui/EmptyState';
import PrescriptionForm from '../../components/prescriptions/PrescriptionForm';

function PrescriptionCard({ pres, onEdit }) {
  return (
    <div className="card p-6">
      <div className="flex justify-between items-start gap-4 mb-4">
        <div>
          <h3 className="font-semibold">
            {pres.patient_first} {pres.patient_last}
          </h3>
          <p className="text-sm text-slate-500">
            {format(new Date(pres.created_at), 'MMM d, yyyy')}
            {pres.appointment_date && ` • ${pres.appointment_date}`}
          </p>
        </div>
        <button type="button" onClick={() => onEdit(pres)} className="btn-outline text-sm flex items-center gap-1">
          <Pencil className="w-4 h-4" /> Edit
        </button>
      </div>
      {pres.instructions && <p className="text-sm text-slate-600 mb-3">{pres.instructions}</p>}
      {pres.medicines?.length > 0 && (
        <ul className="text-sm space-y-1">
          {pres.medicines.filter((m) => m.name).map((med, i) => (
            <li key={i}>
              • {med.name} {med.dosage && `(${med.dosage})`}
              {(med.morning || med.afternoon || med.night) && (
                <span className="text-slate-400 ml-1">
                  {[med.morning && 'Morning', med.afternoon && 'Afternoon', med.night && 'Night'].filter(Boolean).join(', ')}
                  {med.days ? ` · ${med.days} days` : ''}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function DoctorPrescriptions() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);

  const loadPrescriptions = () => {
    setLoading(true);
    doctorAPI.prescriptions()
      .then(({ data }) => setPrescriptions(data.data || []))
      .catch((err) => toast.error(err.response?.data?.message || 'Failed to load prescriptions'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPrescriptions();
  }, []);

  return (
    <DashboardLayout title="Prescriptions">
      {editing && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold">
              Edit prescription — {editing.patient_first} {editing.patient_last}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="text-sm text-slate-500 hover:underline">
              Close
            </button>
          </div>
          <PrescriptionForm
            appointmentId={editing.appointment_id}
            patientId={editing.patient_id}
            prescriptionId={editing.id}
            patientName={`${editing.patient_first} ${editing.patient_last}`}
            isActive
            onSaved={() => {
              loadPrescriptions();
              setEditing(null);
            }}
          />
        </div>
      )}

      {loading ? (
        <div className="space-y-4">{[1, 2].map((i) => <div key={i} className="card h-32 animate-pulse" />)}</div>
      ) : prescriptions.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No prescriptions yet"
          description="Prescriptions you write during consultations will appear here."
        />
      ) : (
        <div className="space-y-4 animate-fade-in">
          {prescriptions.map((pres) => (
            <PrescriptionCard key={pres.id} pres={pres} onEdit={setEditing} />
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
