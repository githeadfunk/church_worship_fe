import React, { useState, useEffect } from 'react';
import { WorshipRole, updateWorshipRole, getWorshipRoles, deleteWorshipRole } from '../services/api';
import './AddWorshipModal.css'; // Reusing modal styles

interface EditRolesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

const EditRolesModal: React.FC<EditRolesModalProps> = ({ isOpen, onClose, onSave }) => {
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [originalRoles, setOriginalRoles] = useState<WorshipRole[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchRoles();
    }
  }, [isOpen]);

  const fetchRoles = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getWorshipRoles();
      if (result.success) {
        const fetchedRoles = (result.data as any).roles;
        setRoles(fetchedRoles);
        setOriginalRoles(JSON.parse(JSON.stringify(fetchedRoles)));
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('Failed to fetch roles');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleNameChange = (id: number, newName: string) => {
    setRoles(prevRoles =>
      prevRoles.map(role => (role.id === id ? { ...role, name: newName } : role))
    );
  };

  const handleSave = async () => {
    const changedRoles = roles.filter(role => {
      const original = originalRoles.find(r => r.id === role.id);
      return !original || original.name !== role.name;
    });

    if (changedRoles.length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // Save each changed role sequentially or in parallel. 
      // For simplicity, we'll do them in parallel and wait for all to complete.
      const savePromises = changedRoles.map(role => updateWorshipRole(role.id, { name: role.name }));
      const results = await Promise.all(savePromises);
      
      const failed = results.filter(r => !r.success);
      if (failed.length > 0) {
        setError(`Failed to save ${failed.length} role(s)`);
      } else {
        onSave();
        onClose();
      }
    } catch (err) {
      setError('Failed to save roles');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await deleteWorshipRole(id);
      if (result.success) {
        // Refresh the list after deletion
        fetchRoles();
        onSave(); // Notify parent to refresh its list too
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('Failed to delete role');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <h2>Edit Worship Roles</h2>
        {loading ? (
          <p style={{ textAlign: 'center', padding: '2rem' }}>Loading roles...</p>
        ) : error ? (
          <p className="error-message">{error}</p>
        ) : (
          <div className="roles-edit-list">
            {roles.map((role) => (
              <div key={role.id} className="role-edit-row">
                <input
                  id={`role-${role.id}`}
                  className="role-input"
                  type="text"
                  value={role.name}
                  onChange={(e) => handleRoleNameChange(role.id, e.target.value)}
                  placeholder="Role Name"
                />
                <button 
                  className="delete-role-btn" 
                  onClick={() => handleDeleteRole(role.id)}
                  disabled={saving}
                  title="Delete role"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={handleSave} disabled={saving || loading}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditRolesModal;
