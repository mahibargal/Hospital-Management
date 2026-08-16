import { format } from 'date-fns';
import { User, History, FileText, Pill } from 'lucide-react';
import { Badge } from '../ui/StatCard';

function PatientInfoGrid({ patient }) {
  if (!patient) return null;
  const fields = [
    { label: 'Email', value: patient.email },
    { label: 'Phone', value: patient.phone },
    { label: 'Age', value: patient.age },
    { label: 'Gender', value: patient.gender },
    { label: 'Blood Group', value: patient.blood_group },
    { label: 'Emergency Contact', value: patient.emergency_contact },
    { label: 'Address', value: patient.address, full: true },
    { label: 'Allergies', value: patient.allergies, full: true },
    { label: 'Medical History', value: patient.medical_history, full: true },
  ];

  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {fields.map(({ label, value, full }) => (
        value ? (
          <div key={label} className={full ? 'sm:col-span-2' : ''}>
            <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
            <p className="text-sm font-medium mt-0.5">{value}</p>
          </div>
        ) : null
      ))}
      <div>
        <p className="text-xs text-slate-500 uppercase tracking-wide">Total Visits</p>
        <p className="text-sm font-medium mt-0.5">{patient.visit_count ?? 0}</p>
      </div>
    </div>
  );
}

function HistoryList({ history }) {
  if (!history?.length) {
    return <p className="text-sm text-slate-500 py-4">No medical history records yet.</p>;
  }

  return (
    <div className="space-y-3 max-h-96 overflow-y-auto">
      {history.map((item) => (
        <div key={`${item.type}-${item.id}`} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              {item.type === 'prescription' ? (
                <Pill className="w-4 h-4 text-primary-500" />
              ) : (
                <FileText className="w-4 h-4 text-secondary-500" />
              )}
              <Badge variant={item.type === 'prescription' ? 'info' : 'default'}>
                {item.type === 'prescription' ? 'Prescription' : 'Visit'}
              </Badge>
            </div>
            <span className="text-xs text-slate-500">
              {format(new Date(item.date), 'MMM d, yyyy')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-1">{item.doctor}</p>
          {item.diagnosis && <p className="text-sm"><span className="text-slate-500">Diagnosis:</span> {item.diagnosis}</p>}
          {item.symptoms && <p className="text-sm"><span className="text-slate-500">Symptoms:</span> {item.symptoms}</p>}
          {item.notes && <p className="text-sm"><span className="text-slate-500">Notes:</span> {item.notes}</p>}
          {item.instructions && <p className="text-sm"><span className="text-slate-500">Instructions:</span> {item.instructions}</p>}
          {item.medicines?.length > 0 && (
            <ul className="mt-2 space-y-1">
              {item.medicines.map((med, idx) => (
                <li key={idx} className="text-sm text-slate-600 dark:text-slate-300">
                  • {med.medicine_name} {med.dosage && `(${med.dosage})`}
                  {(med.morning || med.afternoon || med.night) && (
                    <span className="text-xs text-slate-400 ml-1">
                      M:{med.morning ? '✓' : '–'} A:{med.afternoon ? '✓' : '–'} N:{med.night ? '✓' : '–'}
                      {med.days ? ` · ${med.days} days` : ''}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

export function PatientInfoPanel({ patient, appointment, title = 'Patient Information', loading }) {
  if (loading) {
    return <div className="card p-6 animate-pulse h-48" />;
  }
  if (!patient) {
    return (
      <div className="card p-6 text-center text-slate-500">
        <User className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <p className="text-sm">No patient selected. Call next or click a queue entry.</p>
      </div>
    );
  }

  return (
    <div className="card p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <User className="w-5 h-5 text-primary-500" />
            {title}
          </h3>
          <p className="text-xl font-bold mt-1">{patient.first_name} {patient.last_name}</p>
          {appointment && (
            <p className="text-sm text-slate-500 mt-1">
              Queue #{appointment.queue_number}
              {appointment.appointment_time && ` · ${String(appointment.appointment_time).substring(0, 5)}`}
              {appointment.status && (
                <Badge variant={appointment.status === 'in_progress' ? 'info' : 'default'} className="ml-2 capitalize">
                  {appointment.status.replace('_', ' ')}
                </Badge>
              )}
            </p>
          )}
        </div>
      </div>
      <PatientInfoGrid patient={patient} />
    </div>
  );
}

export function DoctorPatientPanel({ patient, appointment, history, loading, title }) {
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="card p-6 animate-pulse h-48" />
        <div className="card p-6 animate-pulse h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PatientInfoPanel patient={patient} appointment={appointment} title={title || 'Current Patient'} />
      {patient && (
        <div className="card p-6">
          <h3 className="font-semibold text-lg flex items-center gap-2 mb-4">
            <History className="w-5 h-5 text-primary-500" />
            Last 10 Medical History
          </h3>
          <HistoryList history={history} />
        </div>
      )}
    </div>
  );
}
