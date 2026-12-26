import { useState, useEffect, useRef } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import {
  setAccessTokenProvider,
  getSongs,
  getSong,
  createSong,
  updateSong,
  deleteSong,
  apiUploadFile,
  createSongUploadFile,
  deleteSongUploadFile,
  getSongUploadFiles,
  apiDeleteFile,
  Song,
  SongUploadFile,
  ApiResponse,
  UploadFileResult,
  UPLOAD_BASE,
  UPLOAD_API_BASE,
} from '../services/api';
import '../components/shared.css';

const getFileUrl = (key: string) => `${UPLOAD_API_BASE}/files/${encodeURIComponent(key)}`;

interface SongDraft {
  id: number;
  name: string;
  pattern: string;
  originalName: string;
  originalPattern: string;
  isNew?: boolean;
  isEditing?: boolean;
  uploads: UploadRecord[];
  upload_files?: SongUploadFile[];
}

interface UploadRecord {
  id: string;
  file: File;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
  data?: {
    key: string;
    url: string;
    name: string;
    size: number;
    contentType: string;
  };
}

const SongList = () => {
  const { isAuthenticated, getAccessTokenSilently } = useAuth0();
  const [songs, setSongs] = useState<Song[]>([]);
  const [drafts, setDrafts] = useState<SongDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState({ name: '' });

  // File upload state
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
    fetchData();
  }, [getAccessTokenSilently]);

  const fetchData = async (nF?: string) => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const res: ApiResponse<{ songs: Song[] }> = await getSongs(nF);
      if (res.success) {
        let list = res.data.songs || [];
        if (nF) list = list.filter(s => s.name.toLowerCase().includes(nF.toLowerCase()));
        setSongs(list);
        setDrafts(list.map(s => ({
          id: s.id,
          name: s.name,
          pattern: s.pattern ?? '',
          originalName: s.name,
          originalPattern: s.pattern ?? '',
          isEditing: false,
          uploads: [],
          upload_files: s.upload_files
        })));

      } else setError(res.error.message || 'Failed to load');
    } catch { setError('Unexpected error occurred'); }
    finally { setLoading(false); }
  };

  const handleAdd = () => setDrafts(prev => [{ id: Date.now() * -1, name: '', pattern: '', originalName: '', originalPattern: '', isNew: true, isEditing: true, uploads: [] }, ...prev]);
  const handleChange = (id: number, field: 'name' | 'pattern', val: string) => setDrafts(prev => prev.map(d => d.id === id ? { ...d, [field]: val } : d));

  const updateSongUploads = (songId: number, uploads: UploadRecord[]) => {
    setDrafts(prev => prev.map(d => d.id === songId ? { ...d, uploads } : d));
  };

  const replaceSongFiles = (songId: number, uploadFiles: SongUploadFile[], removeUploadId?: string) => {
    setDrafts(prev => prev.map(d => d.id === songId ? {
      ...d,
      upload_files: uploadFiles,
      uploads: removeUploadId ? d.uploads.filter(u => u.id !== removeUploadId) : d.uploads,
    } : d));
  };

  const getFileKey = (file: SongUploadFile) =>
    file.file_key || (file as any).key || (file as any).fileKey;

  const getFileName = (file: SongUploadFile) =>
    file.file_name || (file as any).fileName || (file as any).name;

  const getSongId = (file: SongUploadFile) =>
    Number((file as any).song_id ?? (file as any).songId);

  const isValidFileId = (id: unknown): id is number =>
    id != null && !isNaN(Number(id)) && Number(id) > 0;

  const sameFileKey = (a: string | undefined, b: string | undefined) => {
    if (!a || !b) return false;
    const normalize = (value: string) => {
      try { return decodeURIComponent(value); } catch { return value; }
    };
    return normalize(a.trim()) === normalize(b.trim());
  };

  const resolveSongFileId = async (
    songId: number,
    fileKey: string,
    fileName?: string
  ): Promise<number | null> => {
    const findIn = (files: SongUploadFile[]): number | null => {
      const byKey = files.find(f => isValidFileId(f.id) && sameFileKey(getFileKey(f), fileKey));
      if (byKey) return byKey.id;

      const songFiles = files.filter(f => getSongId(f) === Number(songId));
      const byName = songFiles.find(f =>
        isValidFileId(f.id) &&
        !!fileName && !!getFileName(f) && getFileName(f) === fileName
      );
      if (byName) return byName.id;

      if (songFiles.length === 1 && isValidFileId(songFiles[0].id)) {
        return songFiles[0].id;
      }
      return null;
    };

    const sources: SongUploadFile[] = [];
    const push = (files: SongUploadFile[] | undefined | null) => {
      if (Array.isArray(files)) sources.push(...files);
    };

    const filtered = await getSongUploadFiles(songId);
    if (filtered.success) {
      push(filtered.data.files);
      const id = findIn(filtered.data.files);
      if (id != null) return id;
    }

    const all = await getSongUploadFiles();
    if (all.success) {
      push(all.data.files);
      const id = findIn(all.data.files);
      if (id != null) return id;
    }

    const songRes = await getSong(songId);
    if (songRes.success && Array.isArray(songRes.data?.upload_files)) {
      push(songRes.data.upload_files);
      const id = findIn(songRes.data.upload_files);
      if (id != null) return id;
    }

    console.warn('Could not resolve song upload file id', {
      songId,
      fileKey,
      fileName,
      sources,
    });
    return null;
  };

  const hasUploadFile = (files: SongUploadFile[], file: SongUploadFile) =>
    files.some(f =>
      (file.id != null && f.id === file.id) ||
      (getFileKey(file) && getFileKey(file) === getFileKey(f))
    );

  const mergeUploadFiles = (serverFiles: SongUploadFile[], localFiles: SongUploadFile[]) => {
    const merged = [...serverFiles];
    for (const local of localFiles) {
      const existingIndex = merged.findIndex(f => {
        const localId = local.id;
        const localKey = getFileKey(local);
        return (localId != null && f.id === localId) ||
          (localKey && getFileKey(f) === localKey);
      });

      if (existingIndex === -1) {
        merged.push(local);
        continue;
      }

      const existing = merged[existingIndex];
      // When the server list lacks the record id but the upload response has
      // it, prefer the local copy so DELETE /song-upload-file/:id has an id.
      merged[existingIndex] = !isValidFileId(existing.id) && isValidFileId(local.id)
        ? { ...existing, ...local }
        : {
            ...existing,
            ...local,
            id: existing.id ?? local.id,
            file_key: existing.file_key || local.file_key,
            file_name: existing.file_name || local.file_name,
          };
    }
    return merged;
  };

  const ensureUploadFile = (files: SongUploadFile[], file: SongUploadFile, fallbackName: string) => {
  const normalized = { ...file, file_name: file.file_name || fallbackName };
  const index = files.findIndex(f =>
    (isValidFileId(normalized.id) && f.id === normalized.id) ||
    (!!getFileKey(normalized) && sameFileKey(getFileKey(f), getFileKey(normalized)))
  );
  if (index === -1) return [...files, normalized];

  const existing = files[index];
  // If the server row is missing its id but the create response has it, keep
  // the id so DELETE /song-upload-file/:id can still be called.
  if (!isValidFileId(existing.id) && isValidFileId(normalized.id)) {
    return files.map((f, i) => (i === index ? { ...f, ...normalized, id: normalized.id } : f));
  }
  return files;
};

  const normalizeLinkedFile = (files: SongUploadFile[], linkedFile: SongUploadFile, fallbackName: string) =>
    files.map(file => hasUploadFile([file], linkedFile)
      ? {
          ...file,
          file_key: file.file_key || linkedFile.file_key,
          file_name: file.file_name || fallbackName,
        }
      : file
    );

  const refreshSongFiles = async (
    songId: number,
    linkedFile: SongUploadFile,
    fileKey: string,
    fallbackName: string
  ) => {
    const currentFiles = drafts.find(d => d.id === songId)?.upload_files || [];
    const normalizedLinked = {
      ...linkedFile,
      file_key: linkedFile.file_key || fileKey,
      file_name: linkedFile.file_name || fallbackName,
    };

    const withLinked = (serverFiles: SongUploadFile[]) =>
      ensureUploadFile(
        normalizeLinkedFile(mergeUploadFiles(serverFiles, currentFiles), normalizedLinked, fallbackName),
        normalizedLinked,
        fallbackName
      );

    // Prefer the dedicated song-upload-file list so the merged entries carry
    // the backend record id (needed by DELETE /song-upload-file/:id).
    const filesRes = await getSongUploadFiles(songId);
    if (filesRes.success) {
      const serverFiles = filesRes.data.files;
      if (Array.isArray(serverFiles)) {
        return withLinked(serverFiles);
      }
      return withLinked(currentFiles);
    }

    // Fallback to the single-song response. If it does not include the new
    // file, merge the linked record rather than leaving the upload visible
    // only in the in-progress upload list.
    const refreshed = await getSong(songId);
    if (refreshed.success) {
      const serverFiles = refreshed.data?.upload_files;
      if (Array.isArray(serverFiles)) {
        return withLinked(serverFiles);
      }
      return withLinked(currentFiles);
    }

    // Fallback for backends where GET /song/:id is unavailable or stale:
    // load the song list and locate this song.
    const listRes = await getSongs();
    if (listRes.success) {
      const latest = listRes.data.songs.find(s => s.id === songId);
      if (latest && Array.isArray(latest.upload_files)) {
        return withLinked(latest.upload_files);
      }
    }

    return withLinked(currentFiles);
  };
  const toggleEdit = (id: number) => {
    setDrafts(prev => prev.map(d => d.id === id ? { ...d, isEditing: !d.isEditing } : d));
  };
  const handleCancelEdit = (id: number) => {
    setDrafts(prev => prev.map(d => {
      if (d.id === id) {
        if (d.isNew) return null as any;
        return { ...d, name: d.originalName, pattern: d.originalPattern, isEditing: false };
      }
      return d;
    }).filter(Boolean));
  };



  // Delete a single song-upload-file's Cloudflare R2 object and its DB
  // record. Used both when removing one file and when deleting a whole song,
  // so the soft-delete of DELETE /song/:id (active_ind = 0) never leaves
  // orphaned files in Cloudflare or orphaned song_upload_file rows.
  const deleteSongFileFromR2 = async (
    songId: number,
    file: SongUploadFile
  ): Promise<void> => {
    const fileKey = file.file_key || (file as any).key;

    // 1) Delete the object from Cloudflare R2.
    if (fileKey) {
      const cfRes = await apiDeleteFile(fileKey);
      if (!cfRes.success) {
        console.warn('Failed to delete file from Cloudflare:', fileKey, cfRes.error.message);
      }
    }

    // 2) Delete the song_upload_file DB record.
    let fileId = file.id;
    if (!isValidFileId(fileId) && fileKey) {
      fileId = await resolveSongFileId(songId, fileKey, file.file_name) ?? fileId;
    }
    if (isValidFileId(fileId)) {
      const res = await deleteSongUploadFile(Number(fileId));
      if (!res.success && res.error.status !== 404) {
        console.warn('Failed to delete song upload file record:', fileId, res.error.message);
      }
    }
  };

  const handleDelete = async (d: SongDraft) => {
    if (d.isNew) { setDrafts(prev => prev.filter(x => x.id !== d.id)); return; }
    if (!window.confirm(`Delete song "${d.name}"?`)) return;
    setSaving(true);
    try {
      // 1) Delete every associated file from Cloudflare R2 (and its DB
      //    record) before soft-deleting the song.
      const uploadFiles: SongUploadFile[] = d.upload_files || [];
      for (const file of uploadFiles) {
        await deleteSongFileFromR2(d.id, file);
      }

      // 2) Delete the song itself.
      const res = await deleteSong(d.id);
      if (res.success) await fetchData(filter.name);
      else setError(res.error.message || 'Failed to delete');
    } catch { setError('Failed to delete'); }
    finally { setSaving(false); }
  };

  const handleSaveSong = async (d: SongDraft) => {
    setSaving(true);
    setError(null);
    try {
      let res;
      if (d.isNew) {
        res = await createSong({ name: d.name.trim(), pattern: d.pattern.trim() || undefined });
      } else {
        res = await updateSong(d.id, { name: d.name.trim(), pattern: d.pattern.trim() || undefined });
      }
      if (res.success) {
        const savedSong = (res.data as any)?.song || (res.data as any)?.data || res.data;
        const newSongId = savedSong?.id;

        if (d.isNew && newSongId) {
          // Update draft ID to newSongId so uploadFile can find the draft
          setDrafts(prev => prev.map(item => item.id === d.id ? { ...item, id: newSongId, isNew: false } : item));

          const pendingUploads = d.uploads.filter(u => u.status === 'pending' || u.status === 'error');
          for (const rec of pendingUploads) {
            await uploadFile(newSongId, rec);
          }
        }

        await fetchData(filter.name);
      } else {
        setError(res.error.message || 'Failed to save song');
      }
    } catch {
      setError('Failed to save song');
    } finally {
      setSaving(false);
    }
  };

  const handleFilter = (val: string) => {
    const next = { name: val };
    setFilter(next);
    clearTimeout((window as any).__timer);
    (window as any).__timer = setTimeout(() => fetchData(next.name), 300);
  };

  // ---------------- File upload (R2) handlers ----------------

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const uploadFile = async (songId: number, rec: UploadRecord) => {
    if (songId < 0) return;
    if (!isAuthenticated) {
      const msg = 'Please log in to upload files.';
      setDrafts(prev => {
        const song = prev.find(d => d.id === songId);
        if (!song) return prev;
        return prev.map(d => d.id === songId
          ? { ...d, uploads: song.uploads.map(r => r.id === rec.id ? { ...r, status: 'error', error: msg } : r) }
          : d);
      });
      return;
    }

    setDrafts(prev => {
      const song = prev.find(d => d.id === songId);
      if (!song) return prev;
      return prev.map(d => d.id === songId
        ? { ...d, uploads: song.uploads.map(r => r.id === rec.id ? { ...r, status: 'uploading' } : r) }
        : d);
    });

    try {
      // 1) Upload to Cloudflare/R2 and wait for the response containing the file key.
      const res: ApiResponse<UploadFileResult> = await apiUploadFile('/upload', rec.file, { songId: String(songId) });
      if (!res.success) {
        const msg = res.error.message || 'Upload failed';
        setDrafts(prev => {
          const song = prev.find(d => d.id === songId);
          if (!song) return prev;
          return prev.map(d => d.id === songId
            ? { ...d, uploads: song.uploads.map(r => r.id === rec.id ? { ...r, status: 'error', error: msg } : r) }
            : d);
        });
        return;
      }

      // 2) Only proceed once the Cloudflare upload response has given us a key.
      const fileKey = res.data?.key;
      if (!fileKey) {
        const msg = 'Upload response did not include a file key';
        setDrafts(prev => {
          const song = prev.find(d => d.id === songId);
          if (!song) return prev;
          return prev.map(d => d.id === songId
            ? { ...d, uploads: song.uploads.map(r => r.id === rec.id ? { ...r, status: 'error', error: msg } : r) }
            : d);
        });
        return;
      }

      // 3) Wait for /song-upload-file to finish before marking the upload done.
      const songUploadRes = await createSongUploadFile({
        song_id: songId,
        file_key: fileKey,
        file_name: rec.file.name
      });

      if (!songUploadRes.success) {
        const msg = songUploadRes.error.message || 'Failed to link upload to song';
        setDrafts(prev => {
          const song = prev.find(d => d.id === songId);
          if (!song) return prev;
          return prev.map(d => d.id === songId
            ? { ...d, uploads: song.uploads.map(r => r.id === rec.id ? { ...r, status: 'error', error: msg } : r) }
            : d);
        });
      } else {
        const linkedFile = {
          ...songUploadRes.data,
          file_key: songUploadRes.data.file_key || fileKey,
          file_name: songUploadRes.data.file_name || rec.file.name,
        };

        // 4) Refresh the single song so the new upload appears in the song list.
        // If that response omits the file or the request fails, merge the
        // already-linked record so it is still visible under Files.
        const files = await refreshSongFiles(songId, linkedFile, fileKey, rec.file.name);
        replaceSongFiles(songId, files, rec.id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected upload error';
      setDrafts(prev => {
        const song = prev.find(d => d.id === songId);
        if (!song) return prev;
        return prev.map(d => d.id === songId
          ? { ...d, uploads: song.uploads.map(r => r.id === rec.id ? { ...r, status: 'error', error: msg } : r) }
          : d);
      });
    }
  };

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

  const handleUploadFiles = async (songId: number, files: File[]) => {
    if (!files.length) return;
    const now = Date.now();
    const validFiles: File[] = [];
    const oversized: string[] = [];

    files.forEach((f) => {
      if (f.size > MAX_FILE_SIZE) {
        oversized.push(f.name);
      } else {
        validFiles.push(f);
      }
    });

    if (oversized.length > 0) {
      setUploadError(`File(s) exceed 5 MB limit: ${oversized.join(', ')}`);
      setTimeout(() => setUploadError(null), 5000);
    }

    if (!validFiles.length) return;

    const records: UploadRecord[] = validFiles.map((f, i) => ({
      id: `upl-${now}-${i}`,
      file: f,
      status: 'pending',
    }));
    setDrafts(prev => {
      const song = prev.find(d => d.id === songId);
      if (!song) return prev;
      return prev.map(d => d.id === songId
        ? { ...d, uploads: [...song.uploads, ...records] }
        : d);
    });
    if (songId > 0) {
      for (const rec of records) await uploadFile(songId, rec);
    }
  };

  const handleRetry = (songId: number, uploadId: string) => {
    if (songId < 0) return;
    const song = drafts.find(d => d.id === songId);
    const rec = song?.uploads.find(r => r.id === uploadId);
    if (rec && rec.status === 'error') uploadFile(songId, rec);
  };

  const handleRemoveUpload = (songId: number, uploadId: string) => {
    setDrafts(prev => {
      const song = prev.find(d => d.id === songId);
      if (!song) return prev;
      return prev.map(d => d.id === songId
        ? { ...d, uploads: song.uploads.filter(r => r.id !== uploadId) }
        : d);
    });
  };

  const handleDeleteExistingFile = async (songId: number, fileObj: SongUploadFile) => {
    if (!window.confirm('Delete this file?')) return;
    setSaving(true);
    try {
      const fileKey = fileObj.file_key || (fileObj as any).key;

      // 1) Resolve the backend record id (newly uploaded records may be
      // merged into the UI without an id) and delete it from /song-upload-file.
      let fileId = fileObj.id;
      if (!isValidFileId(fileId) && fileKey) {
        fileId = await resolveSongFileId(songId, fileKey, fileObj.file_name) ?? fileId;
      }

      if (isValidFileId(fileId)) {
        console.log('Deleting song upload file:', { songId, fileId, fileKey });
        const res = await deleteSongUploadFile(Number(fileId));
        if (!res.success && res.error.status !== 404) {
          setError(res.error.message || 'Failed to delete file record');
          setSaving(false);
          return;
        }
      } else if (fileKey) {
        console.warn('No database record found for this file key; removing from R2 only.');
      }

      // 2) Delete file from Cloudflare R2
      if (fileKey) {
        const cfRes = await apiDeleteFile(fileKey);
        if (!cfRes.success) {
          console.warn('Failed to delete file from Cloudflare:', cfRes.error.message);
        }
      }

      // 3) Update local state
      setDrafts(prev => prev.map(d => {
          if (d.id === songId) {
              return {
                  ...d,
                  upload_files: d.upload_files?.filter(f => f !== fileObj && f.id !== fileObj.id && (fileKey ? f.file_key !== fileKey : true))
              };
          }
          return d;
      }));
    } catch {
      setError('Failed to delete file');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page song-list-page">
      <h1>Song List</h1>
      <section style={{ padding: '1.5rem', backgroundColor: '#f9f9f9', borderRadius: '8px', border: '1px solid #eee', marginTop: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <button className="btn-secondary" style={{ padding: '0.25rem 0.75rem' }} onClick={handleAdd} disabled={saving || loading}>Add New Song</button>
        </div>

        <div style={{ marginTop: '1rem' }}>
            {error && <p style={{ color: 'red', padding: '0.5rem' }}>{error}</p>}

            {/* Filter */}
            <div style={{ marginBottom: '1rem' }}>
              <input type="text" placeholder="Filter by name..." value={filter.name} onChange={e => handleFilter(e.target.value)} style={{ width: '100%', padding: '0.5rem', backgroundColor: 'white', color: '#000' }} />
            </div>

            {/* List - Cards (Full width) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {drafts.length === 0 ? (
                <div style={{ padding: '0.75rem', color: '#666' }}>No songs found.</div>
              ) : (
                drafts.map((d) => (
                  <div key={d.id} style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    padding: '1rem',
                    border: '1px solid #e0e0e0',
                    borderRadius: '8px',
                    backgroundColor: d.isNew ? '#eef2ff' : '#fff',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                  }}>
                    <div style={{ textAlign: 'left' }}>
                      {d.isEditing ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          <input type="text" value={d.name} disabled={saving} onChange={e => handleChange(d.id, 'name', e.target.value)} placeholder="Song Name" style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: 'white', color: '#000' }} />
                          <input type="text" value={d.pattern} disabled={saving} onChange={e => handleChange(d.id, 'pattern', e.target.value)} placeholder="Pattern" style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: 'white', color: '#000' }} />
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                          <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>{d.name || '(No Name)'}</h4>
                          <div style={{ fontSize: '0.9rem', color: '#475569' }}>
                            <span style={{ fontWeight: 500 }}>Pattern:</span> {d.pattern || '(None)'}
                          </div>
                        </div>
                      )}

                      {/* Song file list: under the pattern, above the upload controls */}
                      {(d.isEditing || (d.upload_files && d.upload_files.length > 0)) && (
                        <div style={{ marginTop: '0.5rem' }}>
                          <span style={{ fontWeight: 500, fontSize: '0.85rem' }}>Files:</span>
                          <ul style={{ margin: '0.25rem 0 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem' }}>
                            {(d.upload_files || []).map(file => (
                              <li key={file.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <a href={getFileUrl(file.file_key || (file as any).key || '')} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'none' }}>
                                  {file.file_name}
                                </a>
                                {d.isEditing && (
                                  <button
                                    onClick={() => handleDeleteExistingFile(d.id, file)}
                                    disabled={saving}
                                    style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', fontSize: '0.7rem' }}
                                  >
                                    Remove
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* File upload section */}
                      {d.isEditing && (
                        <div
                          style={{ marginTop: '0.5rem', padding: '0.75rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1' }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDragEnter={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                              handleUploadFiles(d.id, Array.from(e.dataTransfer.files));
                            }
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.5rem' }}>
                            <h4 style={{ margin: 0, fontSize: '0.8rem' }}>File Upload:</h4>
                            {uploadError && <p style={{ color: '#ef4444', fontSize: '0.75rem', marginBottom: '0.5rem' }}>{uploadError}</p>}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <input
                                type="file"
                                multiple
                                onChange={(e) => {
                                  if (e.target.files) handleUploadFiles(d.id, Array.from(e.target.files));
                                  e.target.value = '';
                                }}
                                style={{ fontSize: '0.8rem' }}
                              />
                              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>or drag & drop files anywhere in this box</span>
                            </div>
                          </div>
                          {d.uploads.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginTop: '0.5rem' }}>
                              {d.uploads.map(u => (
                                <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', padding: '0.2rem 0.4rem', backgroundColor: '#fff', borderRadius: '4px', border: '1px solid #eee' }}>
                                  <span title={u.file.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '0.5rem' }}>
                                    {u.file.name} <small style={{ color: u.status === 'error' ? '#ef4444' : '#64748b' }}>({u.status})</small>
                                  </span>
                                  <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                                    {u.status === 'done' && u.data && (
                                      <a href={u.data.key ? getFileUrl(u.data.key) : u.data.url} target="_blank" rel="noopener noreferrer">Download</a>
                                    )}
                                    {u.status === 'error' && <button onClick={() => handleRetry(d.id, u.id)}>Retry</button>}
                                    <button onClick={() => handleRemoveUpload(d.id, u.id)}>Remove</button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: d.isEditing ? 'space-between' : 'flex-start', alignItems: 'center', marginTop: '0.5rem' }}>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {d.isEditing ? (
                                <>
                                    <button onClick={() => handleSaveSong(d)} disabled={saving || !d.name?.trim()} style={{ padding: '0.5rem 1rem', backgroundColor: saving || !d.name?.trim() ? '#9ca3af' : '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Save</button>
                                    <button onClick={() => handleCancelEdit(d.id)} disabled={saving} style={{ padding: '0.5rem 1rem', backgroundColor: '#64748b', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Cancel</button>
                                </>
                            ) : (
                                <button onClick={() => toggleEdit(d.id)} disabled={saving} style={{ padding: '0.5rem 1rem', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Edit</button>
                            )}
                        </div>
                        {d.isEditing && (
                            <button onClick={() => handleDelete(d)} disabled={saving} style={{ padding: '0.5rem 1rem', backgroundColor: '#f44336', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Delete</button>
                        )}
                    </div>
                  </div>
                ))
              )}
            </div>
        </div>

      </section>
    </div>
  );
};

export default SongList;

