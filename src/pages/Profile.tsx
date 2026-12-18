import { useState, useEffect } from 'react';
import { useAuth0 } from '@auth0/auth0-react';

const AccessTokenDisplay = () => {
  const { getAccessTokenSilently, isAuthenticated, loginWithRedirect } = useAuth0();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const getToken = async () => {
      try {
        const accessToken = await getAccessTokenSilently();
        setToken(accessToken || null);
      } catch (e: any) {
        setError(e.message);
        console.error(e);
      }
    };

    if (isAuthenticated) {
      getToken();
    }
  }, [getAccessTokenSilently, isAuthenticated]);

  if (error) {
    // "Missing Refresh Token" means the SDK cannot silently obtain a new
    // access token because no refresh token was stored. The most reliable
    // recovery is to re-authenticate (which re-issues a refresh token when
    // "Allow Offline Access" is enabled in the Auth0 Application).
    const needsReLogin =
      /missing refresh token|invalid_grant|login_required|interaction_required/i.test(
        error
      );

    return (
      <div className="error-text">
        <p>Error fetching token: {error}</p>
        {needsReLogin ? (
          <button
            className="btn-small"
            onClick={() => {
              void loginWithRedirect({
                authorizationParams: {
                  prompt: 'consent', // force re-issuance of refresh token
                },
              });
            }}
          >
            Log in again
          </button>
        ) : null}
        <p><small>Note: If you don't have an Audience configured, you get an opaque token instead of a JWT.</small></p>
      </div>
    );
  }

  return (
    <div className="token-container">
      <pre className="token-box">{token || 'Fetching token...'}</pre>
      <button 
        className="btn-small" 
        onClick={() => {
          if (token) {
            navigator.clipboard.writeText(token);
            alert('Token copied to clipboard!');
          }
        }}
      >
        Copy Token
      </button>
    </div>
  );
};

const Profile = () => {
  const { user } = useAuth0();

  if (!user) {
    return null;
  }

  return (
    <div className="page profile-page">
      <h1>User Profile</h1>
      <div className="profile-card">
        <div className="profile-header">
          <img src={user.picture} alt={user.name} className="profile-image" />
          <div className="profile-title">
            <h2>{user.name}</h2>
            <p>{user.email}</p>
          </div>
        </div>
        
        <div className="profile-details">
          <h3>Access Token</h3>
          <AccessTokenDisplay />
        </div>

        <div className="profile-details">
          <h3>Raw User Data</h3>
          <pre>{JSON.stringify(user, null, 2)}</pre>
        </div>
      </div>
    </div>
  );
};

export default Profile;
