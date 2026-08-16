import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getPlatformHomePath } from '../../utils/rolePaths';

export default function PlatformLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const fillDemo = () => {
    setEmail('super@platform.com');
    setPassword('Password@123');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password, 'super_admin');
      toast.success('Welcome back!');
      navigate(getPlatformHomePath());
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-slate-700 to-slate-900 p-12 flex-col justify-between text-white">
        <div className="flex items-center gap-3">
          <Heart className="w-8 h-8" />
          <span className="font-bold text-2xl">MediCare Platform</span>
        </div>
        <div>
          <h1 className="text-4xl font-bold mb-4">Platform Admin</h1>
          <p className="text-slate-300 text-lg">Manage hospitals, provision hospital admins, and oversee the platform.</p>
        </div>
        <p className="text-slate-400 text-sm">Demo: super@platform.com / Password@123</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md animate-slide-up">
          <h2 className="text-2xl font-bold mb-2">Platform Sign In</h2>
          <p className="text-slate-500 mb-8">Super admin access only</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pr-12"
                  required
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>
            <button type="button" onClick={fillDemo} className="text-sm text-primary-500 hover:underline">Fill demo credentials</button>
            <div className="flex justify-end">
              <Link to="/platform/forgot-password" className="text-sm text-primary-500 hover:underline">
                Forgot password?
              </Link>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-sm text-slate-500 mt-6">
            <Link to="/" className="text-primary-500 font-medium hover:underline">Back to hospital finder</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
