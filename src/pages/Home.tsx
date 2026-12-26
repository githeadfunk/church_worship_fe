import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { useNavigate } from 'react-router';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { decodeAccessToken } from '../services/auth';
import { getAccessToken, getWorships, getWorship, getMySchedule, getUserByAuth0Id, setAccessTokenProvider, Worship, UPLOAD_API_BASE } from '../services/api';

type ValuePiece = Date | null;
const getFileUrl = (key: string) => `${UPLOAD_API_BASE}/files/${encodeURIComponent(key)}`;
const handleDownloadFile = async (fileKey: string, fileName?: string) => {
  try {
    const url = getFileUrl(fileKey);
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName || fileKey.split('/').pop() || 'file';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
  } catch (err) {
    console.error('Download failed:', err);
  }
};
const handleDownloadAllWorshipFiles = async (worship: Worship) => {
  const songs = worship.songs || [];
  const allFiles = songs.flatMap((s) => s.upload_files || []);
  for (const file of allFiles) {
    if (file.file_key) {
      await handleDownloadFile(file.file_key, file.file_name);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
};
type Value = ValuePiece | [ValuePiece, ValuePiece];

interface WorshipEvent {
  id: number;
  title: string;
  time: string;
  date: string;
}

// State - simplified: no inline worship form state
const Home = () => {
  const { isAuthenticated, user, loginWithRedirect, getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();
  const [currentDate] = useState<Value>(new Date());
  const [viewDate, setViewDate] = useState<Value>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [events, setEvents] = useState<WorshipEvent[]>([]);

  const [worships, setWorships] = useState<Worship[]>([]);
  const [worshipDetails, setWorshipDetails] = useState<Record<number, Worship>>({});
  const [participatingWorshipIds, setParticipatingWorshipIds] = useState<Set<number>>(new Set());
  const [myScheduledWorships, setMyScheduledWorships] = useState<Worship[]>([]);
  const [expandedWorshipIds, setExpandedWorshipIds] = useState<Set<number>>(new Set());
  const [memberId, setMemberId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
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

  // When a date is selected and has worship(s), call get worship by id api
  useEffect(() => {
    if (!selectedDate || worshipsForSelectedDate.length === 0) return;

    const fetchWorshipDetails = async () => {
      for (const worship of worshipsForSelectedDate) {
        try {
          console.log(`Calling getWorship by id for worship ID: ${worship.id}`);
          const result = await getWorship(worship.id);
          console.log(`getWorship result for ID ${worship.id}:`, result);
          if (result.success && result.data) {
            setWorshipDetails((prev) => ({
              ...prev,
              [worship.id]: result.data,
            }));
          }
        } catch (error) {
          console.error(`Error fetching worship by id ${worship.id}:`, error);
        }
      }
    };

    fetchWorshipDetails();
  }, [selectedDate, worshipsForSelectedDate]);

  // Configure the API token provider once so api calls attach the Bearer token automatically
  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
  }, [getAccessTokenSilently]);

  // When myScheduledWorships updates, fetch full details (songs, location, note) for each
  useEffect(() => {
    if (!myScheduledWorships || myScheduledWorships.length === 0) return;

    const fetchMyWorshipDetails = async () => {
      for (const worship of myScheduledWorships) {
        if (worshipDetails[worship.id]) continue;
        try {
          const result = await getWorship(worship.id);
          if (result.success && result.data) {
            setWorshipDetails((prev) => ({
              ...prev,
              [worship.id]: result.data,
            }));
          }
        } catch (error) {
          console.error(`Error fetching worship by id ${worship.id}:`, error);
        }
      }
    };

    fetchMyWorshipDetails();
  }, [myScheduledWorships]);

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
    if (!selectedMonthDate) {
      console.log('Skipping loadWorships: date=', selectedMonthDate);
      return;
    }

    const month = selectedMonthDate.getMonth() + 1; // January = 1, December = 12
    const year = selectedMonthDate.getFullYear();   // e.g. 2026
    const key = `${year}-${month}-${user?.sub || 'anon'}`;

    if (lastLoadedKey.current === key) {
      console.log('Skipping duplicate loadWorships for key:', key);
      return;
    }
    lastLoadedKey.current = key;

    try {
      setLoading(true);
      // 1. Always call getWorships to get all worships for the month and show on calendar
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

      // 2. If logged in and user is a member, call getMySchedule to identify worships the user participates in
      if (isAuthenticated && user?.sub) {
        try {
          const userResult = await getUserByAuth0Id(user.sub);
          if (userResult.success && userResult.data?.member_id != null) {
             setMemberId(userResult.data.member_id);
            const scheduleResult = await getMySchedule(month, year, user.sub);
            console.log('getMySchedule result:', scheduleResult);
            if (scheduleResult.success) {
              const myWorships = Array.isArray(scheduleResult.data.worship) ? scheduleResult.data.worship : [];
              console.log('myScheduledWorships:', myWorships);
              setParticipatingWorshipIds(new Set(myWorships.map((w) => w.id)));
              setMyScheduledWorships(myWorships);
            } else {
              console.log('getMySchedule failed:', scheduleResult.error);
              setParticipatingWorshipIds(new Set());
              setMyScheduledWorships([]);
            }
          } else {
            setParticipatingWorshipIds(new Set());
            setMyScheduledWorships([]);
          }
        } catch (err) {
          console.error('Error fetching user schedule:', err);
          setParticipatingWorshipIds(new Set());
          setMyScheduledWorships([]);
        }
      } else {
        setParticipatingWorshipIds(new Set());
        setMyScheduledWorships([]);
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
  }, [isAuthenticated, selectedMonthDate, user?.sub]);

  const handleEditWorship = (worship: Worship) => {
    const worshipData = worshipDetails[worship.id] || worship;
    const [datePart] = worshipData.worship_date.split(' ');
    const worshipDate = new Date(`${datePart}T00:00:00`);
    navigate(`/worship-form/edit/${worshipData.id}`, { state: { selectedDate: worshipDate, worship: worshipData } });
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
          </div>
        )}

        <div style={{ marginTop: '1.5rem', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#646cff', textAlign: 'left' }}>
            📅 My Scheduled Worships for This Month
          </h3>
          {myScheduledWorships.length > 0 ? (
            <>
              {myScheduledWorships.map((worship) => {
                const detail = worshipDetails[worship.id] || worship;
                const [datePart] = worship.worship_date.split(' ');
                const time = detail.worship_date?.split(' ')[1]?.slice(0, 5) || '';
                const worshipDate = new Date(`${datePart}T00:00:00`);
                const expanded = expandedWorshipIds.has(worship.id);
                const toggleExpand = () => {
                  setExpandedWorshipIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(worship.id)) next.delete(worship.id);
                    else next.add(worship.id);
                    return next;
                  });
                };
                const mySongs = Array.isArray(detail.songs)
                  ? detail.songs.filter((s) => Array.isArray(s.participants) && (memberId == null || s.participants.some((p) => p.member_id === memberId)))
                  : [];
                const compactSongNames = (mySongs.length > 0 ? mySongs : detail.songs || [])
                  .map((s) => s.name || s.song_name || s.title || 'Untitled song')
                  .join(', ');
                return (
                  <div key={worship.id} style={{ textAlign: 'left', marginBottom: '1rem', padding: '1rem', border: '1px solid #ddd', borderRadius: '8px', background: '#fafafa' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <span style={{ color: '#213547', fontWeight: '600', fontSize: '1.05rem' }}>{detail.name || worship.name}</span>
                      <div style={{ display: 'flex', gap: '0.5rem', flex: '0 0 auto' }}>
                        <button type="button" onClick={toggleExpand} className="btn-primary" style={{ padding: '0.35rem 0.8rem', fontSize: '0.85rem', fontWeight: '600' }}>{expanded ? 'Collapse' : 'Expand'}</button>
                        <button type="button" onClick={() => handleEditWorship(worship)} className="btn-primary" style={{ padding: '0.35rem 0.8rem', fontSize: '0.85rem', fontWeight: '600' }}>Edit</button>
                        {detail.songs?.some((s) => Array.isArray(s.upload_files) && s.upload_files.length > 0) && <button type="button" onClick={() => handleDownloadAllWorshipFiles(detail)} className="btn-primary" style={{ padding: '0.35rem 0.8rem', fontSize: '0.85rem', fontWeight: '600' }}>Download all</button>}
                      </div>
                    </div>
                    <div style={{ fontSize: '0.95rem', color: '#444', marginBottom: '0.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                      <span><strong>Date:</strong> {new Date(worship.worship_date).toDateString()}</span>
                      {time && (<span><strong>Time:</strong> {time}</span>)}
                      {detail.location && (<span><strong>Location:</strong> {detail.location}</span>)}
                      {compactSongNames && (<span><strong>My Song:</strong> {compactSongNames}</span>)}
                    </div>
                    {expanded && (
                      <>
                        {detail.note && (<div style={{ fontSize: '0.95rem', color: '#444', marginBottom: '0.25rem' }}><strong>Comment:</strong> {detail.note}</div>)}
                    {Array.isArray(detail.songs) && detail.songs.length > 0 && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <strong style={{ fontSize: '0.95rem' }}>Songs:</strong>
                        <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.25rem' }}>
                          {detail.songs.map((song, idx) => (
                            <li key={song.song_id ?? idx} style={{ marginBottom: '0.4rem' }}>
                              <div style={{ fontWeight: '500' }}>{song.name || song.song_name || song.title || 'Untitled song'}{song.pattern ? ` (${song.pattern})` : ''}</div>
                              {song.note && (<div style={{ fontSize: '0.85rem', color: '#444', marginTop: '0.15rem' }}><strong>Comment:</strong> {song.note}</div>)}
                              {Array.isArray(song.upload_files) && song.upload_files.length > 0 && (
                                <div style={{ fontSize: '0.85rem', color: '#444', marginTop: '0.15rem' }}><strong>Files:</strong>
                                  <ul style={{ margin: '0.15rem 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem' }}>
                                    {song.upload_files.map((f) => (
                                      <li key={f.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.15rem 0' }}>
                                        <a href={getFileUrl(f.file_key)} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'none' }}>{f.file_name || 'File'}</a>
                                        <button type="button" onClick={() => handleDownloadFile(f.file_key, f.file_name)} style={{ padding: '0.15rem 0.45rem', fontSize: '0.75rem', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}>Download</button>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {Array.isArray(song.participants) && song.participants.length > 0 && (
                                <div style={{ fontSize: '0.85rem', color: '#444', marginTop: '0.15rem' }}><strong>Participants:</strong>
                                  <ul style={{ margin: '0.15rem 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem', color: '#555' }}>
                                    {song.participants.map((p, pIdx) => (<li key={pIdx}>{p.member_name || `Member #${p.member_id ?? '?'}`}{p.role_name ? ` — ${p.role_name}` : ''}</li>))}
                                  </ul>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                      </>
                    )}
                  </div>
                );
              })}
            </>
          ) : (
            <p style={{ marginTop: '0.5rem', color: '#888', fontSize: '0.9rem', textAlign: 'left' }}>No scheduled worships found for this month.</p>
          )}
        </div>

        {selectedDate && (
          <div style={{ marginTop: '1rem', textAlign: 'center' }}>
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
                  const detail = worshipDetails[worship.id] || worship;
                  const time = detail.worship_date?.split(' ')[1]?.slice(0, 5) || worship.worship_date?.split(' ')[1]?.slice(0, 5) || '';
                  return (
                    <div
                      key={worship.id}
                      style={{
                        textAlign: 'left',
                        marginBottom: '1rem',
                        padding: '0.75rem',
                        border: '1px solid #ddd',
                        borderRadius: '8px',
                        background: '#fafafa',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ color: '#213547', fontWeight: '600', fontSize: '1.05rem' }}>
                          {detail.name || worship.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEditWorship(worship)}
                          className="btn-primary"
                          style={{ padding: '0.35rem 0.8rem', fontSize: '0.9rem', fontWeight: '600', flex: '0 0 auto' }}
                        >
                          Edit
                        </button>
                        {Array.isArray(detail.songs) && detail.songs.some((s) => (s.upload_files || []).length > 0) && (
                          <button
                            type="button"
                            onClick={() => handleDownloadAllWorshipFiles(detail)}
                            style={{
                              padding: '0.35rem 0.8rem',
                              fontSize: '0.9rem',
                              fontWeight: '600',
                              flex: '0 0 auto',
                              background: '#2563eb',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer'
                            }}
                          >
                            Download all
                          </button>
                        )}
                      </div>
                      {participatingWorshipIds.has(worship.id) && (
                        <div style={{ fontSize: '0.95rem', color: '#16a34a', fontWeight: '600', marginBottom: '0.25rem', backgroundColor: '#f0fdf4', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid #bbf7d0' }}>
                          ✓ You are scheduled to participate in this worship
                        </div>
                      )}
                      <div style={{ fontSize: '0.95rem', color: '#444', marginBottom: '0.25rem' }}>
                        <strong>Time:</strong> {time}
                      </div>
                      {detail.location && (
                        <div style={{ fontSize: '0.95rem', color: '#444', marginBottom: '0.25rem' }}>
                          <strong>Location:</strong> {detail.location}
                        </div>
                      )}
                      {detail.note && (
                        <div style={{ fontSize: '0.95rem', color: '#444', marginBottom: '0.25rem' }}>
                          <strong>Comment:</strong> {detail.note}
                        </div>
                      )}
                      {Array.isArray(detail.songs) && detail.songs.length > 0 && (
                        <div style={{ marginTop: '0.5rem' }}>
                          <strong style={{ fontSize: '0.95rem' }}>Songs:</strong>
                          <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.25rem' }}>
                            {detail.songs.map((song, idx) => (
                              <li key={song.song_id ?? idx} style={{ marginBottom: '0.4rem' }}>
                                <div style={{ fontWeight: '500' }}>
                                  {song.name || song.song_name || song.title || 'Untitled song'}{song.pattern ? ` (${song.pattern})` : ''}
                                </div>
                                {song.note && (
                                  <div style={{ fontSize: '0.85rem', color: '#444', marginTop: '0.15rem' }}>
                                    <strong>Comment:</strong> {song.note}
                                  </div>
                                )}
                                 {Array.isArray(song.upload_files) && song.upload_files.length > 0 && (
                                   <div style={{ fontSize: '0.85rem', color: '#444', marginTop: '0.15rem' }}>
                                     <strong>Files:</strong>
                                     <ul style={{ margin: '0.15rem 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem' }}>
                                       {song.upload_files.map((f) => (
                                         <li key={f.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.15rem 0' }}>
                                           <a href={getFileUrl(f.file_key)} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'none' }}>
                                             {f.file_name || 'File'}
                                           </a>
                                           <button
                                             type="button"
                                             onClick={() => handleDownloadFile(f.file_key, f.file_name)}
                                             style={{
                                               padding: '0.15rem 0.45rem',
                                               fontSize: '0.75rem',
                                               background: '#f1f5f9',
                                               color: '#334155',
                                               border: '1px solid #cbd5e1',
                                               borderRadius: '4px',
                                               cursor: 'pointer'
                                             }}
                                           >
                                             Download
                                           </button>
                                         </li>
                                       ))}
                                     </ul>
                                   </div>
                                 )}

                                {Array.isArray(song.participants) && song.participants.length > 0 && (
                                  <div style={{ fontSize: '0.85rem', color: '#444', marginTop: '0.15rem' }}>
                                    <strong>Participants:</strong>
                                    <ul style={{ margin: '0.15rem 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem', color: '#555' }}>
                                      {song.participants.map((p, pIdx) => (
                                        <li key={pIdx}>
                                          {p.member_name || `Member #${p.member_id ?? '?'}`}
                                          {p.role_name ? ` — ${p.role_name}` : ''}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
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
