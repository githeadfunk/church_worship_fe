import { useState, useEffect, useMemo } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { decodeAccessToken } from '../services/auth';
import { getAccessToken, getWorships, setAccessTokenProvider, Worship, createWorship } from '../services/api';
import AddWorshipModal from '../components/AddWorshipModal';


type ValuePiece = Date | null;
type Value = ValuePiece | [ValuePiece, ValuePiece];

interface WorshipEvent {
  id: number;
  title: string;
  time: string;
  date?: string;
}

const Home = () => {
  const { isAuthenticated, loginWithRedirect, getAccessTokenSilently } = useAuth0();
  const [currentDate] = useState<Value>(new Date());
  const [viewDate, setViewDate] = useState<Value>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [events, setEvents] = useState<WorshipEvent[]>([]);
  const [showModal, setShowModal] = useState(false);

  const [worships, setWorships] = useState<Worship[]>([]);
  const [loading, setLoading] = useState(false);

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

  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Today's date (fixed, never changes) for green highlight on calendar
  const todayDateString = currentDate instanceof Date ? formatDate(currentDate) : null;

  // Selected date string for purple highlight on calendar
  const selectedDateString = selectedDate ? formatDate(selectedDate) : null;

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

    try {
      setLoading(true);
      const result = await createWorship(name, worshipDateString);
      if (result.success) {
        console.log('Worship added successfully:', result.data);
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
          </div>
        )}
      </div>

      <AddWorshipModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onSave={handleSaveWorship}
        selectedDate={selectedDate}
      />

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
