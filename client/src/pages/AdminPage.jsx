import React, { useEffect, useState } from 'react';
import { Download, UserPlus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [config, setConfig] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Recruiter',
  });

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [uRes, cRes, aRes] = await Promise.all([
        apiRequest('/admin/users'),
        apiRequest('/admin/config'),
        apiRequest('/admin/audit-logs?limit=40'),
      ]);
      setUsers(uRes.users || []);
      setConfig(cRes.config);
      setAuditLogs(aRes.logs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleProvisionUser(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNotice(`Provisioned ${newUser.role} account for ${newUser.email}.`);
      setNewUser({ name: '', email: '', password: '', role: 'Recruiter' });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRoleChange(userId, role) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setNotice('User role updated.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleActive(u) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/admin/users/${u.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      setNotice(`User ${u.email} ${!u.isActive ? 'activated' : 'deactivated'}.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/admin/config', {
        method: 'PUT',
        body: JSON.stringify({
          maxResumeSizeMB: Number(config.maxResumeSizeMB),
          aiMode: config.aiMode,
          aiModelVersion: config.aiModelVersion,
          smtpNotificationsEnabled: config.smtpNotificationsEnabled,
        }),
      });
      setConfig(res.config);
      setNotice('System configuration saved.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleExportBackup() {
    try {
      const backup = await apiRequest('/admin/export');
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `recruitai-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Project database JSON backup downloaded.');
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="card">Loading administration console...</div>;

  return (
    <div>
      <div className="card-header" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Administrator Console &amp; Audit Logs</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
            Manage users, RBAC roles, AI/upload system settings, audit trails, and JSON data backups.
          </p>
        </div>

        <button type="button" className="btn btn-secondary" onClick={handleExportBackup}>
          <Download size={16} />
          <span>Export JSON Backup</span>
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Provision User Account (FR-AUTH-01)</h2>
          </div>
          <form onSubmit={handleProvisionUser}>
            <div className="form-row">
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Temporary Password</label>
                <input
                  type="password"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Assigned Role</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                >
                  <option value="Recruiter">Recruiter</option>
                  <option value="Administrator">Administrator</option>
                  <option value="Candidate">Candidate</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              <UserPlus size={16} />
              <span>Create User</span>
            </button>
          </form>
        </div>

        {config && (
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">System Configuration (BR-02 / TBD-02)</h2>
            </div>
            <form onSubmit={handleSaveConfig}>
              <div className="form-row">
                <div className="form-group">
                  <label>Max Resume Size (MB)</label>
                  <input
                    type="number"
                    min="1"
                    max="25"
                    value={config.maxResumeSizeMB}
                    onChange={(e) => setConfig({ ...config, maxResumeSizeMB: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>AI Engine Mode</label>
                  <select
                    value={config.aiMode}
                    onChange={(e) => setConfig({ ...config, aiMode: e.target.value })}
                  >
                    <option value="local-nlp">local-nlp (Built-in TF-IDF &amp; Skill Matcher)</option>
                    <option value="external-http">external-http (External AI Microservice)</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>AI Model Version Label</label>
                <input
                  type="text"
                  value={config.aiModelVersion}
                  onChange={(e) => setConfig({ ...config, aiModelVersion: e.target.value })}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(config.smtpNotificationsEnabled)}
                  onChange={(e) =>
                    setConfig({ ...config, smtpNotificationsEnabled: e.target.checked })
                  }
                  style={{ width: 'auto' }}
                />
                <span>Enable Optional SMTP Email Status Notifications</span>
              </label>
              <button type="submit" className="btn btn-primary">
                Save Configuration
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h2 className="card-title">Users &amp; Role-Based Access Control ({users.length})</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Account State</th>
                <th>Last Login</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      style={{ width: 150 }}
                    >
                      <option value="Administrator">Administrator</option>
                      <option value="Recruiter">Recruiter</option>
                      <option value="Candidate">Candidate</option>
                    </select>
                  </td>
                  <td>
                    <StatusBadge status={u.isActive ? 'Open' : 'Closed'} />{' '}
                    <span style={{ fontSize: '0.82rem' }}>{u.isActive ? 'Active' : 'Disabled'}</span>
                  </td>
                  <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleToggleActive(u)}
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Security &amp; Workflow Audit Logs (NFR-SEC-07)</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Outcome</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log._id}>
                  <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td>
                    <code>{log.action}</code>
                  </td>
                  <td style={{ fontSize: '0.84rem' }}>
                    {log.actor?.name || 'Anonymous'} ({log.actorRole})
                  </td>
                  <td>
                    <span className={`badge ${log.status === 'Success' ? 'badge-green' : 'badge-red'}`}>
                      {log.status} ({log.httpStatus})
                    </span>
                  </td>
                  <td style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
