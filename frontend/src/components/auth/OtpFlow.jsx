import { useState } from 'react';
import toast from 'react-hot-toast';
import { authAPI } from '../../services/api';
import { brandButtonStyle, brandLinkStyle } from '../../utils/branding';

function getErrorMessage(err, fallback) {
  return err.response?.data?.message || err.message || fallback;
}

export default function OtpFlow({
  role,
  purpose,
  hospitalSlug,
  showPasswordFields = false,
  submitLabel = 'Verify & Continue',
  primaryColor = '#0ea5e9',
  onSuccess,
}) {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [deliveryMode, setDeliveryMode] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSendOtp = async () => {
    setErrorMsg('');
    if (!phone.trim()) {
      const message = 'Enter your registered mobile number';
      setErrorMsg(message);
      toast.error(message);
      return;
    }

    setSendingOtp(true);
    try {
      const { data } = await authAPI.sendOtp({
        phone: phone.trim(),
        purpose,
        role,
        hospitalSlug,
      });
      setOtpSent(true);
      setDevOtp(data.data?.devOtp || '');
      setDeliveryMode(data.data?.deliveryMode || '');
      setMaskedPhone(data.data?.maskedPhone || '');
      toast.success(data.message || 'OTP sent');
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to send OTP');
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!otpSent) {
      await handleSendOtp();
      return;
    }

    if (showPasswordFields && password !== confirmPassword) {
      const message = 'Passwords do not match';
      setErrorMsg(message);
      toast.error(message);
      return;
    }

    setSubmitting(true);
    try {
      if (purpose === 'login') {
        const { data } = await authAPI.loginWithOtp({
          phone: phone.trim(),
          otp: otp.trim(),
          role,
          hospitalSlug,
        });
        await onSuccess(data.data);
      } else {
        const { data } = await authAPI.resetPasswordWithOtp({
          phone: phone.trim(),
          otp: otp.trim(),
          password,
          confirmPassword,
          role,
          hospitalSlug,
        });
        toast.success(data.message || 'Password reset successfully');
        await onSuccess(data);
      }
    } catch (err) {
      const message = getErrorMessage(err, purpose === 'login' ? 'Login failed' : 'Password reset failed');
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium mb-1.5">Mobile number</label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          className="input-field"
          placeholder="+91-9876543210"
          required
        />
      </div>

      {!otpSent ? (
        <button
          type="submit"
          disabled={sendingOtp}
          className="w-full py-3 font-medium rounded-xl transition-all duration-200 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          style={brandButtonStyle(primaryColor)}
        >
          {sendingOtp ? 'Sending OTP...' : 'Send OTP'}
        </button>
      ) : (
        <>
          {deliveryMode === 'sms' ? (
            <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
              OTP sent to mobile number ending <span className="font-semibold">{maskedPhone}</span>.
              It may take up to a minute to arrive.
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <p className="font-medium mb-1">SMS delivery is not configured yet.</p>
              <p>Use this OTP to continue{devOtp ? ':' : '.'}</p>
              {devOtp && <p className="font-mono text-lg font-semibold mt-2">{devOtp}</p>}
            </div>
          )}

          {deliveryMode === 'sms' && devOtp && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Demo OTP (dev only): <span className="font-mono font-semibold">{devOtp}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5">Enter OTP</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (errorMsg) setErrorMsg('');
              }}
              className="input-field tracking-[0.3em] text-center text-lg"
              placeholder="6-digit OTP"
              required
            />
          </div>

          {showPasswordFields && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5">New password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field"
                  required
                  minLength={6}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Confirm new password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="input-field"
                  required
                  minLength={6}
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 font-medium rounded-xl transition-all duration-200 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            style={brandButtonStyle(primaryColor)}
          >
            {submitting ? 'Verifying...' : submitLabel}
          </button>

          <button
            type="button"
            disabled={sendingOtp}
            onClick={handleSendOtp}
            className="text-sm hover:underline w-full text-center"
            style={brandLinkStyle(primaryColor)}
          >
            {sendingOtp ? 'Resending...' : 'Resend OTP'}
          </button>
        </>
      )}
    </form>
  );
}
