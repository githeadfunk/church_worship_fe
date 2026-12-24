import { useState, useEffect, useRef } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { useNavigate, useLocation, useParams } from 'react-router';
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
  getWorship,
  getSongs,
  Song,
   UPLOAD_API_BASE,
   SongUploadFile,

} from '../services/api';

interface LocalParticipant {
  id: number;
  serverId?: number;
  memberId: number | null;
  roleId: number | null;
}

interface LocalSong {
  id: number;
  serverId?: number;
  songId: number | null;
  songName?: string;
  pattern: string;
  note?: string;
  participants: LocalParticipant[];
  showTeamMenu?: boolean;
}

const formatDate = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getFileUrl = (key: string) => `${UPLOAD_API_BASE}/files/${encodeURIComponent(key)}`;

const WorshipForm = () => {
  const { isAuthenticated, getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();
  const location = useLocation();

  const params = useParams();
  const routeWorshipId = params.id ? Number(params.id) : null;

  const locationState = location.state as {
    selectedDate?: Date | null;
  } | undefined;

  const [fetchedWorship, setFetchedWorship] = useState<Worship | null>(null);
  const worshipToEdit = fetchedWorship;

  const isEditing = !!routeWorshipId;
  const initialSelectedDate = locationState?.selectedDate ?? (worshipToEdit ? new Date(`${worshipToEdit.worship_date.split(' ')[0]}T00:00:00`) : null);

  const [worshipName, setWorshipName] = useState('');
  const [worshipTime, setWorshipTime] = useState('');
  const [worshipLocation, setWorshipLocation] = useState('');
  const [worshipNote, setWorshipNote] = useState('');
  const [worshipError, setWorshipError] = useState<{ name?: string; time?: string }>({});

  const [songs, setSongs] = useState<Song[]>([]);
  const [worshipSongs, setWorshipSongs] = useState<LocalSong[]>([]);
  const [showSongsTable, setShowSongsTable] = useState(false);
  const [songsLoading, setSongsLoading] = useState(false);
  const [songError, setSongError] = useState<string | null>(null);

  const [members, setMembers] = useState<WorshipMember[]>([]);
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [teams, setTeams] = useState<WorshipTeam[]>([]);
  const membersLoadAttempted = useRef(false);
  const [showTeamsMenu, setShowTeamsMenu] = useState(false);
  const [participants, setParticipants] = useState<LocalParticipant[]>([]);
  const [showParticipantsTable, setShowParticipantsTable] = useState(false);
  const [participantsError, setParticipantsError] = useState<string | null>(null);
  const [participantsLoading, setParticipantsLoading] = useState(false);

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
  }, [getAccessTokenSilently]);

  useEffect(() => {
    if (routeWorshipId) {
      (async () => {
        try {
          const result = await getWorship(routeWorshipId);
          if (result.success) {
            if (result.data) {
              setFetchedWorship(result.data);
            }
          } else {
            console.error('Failed to load worship:', result.error);
          }
        } catch (e) {
          console.error('Failed to load worship:', e);
        }
      })();
    } else {
      setFetchedWorship(null);
    }
  }, [routeWorshipId]);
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
    if (!isAuthenticated) return;
    if (routeWorshipId && !fetchedWorship) {
      return;
    }

    setWorshipError({});
    setShowParticipantsTable(false);
    setParticipantsError(null);
    setShowSongsTable(false);
    setSongError(null);

    if (worshipToEdit) {
      const [datePart, timePart] = worshipToEdit.worship_date.split(' ');
      setWorshipName(worshipToEdit.name);
      setWorshipTime((timePart ?? '').slice(0, 5));
      setWorshipLocation(worshipToEdit.location || '');
      setWorshipNote(worshipToEdit.note || '');
      setEditingWorshipId(worshipToEdit.id);
      // Load songs and their participants from the worship detail
      if (Array.isArray(worshipToEdit.songs) && worshipToEdit.songs.length > 0) {
        setWorshipSongs(
          worshipToEdit.songs.map((s, index) => ({
            id: -index - 1,
            serverId: s.song_id ?? (s as any).id ?? undefined,
            songId: s.song_id ?? (s as any).id ?? null,
            songName: s.name || s.song_name || s.title || undefined,
            pattern: s.pattern || '',
            note: s.note || '',
            participants: (s.participants || []).map((p, pIndex) => ({
              id: -pIndex - 1,
              serverId: undefined,
              memberId: p.member_id ?? null,
              roleId: p.role_id ?? null,
            })),
            showTeamMenu: false,
          }))
        );
        setShowSongsTable(true);
      } else {
        setWorshipSongs([]);
      }
      fetchMembersAndRoles();
      loadParticipantsForEdit(worshipToEdit.id);
    } else {
      setWorshipName('');
      setWorshipTime('');
      setWorshipLocation('');
      setWorshipNote('');
      setEditingWorshipId(null);
      setParticipants([]);
      setWorshipSongs([]);
      fetchMembersAndRoles();
    }
    fetchSongs();
  }, [isAuthenticated, routeWorshipId, fetchedWorship]);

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

  const fetchSongs = async () => {
    setSongsLoading(true);
    setSongError(null);
    try {
      const result = await getSongs();
      if (result.success) {
        setSongs(result.data.songs || []);
      } else {
        setSongError(result.error.message || 'Failed to load songs');
      }
    } catch (err) {
      setSongError('An unexpected error occurred while loading songs.');
      console.error(err);
    } finally {
      setSongsLoading(false);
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

    const payload: { name: string; worship_date: string; location?: string; note?: string; songs?: { song_id?: number; name: string; pattern?: string; note?: string; participants?: { member_id: number | null; role_id: number | null }[] }[] } = {
      name,
      worship_date: worshipDateString,
      note: worshipNote.trim(),
    };
    if (worshipLocation.trim()) {
      payload.location = worshipLocation.trim();
    }
    if (worshipSongs.length > 0) {
      payload.songs = worshipSongs.map((s) => {
        const song = songs.find((sg) => sg.id === s.songId);
        const songName = song ? song.name : (s.songName || 'Unknown Song');
        const songPattern = s.pattern || (song ? song.pattern : '') || '';
        const songNote = (s.note || '').trim();
        const participants = s.participants
          .filter((p) => p.memberId != null)
          .map((p) => ({
            member_id: p.memberId,
            role_id: p.roleId,
          }));
        return {
          song_id: s.songId ?? undefined,
          name: songName,
          pattern: songPattern,
          note: songNote,
          participants: participants,
        };
      });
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

    const payload: { name: string; worship_date: string; location?: string; note?: string; songs?: { song_id?: number; name: string; pattern?: string; note?: string; participants?: { member_id: number | null; role_id: number | null }[] }[] } = {
      name,
      worship_date: worshipDateString,
      note: worshipNote.trim(),
    };
    if (worshipLocation.trim()) {
      payload.location = worshipLocation.trim();
    }
  if (worshipSongs.length > 0) {
    payload.songs = worshipSongs.map((s) => {
      const song = songs.find((sg) => sg.id === s.songId);
      const songName = song ? song.name : (s.songName || 'Unknown Song');
      const songPattern = s.pattern || (song ? song.pattern : '') || '';
      const songNote = (s.note || '').trim();
      
      const participants = s.participants
        .filter((p) => p.memberId != null)
        .map((p) => {
        return {
          member_id: p.memberId,
          role_id: p.roleId,
        };
      });

      return {
        song_id: s.songId ?? undefined,
        name: songName,
        pattern: songPattern,
        note: songNote,
        participants: participants,
      };
    });
  }



    try {
      setLoading(true);
      const result = await createWorship(payload);
      if (result.success) {
        const worshipId = result.data?.id || result.data?.worship?.id;
         if (worshipId) {
           navigate(`/worship-form/edit/${worshipId}`);
         } else {
           console.warn('Create worship succeeded but no id returned; navigating home.');
           navigate('/');
         }


        // Participants are now per-song and managed locally (no backend API
        // for song-participant associations yet). We keep them in local state.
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

  const handleToggleSongs = () => {
    setShowSongsTable((prev) => !prev);
  };

  const handleAddSongRow = () => {
    setWorshipSongs((prev) => [
      { id: Date.now() + Math.random(), songId: null, pattern: '', note: '', participants: [] },
      ...prev,
    ]);
  };

  const handleSongChange = (id: number, songId: number | null) => {
    setWorshipSongs((prev) =>
      prev.map((s) => {
        const song = songs.find((sg) => sg.id === songId);
        const pattern = song?.pattern ?? '';
        return s.id === id ? { ...s, songId, songName: song?.name ?? s.songName, pattern, note: s.note || '', participants: [] } : s;
      })
    );
  };

  const handleDeleteSongRow = (id: number) => {
    setWorshipSongs((prev) => prev.filter((s) => s.id !== id));
  };

  const handleRemoveAllSongs = () => {
    setWorshipSongs([]);
    setShowSongsTable(false);
  };

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (index: number) => {
    if (draggedIndex === null || draggedIndex === index) {
      setDraggedIndex(null);
      return;
    }

    const updatedSongs = [...worshipSongs];
    const draggedItem = updatedSongs[draggedIndex];
    updatedSongs.splice(draggedIndex, 1);
    updatedSongs.splice(index, 0, draggedItem);

    setWorshipSongs(updatedSongs);
    setDraggedIndex(null);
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

  const handleAddTeamMembersToSong = async (songId: number, teamId: number) => {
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
        setWorshipSongs((prev) =>
          prev.map((s) =>
            s.id === songId
              ? { ...s, participants: [...s.participants, ...newParticipants] }
              : s
          )
        );
      } else {
        setParticipantsError(result.error.message || 'Failed to load team members');
      }
    } catch (err) {
      setParticipantsError('An unexpected error occurred while loading team members.');
      console.error(err);
    } finally {
      setParticipantsLoading(false);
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
        <div className="add-worship-form">
          <h3>
            {editingWorshipId ? `Edit worship on ${initialSelectedDate?.toDateString()}` : `Add worship on ${initialSelectedDate?.toDateString()}`}
          </h3>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <div className="field-wrapper" style={{ flex: 1, minWidth: '200px' }}>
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
            <div className="field-wrapper" style={{ flex: 1, minWidth: '150px' }}>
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
            <div className="field-wrapper" style={{ flex: 1, minWidth: '200px' }}>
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
            <div className="field-wrapper" style={{ flex: 1, minWidth: '200px' }}>
              <div className="form-group">
                <label htmlFor="worship-note">Comment:</label>
                <input
                  id="worship-note"
                  type="text"
                  value={worshipNote}
                  onChange={(e) => {
                    setWorshipNote(e.target.value);
                  }}
                  placeholder="Enter comment"
                />
              </div>
            </div>

          </div>
          <div className="field-wrapper">
            <div className="form-group" style={{ justifyContent: 'flex-start' }}>
              <label htmlFor="songs" style={{ margin: 0, fontSize: '0.9rem', color: '#aaa', fontWeight: '500' }}>
                Songs:
              </label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" onClick={handleToggleSongs} disabled={songsLoading}>
                  Manage songs
                </button>
              </div>
              {showSongsTable && (
                <div style={{ marginTop: '0.5rem' }}>
                  <select
                    id="worship-song-add"
                    value=""
                    onChange={(e) => {
                      const songId = e.target.value ? Number(e.target.value) : null;
                      if (songId) {
                        const song = songs.find((sg) => sg.id === songId);
                        setWorshipSongs((prev) => [
                          { id: Date.now() + Math.random(), songId, songName: song?.name, pattern: song?.pattern ?? '', note: '', participants: [] },
                          ...prev,
                        ]);
                      }
                    }}
                    style={{ width: '400px', boxSizing: 'border-box', padding: '0.75rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '1rem' }}
                  >
                    <option value="">-- Add song --</option>
                    {songsLoading ? (
                      <option disabled>Loading songs...</option>
                    ) : songError ? (
                      <option disabled>{songError}</option>
                    ) : (
                      songs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))
                    )}
                  </select>
                  <button type="button" onClick={handleRemoveAllSongs} disabled={songsLoading}>
                    Remove all
                  </button>
                  <div style={{ marginTop: '0.5rem' }}>
                    {songError && <p className="error-message" style={{ padding: '0.5rem', margin: 0 }}>{songError}</p>}
                    {songsLoading && <p style={{ padding: '0.5rem', margin: 0, color: '#666' }}>Loading songs...</p>}
                    {!songsLoading && (
                      <div>
                        {worshipSongs.length === 0 ? (
                          <p style={{ padding: '0.75rem', textAlign: 'center', color: '#666' }}>
                            No songs added.
                          </p>
                        ) : (
                          worshipSongs.map((s, index) => {
                            const song = songs.find((sg) => sg.id === s.songId);
                            const defaultPattern = song?.pattern ?? '';
                            return (
                              <div
                                key={s.id}
                                draggable={worshipSongs.length > 1}
                                onDragStart={(e) => handleDragStart(e, index)}
                                onDragOver={handleDragOver}
                                onDrop={() => handleDrop(index)}
                                style={{
                                  padding: '1rem',
                                  border: '1px solid #e0e0e0',
                                  borderRadius: '10px',
                                  marginBottom: '0.75rem',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  gap: '0.5rem',
                                  backgroundColor: draggedIndex === index ? '#f1f5f9' : '#fff',
                                  boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                                  cursor: worshipSongs.length > 1 ? 'grab' : 'default',
                                  opacity: draggedIndex === index ? 0.5 : 1
                                }}
                              >
                                <div style={{ display: 'flex', width: '100%', maxWidth: '60vw', alignItems: 'center', gap: '0.5rem' }}>
                                  {worshipSongs.length > 1 && (
                                    <div style={{ color: '#94a3b8', cursor: 'grab' }}>
                                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="9" cy="5" r="1" />
                                        <circle cx="9" cy="12" r="1" />
                                        <circle cx="9" cy="19" r="1" />
                                        <circle cx="15" cy="5" r="1" />
                                        <circle cx="15" cy="12" r="1" />
                                        <circle cx="15" cy="19" r="1" />
                                      </svg>
                                    </div>
                                  )}
                                  <span style={{ fontWeight: '500', flex: 1 }}>{song ? song.name : (s.songName || 'Select a song')}</span>
                                </div>
                                 <div style={{ width: '100%', maxWidth: '60vw', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                   <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                     <span style={{ fontSize: '0.8rem', color: '#666', fontWeight: '500' }}>Pattern:</span>
                                     <input
                                       type="text"
                                       value={s.pattern || defaultPattern}
                                       onChange={(e) => setWorshipSongs((prev) =>
                                         prev.map((p) => (p.id === s.id ? { ...p, pattern: e.target.value } : p))
                                       )}
                                       style={{
                                         flex: 1,
                                         padding: '0.25rem 0.5rem',
                                         border: '1px solid #ddd',
                                         borderRadius: '4px',
                                         fontSize: '0.8rem'
                                       }}
                                     />
                                   </div>
                                   <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                     <span style={{ fontSize: '0.8rem', color: '#666', fontWeight: '500' }}>Comment:</span>
                                     <input
                                       type="text"
                                       value={s.note || ''}
                                       onChange={(e) => setWorshipSongs((prev) =>
                                         prev.map((p) => (p.id === s.id ? { ...p, note: e.target.value } : p))
                                       )}
                                       placeholder="Song comment"
                                       style={{
                                         flex: 1,
                                         padding: '0.25rem 0.5rem',
                                         border: '1px solid #ddd',
                                         borderRadius: '4px',
                                         fontSize: '0.8rem'
                                       }}
                                     />
                                   </div>
                                 </div>
                                  {/* Upload files for this song */}
                                  {(() => {
                                    const song = songs.find((sg) => sg.id === s.songId);
                                    const files = song?.upload_files || [];
                                    if (files.length === 0) return null;
                                    return (
                                      <div style={{ width: '100%', maxWidth: '60vw', marginTop: '0.5rem' }}>
                                        <span style={{ fontWeight: 500, fontSize: '0.85rem' }}>Files:</span>
                                        <ul style={{ margin: '0.25rem 0 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem' }}>
                                          {files.map((file) => (
                                            <li key={file.id}>
                                              <a href={getFileUrl(file.file_key || (file as any).key || '')} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'none' }}>
                                                {file.file_name || 'File'}
                                              </a>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    );
                                  })()}

                                {/* Participants section under this song */}
                                <div style={{ width: '100%', maxWidth: '60vw' }}>
                                  <p style={{ fontSize: '1rem', color: '#666', margin: '0.75rem 0 0.5rem 0', fontWeight: '500' }}>
                                    Participants ({s.participants.length})
                                  </p>
                                   <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                     <button type="button" onClick={() => setWorshipSongs((prev) => prev.map((p) => p.id === s.id ? { ...p, participants: [...p.participants, { id: Date.now() + Math.random(), memberId: null, roleId: null }] } : p))} style={{ padding: '0.4rem 0.8rem', background: '#e3f2fd', color: '#1565c0', border: '1px solid #90caf9', borderRadius: '4px', fontSize: '0.9rem', cursor: 'pointer' }}>Add participant</button>
                                     <button type="button" onClick={() => setWorshipSongs((prev) => prev.map((pp) => pp.id === s.id ? { ...pp, showTeamMenu: !pp.showTeamMenu } : pp))} style={{ padding: '0.4rem 0.8rem', background: '#e3f2fd', color: '#1565c0', border: '1px solid #90caf9', borderRadius: '4px', fontSize: '0.9rem', cursor: 'pointer' }}>Add team</button>
                                     {s.showTeamMenu && (
                                       <div style={{ display: 'inline-block', position: 'relative' }}>
                                         {teams.map((team) => (
                                           <button key={team.id} type="button" onClick={() => { handleAddTeamMembersToSong(s.id, team.id); setWorshipSongs((prev) => prev.map((pp) => pp.id === s.id ? { ...pp, showTeamMenu: false } : pp)); }} style={{ display: 'inline-block', padding: '0.4rem 0.8rem', background: '#fff', color: '#333', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem', cursor: 'pointer', marginRight: '0.25rem' }}>{team.name}</button>
                                         ))}
                                       </div>
                                     )}
                                   </div>

                                  {s.participants.map((p) => (
                                    <div
                                      key={p.id}
                                      style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '0.5rem 0',
                                        borderBottom: '1px solid #eee',
                                        fontSize: '1rem'
                                      }}
                                    >
                                        <div style={{ display: 'flex', gap: '0.5rem', flex: 1 }}>
                                          <select
                                            value={p.memberId ?? ''}
                                            onChange={(e) => {
                                              const selectedMemberId = e.target.value ? Number(e.target.value) : null;
                                              const member = members.find(m => m.id === selectedMemberId);
                                              const defaultRoleId = member?.role_id;
                                              setWorshipSongs((prev) =>
                                                prev.map((pp) =>
                                                  pp.id === s.id
                                                    ? {
                                                        ...pp,
                                                        participants: pp.participants.map((ppp) =>
                                                          ppp.id === p.id
                                                            ? { 
                                                                ...ppp, 
                                                                memberId: selectedMemberId,
                                                                roleId: (ppp.roleId === null && defaultRoleId) ? defaultRoleId : ppp.roleId
                                                              }
                                                            : ppp
                                                        ),
                                                      }
                                                    : pp
                                                )
                                              );
                                            }}
                                            style={{ flex: 1, padding: '0.4rem', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
                                          >
                                            <option value="">-- Member --</option>
                                            {members.map((m) => (
                                              <option key={m.id} value={m.id}>
                                                {m.name}
                                              </option>
                                            ))}
                                          </select>
                                          <select
                                            value={p.roleId ?? ''}
                                            onChange={(e) =>
                                              setWorshipSongs((prev) =>
                                                prev.map((pp) =>
                                                  pp.id === s.id
                                                    ? {
                                                        ...pp,
                                                        participants: pp.participants.map((ppp) =>
                                                          ppp.id === p.id
                                                            ? { ...ppp, roleId: e.target.value ? Number(e.target.value) : null }
                                                            : ppp
                                                        ),
                                                      }
                                                    : pp
                                                )
                                              )
                                            }
                                            style={{ flex: 1, padding: '0.4rem', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
                                          >
                                            <option value="">-- Role --</option>
                                            {roles.map((r) => (
                                              <option key={r.id} value={r.id}>
                                                {r.name}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setWorshipSongs((prev) =>
                                              prev.map((pp) =>
                                                pp.id === s.id
                                                  ? {
                                                      ...pp,
                                                      participants: pp.participants.filter(
                                                        (ppp) => ppp.id !== p.id
                                                      ),
                                                    }
                                                  : pp
                                              )
                                            )
                                          }
                                          style={{
                                            marginLeft: '0.5rem',
                                            padding: '0.25rem 0.5rem',
                                            background: '#ffebee',
                                            color: '#c62828',
                                            border: 'none',
                                            borderRadius: '4px',
                                            fontSize: '0.8rem',
                                            cursor: 'pointer'
                                          }}
                                        >
                                          Remove
                                        </button>
                                      </div>
                                    ))}
                                 </div>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteSongRow(s.id)}
                                  style={{
                                    padding: '0.4rem 0.8rem',
                                    background: '#fee2e2',
                                    color: '#c53030',
                                    border: '1px solid #fca5a5',
                                    borderRadius: '4px',
                                    fontSize: '0.9rem',
                                    cursor: 'pointer'
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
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
