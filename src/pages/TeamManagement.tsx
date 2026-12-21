import { useEffect, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { getWorshipRoles, getWorshipMembers, getWorshipTeams, getWorshipTeamMembers, deleteWorshipTeamMember, deleteWorshipMember, updateWorshipMember, createWorshipMember, WorshipRole, WorshipMember, WorshipTeam, WorshipTeamMember, setAccessTokenProvider, createWorshipTeam, updateWorshipTeam, deleteWorshipTeam, createWorshipRole, updateWorshipRole, deleteWorshipRole, createWorshipTeamMember, updateWorshipTeamMember } from '../services/api';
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

interface TeamMemberDraft {
  id: number;
  team_id: number;
  member_id: number;
  role_id: number | null;
  teamName: string;
  memberName: string;
  originalTeamId: number;
  originalMemberId: number;
  originalRoleId: number | null;
  isNew?: boolean;
  isDeleted?: boolean;
}

const TeamManagement = () => {
  const { getAccessTokenSilently } = useAuth0();
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [members, setMembers] = useState<MemberRoleState[]>([]);
  const [teams, setTeams] = useState<WorshipTeam[]>([]);
  const [teamMembers, setTeamMembers] = useState<WorshipTeamMember[]>([]);
  const [teamMemberDrafts, setTeamMemberDrafts] = useState<TeamMemberDraft[]>([]);
  const [isTeamMembersExpanded, setIsTeamMembersExpanded] = useState(false);
  const [savingTeamMembers, setSavingTeamMembers] = useState(false);
  const [teamMembersError, setTeamMembersError] = useState<string | null>(null);
  const [teamMemberFilter, setTeamMemberFilter] = useState<{
    team_id: string;
    member_name: string;
    role_name: string;
  }>({ team_id: '', member_name: '', role_name: '' });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [hasConfirmedDelete, setHasConfirmedDelete] = useState(false);
  const [isMembersExpanded, setIsMembersExpanded] = useState(false);
  const [memberFilter, setMemberFilter] = useState<{ name: string; role_name: string }>({
    name: '',
    role_name: '',
  });

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
    fetchData();
  }, [getAccessTokenSilently]);

  const fetchData = async () => {
    setLoading(true);
    await fetchRoles();
    await fetchMembers(memberFilter.name, memberFilter.role_name);
    await fetchTeams();
    await fetchTeamMembers(
      teamMemberFilter.team_id,
      teamMemberFilter.member_name,
      teamMemberFilter.role_name
    );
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

    if (!hasConfirmedDelete && !window.confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
      return;
    }
    setHasConfirmedDelete(true);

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

  const fetchMembers = async (name?: string, roleName?: string) => {
    try {
      const [membersResult, rolesResult] = await Promise.all([
        getWorshipMembers(name, roleName),
        getWorshipRoles(),
      ]);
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

    if (!hasConfirmedDelete && !window.confirm('Are you sure you want to delete this team? This action cannot be undone.')) {
      return;
    }
    setHasConfirmedDelete(true);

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

  const fetchTeamMembers = async (
    team_id?: string | number,
    member_name?: string,
    role_name?: string
  ) => {
    try {
      const result = await getWorshipTeamMembers(
        team_id != null && team_id !== '' ? Number(team_id) : undefined,
        member_name,
        role_name
      );
      if (result.success) {
        const raw =
          (result.data as any).teamMembers ??
          (result.data as any).worshipTeamMember ??
          (Array.isArray(result.data) ? result.data : []);
        const list: WorshipTeamMember[] = Array.isArray(raw) ? raw : [];
        setTeamMembers(list);
        setTeamMemberDrafts(list.map((tm) => {
          const teamId = (tm as any).worship_team_id !== undefined && (tm as any).worship_team_id !== null
            ? (tm as any).worship_team_id
            : tm.team_id ?? null;
          const memberId = (tm as any).worship_member_id !== undefined && (tm as any).worship_member_id !== null
            ? (tm as any).worship_member_id
            : tm.member_id ?? null;
          const roleId = (tm as any).worship_role_id !== undefined && (tm as any).worship_role_id !== null
            ? (tm as any).worship_role_id
            : tm.role_id ?? null;
          return {
            id: tm.id,
            team_id: teamId ?? 0,
            member_id: memberId ?? 0,
            role_id: roleId,
            teamName: tm.team_name ?? '',
            memberName: tm.member_name ?? '',
            originalTeamId: teamId ?? 0,
            originalMemberId: memberId ?? 0,
            originalRoleId: roleId,
          };
        }));
      } else {
        setError(result.error.message);
        setTeamMembersError(result.error.message);
      }
    } catch (err) {
      setError('An unexpected error occurred while fetching team members.');
      setTeamMembersError('Failed to fetch team members');
      console.error(err);
    }
  };

  const normalizeId = (id: string | number | null | undefined): number | null => {
    if (id === null || id === undefined || id === '') return null;
    const parsed = Number(id);
    return Number.isNaN(parsed) ? null : parsed;
  };

  const getTeamName = (teamId: number) => teams.find(team => team.id === teamId)?.name ?? '—';
  const getMemberName = (memberId: number) => members.find(member => member.id === memberId)?.name ?? '—';

  const handleAddTeamMember = () => {
    setTeamMemberDrafts(prev => [
      {
        id: Date.now() * -1 - 1,
        team_id: 0,
        member_id: 0,
        role_id: null,
        teamName: '',
        memberName: '',
        originalTeamId: 0,
        originalMemberId: 0,
        originalRoleId: null,
        isNew: true,
      },
      ...prev,
    ]);
  };

  const handleTeamMemberSelectionChange = (
    id: number,
    field: 'team_id' | 'member_id',
    value: string
  ) => {
    const parsedId = normalizeId(value);
    setTeamMemberDrafts(prev =>
      prev.map(teamMember => {
        if (teamMember.id !== id) return teamMember;
        const next = { ...teamMember, [field]: parsedId ?? 0 };
        if (field === 'team_id') next.teamName = getTeamName(parsedId ?? 0);
        else next.memberName = getMemberName(parsedId ?? 0);
        return next;
      })
    );
  };

  const handleTeamMemberRoleChange = (id: number, value: string) => {
    setTeamMemberDrafts(prev =>
      prev.map(teamMember =>
        teamMember.id === id ? { ...teamMember, role_id: normalizeId(value) } : teamMember
      )
    );
  };

  const handleTeamMemberFilterChange = (field: 'team_id' | 'member_name' | 'role_name', value: string) => {
    const nextFilter = { ...teamMemberFilter, [field]: value };
    setTeamMemberFilter(nextFilter);
    // Debounce: refetch after user stops typing/selecting
    clearTimeout((window as any).__teamMemberFilterTimer);
    (window as any).__teamMemberFilterTimer = setTimeout(async () => {
      await fetchTeamMembers(nextFilter.team_id, nextFilter.member_name, nextFilter.role_name);
    }, 300);
  };

  const handleClearTeamMemberFilters = async () => {
    setTeamMemberFilter({ team_id: '', member_name: '', role_name: '' });
    await fetchTeamMembers('', '', '');
  };

  const handleDeleteTeamMemberRow = (draft: TeamMemberDraft) => {
    if (draft.isNew) {
      setTeamMemberDrafts(prev => prev.filter(teamMember => teamMember.id !== draft.id));
      return;
    }
    setTeamMemberDrafts(prev =>
      prev.map(teamMember =>
        teamMember.id === draft.id ? { ...teamMember, isDeleted: true } : teamMember
      )
    );
  };

  const handleSaveTeamMembers = async () => {
    const toCreate = teamMemberDrafts.filter(draft => draft.isNew);
    const toUpdate = teamMemberDrafts.filter(
      draft => !draft.isNew && !draft.isDeleted && draft.team_id > 0 && draft.member_id > 0 &&
        (draft.team_id !== draft.originalTeamId || draft.member_id !== draft.originalMemberId || draft.role_id !== draft.originalRoleId)
    );
    const toDelete = teamMemberDrafts.filter(draft => draft.isDeleted);

    if (
      (toCreate.length === 0 || toCreate.some(draft => !draft.team_id || !draft.member_id)) &&
      toUpdate.length === 0 &&
      toDelete.length === 0
    ) {
      await handleClearTeamMemberFilters();
      setIsTeamMembersExpanded(false);
      return;
    }

    if (toCreate.some(draft => !draft.team_id || !draft.member_id)) {
      await handleClearTeamMemberFilters();
      setTeamMembersError('Please select both a team and a member for every new row.');
      return;
    }

    setSavingTeamMembers(true);
    setTeamMembersError(null);
    try {
      const promises = [
        ...toCreate.map(draft =>
          createWorshipTeamMember({ team_id: draft.team_id, member_id: draft.member_id, role_id: draft.role_id })
        ),
        ...toUpdate.map(draft =>
          updateWorshipTeamMember(draft.id, {
            team_id: draft.team_id,
            member_id: draft.member_id,
            role_id: draft.role_id,
          })
        ),
        ...toDelete.map(draft => deleteWorshipTeamMember(draft.id)),
      ];

      const results = await Promise.all(promises);
      const failed = results.filter(result => !result.success);
      if (failed.length > 0) {
        setTeamMembersError(`Failed to save ${failed.length} team member(s)`);
      } else {
        await handleClearTeamMemberFilters();
        setIsTeamMembersExpanded(false);
      }
    } catch (err) {
      setTeamMembersError('Failed to save team members');
      console.error(err);
    } finally {
      setSavingTeamMembers(false);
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

  const handleMemberFilterChange = (field: 'name' | 'role_name', value: string) => {
    const nextFilter = { ...memberFilter, [field]: value };
    setMemberFilter(nextFilter);
    // Debounce: refetch after user stops typing/selecting
    clearTimeout((window as any).__memberFilterTimer);
    (window as any).__memberFilterTimer = setTimeout(async () => {
      await fetchMembers(nextFilter.name, nextFilter.role_name);
    }, 300);
  };

  const handleDeleteMember = async (member: MemberRoleState) => {
    if (!hasConfirmedDelete && !window.confirm(`Are you sure you want to delete "${member.name || 'this member'}"? This action cannot be undone.`)) {
      return;
    }
    setHasConfirmedDelete(true);

    if (member.isNew) {
      setMembers(prev => prev.filter(m => m.id !== member.id));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await deleteWorshipMember(member.id);
      if (result.success) {
        fetchMembers(memberFilter.name, memberFilter.role_name);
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
        fetchMembers(memberFilter.name, memberFilter.role_name);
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

      <section className="roles-section" style={{ padding: '1.5rem', backgroundColor: '#f9f9f9', borderRadius: '8px', border: '1px solid #eee', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Roles:</h3>
          <button
            className="btn-secondary"
            style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
            onClick={() => {
              if (isRolesExpanded) {
                // Discard unsaved changes by resetting from official roles state
                setRolesToEdit(JSON.parse(JSON.stringify(roles)));
                setRolesError(null);
              }
              setIsRolesExpanded(!isRolesExpanded);
            }}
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
          <div style={{ marginTop: '0.5rem', overflowX: 'auto', maxHeight: '60vh', overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', backgroundColor: '#fff' }}>
            {rolesError && <p className="error-message">{rolesError}</p>}
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #333' }}>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 1 }}>Role Name</th>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 1 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rolesToEdit.length === 0 ? (
                  <tr>
                    <td colSpan={2} style={{ padding: '0.75rem', textAlign: 'left', color: '#666' }}>No roles found.</td>
                  </tr>
                ) : (
                  rolesToEdit.map((role, index) => (
                    <tr key={role.id} style={{ borderBottom: '1px solid #e0e0e0', backgroundColor: role.id < 0 ? '#c8d0ff' : (index % 2 === 0 ? '#ffffff' : '#fafafa') }}>
                      <td style={{ padding: '0.75rem' }}>
                        <input
                          className="member-role-select"
                          type="text"
                          value={role.name}
                          onChange={(e) => handleRoleNameChange(role.id, e.target.value)}
                          placeholder="Role Name"
                          disabled={savingRoles}
                          style={{ width: '100%', boxSizing: 'border-box' }}
                          aria-label={`Role name for row ${role.id}`}
                        />
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'left' }}>
                        <button
                          className="delete-role-btn"
                          onClick={() => handleDeleteRole(role.id)}
                          disabled={savingRoles}
                          title="Delete role"
                          aria-label={`Delete role ${role.name}`}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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

      <section className="members-section" style={{ padding: '1.5rem', backgroundColor: '#f9f9f9', borderRadius: '8px', border: '1px solid #eee', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Members:</h3>
          <button
            className="btn-secondary"
            style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
            onClick={() => {
              if (isMembersExpanded) {
                // Reset members state by refetching with current filters
                fetchMembers(memberFilter.name, memberFilter.role_name);
                setError(null);
              }
              setIsMembersExpanded(!isMembersExpanded);
            }}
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
            ) : (
              <div style={{ marginTop: '0.5rem', overflowX: 'auto', maxHeight: '60vh', overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', backgroundColor: '#fff' }}>
                {error && <p className="error-message">Error: {error}</p>}
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #333' }}>
                      <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Name</th>
                      <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Role</th>
                      <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Action</th>
                    </tr>
                    <tr className="table-filter-row" style={{ borderBottom: '2px solid #333' }}>
                      <td style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1 }}>
                        <input
                          className="member-edit-input"
                          type="text"
                          placeholder="Filter by name..."
                          value={memberFilter.name}
                          onChange={(e) => handleMemberFilterChange('name', e.target.value)}
                          style={{ width: '100%', boxSizing: 'border-box' }}
                        />
                      </td>
                      <td style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1 }}>
                        <input
                          className="member-edit-input"
                          type="text"
                          placeholder="Filter by role name..."
                          value={memberFilter.role_name}
                          onChange={(e) => handleMemberFilterChange('role_name', e.target.value)}
                          style={{ width: '100%', boxSizing: 'border-box' }}
                        />
                      </td>
                      <td style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1 }}></td>
                    </tr>
                  </thead>
                  <tbody>
                    {members.length === 0 ? (
                      <tr>
                        <td colSpan={3} style={{ padding: '0.75rem', textAlign: 'left', color: '#666' }}>No members found.</td>
                      </tr>
                    ) : (
                      members.map((member, index) => (
                        <tr key={member.id} style={{ borderBottom: '1px solid #e0e0e0', backgroundColor: member.isNew ? '#c8d0ff' : (index % 2 === 0 ? '#ffffff' : '#fafafa') }}>
                          <td style={{ padding: '0.75rem' }}>
                            <input
                              className="member-edit-input"
                              value={member.name}
                              disabled={saving}
                              aria-label={`Name for member ${member.id}`}
                              onChange={(e) => handleNameChange(member.id, e.target.value)}
                              style={{ width: '100%', boxSizing: 'border-box' }}
                            />
                          </td>
                          <td style={{ padding: '0.75rem' }}>
                            <select
                              className="member-role-select"
                              aria-label={`Role for ${member.name}`}
                              value={member.roleId ?? ''}
                              disabled={saving}
                              onChange={(e) => handleRoleChange(member.id, e.target.value ? Number(e.target.value) : null)}
                              style={{ width: '100%', boxSizing: 'border-box' }}
                            >
                              <option value="">-- No role --</option>
                              {roles.map(role => (
                                <option key={role.id} value={role.id}>
                                  {role.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td style={{ padding: '0.75rem', textAlign: 'left' }}>
                            <button
                              className="delete-member-btn"
                              onClick={() => handleDeleteMember(member)}
                              disabled={saving}
                              title="Delete member"
                              aria-label={`Delete member ${member.name}`}
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      <section className="teams-section" style={{ padding: '1.5rem', backgroundColor: '#f9f9f9', borderRadius: '8px', border: '1px solid #eee', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Teams:</h3>
          <button
            className="btn-secondary"
            style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
            onClick={() => {
              if (isTeamsExpanded) {
                // Discard unsaved changes by resetting from official teams state
                setTeamsToEdit(JSON.parse(JSON.stringify(teams)));
                setTeamsError(null);
              }
              setIsTeamsExpanded(!isTeamsExpanded);
            }}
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
          <div style={{ marginTop: '0.5rem', overflowX: 'auto', maxHeight: '60vh', overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', backgroundColor: '#fff' }}>
            {teamsError && <p className="error-message">{teamsError}</p>}
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #333' }}>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 1 }}>Team Name</th>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 1 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {teamsToEdit.length === 0 ? (
                  <tr>
                    <td colSpan={2} style={{ padding: '0.75rem', textAlign: 'left', color: '#666' }}>No teams found.</td>
                  </tr>
                ) : (
                  teamsToEdit.map((team, index) => (
                    <tr key={team.id} style={{ borderBottom: '1px solid #e0e0e0', backgroundColor: team.id < 0 ? '#c8d0ff' : (index % 2 === 0 ? '#ffffff' : '#fafafa') }}>
                      <td style={{ padding: '0.75rem' }}>
                        <input
                          className="member-role-select"
                          type="text"
                          value={team.name}
                          onChange={(e) => handleTeamNameChange(team.id, e.target.value)}
                          placeholder="Team Name"
                          disabled={savingTeams}
                          style={{ width: '100%', boxSizing: 'border-box' }}
                          aria-label={`Team name for row ${team.id}`}
                        />
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'left' }}>
                        <button
                          className="delete-role-btn"
                          onClick={() => handleDeleteTeam(team.id)}
                          disabled={savingTeams}
                          title="Delete team"
                          aria-label={`Delete team ${team.name}`}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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
      
      <section className="team-members-section" style={{ padding: '1.5rem', backgroundColor: '#f9f9f9', borderRadius: '8px', border: '1px solid #eee', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Team Members:</h3>
          <button
            className="btn-secondary"
            style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
            onClick={() => {
              if (isTeamMembersExpanded) {
                // Reset everything on collapse
                handleClearTeamMemberFilters();
                setTeamMembersError(null);
              }
              setIsTeamMembersExpanded(!isTeamMembersExpanded);
            }}
          >
            {isTeamMembersExpanded ? 'Collapse' : 'Expand'}
          </button>
          {isTeamMembersExpanded && (
            <>
              <button
                className="btn-secondary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleAddTeamMember}
                disabled={savingTeamMembers || loading}
              >
                Add
              </button>
              <button
                className="btn-primary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={handleSaveTeamMembers}
                disabled={savingTeamMembers || loading}
              >
                {savingTeamMembers ? 'Saving...' : 'Save Changes'}
              </button>
            </>
          )}
        </div>

        {isTeamMembersExpanded ? (
          <div style={{ marginTop: '0.5rem', overflowX: 'auto', maxHeight: '60vh', overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', backgroundColor: '#fff' }}>
            {teamMembersError && <p className="error-message">{teamMembersError}</p>}
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #333' }}>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Team</th>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Member</th>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Role</th>
                  <th style={{ textAlign: 'left', padding: '0.75rem', color: '#333', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Action</th>
                </tr>
                <tr className="table-filter-row" style={{ borderBottom: '2px solid #333' }}>
                  <td style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1 }}>
                    <select
                      className="member-role-select"
                      style={{ width: '100%', boxSizing: 'border-box' }}
                      value={teamMemberFilter.team_id}
                      onChange={(e) => handleTeamMemberFilterChange('team_id', e.target.value)}
                    >
                      <option value="">-- All teams --</option>
                      {teams.map(team => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1 }}>
                    <input
                      className="member-role-select"
                      style={{ width: '100%', boxSizing: 'border-box' }}
                      type="text"
                      placeholder="Filter by member name..."
                      value={teamMemberFilter.member_name}
                      onChange={(e) => handleTeamMemberFilterChange('member_name', e.target.value)}
                    />
                  </td>
                  <td style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1 }}>
                    <input
                      className="member-role-select"
                      style={{ width: '100%', boxSizing: 'border-box' }}
                      type="text"
                      placeholder="Filter by role name..."
                      value={teamMemberFilter.role_name}
                      onChange={(e) => handleTeamMemberFilterChange('role_name', e.target.value)}
                    />
                  </td>
                  <td style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1 }}></td>
                </tr>
              </thead>
              <tbody>
                {teamMemberDrafts.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: '0.75rem', textAlign: 'left', color: '#666' }}>No team members found.</td>
                  </tr>
                ) : (
                  teamMemberDrafts.map((draft, index) => (
                    <tr key={draft.id} style={{ borderBottom: '1px solid #e0e0e0', backgroundColor: draft.isNew ? '#c8d0ff' : (index % 2 === 0 ? '#ffffff' : '#fafafa') }}>
                      <td style={{ padding: '0.75rem' }}>
                        <select
                          className="member-role-select"
                          aria-label={`Team for row ${draft.id}`}
                          value={draft.team_id || ''}
                          disabled={savingTeamMembers}
                          onChange={(e) => handleTeamMemberSelectionChange(draft.id, 'team_id', e.target.value)}
                        >
                          <option value="">-- Select team --</option>
                          {teams.map(team => (
                            <option key={team.id} value={team.id}>
                              {team.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <select
                          className="member-role-select"
                          aria-label={`Member for row ${draft.id}`}
                          value={draft.member_id || ''}
                          disabled={savingTeamMembers}
                          onChange={(e) => handleTeamMemberSelectionChange(draft.id, 'member_id', e.target.value)}
                        >
                          <option value="">-- Select member --</option>
                          {members.map(member => (
                            <option key={member.id} value={member.id}>
                              {member.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <select
                          className="member-role-select"
                          aria-label={`Role for row ${draft.id}`}
                          value={draft.role_id ?? ''}
                          disabled={savingTeamMembers}
                          onChange={(e) => handleTeamMemberRoleChange(draft.id, e.target.value)}
                        >
                          <option value="">-- No role --</option>
                          {roles.map(role => (
                            <option key={role.id} value={role.id}>
                              {role.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'left' }}>
                        <button
                          className="delete-member-btn"
                          onClick={() => handleDeleteTeamMemberRow(draft)}
                          disabled={savingTeamMembers}
                          title="Delete team member"
                          aria-label={`Delete team member row ${draft.id}`}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ marginTop: '0.5rem', textAlign: 'left' }}>
            {loading ? (
              <span>Loading team members...</span>
            ) : teamMembersError ? (
              <span className="error-message">Error: {teamMembersError}</span>
            ) : teamMembers.length === 0 ? (
              <span>No team members found.</span>
            ) : (
              <>
                {(() => {
                  const teamMemberMap = new Map<string, string[]>();
                  teamMembers.forEach((tm) => {
                    const teamName =
                      tm.team_name ?? getTeamName(tm.team_id) ?? 'Unknown Team';
                    const memberName =
                      tm.member_name ?? getMemberName(tm.member_id) ?? 'Unknown Member';
                    if (!teamMemberMap.has(teamName)) {
                      teamMemberMap.set(teamName, []);
                    }
                    teamMemberMap.get(teamName)!.push(memberName);
                  });
                  return Array.from(teamMemberMap.entries()).map(
                    ([teamName, members]) => (
                      <div key={teamName} style={{ marginBottom: '0.25rem' }}>
                        {teamName}: {members.join(', ')}
                      </div>
                    )
                  );
                })()}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default TeamManagement;

