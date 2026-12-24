/// <reference types="vite/client" />
import { Auth0Provider, AppState } from '@auth0/auth0-react';
import { useNavigate } from 'react-router';
import { ReactNode } from 'react';

interface Auth0ProviderWithNavigateProps {
  children: ReactNode;
}

export const Auth0ProviderWithNavigate = ({ children }: Auth0ProviderWithNavigateProps) => {
  const navigate = useNavigate();

  const domain = import.meta.env.VITE_AUTH0_DOMAIN;
  const clientId = import.meta.env.VITE_AUTH0_CLIENT_ID;
  const audience = import.meta.env.VITE_AUTH0_AUDIENCE;
  const redirectUri = window.location.origin + '/callback';

  const onRedirectCallback = (appState?: AppState) => {
    navigate(appState?.returnTo || '/profile');
  };

  if (!(domain && clientId)) {
    return (
      <div style={{ padding: '20px', color: 'red' }}>
        <strong>Error:</strong> Auth0 configuration is missing. 
        Please check your <code>.env</code> file.
      </div>
    );
  }

  return (
    <Auth0Provider
      domain={domain}
      clientId={clientId}
      authorizationParams={{
        redirect_uri: redirectUri,
        ...(audience ? { audience } : {}),
        scope: 'openid profile email offline_access',
      }}
      onRedirectCallback={onRedirectCallback}
      cacheLocation="localstorage"
      useRefreshTokens={true}
    >
      {children}
    </Auth0Provider>
  );
};
