import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit3, Lock, Unlock, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';

const EMPTY_FORM = {
  title: '',
  department: 'Engineering',
  location: 'Hybrid / On-site',
  employmentType: 'Full-Time',
  description: '',
  requiredSkills: '',
  preferredSkills: '',
  minimumExperience: 0,
  educationRequirement: 'Bachelor degree in Computer Science or equivalent',
};

export default function JobsPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'Recruiter' || user?.role === 'Administrator';

  const [jobs, setJobs] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  async function fetchJobs() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await apiRequest(`/jobs?${params.toString()}`);
      setJobs(res.jobs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchJobs();
  }, [statusFilter]);

  function openCreateModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEditModal(job) {
    setEditingId(job._id);
    setForm({
      title: job.title,
      department: job.department || '',
      location: job.location || '',
      employmentType: job.employmentType || 'Full-Time',
      description: job.description,
      requiredSkills: (job.requiredSkills || []).join(', '),
      preferredSkills: (job.preferredSkills || []).join(', '),
      minimumExperience: job.minimumExperience ?? 0,
      educationRequirement: job.educationRequirement || '',
    });
    setModalOpen(true);
  }

  async function handleSaveJob(e) {
    e.preventDefault();
    setError('');
    if (!form.title.trim() || !form.description.trim() || !form.requiredSkills.trim()) {
      setError('Title, description, and required skills are mandatory (FR-JOB-03).');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/jobs/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        setNotice('Job posting updated successfully.');
      } else {
        await apiRequest('/jobs', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        setNotice('Job posting created successfully.');
      }
      setModalOpen(false);
      await fetchJobs();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleJobStatus(job) {
    const nextStatus = job.status === 'Open' ? 'Closed' : 'Open';
    setError('');
    setNotice('');
    try {
      await apiRequest(`/jobs/${job._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`Job ${job.jobCode} is now ${nextStatus}.`);
      await fetchJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleBatchScreen(job) {
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/screening/batch', {
        method: 'POST',
        body: JSON.stringify({ jobId: job._id }),
      });
      setNotice(
        `Batch AI screening finished for ${job.jobCode}: ${res.screenedCount} candidate(s) screened.`
      );
      await fetchJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="card-header" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Job Postings &amp; Requirements</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Create, edit, search, and manage open or closed job requirements.
          </p>
        </div>

        {isStaff && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            <span>New Job Posting</span>
          </button>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchJobs();
          }}
          style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}
        >
          <input
            type="search"
            placeholder="Search by job title, code, skill, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1, minWidth: 220 }}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ width: 160 }}
          >
            <option value="">All Statuses</option>
            <option value="Open">Open</option>
            <option value="Closed">Closed</option>
          </select>
          <button type="submit" className="btn btn-secondary">
            Filter
          </button>
        </form>
      </div>

      {loading ? (
        <div className="card">Loading job postings...</div>
      ) : jobs.length === 0 ? (
        <div className="card">No job postings match the current filters.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {jobs.map((job) => (
            <div key={job._id} className="card">
              <div className="card-header" style={{ marginBottom: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{job.title}</h2>
                    <span className="badge badge-gray">{job.jobCode}</span>
                    <StatusBadge status={job.status} />
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    {job.department} · {job.location} · {job.employmentType} · Min Experience:{' '}
                    <strong>{job.minimumExperience} yrs</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {isStaff ? (
                    <>
                      <Link to={`/candidates?jobId=${job._id}`} className="btn btn-secondary btn-sm">
                        Candidates ({job.candidateCount ?? 0})
                      </Link>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleBatchScreen(job)}
                      >
                        <Sparkles size={14} />
                        <span>Screen All</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openEditModal(job)}
                      >
                        <Edit3 size={14} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => toggleJobStatus(job)}
                      >
                        {job.status === 'Open' ? <Lock size={14} /> : <Unlock size={14} />}
                        <span>{job.status === 'Open' ? 'Close' : 'Reopen'}</span>
                      </button>
                    </>
                  ) : job.status === 'Open' ? (
                    <Link to={`/upload?jobId=${job._id}`} className="btn btn-primary btn-sm">
                      Apply / Upload Resume
                    </Link>
                  ) : (
                    <span className="badge badge-gray">Closed to Applications</span>
                  )}
                </div>
              </div>

              <p style={{ margin: '0 0 12px', fontSize: '0.92rem', color: '#334155' }}>
                {job.description}
              </p>

              <div className="skill-list">
                {(job.requiredSkills || []).map((skill) => (
                  <span key={skill} className="badge badge-blue">
                    {skill}
                  </span>
                ))}
                {(job.preferredSkills || []).map((skill) => (
                  <span key={skill} className="badge badge-gray">
                    {skill} (preferred)
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="card-header">
              <h2 className="card-title">{editingId ? 'Edit Job Posting' : 'Create New Job Posting'}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>

            <form onSubmit={handleSaveJob}>
              <div className="form-group">
                <label>Job Title *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Senior Backend Node.js Engineer"
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Department</label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Location</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Employment Type</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                  >
                    <option value="Full-Time">Full-Time</option>
                    <option value="Internship">Internship</option>
                    <option value="Contract">Contract</option>
                    <option value="Part-Time">Part-Time</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Minimum Experience (Years)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={form.minimumExperience}
                    onChange={(e) => setForm({ ...form, minimumExperience: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Required Skills * (comma-separated)</label>
                <input
                  type="text"
                  value={form.requiredSkills}
                  onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })}
                  placeholder="JavaScript, Node.js, Express.js, MongoDB, React"
                  required
                />
              </div>

              <div className="form-group">
                <label>Preferred Skills (comma-separated)</label>
                <input
                  type="text"
                  value={form.preferredSkills}
                  onChange={(e) => setForm({ ...form, preferredSkills: e.target.value })}
                  placeholder="TypeScript, Docker, AWS"
                />
              </div>

              <div className="form-group">
                <label>Education Requirement</label>
                <input
                  type="text"
                  value={form.educationRequirement}
                  onChange={(e) => setForm({ ...form, educationRequirement: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Job Description *</label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe responsibilities, technical stack, and qualifications..."
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
