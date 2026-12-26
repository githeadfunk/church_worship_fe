export const API_BASE = import.meta.env.VITE_API_URL || '';
export const UPLOAD_BASE = import.meta.env.VITE_UPLOAD_URL || API_BASE;
export const UPLOAD_API_BASE = import.meta.env.VITE_UPLOAD_API_URL || API_BASE;
console.log('API_BASE:', import.meta.env);

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ApiError {
  message: string;
  status: number;
}

export interface ApiResponseSuccess<T> {
  success: true;
  data: T;
  message?: string | null;
}

export interface ApiResponseError {
  success: false;
  error: ApiError;
}

export type ApiResponse<T> = ApiResponseSuccess<T> | ApiResponseError;

/**
 * Options for API requests.
 */
export interface ApiRequestOptions extends RequestInit {
  /** Bearer token for Auth0 authentication. If omitted and a provider has been
   *  configured via `setAccessTokenProvider`, the token is resolved automatically. */
  token?: string;
}

// ---------------------------------------------------------------------------
// Auth token configuration (set once, e.g. in App.tsx or a page)
// ---------------------------------------------------------------------------

/**
 * Function signature matching `useAuth0().getAccessTokenSilently`.
 */
type GetAccessTokenSilently = () => Promise<string | null | undefined>;

let getAccessTokenSilentlyFn: GetAccessTokenSilently | null = null;

/**
 * Configure the Auth0 access token provider once. After calling this, API
 * functions (`apiFetch`, `getWorships`, etc.) will attach the Bearer token
 * automatically; you no longer need to pass `token` on every call.
 *
 * Call this from a component that has access to `useAuth0()`, e.g.:
 *   const { getAccessTokenSilently } = useAuth0();
 *   setAccessTokenProvider(getAccessTokenSilently);
 */
export function setAccessTokenProvider(
  getAccessTokenSilently: GetAccessTokenSilently
): void {
  getAccessTokenSilentlyFn = getAccessTokenSilently;
}

/**
 * Retrieve an access token using the configured provider.
 * Throws if no provider has been configured or no token is available.
 */
export async function getAccessToken(): Promise<string> {
  if (!getAccessTokenSilentlyFn) {
    throw new Error(
      'Access token provider not configured. Call setAccessTokenProvider() first.'
    );
  }
  const token = await getAccessTokenSilentlyFn();
  if (!token) {
    throw new Error('No access token available. Please log in.');
  }
  return token;
}

/**
 * Resolve the bearer token: explicit token > configured provider > undefined.
 */
export async function resolveToken(token?: string): Promise<string | undefined> {
  if (token) return token;
  if (getAccessTokenSilentlyFn) {
    try {
      const resolved = await getAccessTokenSilentlyFn();
      return resolved ?? undefined;
    } catch {
      // Silent token acquisition failed (e.g. expired session, not authenticated).
      // Return undefined so the caller can surface a clear auth-required error
      // instead of crashing or sending an unauthenticated request.
      return undefined;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Core request function
// ---------------------------------------------------------------------------

/**
 * Makes a fetch request to the API backend with optional Bearer token auth.
 *
 * - Base URL is taken from `import.meta.env.VITE_API_URL` (or `''` if not set).
 * - If a `token` is provided it is used; otherwise the token is resolved
 *   automatically from the provider configured via `setAccessTokenProvider`.
 * - Returns a typed `ApiResponse` wrapper.
 *
 * Usage from a React component (after setAccessTokenProvider is called):
 *   const result = await apiFetch<WorshipEvent[]>('/events', { method: 'GET' });
 */
export async function apiFetch<T = any>(
  path: string,
  options: ApiRequestOptions = {},
  token?: string | undefined
): Promise<ApiResponse<T>> {
  const resolvedToken = await resolveToken(token);
  const config: RequestInit = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
      ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
    },
  };

  const url = `${API_BASE}${path}`;
  console.log(`apiFetch: ${url}, config:`, config);
  const response = await fetch(url, config);

  // Safely parse the response body as JSON. Non-JSON responses (e.g. HTML
  // 404 pages, SPA fallbacks) would otherwise throw here.
  let result: any = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      result = await response.json();
    } catch {
      result = null;
    }
  }

  if (!response.ok) {
    return {
      success: false,
      error: {
        message:
          result && typeof result === 'object' && 'message' in result
            ? (result as { message: string }).message
            : `API error: ${response.status}`,
        status: response.status,
      },
    };
  }

  return {
    success: true,
    data: result,
  };
}

// ---------------------------------------------------------------------------
// Convenience methods
// ---------------------------------------------------------------------------

/** GET request */
export async function apiGet<T = any>(path: string, options?: ApiRequestOptions & { token?: string }): Promise<ApiResponse<T>> {
  console.log(`apiGet: ${path}, options:`, options);
  return apiFetch<T>(path, { method: 'GET' }, options?.token);
}

/** POST request */
export async function apiPost<T = any, B = any>(
  path: string,
  body: B,
  options?: ApiRequestOptions & { token?: string }
): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) }, options?.token);
}

/** PUT request */
export async function apiPut<T = any, B = any>(
  path: string,
  body: B,
  options?: ApiRequestOptions & { token?: string }
): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'PUT', body: JSON.stringify(body) }, options?.token);
}

/** PATCH request */
export async function apiPatch<T = any, B = any>(
  path: string,
  body: B,
  options?: ApiRequestOptions & { token?: string }
): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(body) }, options?.token);
}

/** DELETE request */
export async function apiDelete<T = any>(path: string, options?: ApiRequestOptions & { token?: string }): Promise<ApiResponse<T>> {
  return apiFetch<T>(path, { method: 'DELETE' }, options?.token);
}

// ---------------------------------------------------------------------------
// Worship-specific requests
// ---------------------------------------------------------------------------

export interface Worship {
  id: number;
  name: string;
  worship_date: string;
  location?: string;
  note?: string;
  title?: string;
  time?: string;
  date?: string;
  songs?: {
    song_id?: number;
    name?: string;
    song_name?: string;
    title?: string;
    pattern?: string;
    note?: string;
    upload_files?: { id: number; file_key: string; file_name?: string }[];
    participants?: {
      member_id?: number | null;
      role_id?: number | null;
      member_name?: string;
      role_name?: string;
    }[];
  }[];
}

/** GET /worship?month=&year= - requires a valid Auth0 access token */
export async function getWorships(
  month?: number,
  year?: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<{ worship: Worship[] }>> {
  const params = new URLSearchParams();
  if (month != null) params.set('month', String(month));
  if (year != null) params.set('year', String(year));
  const query = params.toString();
  const path = query ? `/worship?${query}` : '/worship';
  const result = await apiGet<any>(path, { ...options, token: undefined });
  if (result.success) {
    const worship = result.data.worship || (Array.isArray(result.data) ? result.data : []);
    return { ...result, data: { worship } };
  }
  return result;
}
/** GET /worship/:id - fetches a single worship service by id */
export async function getWorship(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<Worship>> {
  const result = await apiGet<any>(`/worship/${id}`, options);
  if (result.success) {
    const worship = result.data.worship || result.data.data || result.data;
    if (worship && typeof worship === 'object') {
      return { ...result, data: worship };
    }
  }
  return result;
}

/** GET /worship/mySchedule?month=&year=&auth0_sub= - fetches logged-in user's scheduled worship */
export async function getMySchedule(
  month?: number,
  year?: number,
  auth0Sub?: string,
  options?: ApiRequestOptions
): Promise<ApiResponse<{ worship: Worship[] }>> {
  const params = new URLSearchParams();
  if (month != null) params.set('month', String(month));
  if (year != null) params.set('year', String(year));
  if (auth0Sub != null && auth0Sub !== '') params.set('auth0_sub', auth0Sub);
  const query = params.toString();
  const path = query ? `/worship/mySchedule?${query}` : '/worship/mySchedule';
  const result = await apiGet<any>(path, options);
  console.log('getMySchedule raw result:', result);
  if (result.success) {
    const raw = result.data;
    const worship =
      raw?.worship ||
      raw?.worships ||
      raw?.mySchedule ||
      raw?.schedule ||
      raw?.data?.worship ||
      raw?.data?.worships ||
      raw?.data?.mySchedule ||
      raw?.data?.schedule ||
      (Array.isArray(raw) ? raw : []) ||
      (Array.isArray(raw?.data) ? raw.data : []);
    return { ...result, data: { worship: Array.isArray(worship) ? worship : [] } };
  }
  return result;
}



/** POST /worship - creates a new worship service */
export async function createWorship(
  worship: { 
    name: string; 
    worship_date: string; 
    location?: string; 
    note?: string;
    songs?: {
      song_id?: number;
      name: string;
      pattern?: string;
      note?: string;
      participants?: {
        member_id: number | null;
        role_id: number | null;
      }[];
    }[];
  },
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiPost('/worship', worship, options);
}

/** PUT /worship/:id - updates an existing worship service */
export async function updateWorship(
  id: number,
  worship: { 
    name: string; 
    worship_date: string; 
    location?: string; 
    note?: string;
    songs?: {
      song_id?: number;
      name: string;
      pattern?: string;
      note?: string;
      participants?: {
        member_id: number | null;
        role_id: number | null;
      }[];
    }[];
  },
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiPut<any>(`/worship/${id}`, worship, options);
}

// ---------------------------------------------------------------------------
// Worship-Role-specific requests
// ---------------------------------------------------------------------------

export interface WorshipRole {
  id: number;
  name: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

/** GET /worship-role - fetches all worship roles */
export async function getWorshipRoles(
  options?: ApiRequestOptions
): Promise<ApiResponse<{ roles: WorshipRole[] }>> {
  const result = await apiGet<any>('/worship-role', options);
  if (result.success) {
    const roles = result.data.roles || result.data.worshipRole || (Array.isArray(result.data) ? result.data : []);
    return { ...result, data: { roles } };
  }
  return result;
}

/** POST /worship-role - creates a new worship role */
export async function createWorshipRole(
  role: Omit<WorshipRole, 'id' | 'created_at' | 'updated_at'>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipRole>> {
  return apiPost<WorshipRole>('/worship-role', role, options);
}

/** PUT /worship-role/:id - updates an existing worship role */
export async function updateWorshipRole(
  id: number,
  role: Partial<Omit<WorshipRole, 'id' | 'created_at' | 'updated_at'>>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipRole>> {
  return apiPut<WorshipRole>(`/worship-role/${id}`, role, options);
}

/** DELETE /worship-role/:id - deletes a worship role */
export async function deleteWorshipRole(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiDelete(`/worship-role/${id}`, options);
}

// ---------------------------------------------------------------------------
// Worship-Member-specific requests
// ---------------------------------------------------------------------------

export interface WorshipMember {
  id: number;
  name: string;
  /** Default (primary) role name for this member, as returned by GET /worship-member */
  role_name?: string;
  role_id?: number;
  roles?: WorshipRole[];
  role_ids?: number[];
  created_at?: string;
  updated_at?: string;
}

/** GET /worship-member - fetches all worship members, optionally filtered by name and role */
export async function getWorshipMembers(
  name?: string,
  roleName?: string,
  options?: ApiRequestOptions
): Promise<ApiResponse<{ members: WorshipMember[] }>> {
  const params = new URLSearchParams();
  if (name != null && name !== '') params.set('name', name);
  if (roleName != null && roleName !== '') params.set('role_name', roleName);
  const query = params.toString();
  const path = query ? `/worship-member?${query}` : '/worship-member';
  const result = await apiGet<any>(path, options);
  if (result.success) {
    const members = result.data.members || result.data.worshipMember || (Array.isArray(result.data) ? result.data : []);
    return { ...result, data: { members } };
  }
  return result;
}

/** POST /worship-member - creates a new worship member */
export async function createWorshipMember(
  member: { name: string; role_ids?: number[] },
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipMember>> {
  return apiPost<WorshipMember>('/worship-member', member, options);
}

/** PUT /worship-member/:id - updates an existing worship member */
export async function updateWorshipMember(
  id: number,
  member: { name?: string; role_id?: number | null },
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipMember>> {
  return apiPut<WorshipMember>(`/worship-member/${id}`, member, options);
}

/** DELETE /worship-member/:id - deletes a worship member */
export async function deleteWorshipMember(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiDelete(`/worship-member/${id}`, options);
}
export interface WorshipTeam {
  id: number;
  name: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

/** GET /worship-team - fetches all worship teams */
export async function getWorshipTeams(
  options?: ApiRequestOptions
): Promise<ApiResponse<{ teams: WorshipTeam[] }>> {
  const result = await apiGet<any>('/worship-team', options);
  if (result.success) {
    const teams = result.data.teams || result.data.worshipTeam || (Array.isArray(result.data) ? result.data : []);
    return { ...result, data: { teams } };
  }
  return result;
}

/** POST /worship-team - creates a new worship team */
export async function createWorshipTeam(
  team: Omit<WorshipTeam, 'id' | 'created_at' | 'updated_at'>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipTeam>> {
  return apiPost<WorshipTeam>('/worship-team', team, options);
}

/** PUT /worship-team/:id - updates an existing worship team */
export async function updateWorshipTeam(
  id: number,
  team: Partial<Omit<WorshipTeam, 'id' | 'created_at' | 'updated_at'>>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipTeam>> {
  return apiPut<WorshipTeam>(`/worship-team/${id}`, team, options);
}

/** DELETE /worship-team/:id - deletes a worship team */
export async function deleteWorshipTeam(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiDelete(`/worship-team/${id}`, options);
}


// ---------------------------------------------------------------------------
// Worship-Team-Member-specific requests
// ---------------------------------------------------------------------------

export interface WorshipTeamMember {
  id: number;
  team_id: number;
  member_id: number;
  role_id?: number | null;
  /** The member's name, when included by the backend (read-only) */
  member_name?: string;
  /** The team's name, when included by the backend (read-only) */
  team_name?: string;
  created_at?: string;
  updated_at?: string;
}

/** GET /worship-team-member - fetches all worship team members (optionally filtered by team_id, member_name, role_name) */
export async function getWorshipTeamMembers(
  teamId?: number,
  memberName?: string,
  roleName?: string,
  options?: ApiRequestOptions
): Promise<ApiResponse<{ teamMembers: WorshipTeamMember[] }>> {
  const params = new URLSearchParams();
  if (teamId != null) params.set('team_id', String(teamId));
  if (memberName != null && memberName !== '') params.set('member_name', memberName);
  if (roleName != null && roleName !== '') params.set('role_name', roleName);
  const query = params.toString();
  const path = query ? `/worship-team-member?${query}` : '/worship-team-member';
  const result = await apiGet<any>(path, options);
  if (result.success) {
    const teamMembers = result.data.teamMembers || result.data.worshipTeamMember || (Array.isArray(result.data) ? result.data : []);
    return { ...result, data: { teamMembers } };
  }
  return result;
}

/** POST /worship-team-member - creates a new worship team member assignment */
export async function createWorshipTeamMember(
  teamMember: Omit<WorshipTeamMember, 'id' | 'created_at' | 'updated_at'>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipTeamMember>> {
  return apiPost<WorshipTeamMember>('/worship-team-member', teamMember, options);
}

/** PUT /worship-team-member/:id - updates an existing worship team member assignment */
export async function updateWorshipTeamMember(
  id: number,
  teamMember: Partial<Omit<WorshipTeamMember, 'id' | 'created_at' | 'updated_at'>>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipTeamMember>> {
  return apiPut<WorshipTeamMember>(`/worship-team-member/${id}`, teamMember, options);
}

/** DELETE /worship-team-member/:id - deletes a worship team member assignment */
export async function deleteWorshipTeamMember(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiDelete(`/worship-team-member/${id}`, options);
}


// ---------------------------------------------------------------------------
// Worship-Participant-specific requests
// ---------------------------------------------------------------------------

export interface WorshipParticipant {
  id: number;
  worship_id: number;
  member_id: number;
  role_id?: number;
  created_at?: string;
  updated_at?: string;
}

/** GET /worship-participant - fetches all worship participants */
export async function getWorshipParticipants(
  worshipId?: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<{ participants: WorshipParticipant[] }>> {
  const params = new URLSearchParams();
  if (worshipId != null) params.set('worship_id', String(worshipId));
  const query = params.toString();
  const path = query ? `/worship-participant?${query}` : '/worship-participant';
  const result = await apiGet<any>(path, options);
  if (result.success) {
    const participants = result.data.participants || result.data.worshipParticipant || (Array.isArray(result.data) ? result.data : []);
    return { ...result, data: { participants } };
  }
  return result;
}

/** POST /worship-participant - creates a new worship participant */
export async function createWorshipParticipant(
  participant: Omit<WorshipParticipant, 'id' | 'created_at' | 'updated_at'>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipParticipant>> {
  return apiPost<WorshipParticipant>('/worship-participant', participant, options);
}

/** PUT /worship-participant/:id - updates an existing worship participant */
export async function updateWorshipParticipant(
  id: number,
  participant: Partial<Omit<WorshipParticipant, 'id' | 'created_at' | 'updated_at'>>,
  options?: ApiRequestOptions
): Promise<ApiResponse<WorshipParticipant>> {
  return apiPut<WorshipParticipant>(`/worship-participant/${id}`, participant, options);
}

/** DELETE /worship-participant/:id - deletes a worship participant */
export async function deleteWorshipParticipant(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiDelete(`/worship-participant/${id}`, options);
}

// ---------------------------------------------------------------------------
// Song-specific requests
// ---------------------------------------------------------------------------

export interface Song {
  id: number;
  name: string;
  pattern?: string;
  upload_files?: SongUploadFile[];
}

/** GET /song - fetches all songs, optionally filtered by name */
export async function getSongs(
  name?: string,
  options?: ApiRequestOptions
): Promise<ApiResponse<{ songs: Song[] }>> {
  const params = new URLSearchParams();
  if (name != null && name !== '') params.set('name', name);
  const query = params.toString();
  const path = query ? `/song?${query}` : '/song';
  const result = await apiGet<any>(path, options);
  if (result.success) {
    const songs =
      result.data.songs ||
      result.data.song ||
      (Array.isArray(result.data) ? result.data : []);
    return { ...result, data: { songs } };
  }
  return result;
}

/** GET /song/:id - fetches a single song */
export async function getSong(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<Song>> {
  const result = await apiGet<any>(`/song/${id}`, options);
  if (result.success) {
    const song = result.data.song || result.data.data || result.data;
    if (song && typeof song === 'object') {
      return { ...result, data: song };
    }
  }
  return result;
}

/** POST /song - creates a new song */
export async function createSong(
  song: Omit<Song, 'id' | 'created_at' | 'updated_at'>,
  options?: ApiRequestOptions
): Promise<ApiResponse<Song>> {
  return apiPost<Song>('/song', song, options);
}

/** PUT /song/:id - updates an existing song */
export async function updateSong(
  id: number,
  song: Partial<Omit<Song, 'id' | 'created_at' | 'updated_at'>>,
  options?: ApiRequestOptions
): Promise<ApiResponse<Song>> {
  return apiPut<Song>(`/song/${id}`, song, options);
}

/** DELETE /song/:id - deletes a song */
export async function deleteSong(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiDelete(`/song/${id}`, options);
}

// ---------------------------------------------------------------------------
// File upload (Cloudflare R2 via API)
// ---------------------------------------------------------------------------

export interface UploadFileResult {
  key: string;
  url: string;
  name: string;
  size: number;
  contentType: string;
}

/**
 * POST a single file as `multipart/form-data` to the API.
 *
 * Intentionally does NOT set a `Content-Type` header so the browser can
 * attach the correct `multipart/form-data; boundary=...` value. Reuses the
 * configured Auth0 access token provider for the Bearer token.
 */
export async function apiUploadFile(
  path: string,
  file: File,
  options?: ApiRequestOptions & { songId?: string | null },
): Promise<ApiResponse<UploadFileResult>> {
  const resolvedToken = await resolveToken(options?.token);
  const formData = new FormData();
  formData.append('file', file);
  if (options?.songId) {
    formData.append('songId', options.songId);
  }
  console.log('formData::: ', formData);

  if (!resolvedToken) {
    return {
      success: false,
      error: {
        message: 'Authentication required. Please log in again.',
        status: 401,
      },
    };
  }

  const config: RequestInit = {
    method: 'POST',
    body: formData,
    headers: {
      // No 'Content-Type' here — the browser sets the multipart boundary.
      Authorization: `Bearer ${resolvedToken}`,
    },
  };

  const url = `${UPLOAD_API_BASE}${path}`;
  console.log('path::: ', path);
  console.log(`apiUploadFile: ${url}, file:`, file.name, file.size);
  const response = await fetch(url, config);

  let result: any = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      result = await response.json();
    } catch {
      result = null;
    }
  }

  if (!response.ok) {
    return {
      success: false,
      error: {
        message:
          result && typeof result === 'object' && 'message' in result
            ? (result as { message: string }).message
            : `API error: ${response.status}`,
        status: response.status,
      },
    };
  }

  // The Cloudflare upload endpoint returns { success: true, data: UploadFileResult }.
  // Unwrap it so this function's ApiResponse<UploadFileResult> contract is accurate.
  const payload = result && typeof result === 'object' && 'data' in result
    ? (result as { data: UploadFileResult }).data
    : result;

  return { success: true, data: payload };
}

// ---------------------------------------------------------------------------
// Song-Upload-File-specific requests
// ---------------------------------------------------------------------------

export interface SongUploadFile {
  id: number;
  song_id: number;
  file_key: string;
  file_name?: string;
}

/** GET /song-upload-file - fetches all song upload files, optionally filtered by song_id */
export async function getSongUploadFiles(
  songId?: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<{ files: SongUploadFile[] }>> {
  const params = new URLSearchParams();
  if (songId != null) params.set('song_id', String(songId));
  const query = params.toString();
  const path = query ? `/song-upload-file?${query}` : '/song-upload-file';
  const result = await apiGet<any>(path, options);
  if (result.success) {
    // The backend wraps the list in `song_upload_files`. Normalize that (and
    // bare arrays / `files`) to the `files` shape the rest of the app expects.
    const files = Array.isArray(result.data)
      ? result.data
      : result.data?.song_upload_files ?? result.data?.files ?? [];
    return { ...result, data: { files } };
  }
  return result;
}

/** POST /song-upload-file - creates a new song upload file record */
export async function createSongUploadFile(
  file: Omit<SongUploadFile, 'id' | 'created_at' | 'updated_at'>,
  options?: ApiRequestOptions
): Promise<ApiResponse<SongUploadFile>> {
  const result = await apiPost<any>('/song-upload-file', file, options);
  if (result.success) {
    // The backend returns the created row nested under `song_upload_file`.
    // Unwrap it so callers get the record (including its id) directly.
    const created = result.data?.song_upload_file ?? result.data;
    if (created && typeof created === 'object') {
      return { ...result, data: created as SongUploadFile };
    }
  }
  return result;
}

/** PUT /song-upload-file/:id - updates an existing song upload file record */
export async function updateSongUploadFile(
  id: number,
  file: Partial<Omit<SongUploadFile, 'id' | 'created_at' | 'updated_at'>>,
  options?: ApiRequestOptions
): Promise<ApiResponse<SongUploadFile>> {
  return apiPut<SongUploadFile>(`/song-upload-file/${id}`, file, options);
}

/** DELETE /song-upload-file/:id - deletes a song upload file record */
export async function deleteSongUploadFile(
  id: number,
  options?: ApiRequestOptions
): Promise<ApiResponse<any>> {
  return apiDelete(`/song-upload-file/${id}`, options);
}


export async function apiDeleteFile(
  fileKey: string,
  options?: ApiRequestOptions & { token?: string }
): Promise<ApiResponse<any>> {
  const resolvedToken = await resolveToken(options?.token);
  if (!resolvedToken) {
    return {
      success: false,
      error: {
        message: 'Authentication required. Please log in again.',
        status: 401,
      },
    };
  }
  const url = `${UPLOAD_API_BASE}/files/${encodeURIComponent(fileKey)}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${resolvedToken}`,
    },
  });

  let result: any = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      result = await response.json();
    } catch {
      result = null;
    }
  }

  if (!response.ok) {
    return {
      success: false,
      error: {
        message:
          result && typeof result === 'object' && 'message' in result
            ? (result as { message: string }).message
            : `API error: ${response.status}`,
        status: response.status,
      },
    };
  }

  return { success: true, data: result?.data ?? result };
}


// ---------------------------------------------------------------------------
// User-specific requests
// ---------------------------------------------------------------------------

export interface User {
  id: number;
  auth0_sub: string;
  name?: string;
  full_name?: string;
  email?: string;
  picture?: string;
  member_id?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CreateUserPayload {
  auth0_sub: string;
  full_name?: string;
  member_id?: number | null;
}

/** POST /user - creates a new user */
export async function createUser(
  payload: CreateUserPayload,
  options?: ApiRequestOptions
): Promise<ApiResponse<User>> {
  const result = await apiPost<any>(`/user`, payload, options);
  if (payload.auth0_sub) {
    userCache.delete(payload.auth0_sub);
  }
  if (result.success) {
    const user = result.data?.user || result.data?.data || result.data;
    if (user && typeof user === 'object') {
      return { ...result, data: user as User };
    }
  }
  return result;
}

const userCache = new Map<string, Promise<ApiResponse<User>>>();

/** GET /user/auth0/:auth0_sub - fetches a user by Auth0 id */
export async function getUserByAuth0Id(
  auth0Sub: string,
  options?: ApiRequestOptions
): Promise<ApiResponse<User>> {
  if (userCache.has(auth0Sub)) {
    return userCache.get(auth0Sub)!;
  }

  const promise: Promise<ApiResponse<User>> = (async (): Promise<ApiResponse<User>> => {
    const result = await apiGet<any>(`/user/auth0/${encodeURIComponent(auth0Sub)}`, options);
    if (result.success) {
      const user = result.data?.user ?? result.data?.data ?? result.data;
      // Backend may return { user: null } when no account exists — treat that as not found.
      if (user && typeof user === 'object' && !('user' in user)) {
        return { success: true, data: user as User, message: result.message };
      }
      userCache.delete(auth0Sub);
      return {
        success: false,
        error: { message: 'User not found', status: 404 },
      };
    }
    userCache.delete(auth0Sub);
    return result as ApiResponse<User>;
  })();

  userCache.set(auth0Sub, promise);
  return promise;
}


/** PUT /user/auth0/:auth0_sub - updates an existing user */
export async function updateUser(
  auth0Sub: string,
  payload: CreateUserPayload,
  options?: ApiRequestOptions
): Promise<ApiResponse<User>> {
  const result = await apiPut<any>(`/user/auth0/${encodeURIComponent(auth0Sub)}`, payload, options);
  userCache.delete(auth0Sub);
  if (result.success) {
    const user = result.data?.user || result.data?.data || result.data;
    if (user && typeof user === 'object') {
      return { ...result, data: user as User };
    }
  }
  return result;
}

