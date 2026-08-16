import { useState } from 'react';
import toast from 'react-hot-toast';
import { authAPI } from '../../services/api';

export default function ChangePasswordForm({ className = '' }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    if (form.newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setSaving(true);
    try {
      await authAPI.changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
        confirmPassword: form.confirmPassword,
      });
      toast.success('Password updated successfully');
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={`card p-6 space-y-4 ${className}`.trim()}>
      <h3 className="font-semibold">Change Password</h3>
      <p className="text-xs text-slate-500">Use at least 6 characters. You will need your current password.</p>
      <div>
        <label className="block text-sm font-medium mb-1.5">Current Password</label>
        <input
          type="password"
          value={form.currentPassword}
          onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
          className="input-field"
          required
          autoComplete="current-password"
        />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1.5">New Password</label>
        <input
          type="password"
          value={form.newPassword}
          onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
          className="input-field"
          required
          minLength={6}
          autoComplete="new-password"
        />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1.5">Confirm New Password</label>
        <input
          type="password"
          value={form.confirmPassword}
          onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
          className="input-field"
          required
          minLength={6}
          autoComplete="new-password"
        />
      </div>
      <button type="submit" disabled={saving} className="btn-primary w-full sm:w-auto">
        {saving ? 'Updating...' : 'Update Password'}
      </button>
    </form>
  );
}
