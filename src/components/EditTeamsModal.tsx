import React, { useState, useEffect } from 'react';
import { WorshipTeam, updateWorshipTeam, getWorshipTeams, deleteWorshipTeam } from '../services/api';
import './AddWorshipModal.css'; // Reusing modal styles

interface EditTeamsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

const EditTeamsModal: React.FC<EditTeamsModalProps> = ({ isOpen, onClose, onSave }) => {
  const [teams, setTeams] = useState<WorshipTeam[]>([]);
  const [originalTeams, setOriginalTeams] = useState<WorshipTeam[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchTeams();
    }
  }, [isOpen]);

  const fetchTeams = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getWorshipTeams();
      if (result.success) {
        const fetchedTeams = result.data.worshipTeam;
        setTeams(fetchedTeams);
        setOriginalTeams(JSON.parse(JSON.stringify(fetchedTeams)));
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('Failed to fetch teams');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleTeamNameChange = (id: number, newName: string) => {
    setTeams(prevTeams =>
      prevTeams.map(team => (team.id === id ? { ...team, name: newName } : team))
    );
  };

  const handleSave = async () => {
    const changedTeams = teams.filter(team => {
      const original = originalTeams.find(t => t.id === team.id);
      return !original || original.name !== team.name;
    });

    if (changedTeams.length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const savePromises = changedTeams.map(team => updateWorshipTeam(team.id, { name: team.name }));
      const results = await Promise.all(savePromises);

      const failed = results.filter(r => !r.success);
      if (failed.length > 0) {
        setError(`Failed to save ${failed.length} team(s)`);
      } else {
        onSave();
        onClose();
      }
    } catch (err) {
      setError('Failed to save teams');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeam = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this team? This action cannot be undone.')) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await deleteWorshipTeam(id);
      if (result.success) {
        fetchTeams();
        onSave();
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('Failed to delete team');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <h2>Edit Worship Teams</h2>
        {loading ? (
          <p style={{ textAlign: 'center', padding: '2rem' }}>Loading teams...</p>
        ) : error ? (
          <p className="error-message">{error}</p>
        ) : (
          <div className="roles-edit-list">
            {teams.map((team) => (
              <div key={team.id} className="role-edit-row">
                <input
                  id={`team-${team.id}`}
                  className="role-input"
                  type="text"
                  value={team.name}
                  onChange={(e) => handleTeamNameChange(team.id, e.target.value)}
                  placeholder="Team Name"
                />
                <button
                  className="delete-role-btn"
                  onClick={() => handleDeleteTeam(team.id)}
                  disabled={saving}
                  title="Delete team"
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

export default EditTeamsModal;
