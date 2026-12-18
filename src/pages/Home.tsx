import { useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { jwtDecode } from 'jwt-decode';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';

type ValuePiece = Date | null;
type Value = ValuePiece | [ValuePiece, ValuePiece];

interface WorshipEvent {
  id: number;
  title: string;
  time: string;
}

const Home = () => {
  const { isAuthenticated, loginWithRedirect, getAccessTokenSilently } = useAuth0();
  const [date, setDate] = useState<Value>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [events, setEvents] = useState<WorshipEvent[]>([]);

  const handleDateChange = (selected: any) => {
    setDate(selected);
    if (selected instanceof Date) {
      setSelectedDate(selected);
      setEvents([]);
    }
  };

  const handleShowToken = async () => {
    try {
      const token = await getAccessTokenSilently();
      console.log('Raw Access Token:', token);
      
      try {
        const decoded = jwtDecode(token as string);
        console.log('Decoded Access Token:', decoded);
        alert('Check the console for raw and decoded token!');
      } catch (decodeError) {
        console.warn('Could not decode token as JWT. It might be an opaque token.', decodeError);
        alert('Access Token logged (Note: Token is opaque and cannot be decoded as JWT)');
      }
    } catch (error) {
      console.error('Error fetching access token:', error);
    }
  };

  const handleAddWorship = () => {
    if (!selectedDate) return;

    const newEvent: WorshipEvent = {
      id: Date.now(),
      title: 'Worship Service',
      time: new Date().toLocaleTimeString(),
    };

    setEvents([...events, newEvent]);
    alert('Worship event added for ' + selectedDate.toDateString());
  };

  return (
    <div className="page home-page">
      <h1>Welcome to Church Worship Manager</h1>
      
      <div className="calendar-section">
        <h2>Worship Calendar</h2>
        <div className="calendar-container">
          <Calendar onChange={handleDateChange} value={date} />
        </div>

        {selectedDate && (
          <div style={{ marginTop: '1rem', textAlign: 'center' }}>
            <p className="selected-date">
              Selected date: {selectedDate.toDateString()}
            </p>
            <button className="add-worship-btn" onClick={handleAddWorship}>
              Add worship
            </button>
          </div>
        )}

        {selectedDate && events.length > 0 && (
          <div style={{ marginTop: '1rem', maxHeight: '150px', overflowY: 'auto', borderTop: '1px solid #444', paddingTop: '0.5rem' }}>
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.8rem' }}>Events for this date:</h4>
            <ul style={{ margin: 0, paddingLeft: '1rem', fontSize: '0.75rem', color: '#ccc' }}>
              {events.map((event) => (
                <li key={event.id} style={{ marginBottom: '0.3rem' }}>
                  {event.title} at {event.time}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {!isAuthenticated ? (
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
        </div>
      )}
    </div>
  );
};

export default Home;
