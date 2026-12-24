import { Routes, Route } from 'react-router';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Profile from './pages/Profile';
import SongList from './pages/SongList';
import TeamManagement from './pages/TeamManagement';
import WorshipForm from './pages/WorshipForm';
import PrivateRoute from './components/PrivateRoute';
import Loading from './components/Loading';
import { useAuth0 } from '@auth0/auth0-react';

function App() {
  const { isLoading } = useAuth0();

  if (isLoading) {
    return <Loading />;
  }

  return (
    <div className="app-container">
      <Navbar />
      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/profile" element={<PrivateRoute component={Profile} />} />
          <Route path="/team_management" element={<PrivateRoute component={TeamManagement} />} />
          <Route path="/song_list" element={<PrivateRoute component={SongList} />} />
          <Route path="/worship-form/create" element={<PrivateRoute component={WorshipForm} />} />
          <Route path="/worship-form/edit/:id" element={<PrivateRoute component={WorshipForm} />} />
          {/* Auth0 handles callback automatically if configured, but we can add a route if needed */}
          <Route path="/callback" element={<div>Redirecting...</div>} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
