import React, { useState, useEffect } from 'react';
import { WorshipRole, updateWorshipRole, createWorshipRole, getWorshipRoles, deleteWorshipRole } from '../services/api';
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
        const fetchedRoles = result.data.roles;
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

  const handleAddRole = () => {
    // New roles are tracked with negative ids so they can be distinguished
    // from roles that already exist on the server.
    setRoles(prevRoles => [
      ...prevRoles,
      { id: -(prevRoles.length + 1), name: '' },
    ]);
  };

  const handleSave = async () => {
    // New rows without a name are discarded - they are not created and do
    // not block saving any changed existing roles.
    const newRoles = roles.filter(role => role.id < 0 && role.name.trim() !== '');
    const changedRoles = roles.filter(role => {
      if (role.id < 0) return false;
      const original = originalRoles.find(r => r.id === role.id);
      return original !== undefined && original.name !== role.name;
    });

    if (newRoles.length === 0 && changedRoles.length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // Create new roles and update changed roles in parallel.
      const savePromises = [
        ...newRoles.map(role => createWorshipRole({ name: role.name.trim() })),
        ...changedRoles.map(role => updateWorshipRole(role.id, { name: role.name })),
      ];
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
    if (id < 0) {
      // Role was only added locally (not saved yet) - just remove it from the list.
      setRoles(prevRoles => prevRoles.filter(role => role.id !== id));
      return;
    }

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
                  autoFocus={role.id < 0}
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
          <button className="btn-secondary" onClick={handleAddRole} disabled={saving || loading}>
            Add
          </button>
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
