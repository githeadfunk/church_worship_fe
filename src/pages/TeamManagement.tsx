import { useEffect, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { getWorshipRoles, getWorshipMembers, getWorshipTeams, getWorshipTeamMembers, deleteWorshipTeamMember, deleteWorshipMember, updateWorshipMember, createWorshipMember, WorshipRole, WorshipMember, WorshipTeam, WorshipTeamMember, setAccessTokenProvider, createWorshipTeam, updateWorshipTeam, deleteWorshipTeam, createWorshipRole, updateWorshipRole, deleteWorshipRole } from '../services/api';
import '../components/AddWorshipModal.css';

interface MemberRoleState {
  id: number;
  name: string;
  roleId: number | null;
  originalName: string;
  originalRoleId: number | null;
  isNew?: boolean;
}

interface MemberUpdate {
  name?: string;
  role_id?: number | null;
}

const TeamManagement = () => {
  const { getAccessTokenSilently } = useAuth0();
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [members, setMembers] = useState<MemberRoleState[]>([]);
  const [teams, setTeams] = useState<WorshipTeam[]>([]);
  const [teamMembers, setTeamMembers] = useState<WorshipTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isMembersExpanded, setIsMembersExpanded] = useState(false);

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
    fetchData();
  }, [getAccessTokenSilently]);

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchRoles(), fetchMembers(), fetchTeams(), fetchTeamMembers()]);
    setLoading(false);
  };

  const [isRolesExpanded, setIsRolesExpanded] = useState(false);
  const [rolesToEdit, setRolesToEdit] = useState<WorshipRole[]>([]);
  const [originalRoles, setOriginalRoles] = useState<WorshipRole[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [isTeamsExpanded, setIsTeamsExpanded] = useState(false);
  const [teamsToEdit, setTeamsToEdit] = useState<WorshipTeam[]>([]);
  const [originalTeams, setOriginalTeams] = useState<WorshipTeam[]>([]);
  const [savingTeams, setSavingTeams] = useState(false);
  const [teamsError, setTeamsError] = useState<string | null>(null);

  const fetchRoles = async () => {
    try {
      const result = await getWorshipRoles();
      if (result.success) {
        setRoles(result.data.roles);
        setRolesToEdit(JSON.parse(JSON.stringify(result.data.roles)));
        setOriginalRoles(JSON.parse(JSON.stringify(result.data.roles)));
        return result.data.roles;
      }
    } catch (err) {
      console.error(err);
      setRolesError('Failed to fetch roles');
    }
    return [];
  };

  const handleAddRole = () => {
    setRolesToEdit(prevRoles => [
      { id: Date.now() * -1, name: '' }, // Use negative ID based on timestamp for uniqueness
      ...prevRoles,
    ]);
  };

  const handleRoleNameChange = (id: number, newName: string) => {
    setRolesToEdit(prevRoles =>
      prevRoles.map(role => (role.id === id ? { ...role, name: newName } : role))
    );
  };

  const handleDeleteRole = async (id: number) => {
    if (id < 0) {
      setRolesToEdit(prevRoles => prevRoles.filter(role => role.id !== id));
      return;
    }

    if (!window.confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
      return;
    }

    setSavingRoles(true);
    try {
      const result = await deleteWorshipRole(id);
      if (result.success) {
        await fetchRoles();
      } else {
        setRolesError(result.error.message);
      }
    } catch (err) {
      setRolesError('Failed to delete role');
      console.error(err);
    } finally {
      setSavingRoles(false);
    }
  };

  const handleSaveRoles = async () => {
    const newRoles = rolesToEdit.filter(role => role.id < 0 && role.name.trim() !== '');
    const changedRoles = rolesToEdit.filter(role => {
      if (role.id < 0) return false;
      const original = originalRoles.find(r => r.id === role.id);
      return original !== undefined && original.name !== role.name;
    });

    if (newRoles.length === 0 && changedRoles.length === 0) {
      setIsRolesExpanded(false);
      return;
    }

    setSavingRoles(true);
    setRolesError(null);
    try {
      const savePromises = [
        ...newRoles.map(role => createWorshipRole({ name: role.name.trim() })),
        ...changedRoles.map(role => updateWorshipRole(role.id, { name: role.name })),
      ];
      const results = await Promise.all(savePromises);

      const failed = results.filter(r => !r.success);
      if (failed.length > 0) {
        setRolesError(`Failed to save ${failed.length} role(s)`);
      } else {
        await fetchRoles();
        setIsRolesExpanded(false);
      }
    } catch (err) {
      setRolesError('Failed to save roles');
      console.error(err);
    } finally {
      setSavingRoles(false);
    }
  };

  const fetchMembers = async () => {
    try {
      const [membersResult, rolesResult] = await Promise.all([getWorshipMembers(), getWorshipRoles()]);
      if (membersResult.success && rolesResult.success) {
        const roles = rolesResult.data.roles;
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
      } else {
        setError('Failed to fetch members');
      }
    } catch (err) {
      setError('An unexpected error occurred while fetching members.');
      console.error(err);
    }
  };

  const fetchTeams = async () => {
    try {
      const result = await getWorshipTeams();
      if (result.success) {
        const teamList = result.data.teams || (result.data as any).worshipTeam || (Array.isArray(result.data) ? result.data : []);
        setTeams(teamList);
        setTeamsToEdit(JSON.parse(JSON.stringify(teamList)));
        setOriginalTeams(JSON.parse(JSON.stringify(teamList)));
        return teamList;
      } else {
        setError(result.error.message);
        setTeamsError(result.error.message);
      }
    } catch (err) {
      setError('An unexpected error occurred while fetching teams.');
      setTeamsError('Failed to fetch teams');
      console.error(err);
    }
    return [];
  };

  const handleAddTeam = () => {
    setTeamsToEdit(prevTeams => [
      { id: Date.now() * -1, name: '' }, // Use negative ID based on timestamp for uniqueness
      ...prevTeams,
    ]);
  };

  const handleTeamNameChange = (id: number, newName: string) => {
    setTeamsToEdit(prevTeams =>
      prevTeams.map(team => (team.id === id ? { ...team, name: newName } : team))
    );
  };

  const handleDeleteTeam = async (id: number) => {
    if (id < 0) {
      setTeamsToEdit(prevTeams => prevTeams.filter(team => team.id !== id));
      return;
    }

    if (!window.confirm('Are you sure you want to delete this team? This action cannot be undone.')) {
      return;
    }

    setSavingTeams(true);
    try {
      const result = await deleteWorshipTeam(id);
      if (result.success) {
        await fetchTeams();
      } else {
        setTeamsError(result.error.message);
      }
    } catch (err) {
      setTeamsError('Failed to delete team');
      console.error(err);
    } finally {
      setSavingTeams(false);
    }
  };

  const handleSaveTeams = async () => {
    const newTeams = teamsToEdit.filter(team => team.id < 0 && team.name.trim() !== '');
    const changedTeams = teamsToEdit.filter(team => {
      if (team.id < 0) return false;
      const original = originalTeams.find(t => t.id === team.id);
      return original !== undefined && original.name !== team.name;
    });

    if (newTeams.length === 0 && changedTeams.length === 0) {
      setIsTeamsExpanded(false);
      return;
    }

    setSavingTeams(true);
    setTeamsError(null);
    try {
      const savePromises = [
        ...newTeams.map(team => createWorshipTeam({ name: team.name.trim() })),
        ...changedTeams.map(team => updateWorshipTeam(team.id, { name: team.name })),
      ];
      const results = await Promise.all(savePromises);

      const failed = results.filter(r => !r.success);
      if (failed.length > 0) {
        setTeamsError(`Failed to save ${failed.length} team(s)`);
      } else {
        await fetchTeams();
        setIsTeamsExpanded(false);
      }
    } catch (err) {
      setTeamsError('Failed to save teams');
      console.error(err);
    } finally {
      setSavingTeams(false);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const result = await getWorshipTeamMembers();
      if (result.success) {
        setTeamMembers(result.data.worshipTeamMember);
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('An unexpected error occurred while fetching team members.');
      console.error(err);
    }
  };

  const handleDeleteTeamMember = async (id: number, memberName: string) => {
    if (!window.confirm(`Are you sure you want to remove "${memberName}" from the team? This action cannot be undone.`)) {
      return;
    }
    try {
      const result = await deleteWorshipTeamMember(id);
      if (result.success) {
        fetchTeamMembers();
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('Failed to delete team member.');
      console.error(err);
    }
  };

  const handleAddMember = () => {
    const newMember: MemberRoleState = {
      id: Date.now(), // Temporary ID
      name: '',
      roleId: null,
      originalName: '',
      originalRoleId: null,
      isNew: true,
    };
    setMembers([newMember, ...members]);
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

  const handleDeleteMember = async (member: MemberRoleState) => {
    if (!window.confirm(`Are you sure you want to delete "${member.name || 'this member'}"? This action cannot be undone.`)) {
      return;
    }

    if (member.isNew) {
      setMembers(prev => prev.filter(m => m.id !== member.id));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await deleteWorshipMember(member.id);
      if (result.success) {
        fetchMembers();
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

  const handleSaveMembers = async () => {
    setSaving(true);
    setError(null);
    try {
      const updates: { id: number; payload: MemberUpdate }[] = members
        .filter(m => !m.isNew)
        .map(member => {
          const payload: MemberUpdate = {};
          if (member.name !== member.originalName) payload.name = member.name;
          if (member.roleId !== member.originalRoleId) payload.role_id = member.roleId;
          return { id: member.id, payload };
        })
        .filter(({ payload }) => Object.keys(payload).length > 0);

      const newMembers = members.filter(m => m.isNew && m.name.trim() !== '');

      const [updateResults, createResults] = await Promise.all([
        Promise.all(updates.map(({ id, payload }) => updateWorshipMember(id, payload))),
        Promise.all(newMembers.map(m => createWorshipMember({ name: m.name, role_ids: m.roleId ? [m.roleId] : undefined })))
      ]);

      const failed = [...updateResults, ...createResults].filter(r => !r.success);
      if (failed.length > 0) {
        setError(`Failed to save ${failed.length} member(s)`);
      } else {
        fetchMembers();
      }
    } catch (err) {
      setError('Failed to save members');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };



  return (
    <div className="page team-management-page">
      <h1>Team Management</h1>

      <section className="roles-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Roles:</h3>
          <button
            className="btn-secondary"
            style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
            onClick={() => setIsRolesExpanded(!isRolesExpanded)}
          >
            {isRolesExpanded ? 'Collapse' : 'Expand'}
          </button>
          {isRolesExpanded && (
            <>
              <button
                className="btn-secondary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleAddRole}
                disabled={savingRoles || loading}
              >
                Add
              </button>
              <button
                className="btn-primary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleSaveRoles}
                disabled={savingRoles || loading}
              >
                {savingRoles ? 'Saving...' : 'Save Changes'}
              </button>
            </>
          )}
        </div>

        {isRolesExpanded ? (
          <div className="roles-edit-list" style={{ marginTop: '0.5rem' }}>
            {rolesError && <p className="error-message">{rolesError}</p>}
            {rolesToEdit.map((role) => (
              <div key={role.id} className="role-edit-row" style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <input
                  className="role-input"
                  type="text"
                  value={role.name}
                  onChange={(e) => handleRoleNameChange(role.id, e.target.value)}
                  placeholder="Role Name"
                  disabled={savingRoles}
                />
                <button
                  className="delete-role-btn"
                  onClick={() => handleDeleteRole(role.id)}
                  disabled={savingRoles}
                  title="Delete role"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ marginTop: '0.5rem', textAlign: 'left' }}>
            {loading ? (
              <span>Loading roles...</span>
            ) : error ? (
              <span className="error-message">Error: {error}</span>
            ) : (
              <span>
                {roles.length === 0 ? 'No roles found.' : roles.map(r => r.name).join(', ')}
              </span>
            )}
          </div>
        )}
      </section>

      <section className="members-section" style={{ marginTop: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Members:</h3>
          <button
            className="btn-secondary"
            style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
            onClick={() => setIsMembersExpanded(!isMembersExpanded)}
          >
            {isMembersExpanded ? 'Collapse' : 'Expand'}
          </button>
          {isMembersExpanded && (
            <>
              <button
                className="btn-secondary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleAddMember}
                disabled={saving || loading}
              >
                Add
              </button>
              <button
                className="btn-primary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleSaveMembers}
                disabled={saving || loading}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </>
          )}
        </div>

        {!isMembersExpanded && (
          <div style={{ marginTop: '0.5rem', textAlign: 'left' }}>
            <span>
              {members.length === 0
                ? 'No members found.'
                : members.map(member => member.name).join(', ')}
            </span>
          </div>
        )}

        {isMembersExpanded && (
          <>
            {loading ? (
              <span style={{ marginTop: '0.5rem', display: 'block' }}>Loading members...</span>
            ) : error && !members.length ? (
              <span className="error-message">Error: {error}</span>
            ) : (
              <div className="members-edit-list" style={{ marginTop: '0.5rem' }}>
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
                        onClick={() => handleDeleteMember(member)}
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
          </>
        )}
      </section>

      <section className="teams-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Teams:</h3>
          <button
            className="btn-secondary"
            style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
            onClick={() => setIsTeamsExpanded(!isTeamsExpanded)}
          >
            {isTeamsExpanded ? 'Collapse' : 'Expand'}
          </button>
          {isTeamsExpanded && (
            <>
              <button
                className="btn-secondary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleAddTeam}
                disabled={savingTeams || loading}
              >
                Add
              </button>
              <button
                className="btn-primary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleSaveTeams}
                disabled={savingTeams || loading}
              >
                {savingTeams ? 'Saving...' : 'Save Changes'}
              </button>
            </>
          )}
        </div>

        {isTeamsExpanded ? (
          <div className="roles-edit-list" style={{ marginTop: '0.5rem' }}>
            {teamsError && <p className="error-message">{teamsError}</p>}
            {teamsToEdit.map((team) => (
              <div key={team.id} className="role-edit-row" style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <input
                  className="role-input"
                  type="text"
                  value={team.name}
                  onChange={(e) => handleTeamNameChange(team.id, e.target.value)}
                  placeholder="Team Name"
                  disabled={savingTeams}
                />
                <button
                  className="delete-role-btn"
                  onClick={() => handleDeleteTeam(team.id)}
                  disabled={savingTeams}
                  title="Delete team"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ marginTop: '0.5rem', textAlign: 'left' }}>
            {loading ? (
              <span>Loading teams...</span>
            ) : error ? (
              <span className="error-message">Error: {error}</span>
            ) : (
              <span>
                {teams.length === 0 ? 'No teams found.' : teams.map(team => team.name).join(', ')}
              </span>
            )}
          </div>
        )}
      </section>
      
      <section className="team-members-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginTop: '1.5rem' }}>
          <h3 style={{ margin: 0 }}>Worship Team Members:</h3>
        </div>
        {loading ? (
          <span>Loading team members...</span>
        ) : error ? (
          <span className="error-message">Error: {error}</span>
        ) : (
          <div style={{ marginTop: '0.5rem', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '0.5rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #333' }}>
                  <th>Team</th>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {teamMembers.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      No team members found.
                    </td>
                  </tr>
                ) : (
                  teamMembers.map((tm) => {
                    return (
                      <tr key={tm.id} style={{ borderBottom: '1px solid #333' }}>
                        <td>{tm.team_name || '—'}</td>
                        <td>{tm.member_name || '—'}</td>
                        <td>{tm.role_id ?? '—'}</td>
                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                          <button
                            className="btn-secondary"
                            style={{
                              padding: '0.25rem 0.6rem',
                              fontSize: '0.85rem',
                              color: '#ff6b6b',
                              background: 'transparent',
                              border: '1px solid #ff6b6b',
                              cursor: 'pointer',
                            }}
                            onClick={() => handleDeleteTeamMember(tm.id, tm.member_name || 'this member')}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default TeamManagement;

