import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginRegisterPage() {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'register' && (!name.trim() || password.length < 6)) {
      setError('Full name and a password of at least 6 characters are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function quickDemoLogin(demoEmail, demoPassword) {
    setError('');
    setSubmitting(true);
    try {
      await login(demoEmail, demoPassword);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-container">
        <div className="auth-hero">
          <div>
            <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#38bdf8', fontWeight: 700 }}>
              KIET · Team 16 · SRS v1.0
            </div>
            <h1 style={{ margin: '12px 0', fontSize: '1.8rem', lineHeight: 1.2, color: '#fff' }}>
              AI-Based Resume Screening &amp; Recruitment System
            </h1>
            <p style={{ color: '#cbd5e1', fontSize: '0.94rem' }}>
              Automated PDF/DOCX resume extraction, explainable AI/NLP candidate-to-job matching,
              ranked shortlisting, and role-based recruitment pipeline management.
            </p>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: 14, fontSize: '0.84rem' }}>
            <div style={{ fontWeight: 600, color: '#fff', marginBottom: 8 }}>
              Quick Demo Accounts (Seeded)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: 'space-between' }}
                disabled={submitting}
                onClick={() => quickDemoLogin('recruiter@recruitai.edu', 'Recruiter@123')}
              >
                <span>Recruiter / HR</span>
                <span style={{ color: '#64748b' }}>recruiter@recruitai.edu</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: 'space-between' }}
                disabled={submitting}
                onClick={() => quickDemoLogin('admin@recruitai.edu', 'Admin@123')}
              >
                <span>Administrator</span>
                <span style={{ color: '#64748b' }}>admin@recruitai.edu</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: 'space-between' }}
                disabled={submitting}
                onClick={() => quickDemoLogin('candidate@recruitai.edu', 'Candidate@123')}
              >
                <span>Candidate</span>
                <span style={{ color: '#64748b' }}>candidate@recruitai.edu</span>
              </button>
            </div>
          </div>
        </div>

        <div className="auth-form-pane">
          <div style={{ display: 'flex', gap: 8, marginBottom: 22 }}>
            <button
              type="button"
              className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Candidate Register
            </button>
          </div>

          <h2 style={{ margin: '0 0 6px' }}>
            {mode === 'login' ? 'Welcome back' : 'Create candidate account'}
          </h2>
          <p style={{ margin: '0 0 18px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            {mode === 'login'
              ? 'Enter your credentials to access your role-authorized workspace.'
              : 'Register as a Candidate to apply for open jobs and track your application status.'}
          </p>

          {error && <div className="alert alert-danger">{error}</div>}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="form-group">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  type="text"
                  placeholder="e.g. Aarav Mehta"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="form-group">
              <label htmlFor="auth-email">Email Address</label>
              <input
                id="auth-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 6 }} disabled={submitting}>
              {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p style={{ marginTop: 18, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Decision-support notice: AI screening scores are advisory; the final hiring decision remains with the recruiter.
          </p>
        </div>
      </div>
    </div>
  );
}
