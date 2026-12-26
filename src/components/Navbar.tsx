import { Link } from 'react-router';
import { useAuth0 } from '@auth0/auth0-react';
import { useState, useEffect } from 'react';
import { getUserByAuth0Id, setAccessTokenProvider } from '../services/api';

const Navbar = () => {
  const { isAuthenticated, loginWithRedirect, logout, user, getAccessTokenSilently } = useAuth0();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const closeMenu = () => setIsMenuOpen(false);

  useEffect(() => {
    const fetchUserProfile = async () => {
      if (!isAuthenticated || !user?.sub) {
        setDisplayName(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        setAccessTokenProvider(getAccessTokenSilently);
        const result = await getUserByAuth0Id(user.sub);
        const savedName = result.success ? (result.data?.full_name || result.data?.name) : null;
        if (savedName) {
          setDisplayName(savedName);
        } else if (user?.email) {
          setDisplayName(user.email);
        } else {
          setDisplayName(null);
        }
      } catch {
        if (user?.email) {
          setDisplayName(user.email);
        } else {
          setDisplayName(null);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchUserProfile();
  }, [isAuthenticated, user?.sub, user?.email, getAccessTokenSilently]);

  return (
    <nav className="navbar" style={{ position: 'relative' }}>
      <button
        className="navbar-toggle"
        aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={isMenuOpen}
        onClick={() => setIsMenuOpen(!isMenuOpen)}
      >
        {isMenuOpen ? '✕' : '☰'}
      </button>
      <div className="navbar-brand">
        <Link to="/" onClick={closeMenu}>Church Worship Manager</Link>
      </div>
      <div className={`navbar-links ${isMenuOpen ? 'mobile-open' : ''}`}>
        <Link to="/" onClick={closeMenu}>Home</Link>
        {isAuthenticated && <Link to="/song_list" onClick={closeMenu}>Song List</Link>}
        {isAuthenticated && <Link to="/team_management" onClick={closeMenu}>Team Management</Link>}
        {isAuthenticated && <Link to="/profile" onClick={closeMenu}>Profile</Link>}
      </div>
      <div className={`navbar-auth ${isMenuOpen ? 'mobile-open' : ''}`}>
        {isAuthenticated ? (
          <div className="user-info">
            <Link to="/profile" onClick={closeMenu} style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit', gap: '0.5rem', cursor: 'pointer' }}>
              <img src={user?.picture} alt={user?.name} className="user-avatar" />
              <span className="user-name">{loading ? 'Loading...' : (displayName || user?.email || 'User')}</span>
            </Link>
            <button 
              className="btn-logout" 
              onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}
            >
              Log Out
            </button>
          </div>
        ) : (
          <button className="btn-login" onClick={() => loginWithRedirect()}>
            Log In
          </button>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
