import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  UploadCloud,
  Users,
  Sparkles,
  ShieldCheck,
  LogOut,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = useState('');

  const isStaff = user?.role === 'Recruiter' || user?.role === 'Administrator';
  const isAdmin = user?.role === 'Administrator';

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  function handleQuickSearch(e) {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    navigate(`/candidates?q=${encodeURIComponent(quickQuery.trim())}`);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">R</div>
          <div>
            <div className="brand-title">RecruitAI</div>
            <div className="brand-sub">SRS v1.0 · MERN + NLP</div>
          </div>
        </div>

        <nav className="nav-links">
          <NavLink to="/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink to="/jobs" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <Briefcase size={18} />
            <span>Job Management</span>
          </NavLink>

          <NavLink to="/upload" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <UploadCloud size={18} />
            <span>Resume Upload</span>
          </NavLink>

          <NavLink to="/candidates" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <Users size={18} />
            <span>{isStaff ? 'Candidates & Ranking' : 'My Applications'}</span>
          </NavLink>

          {isStaff && (
            <NavLink to="/screening" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Sparkles size={18} />
              <span>Screening Results</span>
            </NavLink>
          )}

          {isAdmin && (
            <NavLink to="/admin" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <ShieldCheck size={18} />
              <span>Admin &amp; Audit</span>
            </NavLink>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="user-pill-name">{user?.name}</div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{user?.email}</div>
            <span className="user-pill-role">{user?.role}</span>
          </div>
          <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={handleLogout}>
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            AI-Based Resume Screening and Recruitment System
          </div>

          {isStaff && (
            <form onSubmit={handleQuickSearch} style={{ display: 'flex', gap: '8px', maxWidth: 340, width: '100%' }}>
              <input
                type="search"
                placeholder="Search candidates or skills..."
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                aria-label="Quick candidate search"
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                <Search size={15} />
              </button>
            </form>
          )}
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
