import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, ScoreBadge } from '../components/StatusBadge';

export default function DashboardPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'Recruiter' || user?.role === 'Administrator';

  const [summary, setSummary] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const endpoint = isStaff ? '/dashboard/summary' : '/dashboard/my-summary';
        const res = await apiRequest(endpoint);
        if (active) setSummary(res.summary);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isStaff]);

  async function handleSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await apiRequest(`/dashboard/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchResults(res);
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="card">Loading dashboard metrics...</div>;
  if (error) return <div className="alert alert-danger">{error}</div>;

  if (!isStaff) {
    return (
      <div>
        <div className="card-header" style={{ marginBottom: 20 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Candidate Portal</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
              Track your submitted resumes, applications, and current recruitment stages.
            </p>
          </div>
          <Link to="/upload" className="btn btn-primary">
            Upload Resume &amp; Apply
          </Link>
        </div>

        <div className="grid-4" style={{ marginBottom: 20 }}>
          <div className="stat-card">
            <div className="stat-label">Open Job Postings</div>
            <div className="stat-value">{summary?.openJobsCount ?? 0}</div>
            <div className="stat-sub">Available to apply</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">My Applications</div>
            <div className="stat-value">{summary?.totalApplications ?? 0}</div>
            <div className="stat-sub">Submitted profiles</div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">My Submitted Applications</h2>
            <Link to="/jobs" className="btn btn-secondary btn-sm">
              Browse Open Jobs
            </Link>
          </div>

          {!summary?.applications?.length ? (
            <p style={{ color: 'var(--text-muted)' }}>
              You have not submitted any resume yet. Visit Job Management or Resume Upload to apply.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Candidate ID</th>
                    <th>Job Posting</th>
                    <th>Resume File</th>
                    <th>Parse Status</th>
                    <th>Recruitment Status</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.applications.map((app) => (
                    <tr key={app._id}>
                      <td>{app.candidateCode}</td>
                      <td>
                        <strong>{app.job?.title}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {app.job?.jobCode}
                        </div>
                      </td>
                      <td>{app.latestResume?.originalFilename || '—'}</td>
                      <td>
                        <StatusBadge status={app.latestResume?.parseStatus || 'Parsed'} />
                      </td>
                      <td>
                        <StatusBadge status={app.recruitmentStatus} />
                      </td>
                      <td>
                        <Link to={`/candidates/${app._id}`}>View Profile</Link>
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

  const totalCandidates = summary?.candidates?.total || 0;
  const statuses = summary?.statusBreakdown || {};

  return (
    <div>
      <div className="card-header" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Recruitment Overview</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Consolidated summary of jobs, parsed resumes, AI screening metrics, and pipeline stages.
          </p>
        </div>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8, maxWidth: 380, width: '100%' }}>
          <input
            type="search"
            placeholder="Search jobs, skills, or candidates..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Search
          </button>
        </form>
      </div>

      <div className="alert alert-info">
        <strong>Decision-Support Policy (BR-05 / FR-AI-06):</strong> AI matching scores are advisory
        assistance metrics and may contain errors or omissions. Final shortlisting and hiring decisions
        remain solely with the recruiter.
      </div>

      {searchResults && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header">
            <h2 className="card-title">Search Results for &ldquo;{searchQuery}&rdquo;</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearchResults(null);
                setSearchQuery('');
              }}
            >
              Clear
            </button>
          </div>
          <div className="grid-2">
            <div>
              <h4 style={{ marginTop: 0 }}>Jobs ({searchResults.jobs.length})</h4>
              {searchResults.jobs.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No matching jobs.</p>
              ) : (
                searchResults.jobs.map((j) => (
                  <div key={j._id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <strong>{j.title}</strong> ({j.jobCode}) <StatusBadge status={j.status} />
                  </div>
                ))
              )}
            </div>
            <div>
              <h4 style={{ marginTop: 0 }}>Candidates ({searchResults.candidates.length})</h4>
              {searchResults.candidates.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No matching candidates.</p>
              ) : (
                searchResults.candidates.map((c) => (
                  <div key={c._id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <Link to={`/candidates/${c._id}`}>
                      <strong>{c.fullName}</strong>
                    </Link>{' '}
                    · {c.job?.title} <ScoreBadge score={c.latestScore} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="stat-card">
          <div className="stat-label">Active / Total Jobs</div>
          <div className="stat-value">
            {summary.jobs.open} <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/ {summary.jobs.total}</span>
          </div>
          <div className="stat-sub">{summary.jobs.closed} closed postings</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Candidates</div>
          <div className="stat-value">{summary.candidates.total}</div>
          <div className="stat-sub">{summary.candidates.requiresReview} requiring manual review</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">AI Screenings Completed</div>
          <div className="stat-value">{summary.screening.totalRuns}</div>
          <div className="stat-sub">{summary.candidates.screened} candidates scored</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Average Match Score</div>
          <div className="stat-value">
            {summary.screening.averageScore !== null ? `${summary.screening.averageScore}%` : '—'}
          </div>
          <div className="stat-sub">
            Top score:{' '}
            {summary.screening.highestScore !== null ? `${summary.screening.highestScore}/100` : 'N/A'}
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Pipeline Status Distribution</h2>
          </div>
          {Object.entries(statuses).map(([statusName, count]) => {
            const pct = totalCandidates > 0 ? Math.round((count / totalCandidates) * 100) : 0;
            return (
              <div key={statusName} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 4 }}>
                  <span>
                    <StatusBadge status={statusName} />
                  </span>
                  <span>
                    <strong>{count}</strong> ({pct}%)
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Workflow Activity</h2>
          </div>
          {!summary.recentActivity.length ? (
            <p style={{ color: 'var(--text-muted)' }}>No workflow transitions recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {summary.recentActivity.map((act) => (
                <div key={act._id} style={{ paddingBottom: 10, borderBottom: '1px solid var(--border)', fontSize: '0.86rem' }}>
                  <div>
                    <Link to={`/candidates/${act.candidate?._id}`}>
                      <strong>{act.candidate?.fullName || 'Candidate'}</strong>
                    </Link>{' '}
                    moved to <StatusBadge status={act.newStatus} />
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 2 }}>
                    {act.job?.title} · by {act.changedBy?.name || 'System'} ·{' '}
                    {new Date(act.changedAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Candidate Counts by Recruitment Status per Job (FR-DASH-03)</h2>
          <Link to="/jobs" className="btn btn-secondary btn-sm">
            Manage Jobs
          </Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Job</th>
                <th>State</th>
                <th>Total</th>
                <th>Applied</th>
                <th>Screened</th>
                <th>Shortlisted</th>
                <th>Interview</th>
                <th>Selected</th>
                <th>Rejected</th>
              </tr>
            </thead>
            <tbody>
              {summary.perJobBreakdown.map((row) => (
                <tr key={row.jobId}>
                  <td>
                    <Link to={`/candidates?jobId=${row.jobId}`}>
                      <strong>{row.title}</strong>
                    </Link>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{row.jobCode}</div>
                  </td>
                  <td>
                    <StatusBadge status={row.status} />
                  </td>
                  <td>
                    <strong>{row.totalCandidates}</strong>
                  </td>
                  <td>{row.statuses.Applied}</td>
                  <td>{row.statuses.Screened}</td>
                  <td>{row.statuses.Shortlisted}</td>
                  <td>{row.statuses.Interview}</td>
                  <td>{row.statuses.Selected}</td>
                  <td>{row.statuses.Rejected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
