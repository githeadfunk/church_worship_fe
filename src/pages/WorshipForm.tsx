import { useState, useEffect, useRef } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { useNavigate, useLocation } from 'react-router';
import {
  setAccessTokenProvider,
  Worship,
  WorshipParticipant,
  createWorship,
  getWorshipMembers,
  getWorshipRoles,
  WorshipMember,
  WorshipRole,
  WorshipTeam,
  getWorshipTeams,
  getWorshipTeamMembers,
  createWorshipParticipant,
  deleteWorshipParticipant,
  updateWorship,
  getWorshipParticipants,
} from '../services/api';

interface LocalParticipant {
  id: number;
  serverId?: number;
  memberId: number | null;
  roleId: number | null;
}

const formatDate = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const WorshipForm = () => {
  const { isAuthenticated, getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();
  const location = useLocation();

  const locationState = location.state as {
    selectedDate?: Date | null;
    worship?: Worship;
  } | undefined;

  const isEditing = !!locationState?.worship?.id;
  const initialSelectedDate = locationState?.selectedDate ?? null;
  const worshipToEdit = locationState?.worship ?? null;

  const [worshipName, setWorshipName] = useState('');
  const [worshipTime, setWorshipTime] = useState('');
  const [worshipLocation, setWorshipLocation] = useState('');
  const [worshipError, setWorshipError] = useState<{ name?: string; time?: string }>({});

  const [members, setMembers] = useState<WorshipMember[]>([]);
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [teams, setTeams] = useState<WorshipTeam[]>([]);
  const membersLoadAttempted = useRef(false);
  const [showTeamsMenu, setShowTeamsMenu] = useState(false);
  const [participants, setParticipants] = useState<LocalParticipant[]>([]);
  const [showParticipantsTable, setShowParticipantsTable] = useState(false);
  const [participantsError, setParticipantsError] = useState<string | null>(null);
  const [participantsLoading, setParticipantsLoading] = useState(false);

  const [editingWorshipId, setEditingWorshipId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const worshipTimes: string[] = [];
  for (let hour = 8; hour <= 22; hour++) {
    const hourString = hour.toString().padStart(2, '0');
    worshipTimes.push(`${hourString}:00`);
    if (hour < 22) {
      worshipTimes.push(`${hourString}:30`);
    }
  }

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
  }, [getAccessTokenSilently]);

  useEffect(() => {
    if (!isAuthenticated) return;

    setWorshipError({});
    setShowParticipantsTable(false);
    setParticipantsError(null);

    if (worshipToEdit) {
      const [datePart, timePart] = worshipToEdit.worship_date.split(' ');
      setWorshipName(worshipToEdit.name);
      setWorshipTime((timePart ?? '').slice(0, 5));
      setWorshipLocation(worshipToEdit.location || '');
      setEditingWorshipId(worshipToEdit.id);
      fetchMembersAndRoles();
      loadParticipantsForEdit(worshipToEdit.id);
    } else {
      setWorshipName('');
      setWorshipTime('');
      setWorshipLocation('');
      setEditingWorshipId(null);
      setParticipants([]);
      fetchMembersAndRoles();
    }
  }, [isAuthenticated, worshipToEdit]);

  const fetchMembersAndRoles = async () => {
    membersLoadAttempted.current = true;
    setParticipantsLoading(true);
    setParticipantsError(null);
    try {
      const membersResult = await getWorshipMembers();
      if (membersResult.success) {
        setMembers(membersResult.data.members || []);
      } else {
        setParticipantsError(membersResult.error.message || 'Failed to load members');
      }

      const rolesResult = await getWorshipRoles();
      if (rolesResult.success) {
        setRoles(rolesResult.data.roles || []);
      } else {
        setParticipantsError(rolesResult.error.message || 'Failed to load roles');
      }

      try {
        const teamsResult = await getWorshipTeams();
        if (teamsResult.success) {
          setTeams(teamsResult.data.teams || []);
        }
      } catch (teamsErr) {
        console.error('Failed to load teams:', teamsErr);
      }
    } catch (err) {
      setParticipantsError('An unexpected error occurred while loading members and roles.');
      console.error(err);
    } finally {
      setParticipantsLoading(false);
    }
  };

  const loadParticipantsForEdit = async (worshipId: number) => {
    const result = await getWorshipParticipants(worshipId);
    if (result.success) {
      const list = result.data.participants || [];
      setParticipants(
        list.map((p: WorshipParticipant, index: number) => ({
          id: -index - 1,
          serverId: p.id,
          memberId: p.member_id,
          roleId: p.role_id ?? null,
        }))
      );
      setShowParticipantsTable(true);
    }
  };

  const handleUpdateWorship = async (
    id: number,
    name: string,
    time: string
  ) => {
    const selectedDate = initialSelectedDate;
    if (!selectedDate) return;

    const worshipDateString = `${formatDate(selectedDate)} ${time}:00`;

    const payload: { name: string; worship_date: string; location?: string } = {
      name,
      worship_date: worshipDateString,
    };
    if (worshipLocation.trim()) {
      payload.location = worshipLocation.trim();
    }

    try {
      setLoading(true);
      const result = await updateWorship(id, payload);
      if (result.success) {
        const existing = participants.filter((p) => p.serverId != null);
        for (const p of existing) {
          if (p.serverId) await deleteWorshipParticipant(p.serverId);
        }
        for (const p of participants) {
          if (!p.memberId) continue;
          const participantPayload: {
            worship_id: number;
            member_id: number;
            role_id?: number;
          } = {
            worship_id: id,
            member_id: p.memberId,
          };
          if (p.roleId) participantPayload.role_id = p.roleId;
          const participantResult = await createWorshipParticipant(
            participantPayload
          );
          if (!participantResult.success) {
            console.error(
              'Failed to add worship participant:',
              participantResult.error
            );
          }
        }
      } else {
        console.error('Failed to update worship:', result.error);
        alert('Failed to update worship: ' + result.error.message);
      }
    } catch (error) {
      console.error('Error updating worship:', error);
      alert('Error updating worship');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveWorship = async (name: string, time: string) => {
    const selectedDate = initialSelectedDate;
    if (!selectedDate) return;

    const worshipDateString = `${formatDate(selectedDate)} ${time}:00`;

    const payload: { name: string; worship_date: string; location?: string } = {
      name,
      worship_date: worshipDateString,
    };
    if (worshipLocation.trim()) {
      payload.location = worshipLocation.trim();
    }

    try {
      setLoading(true);
      const result = await createWorship(payload);
      if (result.success) {
        const worshipId = result.data?.id || result.data?.worship?.id;

        if (worshipId && participants.length > 0) {
          for (const p of participants) {
            if (!p.memberId) continue;

            const participantPayload: {
              worship_id: number;
              member_id: number;
              role_id?: number;
            } = {
              worship_id: worshipId,
              member_id: p.memberId,
            };
            if (p.roleId) {
              participantPayload.role_id = p.roleId;
            }

            const participantResult = await createWorshipParticipant(
              participantPayload
            );
            if (!participantResult.success) {
              console.error('Failed to add worship participant:', participantResult.error);
            }
          }
        }
      } else {
        console.error('Failed to add worship:', result.error);
        alert('Failed to add worship: ' + result.error.message);
      }
    } catch (error) {
      console.error('Error creating worship:', error);
      alert('Error creating worship');
    } finally {
      setLoading(false);
    }
  };

  const handleAddWorshipSave = async () => {
    let newErrors: { name?: string; time?: string } = {};
    if (!worshipName.trim()) newErrors.name = 'Name is required';
    if (!worshipTime) newErrors.time = 'Time is required';

    if (Object.keys(newErrors).length > 0) {
      setWorshipError(newErrors);
      return;
    }

    setWorshipError({});

    if (editingWorshipId) {
      await handleUpdateWorship(editingWorshipId, worshipName, worshipTime);
    } else {
      await handleSaveWorship(worshipName, worshipTime);
    }

    setWorshipName('');
    setWorshipTime('');
    setWorshipLocation('');
    setEditingWorshipId(null);
    setParticipants([]);
    navigate('/');
  };

  const handleToggleParticipants = () => {
    if (!showParticipantsTable) {
      setShowParticipantsTable(true);
      handleAddParticipantRow();
    } else {
      handleAddParticipantRow();
    }
  };

  const handleAddParticipantRow = () => {
    setParticipants((prev) => [
      { id: Date.now() + Math.random(), memberId: null, roleId: null },
      ...prev,
    ]);
  };

  const handleParticipantNameChange = (id: number, memberId: number | null) => {
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, memberId } : p))
    );
  };

  const handleParticipantRoleChange = (id: number, roleId: number | null) => {
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, roleId } : p))
    );
  };

  const handleDeleteParticipantRow = (id: number) => {
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const handleRemoveAllParticipants = () => {
    setParticipants([]);
    setShowParticipantsTable(false);
  };

  const handleAddTeamMembers = async (teamId: number) => {
    setParticipantsLoading(true);
    try {
      const result = await getWorshipTeamMembers(teamId);
      if (result.success) {
        const teamMembers = result.data.teamMembers || [];
        const newParticipants = teamMembers.map((tm) => ({
          id: Date.now() + Math.random(),
          memberId: tm.member_id,
          roleId: tm.role_id ?? null,
        }));
        setParticipants((prev) => [...prev, ...newParticipants]);
        setShowParticipantsTable(true);
      } else {
        setParticipantsError(result.error.message || 'Failed to load team members');
      }
    } catch (err) {
      setParticipantsError('An unexpected error occurred while loading team members.');
      console.error(err);
    } finally {
      setParticipantsLoading(false);
      setShowTeamsMenu(false);
    }
  };

  const handleCancel = () => {
    setWorshipName('');
    setWorshipTime('');
    setWorshipLocation('');
    setWorshipError({});
    setEditingWorshipId(null);
    setParticipants([]);
    navigate('/');
  };

  const pageTitle = isEditing ? 'Edit Worship' : 'Add Worship';
  const submitButtonLabel = isEditing ? 'Update' : 'Save';

  return (
    <div className="page worship-form-page">
      <div className="worship-form-container">
        <button
          type="button"
          onClick={handleCancel}
          className="btn-secondary"
          style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
        >
          ← Back to Calendar
        </button>
        <h2>{pageTitle}</h2>
        {isEditing && worshipToEdit && (
          <p style={{ color: '#888', fontSize: '0.9rem', marginBottom: '1rem' }}>
            Editing: {worshipToEdit.name}
          </p>
        )}
        {!isEditing && initialSelectedDate && (
          <p style={{ color: '#888', fontSize: '0.9rem', marginBottom: '1rem' }}>
            Date: {initialSelectedDate.toDateString()}
          </p>
        )}
        <div className="add-worship-form">
          <h3>
            {editingWorshipId ? 'Edit worship' : `Add worship on ${initialSelectedDate?.toDateString()}`}
          </h3>
          <div className="field-wrapper">
            <div className="form-group">
              <label htmlFor="worship-name">Name:</label>
              <input
                id="worship-name"
                type="text"
                value={worshipName}
                onChange={(e) => {
                  setWorshipName(e.target.value);
                  setWorshipError((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="Enter worship name"
              />
            </div>
            {worshipError.name && (
              <span className="error-message">{worshipError.name}</span>
            )}
          </div>
          <div className="field-wrapper">
            <div className="form-group">
              <label htmlFor="worship-time">Time:</label>
              <select
                id="worship-time"
                value={worshipTime}
                onChange={(e) => {
                  setWorshipTime(e.target.value);
                  setWorshipError((prev) => ({ ...prev, time: '' }));
                }}
              >
                <option value="">Select time</option>
                {worshipTimes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            {worshipError.time && (
              <span className="error-message">{worshipError.time}</span>
            )}
          </div>
          <div className="field-wrapper">
            <div className="form-group">
              <label htmlFor="worship-location">Location:</label>
              <input
                id="worship-location"
                type="text"
                value={worshipLocation}
                onChange={(e) => {
                  setWorshipLocation(e.target.value);
                  setWorshipError((prev) => ({ ...prev, location: '' }));
                }}
                placeholder="Enter location"
              />
            </div>
          </div>
          <div className="field-wrapper">
            <div className="form-group" style={{ justifyContent: 'flex-start' }}>
              <label htmlFor="participants" style={{ margin: 0, fontSize: '0.9rem', color: '#aaa', fontWeight: '500' }}>
                Participants:
              </label>
              {!showParticipantsTable && (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" onClick={handleToggleParticipants} disabled={participantsLoading}>
                    Add member
                  </button>
                  <button type="button" onClick={() => setShowTeamsMenu(!showTeamsMenu)} disabled={participantsLoading}>
                    Add team
                  </button>
                  {showTeamsMenu && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, backgroundColor: '#fff', border: '1px solid #ddd', zIndex: 10, minWidth: '150px' }}>
                      {teams.map((team) => (
                        <button key={team.id} onClick={() => handleAddTeamMembers(team.id)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '0.5rem' }}>
                          {team.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {showParticipantsTable && (
                <>
                  <button type="button" onClick={handleToggleParticipants} disabled={participantsLoading}>
                    Add member
                  </button>
                  <button type="button" onClick={() => setShowTeamsMenu(!showTeamsMenu)} disabled={participantsLoading}>
                    Add team
                  </button>
                  {showTeamsMenu && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, backgroundColor: '#fff', border: '1px solid #ddd', zIndex: 10, minWidth: '150px' }}>
                      {teams.map((team) => (
                        <button key={team.id} onClick={() => handleAddTeamMembers(team.id)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '0.5rem' }}>
                          {team.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <button type="button" onClick={handleRemoveAllParticipants} disabled={participantsLoading}>
                    Remove all
                  </button>
                </>
              )}
            </div>
            {showParticipantsTable && (
              <div style={{ marginTop: '0.5rem', overflowX: 'auto', maxHeight: '40vh', overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '8px', backgroundColor: '#fff' }}>
                {participantsError && <p className="error-message" style={{ padding: '0.5rem', margin: 0 }}>{participantsError}</p>}
                {participantsLoading && <p style={{ padding: '0.5rem', margin: 0, color: '#666' }}>Loading members and roles...</p>}
                {!participantsLoading && (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #333' }}>
                        <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5' }}>Name</th>
                        <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5' }}>Role</th>
                        <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {participants.length === 0 ? (
                        <tr>
                          <td colSpan={3} style={{ padding: '0.75rem', textAlign: 'center', color: '#666' }}>
                            No participants added.
                          </td>
                        </tr>
                      ) : (
                        participants.map((p) => (
                          <tr key={p.id} style={{ borderBottom: '1px solid #e0e0e0' }}>
                            <td style={{ padding: '0.75rem' }}>
                              <select
                                value={p.memberId ?? ''}
                                onChange={(e) => handleParticipantNameChange(p.id, e.target.value ? Number(e.target.value) : null)}
                                style={{ width: '100%', boxSizing: 'border-box', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd' }}
                              >
                                <option value="">-- Select member --</option>
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td style={{ padding: '0.75rem' }}>
                              <select
                                value={p.roleId ?? ''}
                                onChange={(e) => handleParticipantRoleChange(p.id, e.target.value ? Number(e.target.value) : null)}
                                style={{ width: '100%', boxSizing: 'border-box', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd' }}
                              >
                                <option value="">-- No role --</option>
                                {roles.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td style={{ padding: '0.75rem', textAlign: 'left' }}>
                              <button
                                type="button"
                                onClick={() => handleDeleteParticipantRow(p.id)}
                                className="delete-member-btn"
                                title="Delete participant"
                                style={{ padding: '0.4rem', borderRadius: '4px' }}
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
          <div className="add-worship-actions">
            <button
              type="button"
              onClick={handleCancel}
            >
              Cancel
            </button>
            <button type="button" className="btn-primary" onClick={handleAddWorshipSave} disabled={loading}>
              {loading ? 'Saving...' : submitButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorshipForm;
