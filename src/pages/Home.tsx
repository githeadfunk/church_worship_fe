import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { decodeAccessToken } from '../services/auth';
import { getAccessToken, getWorships, setAccessTokenProvider, Worship, WorshipParticipant, createWorship, getWorshipMembers, getWorshipRoles, WorshipMember, WorshipRole, WorshipTeam, getWorshipTeams, getWorshipTeamMembers, createWorshipParticipant, getWorshipParticipants, deleteWorshipParticipant, updateWorship } from '../services/api';


type ValuePiece = Date | null;
type Value = ValuePiece | [ValuePiece, ValuePiece];

interface WorshipEvent {
  id: number;
  title: string;
  time: string;
  date?: string;
}

interface LocalParticipant {
  id: number;
  serverId?: number;
  memberId: number | null;
  roleId: number | null;
}

const Home = () => {
  const { isAuthenticated, loginWithRedirect, getAccessTokenSilently } = useAuth0();
  const [currentDate] = useState<Value>(new Date());
  const [viewDate, setViewDate] = useState<Value>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [events, setEvents] = useState<WorshipEvent[]>([]);
  const [showModal, setShowModal] = useState(false);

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

  const [worships, setWorships] = useState<Worship[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingWorshipId, setEditingWorshipId] = useState<number | null>(null);
  const [participantsByWorshipId, setParticipantsByWorshipId] = useState<
    Record<number, WorshipParticipant[]>
  >({});

   const eventsByDate = useMemo(() => {
    return events.reduce<Record<string, WorshipEvent[]>>((acc, event) => {
      if (!event.date) return acc;
      if (!acc[event.date]) {
        acc[event.date] = [];
      }
      acc[event.date].push(event);
      return acc;
    }, {});
  }, [events]);

  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const worshipsForSelectedDate = useMemo(() => {
    if (!selectedDate) return [];
    const target = formatDate(selectedDate);
    return worships.filter((w) => {
      const d = w.worship_date.split(' ')[0];
      return d === target;
    });
  }, [worships, selectedDate]);

  // Configure the API token provider once so api calls attach the Bearer token automatically
  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
  }, [getAccessTokenSilently]);

  const handleDateChange = (selected: any) => {
    setViewDate(selected);
    if (selected instanceof Date) {
      setSelectedDate(selected);
    }
  };

  // Normalize the calendar value to a single Date (first element if it's a range)
  const getSelectedDate = (): Date | null => {
    if (!viewDate) return null;
    if (Array.isArray(viewDate)) return viewDate[0] ?? null;
    return viewDate;
  };

  const selectedMonthDate = getSelectedDate();

  // Today's date (fixed, never changes) for green highlight on calendar
  const todayDateString = currentDate instanceof Date ? formatDate(currentDate) : null;

  // Selected date string for purple highlight on calendar
  const selectedDateString = selectedDate ? formatDate(selectedDate) : null;

  const worshipTimes: string[] = [];
  for (let hour = 8; hour <= 22; hour++) {
    const hourString = hour.toString().padStart(2, '0');
    worshipTimes.push(`${hourString}:00`);
    if (hour < 22) {
      worshipTimes.push(`${hourString}:30`);
    }
  }

  const loadWorships = async () => {
    if (!isAuthenticated || !selectedMonthDate) {
      console.log('Skipping loadWorships: authenticated=', isAuthenticated, 'date=', selectedMonthDate);
      return;
    }

    const month = selectedMonthDate.getMonth() + 1; // January = 1, December = 12
    const year = selectedMonthDate.getFullYear();   // e.g. 2026

    try {
      setLoading(true);
      const result = await getWorships(month, year);
      console.log('Worships API result:', result);
      if (result.success) {
        const items = Array.isArray(result.data.worship) ? result.data.worship : [];
        setWorships(items);
        const mappedEvents: WorshipEvent[] = items.map((w: Worship) => ({
          id: w.id,
          title: w.name,
          time: w.worship_date.split(" ")[1] || '',
          date: w.worship_date.split(" ")[0],
        }));
        setEvents(mappedEvents);
        console.log('Worships loaded:', items, 'events mapped:', mappedEvents);
      } else {
        console.error('Failed to load worships:', result.error);
        setWorships([]);
        setEvents([]);
      }
    } catch (error) {
      console.error('Error loading worships:', error);
      setWorships([]);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    console.log('Effect running: date=', selectedMonthDate);
    loadWorships();
  }, [isAuthenticated, selectedMonthDate]);

  useEffect(() => {
    if (showModal) {
      setWorshipError({});
      setShowParticipantsTable(false);
      setParticipantsError(null);
      if (!editingWorshipId) {
        setWorshipName('');
        setWorshipTime('');
        setWorshipLocation('');
        setParticipants([]);
      }
      fetchMembersAndRoles();
      if (editingWorshipId) {
        loadParticipantsForEdit(editingWorshipId);
      }
    }
  }, [showModal, editingWorshipId]);

  const fetchMembersAndRoles = async () => {
    membersLoadAttempted.current = true;
    setParticipantsLoading(true);
    setParticipantsError(null);
    try {
      // Load members and roles independently so one failure doesn't block the other.
      // Teams is optional for participant display.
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
        // Teams is optional; don't block member/role loading on it
        console.error('Failed to load teams:', teamsErr);
      }
    } catch (err) {
      setParticipantsError('An unexpected error occurred while loading members and roles.');
      console.error(err);
    } finally {
      setParticipantsLoading(false);
    }
  };

  const loadWorshipParticipants = async (worshipId: number) => {
    // Ensure members/roles are loaded so participant names can be resolved
    if (members.length === 0 || roles.length === 0) {
      membersLoadAttempted.current = true;
      await fetchMembersAndRoles();
    }
    const result = await getWorshipParticipants(worshipId);
    if (result.success) {
      setParticipantsByWorshipId((prev) => ({
        ...prev,
        [worshipId]: result.data.participants || [],
      }));
    }
  };

  const loadParticipantsForEdit = async (worshipId: number) => {
    const result = await getWorshipParticipants(worshipId);
    if (result.success) {
      const list = result.data.participants || [];
      setParticipants(
        list.map((p, index) => ({
          id: -index - 1,
          serverId: p.id,
          memberId: p.member_id,
          roleId: p.role_id ?? null,
        }))
      );
      setShowParticipantsTable(true);
    }
  };

  const handleEditWorship = (worship: Worship) => {
    const [datePart, timePart] = worship.worship_date.split(' ');
    setSelectedDate(new Date(`${datePart}T00:00:00`));
    setWorshipName(worship.name);
    setWorshipTime((timePart ?? '').slice(0, 5));
    setWorshipLocation(worship.location || '');
    setEditingWorshipId(worship.id);
    setShowModal(true);
  };

  const handleUpdateWorship = async (
    id: number,
    name: string,
    time: string
  ) => {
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
        // Remove existing participants, then recreate from the form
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
        loadWorships();
        // Refresh participants cache for this worship so the details section reloads them
        setParticipantsByWorshipId((prev) => {
          const { [id]: _removed, ...rest } = prev;
          return rest;
        });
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

  // Load members/roles when viewing a date that has worships (to show participant names in details)
  useEffect(() => {
    if (
      worshipsForSelectedDate.length > 0 &&
      members.length === 0 &&
      !membersLoadAttempted.current
    ) {
      membersLoadAttempted.current = true;
      fetchMembersAndRoles();
    }
  }, [worshipsForSelectedDate, members.length]);

  // Load participants for each worship shown in the details section
  useEffect(() => {
    const toLoad = worshipsForSelectedDate.filter(
      (w) => !(w.id in participantsByWorshipId)
    );
    toLoad.forEach((w) => loadWorshipParticipants(w.id));
  }, [worshipsForSelectedDate, participantsByWorshipId]);

  const goToPreviousMonth = () => {
    if (!selectedMonthDate) return;
    const prev = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() - 1, 1);
    console.log('Going to previous month:', prev);
    setViewDate(prev);
  };

  const goToNextMonth = () => {
    if (!selectedMonthDate) return;
    const next = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() + 1, 1);
    console.log('Going to next month:', next);
    setViewDate(next);
  };

  const handleShowToken = async () => {
    try {
      const token = await getAccessToken();
      console.log('Raw Access Token:', token);

      const decoded = decodeAccessToken(token);
      if (decoded) {
        console.log('Decoded Access Token:', decoded);
        alert('Check the console for raw and decoded token!');
      } else {
        console.warn('Token is opaque and cannot be decoded as JWT');
        alert('Access Token logged (Note: Token is opaque and cannot be decoded as JWT)');
      }
    } catch (error) {
      console.error('Error fetching access token:', error);
    }
  };

  const handleSaveWorship = async (name: string, time: string) => {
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
        console.log('Worship added successfully:', result.data);
        const worshipId = result.data?.id || result.data?.worship?.id;

        // Create worship participants if any
        if (worshipId && participants.length > 0) {
          for (const p of participants) {
            if (!p.memberId) continue; // skip rows without a member

            const participantPayload: { worship_id: number; member_id: number; role_id?: number } = {
              worship_id: worshipId,
              member_id: p.memberId,
            };
            if (p.roleId) {
              participantPayload.role_id = p.roleId;
            }

            const participantResult = await createWorshipParticipant(participantPayload);
            if (!participantResult.success) {
              console.error('Failed to add worship participant:', participantResult.error);
            }
          }
        }

        loadWorships(); // Refresh the list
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
    setShowModal(false);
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
          id: Date.now() + Math.random(), // Ensure unique ID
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

  return (
    <div className="page home-page">
      <div className="calendar-section">
        <div className="calendar-container">
          <div className="calendar-header">
            <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#646cff' }}>📅 Worship Calendar</h2>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem', color: '#aaa' }}>
              Select a date to add worship service
            </p>
          </div>
          <Calendar
            view="month"
            onChange={handleDateChange}
            value={viewDate}
            activeStartDate={selectedMonthDate || undefined}
            onActiveStartDateChange={({ activeStartDate, view }) => {
              if (view === 'month' && activeStartDate) {
                setViewDate(activeStartDate);
              }
            }}
            prevLabel="‹"
            nextLabel="›"
            prev2Label={null} // hides the "«" jump-by-year button if you only want month arrows
            next2Label={null} // hides the "»" jump-by-year button
            navigationLabel={({ date }) =>
              date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
            }
            tileClassName={({ date: d, view }) => {
              if (view === 'month') {
                const tileDate = formatDate(d);
                if (tileDate === selectedDateString) {
                  return 'is-selected';
                }
                if (tileDate === todayDateString) {
                  return 'is-today';
                }
              }
              return '';
            }}
            tileContent={({ date: d, view }) => {
              if (view !== 'month') return null;

              const dayEvents = eventsByDate[formatDate(d)];
              if (!dayEvents || dayEvents.length === 0) return null;

              return (
                <div className="tile-events">
                  {dayEvents.map((ev) => (
                    <div key={ev.id} className="tile-event-item">
                      <span className="tile-event-time">{ev.time.slice(0, 5)}</span>{' '}
                      <span className="tile-event-title">{ev.title}</span>
                    </div>
                  ))}
                </div>
              );
            }}
          />
        </div>

        {selectedDate && (
          <div style={{ marginTop: '1rem', textAlign: 'center' }}>
            <p className="selected-date">
              Selected date: {selectedDate.toDateString()}
            </p>
            <button className="add-worship-btn" onClick={() => setShowModal(true)}>
              Add worship
            </button>
            {worshipsForSelectedDate.length > 0 && (
              <div className="worships-details">
                <h3
                  style={{
                    margin: '0.5rem 0 0.25rem',
                    fontSize: '1rem',
                    color: '#646cff',
                  }}
                >
                  Worships on {selectedDate?.toDateString()}
                </h3>
                {worshipsForSelectedDate.map((worship) => {
                  const dayParticipants =
                    participantsByWorshipId[worship.id] || [];
                    console.log('Rendering worship:', worship, 'participants:', dayParticipants);
                    console.log('Members:', members, 'Roles:', roles);
                  const participantNames = dayParticipants
                    .map((p) => {
                      const member = members.find((m) => String(m.id) === String(p.member_id));
                      if (!member) {
                        // If members haven't been loaded yet, don't show "Unknown member" prematurely
                        if (!membersLoadAttempted.current) {
                          return 'Loading members...';
                        }
                        return 'Unknown member';
                      }
                      const role = roles.find((r) => String(r.id) === String(p.role_id));
                      return `${member.name}${role ? ` (${role.name})` : ''}`;
                    })
                    .join(', ');
                  const time = (worship.worship_date.split(' ')[1] || '').slice(
                    0,
                    5
                  );
                  const location = worship.location || '';
                  let text = 'Worship event: ' + worship.name + ', ' + time;
                  if (location) {
                    text += ', at ' + location;
                  }
                  if (participantNames) {
                    text += ', participants are: ' + participantNames;
                  }
                  return (
                    <div
                      key={worship.id}
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '0.5rem',
                        marginBottom: '0.75rem',
                        fontSize: '1.05rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          color: '#213547',
                          fontWeight: '600',
                          fontSize: '1.05rem',
                        }}
                      >
                        {text}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleEditWorship(worship)}
                        className="btn-primary"
                        style={{
                          padding: '0.35rem 0.8rem',
                          fontSize: '0.9rem',
                          fontWeight: '600',
                          flex: '0 0 auto',
                        }}
                      >
                        Edit
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            {selectedDate && worshipsForSelectedDate.length === 0 && (
              <p
                style={{
                  marginTop: '0.5rem',
                  color: '#888',
                  fontSize: '0.9rem',
                }}
              >
                No worship services on {selectedDate.toDateString()}.
              </p>
            )}
            {showModal && (
              <div className="add-worship-form">
                <h3>
                  {editingWorshipId
                    ? 'Edit worship'
                    : `Add worship on ${selectedDate?.toDateString()}`}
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
                    <label htmlFor="participants" style={{ margin: 0, fontSize: '0.9rem', color: '#aaa', fontWeight: '500' }}>Participants:</label>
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
                    onClick={() => {
                      setWorshipName('');
                      setWorshipTime('');
                      setWorshipError({});
                      setEditingWorshipId(null);
                      setParticipants([]);
                      setShowModal(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button type="button" className="btn-primary" onClick={handleAddWorshipSave}>
                    {editingWorshipId ? 'Update' : 'Save'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* {!isAuthenticated ? (
        <div className="hero-section">
          <p>Please log in to access your profile and see protected content.</p>
          <button className="btn-primary" onClick={() => loginWithRedirect()}>
            Get Started
          </button>
        </div>
      ) : (
        <div className="hero-section">
          <p>You are logged in! You can now visit your profile.</p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '1rem' }}>
            <button className="btn-primary" onClick={() => window.location.href = '/profile'}>
              Go to Profile
            </button>
            <button className="btn-secondary" onClick={handleShowToken}>
              Show & Decode Access Token
            </button>
          </div>

          {loading && <p>Loading worships...</p>}

          {!loading && worships.length > 0 && (
            <div style={{ marginTop: '1.5rem' }}>
              <h3>Worship Services</h3>
              <ul style={{ paddingLeft: '1rem', color: '#ccc' }}>
                {worships.map((w) => (
                  <li key={w.id} style={{ marginBottom: '0.5rem' }}>
                    {w.title} — {w.time}{w.date ? ` (${w.date})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && worships.length === 0 && (
            <p style={{ marginTop: '1rem', color: '#888' }}>No worship services found.</p>
          )}
        </div>
      )} */}
    </div>
  );
};

export default Home;
