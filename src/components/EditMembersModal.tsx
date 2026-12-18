import React, { useEffect, useState } from 'react';
import { WorshipMember, WorshipRole, getWorshipMembers, getWorshipRoles, updateWorshipMember, deleteWorshipMember } from '../services/api';
import './AddWorshipModal.css'; // Reusing modal styles

interface EditMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

/** Local shape used inside the popup: member id/name + the selected role id. */
interface MemberRoleState {
  id: number;
  name: string;
  roleId: number | null;
  /** Values the member had when the popup opened, used to detect changes. */
  originalName: string;
  originalRoleId: number | null;
}

interface MemberUpdate {
  name?: string;
  role_id?: number | null;
}

const EditMembersModal: React.FC<EditMembersModalProps> = ({ isOpen, onClose, onSave }) => {
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [members, setMembers] = useState<MemberRoleState[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchMembersAndRoles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const fetchMembersAndRoles = async () => {
    setLoading(true);
    setError(null);
    try {
      const [membersResult, rolesResult] = await Promise.all([
        getWorshipMembers(),
        getWorshipRoles(),
      ]);

      if (!rolesResult.success) {
        throw new Error(rolesResult.error.message);
      }

      const roles = rolesResult.data.roles;
      setRoles(roles);

      if (!membersResult.success) {
        throw new Error(membersResult.error.message);
      }

      // Map each member's default role name to its role id.
      const mappedMembers: MemberRoleState[] = membersResult.data.members.map((member: WorshipMember) => {
        const rawRoleId =
          member.role_id ?? roles.find(role => role.name === member.role_name)?.id ?? null;
        const roleExists = rawRoleId !== null && roles.some(role => String(role.id) === String(rawRoleId));
        const roleId = roleExists ? rawRoleId : null;
        return {
          id: member.id,
          name: member.name,
          roleId,
          originalName: member.name,
          originalRoleId: roleId,
        };
      });
      setMembers(mappedMembers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members and roles');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleNameChange = (memberId: number, name: string) => {
    setMembers(prevMembers =>
      prevMembers.map(member => (member.id === memberId ? { ...member, name } : member))
    );
  };

  const handleRoleChange = (memberId: number, roleId: number | null) => {
    setMembers(prevMembers =>
      prevMembers.map(member => (member.id === memberId ? { ...member, roleId } : member))
    );
  };

  const handleDeleteMember = async (id: number, name: string) => {
    if (!window.confirm(`Are you sure you want to delete "${name}"? This action cannot be undone.`)) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await deleteWorshipMember(id);
      if (result.success) {
        // Refresh the list after deletion
        fetchMembersAndRoles();
        onSave(); // Notify parent to refresh its list too
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('Failed to delete member');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      // Only send requests for members that actually changed, and only with
      // the fields that differ from their original values.
      const updates: { id: number; payload: MemberUpdate }[] = members
        .map(member => {
          const payload: MemberUpdate = {};
          if (member.name !== member.originalName) payload.name = member.name;
          if (member.roleId !== member.originalRoleId) payload.role_id = member.roleId;
          return { id: member.id, payload };
        })
        .filter(({ payload }) => Object.keys(payload).length > 0);

      if (updates.length === 0) {
        setSaving(false);
        onClose();
        return;
      }

      const results = await Promise.all(
        updates.map(({ id, payload }) => updateWorshipMember(id, payload))
      );

      const failed = results.filter(r => !r.success);
      if (failed.length > 0) {
        setError(`Failed to save ${failed.length} member(s)`);
        return;
      }
      onSave();
      onClose();
    } catch (err) {
      setError('Failed to save members');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <h2>Edit Worship Members</h2>
        {loading ? (
          <p style={{ textAlign: 'center', padding: '2rem' }}>Loading members and roles...</p>
        ) : error ? (
          <p className="error-message">{error}</p>
        ) : (
          <div className="members-edit-list">
            {members.length === 0 ? (
              <p>No members found.</p>
            ) : (
              members.map(member => (
                <div key={member.id} className="member-edit-row">
                  <input
                    className="member-edit-input"
                    value={member.name}
                    disabled={saving}
                    aria-label={`Name for member ${member.id}`}
                    onChange={(e) => handleNameChange(member.id, e.target.value)}
                  />
                  <select
                    className="member-role-select"
                    aria-label={`Role for ${member.name}`}
                    value={member.roleId ?? ''}
                    disabled={saving}
                    onChange={(e) => handleRoleChange(member.id, e.target.value ? Number(e.target.value) : null)}
                  >
                    <option value="">-- No role --</option>
                    {roles.map(role => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className="delete-member-btn"
                    onClick={() => handleDeleteMember(member.id, member.name)}
                    disabled={saving}
                    title="Delete member"
                    aria-label={`Delete member ${member.name}`}
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        )}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="btn-primary" onClick={handleSave} disabled={saving || loading}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditMembersModal;
