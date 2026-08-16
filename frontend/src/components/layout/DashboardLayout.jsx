import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Calendar, Users, FileText, Settings, LogOut,
  Stethoscope, ClipboardList, CreditCard, BarChart3, Bell, BellRing, Search,
  Moon, Sun, Menu, X, Clock, UserPlus, Building2, CalendarOff,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useHospital } from '../../context/HospitalContext';
import { getTenantLoginPath } from '../../utils/rolePaths';
import { useTenantPath } from '../../hooks/useTenantPath';
import { useNotifications } from '../../hooks/useNotifications';
import CompletionGreeting from '../appointments/CompletionGreeting';
import QueueTurnAlertListener from '../queue/QueueTurnAlertListener';
import NotificationPanel from '../notifications/NotificationPanel';
import AnnouncementsBanner from '../announcements/AnnouncementsBanner';
import { HospitalBrandMark } from '../auth/HospitalBrandingPanel';

const buildRoleMenus = (tenantPath) => {
  const p = tenantPath;
  return {
    patient: [
      { to: p('/patient'), icon: LayoutDashboard, label: 'Dashboard', end: true },
      { to: p('/patient/doctors'), icon: Stethoscope, label: 'Find Doctors' },
      { to: p('/patient/appointments'), icon: Calendar, label: 'Appointments' },
      { to: p('/patient/queue'), icon: Clock, label: 'Live Queue' },
      { to: p('/patient/prescriptions'), icon: FileText, label: 'Prescriptions' },
      { to: p('/patient/bills'), icon: CreditCard, label: 'Bills' },
      { to: p('/patient/profile'), icon: Users, label: 'Profile' },
    ],
    doctor: [
      { to: p('/doctor'), icon: LayoutDashboard, label: 'Dashboard', end: true },
      { to: p('/doctor/queue'), icon: ClipboardList, label: 'Live Queue' },
      { to: p('/doctor/schedule'), icon: Calendar, label: 'Schedule' },
      { to: p('/doctor/time-off'), icon: CalendarOff, label: 'Time Off' },
      { to: p('/doctor/profile'), icon: FileText, label: 'Profile' },
      { to: p('/doctor/patients'), icon: Users, label: 'Patients' },
      { to: p('/doctor/prescriptions'), icon: FileText, label: 'Prescriptions' },
      { to: p('/doctor/receptionists'), icon: UserPlus, label: 'Receptionists' },
      { to: p('/doctor/analytics'), icon: BarChart3, label: 'Analytics' },
    ],
    receptionist: [
      { to: p('/reception'), icon: LayoutDashboard, label: 'Dashboard', end: true },
      { to: p('/reception/queue'), icon: ClipboardList, label: 'Live Queue' },
      { to: p('/reception/billing'), icon: CreditCard, label: 'Payments' },
      { to: p('/reception/add-patient'), icon: UserPlus, label: 'Add Patient' },
      { to: p('/reception/walk-in'), icon: UserPlus, label: 'Walk-in' },
      { to: p('/reception/appointments'), icon: Calendar, label: 'Appointments' },
      { to: p('/reception/search'), icon: Search, label: 'Search' },
      { to: p('/reception/profile'), icon: Users, label: 'Profile' },
    ],
    hospital_admin: [
      { to: p('/admin'), icon: LayoutDashboard, label: 'Dashboard', end: true },
      { to: p('/admin/doctors'), icon: Stethoscope, label: 'Doctors' },
      { to: p('/admin/patients'), icon: Users, label: 'Patients' },
      { to: p('/admin/receptionists'), icon: UserPlus, label: 'Receptionists' },
      { to: p('/admin/departments'), icon: Building2, label: 'Departments' },
      { to: p('/admin/analytics'), icon: BarChart3, label: 'Analytics' },
      { to: p('/admin/settings'), icon: Settings, label: 'Settings' },
    ],
    admin: [
      { to: p('/admin'), icon: LayoutDashboard, label: 'Dashboard', end: true },
      { to: p('/admin/doctors'), icon: Stethoscope, label: 'Doctors' },
      { to: p('/admin/patients'), icon: Users, label: 'Patients' },
      { to: p('/admin/receptionists'), icon: UserPlus, label: 'Receptionists' },
      { to: p('/admin/departments'), icon: Building2, label: 'Departments' },
      { to: p('/admin/analytics'), icon: BarChart3, label: 'Analytics' },
      { to: p('/admin/settings'), icon: Settings, label: 'Settings' },
    ],
  };
};

export default function DashboardLayout({ children, title }) {
  const { user, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const { slug, tenantPath } = useTenantPath();
  const { hospital } = useHospital();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { notifications, loading: notificationsLoading, unreadCount, refresh: refreshNotifications, markRead, markAllRead } = useNotifications();

  const openNotifications = () => {
    refreshNotifications({ force: true });
    setNotificationsOpen(true);
  };

  const role = user?.role === 'admin' ? 'hospital_admin' : user?.role;
  const roleMenus = buildRoleMenus(tenantPath);
  const menu = roleMenus[role] || [];
  const hospitalName = hospital?.name || user?.hospitalName || 'MediCare';

  const handleLogout = () => {
    logout();
    navigate(slug ? getTenantLoginPath(slug) : '/platform/login');
  };

  const profileName = user?.profile
    ? `${user.profile.first_name || user.profile.firstName || ''} ${user.profile.last_name || user.profile.lastName || ''}`.trim()
    : user?.email;

  return (
    <div className="min-h-screen flex">
      {user?.role === 'patient' && <CompletionGreeting />}
      {user?.role === 'patient' && <QueueTurnAlertListener />}
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside className={clsx(
        'fixed lg:static inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800 flex flex-col transition-transform duration-300',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      )}>
        <div className="p-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <HospitalBrandMark hospital={hospital} size="sm" />
            <div className="min-w-0">
              <h1 className="font-bold text-lg truncate">{hospitalName}</h1>
              <p className="text-xs text-slate-500 capitalize">{role?.replace('_', ' ')} Portal</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {menu.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end ?? false}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => clsx('sidebar-link', isActive && 'sidebar-link-active')}
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="w-10 h-10 rounded-full bg-primary-100 dark:bg-primary-900 flex items-center justify-center text-primary-600 font-semibold">
              {profileName?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm truncate">{profileName}</p>
              <p className="text-xs text-slate-500 truncate">{user?.email}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="sidebar-link w-full mt-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950">
            <LogOut className="w-5 h-5" />
            Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-lg border-b border-slate-100 dark:border-slate-800 px-4 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="text-xl font-semibold">{title}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={toggleDarkMode} className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={openNotifications}
                className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 relative transition-colors"
                aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
              >
                {unreadCount > 0 ? (
                  <BellRing className="w-5 h-5 text-primary-500" />
                ) : (
                  <Bell className="w-5 h-5" />
                )}
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 overflow-auto">
          {role === 'patient' && <AnnouncementsBanner />}
          {children}
        </main>
      </div>

      <NotificationPanel
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        loading={notificationsLoading}
        onRefresh={refreshNotifications}
        onMarkRead={markRead}
        onMarkAllRead={markAllRead}
        unreadCount={unreadCount}
      />
    </div>
  );
}
