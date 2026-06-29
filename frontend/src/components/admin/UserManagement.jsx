import React, { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';

const ROLE_COLORS = {
  admin:     { bg: '#EDE9FE', text: '#5B21B6' },
  driver:    { bg: '#D1FAE5', text: '#065F46' },
  passenger: { bg: '#DBEAFE', text: '#1E40AF' },
};

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'driver', phone: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    try {
      const { data } = await adminAPI.getUsers({ role: roleFilter || undefined, page, limit: 15 });
      setUsers(data.users || []);
      setTotalPages(data.pages || 1);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadUsers(); }, [roleFilter, page]);

  const handleCreate = async () => {
    if (!form.name || !form.email || !form.password) {
      setError('Name, email and password are required');
      return;
    }
    setCreating(true);
    setError('');
    try {
      await adminAPI.createUser(form);
      setSuccess(`${form.role} account created for ${form.email}`);
      setForm({ name: '', email: '', password: '', role: 'driver', phone: '' });
      setShowCreateForm(false);
      loadUsers();
      setTimeout(() => setSuccess(''), 4000);
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to create user');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#111827' }}>User Management</h2>
        <button
          onClick={() => setShowCreateForm(!showCreateForm)}
          style={{
            padding: '8px 16px',
            backgroundColor: '#2563EB',
            color: 'white',
            border: 'none',
            borderRadius: 8,
            fontWeight: 600,
            cursor: 'pointer',
            fontSize: 14,
          }}
        >
          + Add User
        </button>
      </div>

      {success && (
        <div style={{ padding: '10px 16px', backgroundColor: '#D1FAE5', border: '1px solid #6EE7B7', borderRadius: 8, color: '#065F46', marginBottom: 16, fontSize: 14 }}>
          ✅ {success}
        </div>
      )}

      {/* Create Form */}
      {showCreateForm && (
        <div style={{
          backgroundColor: 'white',
          borderRadius: 14,
          padding: 24,
          marginBottom: 20,
          boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
          border: '1px solid #E5E7EB',
        }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700 }}>Create New User</h3>
          {error && (
            <div style={{ padding: '8px 12px', backgroundColor: '#FEE2E2', borderRadius: 8, color: '#DC2626', fontSize: 13, marginBottom: 12 }}>
              {error}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { label: 'Full Name', key: 'name', type: 'text', placeholder: 'Jane Smith' },
              { label: 'Email', key: 'email', type: 'email', placeholder: 'jane@example.com' },
              { label: 'Password', key: 'password', type: 'password', placeholder: '••••••••' },
              { label: 'Phone (optional)', key: 'phone', type: 'tel', placeholder: '+91 98765 43210' },
            ].map(({ label, key, type, placeholder }) => (
              <div key={key}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>{label}</label>
                <input
                  type={type}
                  value={form[key]}
                  onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                  placeholder={placeholder}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: 14, boxSizing: 'border-box' }}
                />
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 }}>Role</label>
            <select
              value={form.role}
              onChange={e => setForm(p => ({ ...p, role: e.target.value }))}
              style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: 14 }}
            >
              <option value="driver">Driver</option>
              <option value="admin">Admin</option>
              <option value="passenger">Passenger</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button
              onClick={handleCreate}
              disabled={creating}
              style={{ padding: '8px 20px', backgroundColor: creating ? '#93C5FD' : '#2563EB', color: 'white', border: 'none', borderRadius: 8, fontWeight: 600, cursor: creating ? 'not-allowed' : 'pointer', fontSize: 14 }}
            >
              {creating ? 'Creating...' : 'Create User'}
            </button>
            <button
              onClick={() => { setShowCreateForm(false); setError(''); }}
              style={{ padding: '8px 20px', backgroundColor: 'white', color: '#6B7280', border: '1px solid #D1D5DB', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 14 }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Filter */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {['', 'passenger', 'driver', 'admin'].map(r => (
          <button
            key={r}
            onClick={() => { setRoleFilter(r); setPage(1); }}
            style={{
              padding: '6px 14px',
              borderRadius: 20,
              border: '1px solid',
              borderColor: roleFilter === r ? '#2563EB' : '#D1D5DB',
              backgroundColor: roleFilter === r ? '#EFF6FF' : 'white',
              color: roleFilter === r ? '#1D4ED8' : '#6B7280',
              fontWeight: roleFilter === r ? 700 : 400,
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            {r ? r.charAt(0).toUpperCase() + r.slice(1) + 's' : 'All Users'}
          </button>
        ))}
      </div>

      {/* Table */}
      <div style={{ backgroundColor: 'white', borderRadius: 14, boxShadow: '0 1px 6px rgba(0,0,0,0.07)', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>Loading users...</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#F9FAFB' }}>
                {['Name', 'Email', 'Role', 'Phone', 'Last Login', 'Status'].map(h => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map(user => {
                const roleStyle = ROLE_COLORS[user.role] || {};
                return (
                  <tr key={user._id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#111827' }}>{user.name}</td>
                    <td style={{ padding: '12px 16px', color: '#6B7280', fontSize: 13 }}>{user.email}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, backgroundColor: roleStyle.bg, color: roleStyle.text }}>
                        {user.role}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: '#6B7280', fontSize: 13 }}>{user.phone || '—'}</td>
                    <td style={{ padding: '12px 16px', color: '#9CA3AF', fontSize: 12 }}>
                      {user.lastLogin ? new Date(user.lastLogin).toLocaleDateString() : 'Never'}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ color: user.isActive ? '#10B981' : '#EF4444', fontSize: 12, fontWeight: 600 }}>
                        {user.isActive ? '● Active' : '○ Inactive'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid #F3F4F6', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #D1D5DB', background: 'white', cursor: page === 1 ? 'not-allowed' : 'pointer', opacity: page === 1 ? 0.5 : 1 }}
            >
              ← Prev
            </button>
            <span style={{ padding: '6px 12px', fontSize: 13, color: '#6B7280' }}>
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #D1D5DB', background: 'white', cursor: page === totalPages ? 'not-allowed' : 'pointer', opacity: page === totalPages ? 0.5 : 1 }}
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
