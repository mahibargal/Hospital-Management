import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2, FileText, Save } from 'lucide-react';
import { doctorAPI } from '../../services/api';
import { Badge } from '../ui/StatCard';

const emptyMedicine = () => ({
  name: '', dosage: '', morning: false, afternoon: false, night: false, days: '', instructions: '',
});

export default function PrescriptionForm({
  appointmentId,
  patientId,
  prescriptionId,
  patientName,
  isActive,
  onSaved,
}) {
  const [instructions, setInstructions] = useState('');
  const [medicines, setMedicines] = useState([emptyMedicine()]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!appointmentId) {
      setInstructions('');
      setMedicines([emptyMedicine()]);
      setSaved(false);
      return;
    }
    setFetching(true);
    doctorAPI.getAppointmentPrescription(appointmentId)
      .then(({ data }) => {
        if (data.data) {
          setInstructions(data.data.instructions || '');
          setMedicines(
            data.data.medicines?.length
              ? data.data.medicines.map((m) => ({
                name: m.name || '',
                dosage: m.dosage || '',
                morning: !!m.morning,
                afternoon: !!m.afternoon,
                night: !!m.night,
                days: m.days ? String(m.days) : '',
                instructions: m.instructions || '',
              }))
              : [emptyMedicine()]
          );
          setSaved(true);
          onSaved?.(appointmentId, true);
        } else {
          setInstructions('');
          setMedicines([emptyMedicine()]);
          setSaved(false);
        }
      })
      .catch(() => toast.error('Failed to load prescription'))
      .finally(() => setFetching(false));
  }, [appointmentId]);

  const updateMedicine = (index, field, value) => {
    setMedicines((prev) => prev.map((m, i) => (i === index ? { ...m, [field]: value } : m)));
    setSaved(false);
  };

  const addMedicine = () => setMedicines((prev) => [...prev, emptyMedicine()]);
  const removeMedicine = (index) => setMedicines((prev) => prev.filter((_, i) => i !== index));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!appointmentId || !patientId) return;
    const validMeds = medicines.filter((m) => m.name.trim());
    if (!instructions.trim() && validMeds.length === 0) {
      toast.error('Add general instructions or at least one medicine');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        instructions: instructions.trim(),
        medicines: validMeds.map((m) => ({
          name: m.name.trim(),
          dosage: m.dosage.trim(),
          morning: m.morning,
          afternoon: m.afternoon,
          night: m.night,
          days: m.days ? parseInt(m.days, 10) : null,
          instructions: m.instructions.trim() || null,
        })),
      };

      if (prescriptionId) {
        await doctorAPI.updatePrescription(prescriptionId, payload);
      } else {
        await doctorAPI.createPrescription({
          appointmentId,
          patientId,
          ...payload,
        });
      }
      toast.success(prescriptionId || saved ? 'Prescription updated — patient can view the latest version' : 'Prescription saved — patient will see it in Prescriptions');
      setSaved(true);
      onSaved?.(appointmentId, true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save prescription');
    } finally {
      setLoading(false);
    }
  };

  if (!isActive || !appointmentId) {
    return (
      <div className="card p-6 text-center text-slate-500">
        <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <p className="text-sm">Call next patient to write a prescription during consultation.</p>
      </div>
    );
  }

  if (fetching) {
    return <div className="card p-6 animate-pulse h-48" />;
  }

  return (
    <form onSubmit={handleSubmit} className="card p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <FileText className="w-5 h-5 text-primary-500" />
          Write Prescription
        </h3>
        {saved && <Badge variant="success">Saved</Badge>}
      </div>
      {patientName && (
        <p className="text-sm text-slate-500">For {patientName}</p>
      )}

      <div>
        <label className="block text-sm font-medium mb-1.5">General Instructions</label>
        <textarea
          value={instructions}
          onChange={(e) => { setInstructions(e.target.value); setSaved(false); }}
          className="input-field h-20"
          placeholder="Rest advice, follow-up notes, dietary recommendations..."
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-sm font-medium">Medicines</label>
          <button type="button" onClick={addMedicine} className="text-sm text-primary-500 hover:underline flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add medicine
          </button>
        </div>
        <div className="space-y-3">
          {medicines.map((med, idx) => (
            <div key={idx} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex gap-2">
                <input
                  value={med.name}
                  onChange={(e) => updateMedicine(idx, 'name', e.target.value)}
                  className="input-field flex-1"
                  placeholder="Medicine name *"
                />
                <input
                  value={med.dosage}
                  onChange={(e) => updateMedicine(idx, 'dosage', e.target.value)}
                  className="input-field w-28"
                  placeholder="Dosage"
                />
                {medicines.length > 1 && (
                  <button type="button" onClick={() => removeMedicine(idx)} className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-3 items-center text-sm">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={med.morning} onChange={(e) => updateMedicine(idx, 'morning', e.target.checked)} /> Morning</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={med.afternoon} onChange={(e) => updateMedicine(idx, 'afternoon', e.target.checked)} /> Afternoon</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={med.night} onChange={(e) => updateMedicine(idx, 'night', e.target.checked)} /> Night</label>
                <input
                  value={med.days}
                  onChange={(e) => updateMedicine(idx, 'days', e.target.value)}
                  className="input-field w-20"
                  placeholder="Days"
                  type="number"
                  min="1"
                />
              </div>
              <input
                value={med.instructions}
                onChange={(e) => updateMedicine(idx, 'instructions', e.target.value)}
                className="input-field text-sm"
                placeholder="Special instructions (before food, etc.)"
              />
            </div>
          ))}
        </div>
      </div>

      <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
        <Save className="w-4 h-4" />
        {loading ? 'Saving...' : saved ? 'Update Prescription' : 'Save Prescription'}
      </button>
    </form>
  );
}
