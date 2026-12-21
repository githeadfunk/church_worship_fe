import { Link } from 'react-router';
import { useAuth0 } from '@auth0/auth0-react';
import { useState } from 'react';

const Navbar = () => {
  const { isAuthenticated, loginWithRedirect, logout, user } = useAuth0();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const closeMenu = () => setIsMenuOpen(false);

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
        {isAuthenticated && <Link to="/profile" onClick={closeMenu}>Profile</Link>}
        {isAuthenticated && <Link to="/song_list" onClick={closeMenu}>Song List</Link>}
        {isAuthenticated && <Link to="/team_management" onClick={closeMenu}>Team Management</Link>}
      </div>
      <div className={`navbar-auth ${isMenuOpen ? 'mobile-open' : ''}`}>
        {isAuthenticated ? (
          <div className="user-info">
            <img src={user?.picture} alt={user?.name} className="user-avatar" />
            <span className="user-name">{user?.name}</span>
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
