import { Link } from 'react-router';
import { useAuth0 } from '@auth0/auth0-react';

const Navbar = () => {
  const { isAuthenticated, loginWithRedirect, logout, user } = useAuth0();

  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <Link to="/">Church Worship Manager</Link>
      </div>
      <div className="navbar-links">
        <Link to="/">Home</Link>
        {isAuthenticated && <Link to="/profile">Profile</Link>}
        {isAuthenticated && <Link to="/team_management">Team Management</Link>}
      </div>
      <div className="navbar-auth">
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
