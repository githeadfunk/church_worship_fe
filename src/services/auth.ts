import { jwtDecode, JwtPayload } from 'jwt-decode';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Shape of the Auth0 client used to retrieve an access token.
 * Matches the `getAccessTokenSilently` function exposed by `useAuth0()`.
 */
export interface AccessTokenProvider {
  getAccessTokenSilently: () => Promise<string | null | undefined>;
}

/**
 * Decoded access token payload with common Auth0/OIDC claims.
 */
export interface DecodedAccessToken extends JwtPayload {
  name?: string;
  email?: string;
  nickname?: string;
  picture?: string;
  updated_at?: string;
  scope?: string;
  permissions?: string[];
}

// ---------------------------------------------------------------------------
// Auth service
// ---------------------------------------------------------------------------

/**
 * Retrieve an access token from Auth0.
 *
 * This is intentionally decoupled from React hooks so it can be used and
 * tested outside of a component. Pass `getAccessTokenSilently` from
 * `useAuth0()` as the `provider`.
 *
 * @param provider - Object exposing `getAccessTokenSilently()` (from `useAuth0()`).
 * @returns The access token string.
 * @throws {Error} When no token is available (e.g. user is not authenticated).
 */
export async function getAccessToken(
  provider: AccessTokenProvider
): Promise<string> {
  const token = await provider.getAccessTokenSilently();
  if (!token) {
    throw new Error('No access token available. Please log in.');
  }
  return token;
}

/**
 * Decode a JWT access token into its payload.
 *
 * Returns `null` when the token is not a valid JWT (for example, an opaque
 * token) instead of throwing, so callers can gracefully degrade.
 *
 * @param token - The access token string.
 * @returns The decoded token payload, or `null` if it cannot be decoded.
 */
export function decodeAccessToken(token: string): DecodedAccessToken | null {
  try {
    return jwtDecode<DecodedAccessToken>(token);
  } catch {
    return null;
  }
}
