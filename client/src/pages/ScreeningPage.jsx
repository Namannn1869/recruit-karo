import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { ScoreBadge, StatusBadge } from '../components/StatusBadge';

export default function ScreeningPage() {
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [screenings, setScreenings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [batching, setBatching] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadScreenings(jobId) {
    if (!jobId) {
      setScreenings([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/screening/job/${jobId}`);
      setScreenings(res.screenings || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function init() {
      try {
        const res = await apiRequest('/jobs');
        const list = res.jobs || [];
        setJobs(list);
        if (list.length > 0) {
          setSelectedJobId(list[0]._id);
          await loadScreenings(list[0]._id);
        } else {
          setLoading(false);
        }
      } catch (err) {
        setError(err.message);
        setLoading(false);
      }
    }
    init();
  }, []);

  async function handleBatchRun() {
    if (!selectedJobId) return;
    setBatching(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/screening/batch', {
        method: 'POST',
        body: JSON.stringify({ jobId: selectedJobId }),
      });
      setNotice(`Screened ${res.screenedCount} candidate(s) for this job posting.`);
      await loadScreenings(selectedJobId);
    } catch (err) {
      setError(err.message);
    } finally {
      setBatching(false);
    }
  }

  return (
    <div>
      <div className="card-header" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>AI Screening Results &amp; Comparison</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Inspect normalized match scores, matched vs. missing criteria, and model metadata per job.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <select
            value={selectedJobId}
            onChange={(e) => {
              setSelectedJobId(e.target.value);
              loadScreenings(e.target.value);
            }}
            style={{ minWidth: 260 }}
          >
            {jobs.map((j) => (
              <option key={j._id} value={j._id}>
                {j.title} ({j.jobCode})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!selectedJobId || batching}
            onClick={handleBatchRun}
          >
            <Sparkles size={16} />
            <span>{batching ? 'Running...' : 'Run Batch Screen'}</span>
          </button>
        </div>
      </div>

      <div className="alert alert-warning">
        <strong>Decision-Support Disclaimer (FR-AI-06):</strong> AI screening scores are advisory
        assistance metrics and not automated hiring decisions.
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="card">
        {loading ? (
          <div>Loading screening results...</div>
        ) : screenings.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>
            No AI screening runs recorded for this job yet. Click &ldquo;Run Batch Screen&rdquo; to evaluate
            uploaded candidates.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Candidate</th>
                  <th>Score</th>
                  <th>Matched Skills</th>
                  <th>Missing Skills</th>
                  <th>Model &amp; Timestamp</th>
                  <th>Pipeline Status</th>
                </tr>
              </thead>
              <tbody>
                {screenings.map((scr, idx) => (
                  <tr key={scr._id}>
                    <td>
                      <strong>#{idx + 1}</strong>
                    </td>
                    <td>
                      <Link to={`/candidates/${scr.candidate?._id}`}>
                        <strong>{scr.candidate?.fullName}</strong>
                      </Link>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {scr.screeningCode}
                      </div>
                    </td>
                    <td>
                      <ScoreBadge score={scr.score} />
                    </td>
                    <td style={{ maxWidth: 220 }}>
                      <div className="skill-list">
                        {(scr.matchedSkills || []).map((s) => (
                          <span key={s} className="badge badge-green">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ maxWidth: 200 }}>
                      <div className="skill-list">
                        {(scr.missingSkills || []).length ? (
                          scr.missingSkills.map((s) => (
                            <span key={s} className="badge badge-red">
                              {s}
                            </span>
                          ))
                        ) : (
                          <span className="badge badge-green">None</span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>
                      <div>
                        <code>{scr.modelVersion}</code>
                      </div>
                      <div style={{ color: 'var(--text-muted)' }}>
                        {new Date(scr.screenedAt).toLocaleString()}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={scr.candidate?.recruitmentStatus} />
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
