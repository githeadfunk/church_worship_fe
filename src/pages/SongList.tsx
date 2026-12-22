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
  apiDeleteFile,
  Song,
  SongUploadFile,
  ApiResponse,
  UploadFileResult,
  UPLOAD_BASE,
  UPLOAD_API_BASE,
} from '../services/api';
import '../components/AddWorshipModal.css';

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

  const getFileKey = (file: SongUploadFile) => file.file_key || (file as any).key;

  const hasUploadFile = (files: SongUploadFile[], file: SongUploadFile) =>
    files.some(f =>
      (file.id != null && f.id === file.id) ||
      (getFileKey(file) && getFileKey(file) === getFileKey(f))
    );

  const mergeUploadFiles = (serverFiles: SongUploadFile[], localFiles: SongUploadFile[]) => {
    const merged = [...serverFiles];
    for (const file of localFiles) {
      if (!hasUploadFile(merged, file)) merged.push(file);
    }
    return merged;
  };

  const ensureUploadFile = (files: SongUploadFile[], file: SongUploadFile, fallbackName: string) => {
    const normalized = { ...file, file_name: file.file_name || fallbackName };
    return hasUploadFile(files, normalized) ? files : [...files, normalized];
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

    // Prefer the authoritative single-song response. If it does not include
    // the new file, merge the linked record rather than leaving the upload
    // visible only in the in-progress upload list.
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



  const handleDelete = async (d: SongDraft) => {
    if (d.isNew) { setDrafts(prev => prev.filter(x => x.id !== d.id)); return; }
    if (!window.confirm(`Delete song "${d.name}"?`)) return;
    setSaving(true);
    try {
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
    if (!isAuthenticated) {
      const msg = 'Please log in to upload files.';
      updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
      return;
    }
    updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'uploading' } : r)));
    try {
      // 1) Upload to Cloudflare/R2 and wait for the response containing the file key.
      const res: ApiResponse<UploadFileResult> = await apiUploadFile('/upload', rec.file, { songId: String(songId) });
      if (!res.success) {
        const msg = res.error.message || 'Upload failed';
        updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
        return;
      }

      // 2) Only proceed once the Cloudflare upload response has given us a key.
      const fileKey = res.data?.key;
      if (!fileKey) {
        const msg = 'Upload response did not include a file key';
        updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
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
        updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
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
      updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
    }
  };

  const handleUploadFiles = async (songId: number, files: File[]) => {
    if (!files.length) return;
    const now = Date.now();
    const records: UploadRecord[] = files.map((f, i) => ({
      id: `upl-${now}-${i}`,
      file: f,
      status: 'pending',
    }));
    const song = drafts.find(d => d.id === songId)!;
    updateSongUploads(songId, [...song.uploads, ...records]);
    for (const rec of records) await uploadFile(songId, rec);
  };

  const handleRetry = (songId: number, uploadId: string) => {
    const song = drafts.find(d => d.id === songId);
    const rec = song?.uploads.find(r => r.id === uploadId);
    if (rec && rec.status === 'error') uploadFile(songId, rec);
  };

  const handleRemoveUpload = (songId: number, uploadId: string) => {
    const song = drafts.find(d => d.id === songId);
    if (song) {
        updateSongUploads(songId, song.uploads.filter(r => r.id !== uploadId));
    }
  };

  const handleDeleteExistingFile = async (songId: number, fileObj: SongUploadFile) => {
    if (!window.confirm('Delete this file?')) return;
    setSaving(true);
    try {
      // 1) Delete database record if fileObj has a valid numeric id
      const fileId = fileObj.id;
      if (fileId != null && fileId > 0) {
        const res = await deleteSongUploadFile(fileId);
        if (!res.success) {
          setError(res.error.message || 'Failed to delete file record');
          setSaving(false);
          return;
        }
      }

      // 2) Delete file from Cloudflare R2
      const fileKey = fileObj.file_key || (fileObj as any).key;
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
          <h3 style={{ margin: 0 }}>Songs:</h3>
          <button className="btn-secondary" style={{ padding: '0.25rem 0.75rem' }} onClick={handleAdd} disabled={saving || loading}>Add New Song</button>
        </div>

        <div style={{ marginTop: '1rem' }}>
            {error && <p style={{ color: 'red', padding: '0.5rem' }}>{error}</p>}

            {/* Filter */}
            <div style={{ marginBottom: '1rem' }}>
              <input type="text" placeholder="Filter by name..." value={filter.name} onChange={e => handleFilter(e.target.value)} style={{ width: '100%', padding: '0.5rem' }} />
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
                          <input type="text" value={d.name} disabled={saving} onChange={e => handleChange(d.id, 'name', e.target.value)} placeholder="Song Name" style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }} />
                          <input type="text" value={d.pattern} disabled={saving} onChange={e => handleChange(d.id, 'pattern', e.target.value)} placeholder="Pattern" style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }} />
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
                                    <button onClick={() => handleSaveSong(d)} disabled={saving} style={{ padding: '0.5rem 1rem', backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Save</button>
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

