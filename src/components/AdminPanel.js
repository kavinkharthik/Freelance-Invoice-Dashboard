import React, { useState, useEffect, useCallback } from 'react';
import './AdminPanel.css';

const AdminPanel = () => {
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState({});
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [onlineUsersLoading, setOnlineUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [statsError, setStatsError] = useState('');
  const [onlineError, setOnlineError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: 'user',
    isActive: true
  });

  const API_BASE_URL = 'http://localhost:5000/api';

  // Generic fetch with timeout helper (bump default to 15s to tolerate DB cold starts)
  const fetchWithTimeout = async (url, options = {}, timeoutMs = 15000) => {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      return response;
    } finally {
      clearTimeout(id);
    }
  };

  // Get auth token from localStorage
  const getAuthToken = () => {
    const user = localStorage.getItem('user');
    if (user) {
      const userData = JSON.parse(user);
      return userData.token;
    }
    return null;
  };

  // Fetch users with filters
  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setUsersError('');
      const token = getAuthToken();
      const params = new URLSearchParams({
        page: currentPage,
        limit: 10,
        ...(searchTerm && { search: searchTerm }),
        ...(roleFilter && { role: roleFilter }),
        ...(statusFilter && { status: statusFilter })
      });

      const response = await fetchWithTimeout(`${API_BASE_URL}/admin/users?${params}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();
      
      if (data.success) {
        setUsers(data.data.users);
        setTotalPages(data.data.pagination.totalPages);
      } else {
        setUsersError(data.message || 'Failed to fetch users');
      }
    } catch (error) {
      setUsersError(error.name === 'AbortError' ? 'Request timed out' : 'Error fetching users');
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, currentPage, roleFilter, searchTerm, statusFilter]);

  // Fetch dashboard stats
  const fetchStats = useCallback(async () => {
    try {
      setStatsError('');
      const token = getAuthToken();
      const response = await fetchWithTimeout(`${API_BASE_URL}/admin/stats`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();
      
      if (data.success) {
        setStats(data.data);
      } else {
        setStatsError(data.message || 'Failed to fetch stats');
      }
    } catch (error) {
      setStatsError(error.name === 'AbortError' ? 'Request timed out' : 'Error fetching stats');
    }
  }, [API_BASE_URL]);

  // Fetch online users (last 10 minutes by default)
  const fetchOnlineUsers = useCallback(async () => {
    try {
      setOnlineUsersLoading(true);
      setOnlineError('');
      const token = getAuthToken();
      const response = await fetchWithTimeout(`${API_BASE_URL}/admin/online-users?minutes=10`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();
      if (data.success) {
        setOnlineUsers(data.data.users || []);
      } else {
        setOnlineError(data.message || 'Failed to fetch online users');
      }
    } catch (error) {
      setOnlineError(error.name === 'AbortError' ? 'Request timed out' : 'Error fetching online users');
    } finally {
      setOnlineUsersLoading(false);
    }
  }, [API_BASE_URL]);

  // Update user
  const updateUser = useCallback(async () => {
    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE_URL}/admin/users/${selectedUser._id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(editForm)
      });

      const data = await response.json();
      
      if (data.success) {
        setShowEditModal(false);
        fetchUsers();
        fetchStats();
        alert('User updated successfully!');
      } else {
        alert('Failed to update user: ' + data.message);
      }
    } catch (error) {
      console.error('Error updating user:', error);
      alert('Error updating user');
    }
  }, [API_BASE_URL, editForm, fetchStats, fetchUsers, selectedUser]);

  // Delete user
  const deleteUser = useCallback(async (userId) => {
    if (!window.confirm('Are you sure you want to delete this user?')) {
      return;
    }

    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE_URL}/admin/users/${userId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();
      
      if (data.success) {
        fetchUsers();
        fetchStats();
        alert('User deleted successfully!');
      } else {
        alert('Failed to delete user: ' + data.message);
      }
    } catch (error) {
      console.error('Error deleting user:', error);
      alert('Error deleting user');
    }
  }, [API_BASE_URL, fetchStats, fetchUsers]);

  // Open edit modal
  const openEditModal = (user) => {
    setSelectedUser(user);
    setEditForm({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      isActive: user.isActive
    });
    setShowEditModal(true);
  };

  // Handle search and filters
  const handleSearch = useCallback(() => {
    setCurrentPage(1);
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    fetchUsers();
    fetchStats();
    fetchOnlineUsers();
  }, [currentPage, fetchOnlineUsers, fetchStats, fetchUsers]);

  // Periodically refresh online users and users list to keep online indicator fresh
  useEffect(() => {
    const intervalId = setInterval(() => {
      fetchOnlineUsers();
      // Also refresh current page of users to keep lastActive relatively current
      fetchUsers();
      fetchStats();
    }, 60000); // every 60 seconds

    return () => clearInterval(intervalId);
  }, [fetchOnlineUsers, fetchStats, fetchUsers]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchTerm || roleFilter || statusFilter) {
        handleSearch();
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [searchTerm, roleFilter, statusFilter, handleSearch]);

  // Helper to determine if a user is online based on lastActive within 10 minutes
  const isUserOnline = (user) => {
    if (!user || !user.lastActive) return false;
    const last = new Date(user.lastActive).getTime();
    const tenMinutesMs = 10 * 60 * 1000;
    return Date.now() - last <= tenMinutesMs;
  };

  return (
    <div className="admin-panel">
      <div className="admin-header">
        <h1>Admin Panel</h1>
        <p>Manage users and view system statistics</p>
      </div>

      {/* Statistics Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">👥</div>
          <div className="stat-content">
            <h3>{stats.totalUsers || 0}</h3>
            <p>Total Users</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">✅</div>
          <div className="stat-content">
            <h3>{stats.activeUsers || 0}</h3>
            <p>Active Users</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">👑</div>
          <div className="stat-content">
            <h3>{stats.adminUsers || 0}</h3>
            <p>Admin Users</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">🆕</div>
          <div className="stat-content">
            <h3>{stats.newUsers || 0}</h3>
            <p>New Users (30 days)</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">🟢</div>
          <div className="stat-content">
            <h3>{stats.onlineUsers || 0}</h3>
            <p>Online (last 10m)</p>
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="filters-section">
        <div className="search-box">
          <input
            type="text"
            placeholder="Search users..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
        </div>
        <div className="filter-controls">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="filter-select"
          >
            <option value="">All Roles</option>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="filter-select"
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="users-table-container">
        {loading ? (
          <div className="loading">Loading users...</div>
        ) : usersError ? (
          <div className="empty-state">
            <div style={{ marginBottom: '8px' }}>{usersError}</div>
            <button className="pagination-btn" onClick={fetchUsers}>Retry</button>
          </div>
        ) : (
          <table className="users-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Online</th>
                <th>Status</th>
                <th>Last Login</th>
                <th>Login Count</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user._id}>
                  <td>{user.firstName} {user.lastName}</td>
                  <td>{user.email}</td>
                  <td>
                    <span className={`role-badge ${user.role}`}>
                      {user.role}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`online-indicator ${isUserOnline(user) ? 'online' : 'offline'}`}
                      title={user.lastActive ? `Last active: ${new Date(user.lastActive).toLocaleString()}` : 'Never active'}
                    />
                  </td>
                  <td>
                    <span className={`status-badge ${user.isActive ? 'active' : 'inactive'}`}>
                      {user.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    {user.lastLogin 
                      ? new Date(user.lastLogin).toLocaleDateString()
                      : 'Never'
                    }
                  </td>
                  <td>{user.loginCount || 0}</td>
                  <td>
                    <div className="action-buttons">
                      <button
                        onClick={() => openEditModal(user)}
                        className="edit-btn"
                        title="Edit User"
                      >
                        ✏️
                      </button>
                      <button
                        onClick={() => deleteUser(user._id)}
                        className="delete-btn"
                        title="Delete User"
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Online Users (compact list) */}
      <div className="users-table-container" style={{ marginTop: '16px' }}>
        <h3 style={{ color: '#fff', marginBottom: '8px' }}>Currently Online (last 10 minutes)</h3>
        {onlineUsersLoading ? (
          <div className="loading">Loading...</div>
        ) : onlineError ? (
          <div className="empty-state">
            <div style={{ marginBottom: '8px' }}>{onlineError}</div>
            <button className="pagination-btn" onClick={fetchOnlineUsers}>Retry</button>
          </div>
        ) : (
          // Prefer backend list; fallback to deriving from current users table
          (() => {
            const derived = users.filter(u => isUserOnline(u));
            const list = onlineUsers.length > 0 ? onlineUsers : derived;
            if (list.length === 0) {
              return <div className="empty-state">No users online</div>;
            }
            return (
          <table className="users-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Last Active</th>
              </tr>
            </thead>
            <tbody>
              {list.map((user) => (
                <tr key={user._id}>
                  <td>{user.firstName} {user.lastName}</td>
                  <td>{user.email}</td>
                  <td>{user.lastActive ? new Date(user.lastActive).toLocaleTimeString() : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
            );
          })()
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="pagination">
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            className="pagination-btn"
          >
            Previous
          </button>
          <span className="pagination-info">
            Page {currentPage} of {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages}
            className="pagination-btn"
          >
            Next
          </button>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Edit User</h2>
              <button
                onClick={() => setShowEditModal(false)}
                className="close-btn"
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>First Name</label>
                <input
                  type="text"
                  value={editForm.firstName}
                  onChange={(e) => setEditForm({...editForm, firstName: e.target.value})}
                />
              </div>
              <div className="form-group">
                <label>Last Name</label>
                <input
                  type="text"
                  value={editForm.lastName}
                  onChange={(e) => setEditForm({...editForm, lastName: e.target.value})}
                />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({...editForm, email: e.target.value})}
                />
              </div>
              <div className="form-group">
                <label>Role</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({...editForm, role: e.target.value})}
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={editForm.isActive}
                    onChange={(e) => setEditForm({...editForm, isActive: e.target.checked})}
                  />
                  Active Account
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <button
                onClick={() => setShowEditModal(false)}
                className="cancel-btn"
              >
                Cancel
              </button>
              <button
                onClick={updateUser}
                className="save-btn"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
