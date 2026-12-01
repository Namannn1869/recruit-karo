import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, ScoreBadge } from '../components/StatusBadge';

const STATUSES = ['Applied', 'Screened', 'Shortlisted', 'Interview', 'Selected', 'Rejected'];

export default function CandidatesPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'Recruiter' || user?.role === 'Administrator';
  const [searchParams] = useSearchParams();

  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [filters, setFilters] = useState({
    jobId: searchParams.get('jobId') || '',
    status: '',
    minScore: '',
    minExperience: '',
    skill: '',
    q: searchParams.get('q') || '',
    sortBy: 'score',
    order: 'desc',
  });

  async function loadJobs() {
    try {
      const res = await apiRequest('/jobs');
      setJobs(res.jobs || []);
    } catch {
      // ignore
    }
  }

  async function loadCandidates(overrideFilters) {
    const activeFilters = overrideFilters || filters;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      Object.entries(activeFilters).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) params.set(k, v);
      });
      const res = await apiRequest(`/candidates?${params.toString()}`);
      setCandidates(res.candidates || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadJobs();
    loadCandidates();
  }, []);

  async function handleRunScreening(candidateId) {
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/screening/run', {
        method: 'POST',
        body: JSON.stringify({ candidateId }),
      });
      setNotice(`AI Screening completed: score ${res.screening.score}/100.`);
      await loadCandidates();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="card-header" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>
            {isStaff ? 'Candidate Ranking & Pipeline' : 'My Applications'}
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            {isStaff
              ? 'Filter, sort by AI screening score, review parsed profiles, and manage recruitment stages.'
              : 'View your submitted resumes and current application status.'}
          </p>
        </div>
        <Link to="/upload" className="btn btn-primary">
          Upload Resume
        </Link>
      </div>

      {isStaff && (
        <div className="alert alert-info">
          <strong>Advisory Notice:</strong> Candidates ordered by AI match score are for decision
          support only. Recruiters must review candidate details before final decisions.
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {isStaff && (
        <div className="card" style={{ marginBottom: 18 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadCandidates();
            }}
          >
            <div className="form-row">
              <div className="form-group">
                <label>Search (Name / Email / Skill)</label>
                <input
                  type="search"
                  placeholder="Search..."
                  value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Job Posting</label>
                <select
                  value={filters.jobId}
                  onChange={(e) => setFilters({ ...filters, jobId: e.target.value })}
                >
                  <option value="">All Jobs</option>
                  {jobs.map((j) => (
                    <option key={j._id} value={j._id}>
                      {j.title} ({j.jobCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Recruitment Status</label>
                <select
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                >
                  <option value="">All Statuses</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Skill Filter</label>
                <input
                  type="text"
                  placeholder="e.g. React"
                  value={filters.skill}
                  onChange={(e) => setFilters({ ...filters, skill: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row" style={{ alignItems: 'end' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Min AI Score</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 - 100"
                  value={filters.minScore}
                  onChange={(e) => setFilters({ ...filters, minScore: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Min Experience (Yrs)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="e.g. 1"
                  value={filters.minExperience}
                  onChange={(e) => setFilters({ ...filters, minExperience: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Sort By</label>
                <select
                  value={filters.sortBy}
                  onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
                >
                  <option value="score">AI Screening Score</option>
                  <option value="experience">Experience (Years)</option>
                  <option value="name">Candidate Name</option>
                  <option value="createdAt">Submission Date</option>
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Order</label>
                <select
                  value={filters.order}
                  onChange={(e) => setFilters({ ...filters, order: e.target.value })}
                >
                  <option value="desc">Descending</option>
                  <option value="asc">Ascending</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary">
                  Apply Filters
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const reset = {
                      jobId: '',
                      status: '',
                      minScore: '',
                      minExperience: '',
                      skill: '',
                      q: '',
                      sortBy: 'score',
                      order: 'desc',
                    };
                    setFilters(reset);
                    loadCandidates(reset);
                  }}
                >
                  Reset
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        {loading ? (
          <div>Loading candidates...</div>
        ) : candidates.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No candidate records found.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Target Job</th>
                  <th>Exp</th>
                  <th>Top Skills</th>
                  <th>Resume</th>
                  {isStaff && <th>AI Match Score</th>}
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <Link to={`/candidates/${c._id}`}>
                        <strong>{c.fullName}</strong>
                      </Link>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {c.email} · {c.candidateCode}
                      </div>
                    </td>
                    <td>
                      <div>{c.job?.title || '—'}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {c.job?.jobCode}
                      </div>
                    </td>
                    <td>{c.yearsOfExperience ?? 0} yrs</td>
                    <td style={{ maxWidth: 230 }}>
                      <div className="skill-list">
                        {(c.skills || []).slice(0, 5).map((s) => (
                          <span key={s} className="badge badge-blue">
                            {s}
                          </span>
                        ))}
                        {(c.skills || []).length > 5 && (
                          <span className="badge badge-gray">+{c.skills.length - 5}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={c.latestResume?.parseStatus || 'Parsed'} />
                    </td>
                    {isStaff && (
                      <td>
                        <ScoreBadge score={c.latestScore} />
                      </td>
                    )}
                    <td>
                      <StatusBadge status={c.recruitmentStatus} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <Link to={`/candidates/${c._id}`} className="btn btn-secondary btn-sm">
                          Details
                        </Link>
                        {isStaff && !c.requiresReview && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleRunScreening(c._id)}
                          >
                            <Sparkles size={13} />
                            <span>{c.latestScore !== null ? 'Re-Screen' : 'Screen'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
