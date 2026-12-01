import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Download, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest, getStoredToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, ScoreBadge } from '../components/StatusBadge';

const STATUSES = ['Applied', 'Screened', 'Shortlisted', 'Interview', 'Selected', 'Rejected'];

export default function CandidateDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isStaff = user?.role === 'Recruiter' || user?.role === 'Administrator';
  const isAdmin = user?.role === 'Administrator';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [newStatus, setNewStatus] = useState('Screened');
  const [statusNote, setStatusNote] = useState('');
  const [runningAi, setRunningAi] = useState(false);

  async function loadDetail() {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/candidates/${id}`);
      setData(res);
      setNewStatus(res.candidate.recruitmentStatus);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [id]);

  async function handleRunScreening() {
    setRunningAi(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/screening/run', {
        method: 'POST',
        body: JSON.stringify({ candidateId: id }),
      });
      setNotice(`AI Screening completed (${res.screening.score}/100).`);
      await loadDetail();
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningAi(false);
    }
  }

  async function handleStatusUpdate(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest(`/candidates/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, note: statusNote }),
      });
      setNotice(`Recruitment status updated to ${newStatus}.`);
      setStatusNote('');
      await loadDetail();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownloadResume() {
    try {
      const token = getStoredToken();
      const response = await fetch(`/api/candidates/${id}/resume/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Could not download resume file.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data?.candidate?.latestResume?.originalFilename || 'resume';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteCandidate() {
    if (!window.confirm('Permanently delete this candidate and all resume/screening records?')) {
      return;
    }
    try {
      await apiRequest(`/candidates/${id}`, { method: 'DELETE' });
      navigate('/candidates');
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="card">Loading candidate details...</div>;
  if (error && !data) return <div className="alert alert-danger">{error}</div>;
  if (!data) return null;

  const { candidate, statusHistory } = data;
  const screening = candidate.latestScreening;
  const resume = candidate.latestResume;

  return (
    <div>
      <div className="card-header" style={{ marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: '0.84rem', marginBottom: 4 }}>
            <Link to="/candidates">&larr; Back to Candidates</Link>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.5rem' }}>{candidate.fullName}</h1>
            <span className="badge badge-gray">{candidate.candidateCode}</span>
            <StatusBadge status={candidate.recruitmentStatus} />
            {isStaff && <ScoreBadge score={candidate.latestScore} />}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 4 }}>
            {candidate.email} {candidate.phone ? `· ${candidate.phone}` : ''} · Applied for{' '}
            <strong>{candidate.job?.title}</strong> ({candidate.job?.jobCode})
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {resume && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadResume}>
              <Download size={14} />
              <span>Download Resume</span>
            </button>
          )}
          {isStaff && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleRunScreening}
              disabled={runningAi || candidate.requiresReview}
            >
              <Sparkles size={14} />
              <span>{runningAi ? 'Screening...' : screening ? 'Re-Run AI Screening' : 'Run AI Screening'}</span>
            </button>
          )}
          {isAdmin && (
            <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteCandidate}>
              <Trash2 size={14} />
              <span>Delete Record</span>
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {candidate.requiresReview && (
        <div className="alert alert-warning">
          <strong>Manual Review Required (FR-RES-06):</strong>{' '}
          {resume?.parseError || 'Resume text could not be automatically extracted.'}
        </div>
      )}

      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Parsed Candidate Profile</h2>
            <StatusBadge status={resume?.parseStatus || 'Parsed'} />
          </div>

          <div style={{ marginBottom: 14, fontSize: '0.9rem' }}>
            <div>
              <strong>Experience Detected:</strong> {candidate.yearsOfExperience ?? 0} years
            </div>
            <div>
              <strong>Original File:</strong> {resume?.originalFilename || '—'} (
              {resume?.fileExtension?.toUpperCase()})
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <strong style={{ fontSize: '0.86rem' }}>Extracted Skills</strong>
            <div className="skill-list" style={{ marginTop: 6 }}>
              {(candidate.skills || []).length ? (
                candidate.skills.map((s) => (
                  <span key={s} className="badge badge-blue">
                    {s}
                  </span>
                ))
              ) : (
                <span style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>None extracted</span>
              )}
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <strong style={{ fontSize: '0.86rem' }}>Education</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: '0.88rem' }}>
              {(candidate.education || []).length ? (
                candidate.education.map((edu, i) => <li key={i}>{edu}</li>)
              ) : (
                <li style={{ color: 'var(--text-muted)' }}>Not specified</li>
              )}
            </ul>
          </div>

          <div style={{ marginBottom: 12 }}>
            <strong style={{ fontSize: '0.86rem' }}>Experience Highlights</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: '0.88rem' }}>
              {(candidate.experienceHighlights || []).length ? (
                candidate.experienceHighlights.map((exp, i) => <li key={i}>{exp}</li>)
              ) : (
                <li style={{ color: 'var(--text-muted)' }}>Not specified</li>
              )}
            </ul>
          </div>

          <div>
            <strong style={{ fontSize: '0.86rem' }}>Projects &amp; Certifications</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: '0.88rem' }}>
              {[...(candidate.projects || []), ...(candidate.certifications || [])].length ? (
                [...(candidate.projects || []), ...(candidate.certifications || [])].map((p, i) => (
                  <li key={i}>{p}</li>
                ))
              ) : (
                <li style={{ color: 'var(--text-muted)' }}>None extracted</li>
              )}
            </ul>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">AI Screening &amp; Explainability</h2>
            {screening && <ScoreBadge score={screening.score} />}
          </div>

          <div className="alert alert-warning" style={{ fontSize: '0.84rem' }}>
            <strong>Advisory Notice (FR-AI-06 / NFR-SAFE-03):</strong> AI screening results are an
            assistance mechanism, may contain errors or omissions, and are NOT a final hiring decision.
          </div>

          {!screening ? (
            <p style={{ color: 'var(--text-muted)' }}>
              {isStaff
                ? 'This candidate has not been screened by the AI/NLP module yet. Click "Run AI Screening" to evaluate.'
                : 'Your application is queued for recruiter review.'}
            </p>
          ) : (
            <div>
              <p style={{ fontSize: '0.9rem', marginTop: 0 }}>{screening.explanation}</p>

              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 14 }}>
                Model: <code>{screening.modelVersion}</code> ({screening.aiMode}) · Screened:{' '}
                {new Date(screening.screenedAt).toLocaleString()}
              </div>

              <div style={{ marginBottom: 14 }}>
                <strong style={{ fontSize: '0.85rem' }}>Matched Skills</strong>
                <div className="skill-list" style={{ marginTop: 6 }}>
                  {(screening.matchedSkills || []).length ? (
                    screening.matchedSkills.map((s) => (
                      <span key={s} className="badge badge-green">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>None</span>
                  )}
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <strong style={{ fontSize: '0.85rem' }}>Missing / Unmatched Required Skills</strong>
                <div className="skill-list" style={{ marginTop: 6 }}>
                  {(screening.missingSkills || []).length ? (
                    screening.missingSkills.map((s) => (
                      <span key={s} className="badge badge-red">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="badge badge-green">All required skills matched</span>
                  )}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.85rem' }}>Matching Factors Breakdown (NFR-QUAL-06)</strong>
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(screening.matchingFactors || []).map((mf) => (
                    <div key={mf.factor}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                        <span>
                          <strong>{mf.factor}</strong> ({mf.weight}% weight)
                        </span>
                        <span>{mf.score}/100</span>
                      </div>
                      <div className="progress-track" style={{ margin: '4px 0' }}>
                        <div className="progress-fill" style={{ width: `${mf.score}%` }} />
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{mf.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2">
        {isStaff && (
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Update Recruitment Status (FR-WF-04)</h2>
            </div>
            <form onSubmit={handleStatusUpdate}>
              <div className="form-group">
                <label>New Recruitment Status</label>
                <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Recruiter Decision Note</label>
                <textarea
                  rows={3}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Record human evaluation rationale..."
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Save Status Change
              </button>
            </form>
          </div>
        )}

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recruitment Status History (FR-WF-05)</h2>
          </div>
          {!statusHistory?.length ? (
            <p style={{ color: 'var(--text-muted)' }}>No status transitions recorded.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {statusHistory.map((h) => (
                <div
                  key={h._id}
                  style={{
                    paddingBottom: 10,
                    borderBottom: '1px solid var(--border)',
                    fontSize: '0.88rem',
                  }}
                >
                  <div>
                    {h.previousStatus ? (
                      <>
                        <StatusBadge status={h.previousStatus} /> &rarr;{' '}
                      </>
                    ) : null}
                    <StatusBadge status={h.newStatus} />
                  </div>
                  {h.note && <div style={{ marginTop: 4 }}>{h.note}</div>}
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    By {h.changedBy?.name || 'System'} ({h.changedBy?.role || '—'}) ·{' '}
                    {new Date(h.changedAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
