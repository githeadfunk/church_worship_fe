import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { useNavigate } from 'react-router';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { decodeAccessToken } from '../services/auth';
import { getAccessToken, getWorships, setAccessTokenProvider, Worship, WorshipParticipant, getWorshipParticipants, getWorshipMembers, getWorshipRoles, WorshipMember, WorshipRole } from '../services/api';

type ValuePiece = Date | null;
type Value = ValuePiece | [ValuePiece, ValuePiece];

interface WorshipEvent {
  id: number;
  title: string;
  time: string;
  date: string;
}

// State - simplified: no inline worship form state
const Home = () => {
  const { isAuthenticated, loginWithRedirect, getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();
  const [currentDate] = useState<Value>(new Date());
  const [viewDate, setViewDate] = useState<Value>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [events, setEvents] = useState<WorshipEvent[]>([]);

  const [worships, setWorships] = useState<Worship[]>([]);
  const [loading, setLoading] = useState(false);
  const [participantsByWorshipId, setParticipantsByWorshipId] = useState<Record<number, WorshipParticipant[]>>({});
  const [members, setMembers] = useState<WorshipMember[]>([]);
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const membersLoadAttempted = useRef(false);

  const lastLoadedKey = useRef<string>('');
  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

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
    const key = `${year}-${month}`;

    if (lastLoadedKey.current === key) {
      console.log('Skipping duplicate loadWorships for key:', key);
      return;
    }
    lastLoadedKey.current = key;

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

  const loadWorshipParticipants = async (worshipId: number) => {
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

  const fetchMembersAndRoles = async () => {
    membersLoadAttempted.current = true;
    try {
      const membersResult = await getWorshipMembers();
      if (membersResult.success) {
        setMembers(membersResult.data.members || []);
      }
      const rolesResult = await getWorshipRoles();
      if (rolesResult.success) {
        setRoles(rolesResult.data.roles || []);
      }
    } catch (err) {
      console.error('Failed to load members and roles:', err);
    }
  };

  const handleEditWorship = (worship: Worship) => {
    const [datePart] = worship.worship_date.split(' ');
    const worshipDate = new Date(`${datePart}T00:00:00`);
    navigate('/worship-form/edit', { state: { selectedDate: worshipDate, worship } });
  };

  const handleAddWorship = () => {
    if (!selectedDate) return;
    navigate('/worship-form/create', { state: { selectedDate } });
  };

  const goToPreviousMonth = () => {
    if (!selectedMonthDate) return;
    const prev = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() - 1, 1);
    setViewDate(prev);
  };

  const goToNextMonth = () => {
    if (!selectedMonthDate) return;
    const next = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() + 1, 1);
    setViewDate(next);
  };

  const handleShowToken = async () => {
    try {
      const token = await getAccessToken();
      const decoded = decodeAccessToken(token);
      if (decoded) {
        alert('Check the console for raw and decoded token!');
      } else {
        alert('Access Token logged (Note: Token is opaque and cannot be decoded as JWT)');
      }
    } catch (error) {
      console.error('Error fetching access token:', error);
    }
  };

  return (
    <div className="page home-page">
      <div className="calendar-section">
        <div className="calendar-container">
          <div className="calendar-header">
            <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#646cff' }}>📅 Worship Calendar</h2>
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
            prevLabel="›"
            nextLabel="›"
            prev2Label={null}
            next2Label={null}
            navigationLabel={({ date }) => date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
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
            <button className="add-worship-btn" onClick={handleAddWorship}>
              Add worship
            </button>
            {worshipsForSelectedDate.length > 0 && (
              <div className="worships-details">
                <h3
                  style={{
                    margin: '0.5rem 0 0.25rem',
                    fontSize: '1rem',
                    color: '#646cff',
                    textAlign: 'left',
                  }}
                >
                  Worships on {selectedDate?.toDateString()}
                </h3>
                {worshipsForSelectedDate.map((worship) => {
                  const dayParticipants =
                    participantsByWorshipId[worship.id] || [];
                  const participantNames = dayParticipants
                    .map((p) => {
                      const member = members.find((m) => String(m.id) === String(p.member_id));
                      if (!member) {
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
          </div>
        )}
      </div>
    </div>
  );
};

export default Home;
