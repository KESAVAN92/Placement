import { Activity, BellRing, Bot, BriefcaseBusiness, ChartNoAxesCombined, CircleHelp, FileSearch, LayoutDashboard, LogOut, Mail, Settings2, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const navigation = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/drives', label: 'Placement Drives', icon: BriefcaseBusiness },
  { to: '/applications', label: 'Student Applications', icon: UsersRound },
  { to: '/resumes', label: 'Resume Analyzer', icon: FileSearch },
  { to: '/agent', label: 'AI Agent', icon: Bot },
  { to: '/approvals', label: 'Approval Center', icon: ShieldCheck },
  { to: '/emails', label: 'Email Notifications', icon: Mail },
  { to: '/logs', label: 'Activity Logs', icon: Activity },
  { to: '/reports', label: 'Reports', icon: ChartNoAxesCombined },
  { to: '/settings', label: 'Settings', icon: Settings2 },
];

export default function AppLayout() {
  const { user, signOut } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const current = navigation.find((item) => item.to === location.pathname);

  async function handleSignOut() {
    try { await signOut(); navigate('/login'); } catch { notify('Unable to sign out cleanly.', 'error'); }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand">
          <span className="brand-mark"><Sparkles size={18} /></span>
          <span>placemate<span className="brand-ai">.ai</span></span>
        </NavLink>
        <div className="nav-caption">PLACEMENT WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}>
              <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
              {label === 'Approval Center' && <BellRing className="nav-alert" size={13} />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <div className="sidebar-note-icon"><ShieldCheck size={17} /></div>
            <div><strong>Approval-first by design</strong><span>External actions pause until a coordinator decides.</span></div>
          </div>
          <div className="sidebar-footer"><span className="user-avatar">{user?.name?.slice(0, 1).toUpperCase() ?? 'P'}</span><div className="user-details"><strong>{user?.name}</strong><span>{user?.role === 'ADMIN' ? 'Administrator' : 'Placement coordinator'}</span></div><button type="button" className="icon-button signout-button" onClick={handleSignOut} title="Sign out"><LogOut size={15} /></button><CircleHelp size={15} className="help-icon" /></div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">Placement workspace <span>/</span> {current?.label ?? 'Dashboard'}</div>
          <div className="topbar-right">
            <span className="environment-badge"><span /> DEMO MODE</span>
            <span className="topbar-role">{user?.role === 'ADMIN' ? 'Admin' : 'Coordinator'}</span>
            <span className="user-avatar topbar-avatar">{user?.name?.slice(0, 1).toUpperCase() ?? 'P'}</span>
          </div>
        </header>
        <div className="page-content"><Outlet /></div>
      </main>
    </div>
  );
}
