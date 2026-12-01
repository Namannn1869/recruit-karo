import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { UploadCloud, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiRequest, uploadResumeWithProgress } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, ScoreBadge } from '../components/StatusBadge';

export default function ResumeUploadPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'Recruiter' || user?.role === 'Administrator';
  const [searchParams] = useSearchParams();

  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState(searchParams.get('jobId') || '');
  const [fullName, setFullName] = useState(user?.role === 'Candidate' ? user.name : '');
  const [email, setEmail] = useState(user?.role === 'Candidate' ? user.email : '');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [autoScreen, setAutoScreen] = useState(isStaff);
  const [file, setFile] = useState(null);

  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('idle'); // idle | uploading | processing | done
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    async function loadJobs() {
      try {
        const res = await apiRequest('/jobs');
        const allJobs = res.jobs || [];
        setJobs(allJobs);
        if (!jobId) {
          const firstOpen = allJobs.find((j) => j.status === 'Open');
          if (firstOpen) setJobId(firstOpen._id);
        }
      } catch (err) {
        setError(err.message);
      }
    }
    loadJobs();
  }, []);

  function handleFileSelect(selected) {
    setError('');
    setResult(null);
    if (!selected) {
      setFile(null);
      return;
    }
    const ext = selected.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx'].includes(ext)) {
      setError('Unsupported file format. Only PDF and DOCX resumes are accepted (FR-RES-01).');
      setFile(null);
      return;
    }
    setFile(selected);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setResult(null);

    if (!jobId) {
      setError('Please select an Open job posting.');
      return;
    }
    if (!file) {
      setError('Please attach a PDF or DOCX resume file.');
      return;
    }

    const formData = new FormData();
    formData.append('resume', file);
    formData.append('jobId', jobId);
    if (fullName.trim()) formData.append('fullName', fullName.trim());
    if (email.trim()) formData.append('email', email.trim());
    if (phone.trim()) formData.append('phone', phone.trim());
    if (notes.trim()) formData.append('notes', notes.trim());
    formData.append('autoScreen', autoScreen ? 'true' : 'false');

    setStage('uploading');
    setProgress(0);

    try {
      const res = await uploadResumeWithProgress(formData, (pct) => {
        setProgress(pct);
        if (pct >= 100) {
          setStage('processing');
        }
      });
      setStage('done');
      setResult(res);
      setFile(null);
    } catch (err) {
      setStage('idle');
      setProgress(0);
      setError(err.message || 'Resume upload failed.');
    }
  }

  return (
    <div style={{ maxWidth: 820 }}>
      <h1 style={{ margin: '0 0 6px', fontSize: '1.5rem' }}>Resume Upload &amp; Parsing</h1>
      <p style={{ margin: '0 0 20px', color: 'var(--text-muted)' }}>
        Upload a candidate resume in PDF or DOCX format. The system validates file integrity, extracts
        structured attributes, and optionally runs AI/NLP matching.
      </p>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="upload-job">Target Job Posting *</label>
            <select
              id="upload-job"
              value={jobId}
              onChange={(e) => setJobId(e.target.value)}
              required
            >
              <option value="">-- Select a job posting --</option>
              {jobs.map((j) => (
                <option key={j._id} value={j._id} disabled={j.status === 'Closed'}>
                  {j.title} ({j.jobCode}) {j.status === 'Closed' ? '— [CLOSED]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="upload-name">Candidate Name (auto-detected if blank)</label>
              <input
                id="upload-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Mehta"
              />
            </div>
            <div className="form-group">
              <label htmlFor="upload-email">Candidate Email (auto-detected if blank)</label>
              <input
                id="upload-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="candidate@example.com"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="upload-phone">Phone (optional)</label>
              <input
                id="upload-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91-9876543210"
              />
            </div>
            <div className="form-group">
              <label htmlFor="upload-file">Resume File (PDF or DOCX) *</label>
              <input
                id="upload-file"
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          {isStaff && (
            <div className="form-group">
              <label htmlFor="upload-notes">Recruiter Notes (optional)</label>
              <input
                id="upload-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Source, referral, or initial notes..."
              />
            </div>
          )}

          {isStaff && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoScreen}
                onChange={(e) => setAutoScreen(e.target.checked)}
                style={{ width: 'auto' }}
              />
              <span>Run AI/NLP screening immediately after parsing</span>
            </label>
          )}

          {(stage === 'uploading' || stage === 'processing') && (
            <div className="alert alert-info" style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong>
                  {stage === 'uploading'
                    ? `Uploading file... (${progress}%)`
                    : 'Extracting text and parsing resume attributes...'}
                </strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={stage === 'uploading' || stage === 'processing'}
          >
            <UploadCloud size={17} />
            <span>
              {stage === 'uploading' || stage === 'processing'
                ? 'Processing Resume...'
                : 'Upload & Process Resume'}
            </span>
          </button>
        </form>
      </div>

      {result && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {result.resume?.parseStatus === 'Parsed' ? (
                <CheckCircle2 color="var(--success)" size={20} />
              ) : (
                <AlertTriangle color="var(--warning)" size={20} />
              )}
              <h2 className="card-title">
                {result.resume?.parseStatus === 'Parsed'
                  ? 'Resume Uploaded & Parsed Successfully'
                  : 'Resume Uploaded — Marked for Manual Review'}
              </h2>
            </div>
            <StatusBadge status={result.resume?.parseStatus} />
          </div>

          {result.resume?.parseStatus !== 'Parsed' && (
            <div className="alert alert-warning">
              <strong>FR-RES-06 Notice:</strong> {result.resume?.parseError} No profile fields were
              fabricated.
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: '0.9rem' }}>
            <div>
              <strong>Candidate ID:</strong> {result.candidate?.candidateCode}
            </div>
            <div>
              <strong>Name:</strong> {result.candidate?.fullName}
            </div>
            <div>
              <strong>Email:</strong> {result.candidate?.email}
            </div>
            <div>
              <strong>Estimated Experience:</strong> {result.candidate?.yearsOfExperience} yrs
            </div>
          </div>

          {result.candidate?.skills?.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                Extracted Skills:
              </div>
              <div className="skill-list">
                {result.candidate.skills.map((s) => (
                  <span key={s} className="badge badge-blue">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {result.screening && (
            <div className="alert alert-success" style={{ marginTop: 14 }}>
              <strong>AI Screening Completed:</strong> Score{' '}
              <ScoreBadge score={result.screening.score} /> ·{' '}
              {result.screening.explanation}
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            <Link to={`/candidates/${result.candidate?._id}`} className="btn btn-primary btn-sm">
              Open Candidate Details &amp; Workflow
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
