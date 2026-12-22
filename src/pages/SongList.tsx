import { useState, useEffect, useRef } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import {
  setAccessTokenProvider,
  getSongs,
  createSong,
  updateSong,
  deleteSong,
  apiUploadFile,
  createSongUploadFile,
  deleteSongUploadFile,
  Song,
  SongUploadFile,
  ApiResponse,
  UploadFileResult,
  UPLOAD_BASE,
} from '../services/api';
import '../components/AddWorshipModal.css';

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
      const res: ApiResponse<UploadFileResult> = await apiUploadFile('/upload', rec.file, { songId: String(songId) });
      if (!res.success) {
        const msg = res.error.message || 'Upload failed';
        updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
      } else if (res.data) {
        // Call /song-upload-file
        const songUploadRes = await createSongUploadFile({
            song_id: songId,
            file_key: res.data.key,
            file_name: rec.file.name
        } as any);
        
        if (!songUploadRes.success) {
            const msg = songUploadRes.error.message || 'Failed to link upload to song';
            updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
        } else {
            updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'done', data: res.data } : r)));
        }
      } else {
        const msg = 'Upload failed';
        updateSongUploads(songId, drafts.find(d => d.id === songId)!.uploads.map(r => (r.id === rec.id ? { ...r, status: 'error', error: msg } : r)));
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

  const handleDeleteExistingFile = async (songId: number, fileId: number) => {
    if (!window.confirm('Delete this file?')) return;
    setSaving(true);
    try {
      const res = await deleteSongUploadFile(fileId);
      if (res.success) {
        setDrafts(prev => prev.map(d => {
            if (d.id === songId) {
                return {
                    ...d,
                    upload_files: d.upload_files?.filter(f => f.id !== fileId)
                };
            }
            return d;
        }));
      } else {
        setError(res.error.message || 'Failed to delete file');
      }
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
                    {/* Consolidated Files Display */}
                    {( (d.upload_files && d.upload_files.length > 0) || (d.isEditing) ) && (
                      <div style={{ marginTop: '0.5rem', padding: '0.5rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            Files:
                            {d.isEditing && (
                              <input 
                                type="file" 
                                multiple 
                                onChange={(e) => {
                                    if (e.target.files) handleUploadFiles(d.id, Array.from(e.target.files));
                                    e.target.value = '';
                                }} 
                                style={{ fontSize: '0.7rem', maxWidth: '150px' }}
                              />
                            )}
                          </h4>
                          
                          {/* Existing Files */}
                          {d.upload_files && d.upload_files.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                              {(() => { console.log('Upload files:', d.upload_files); return null; })()}
                              {d.upload_files.map(file => (
                                <div key={file.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', padding: '0.2rem 0.4rem', backgroundColor: '#fff', borderRadius: '4px', border: '1px solid #eee' }}>
                                  <a 
                                    href={(() => {
  const f = file as any;
  const fileUrl = f.url || f.key || f.file_url || f.path || f.href || f.link || f.download_url || f.public_url || f.signed_url;
  if (!fileUrl) return '#';
  return fileUrl.startsWith('http') ? fileUrl : `${UPLOAD_BASE}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
})()} 
                                    target="_blank" 
                                    rel="noopener noreferrer" 
                                    style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                    title={file.file_name || file.name}
                                  >
                                    {file.file_name || file.name}
                                  </a>
                                  {d.isEditing && (
                                    <button 
                                      onClick={() => handleDeleteExistingFile(d.id, file.id)} 
                                      disabled={saving}
                                      style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', fontSize: '0.7rem' }}
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {/* New Uploads (only show when editing) */}
                          {d.isEditing && d.uploads.length > 0 && (
                              <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.5rem' }}>
                                  {d.uploads.map(u => (
                                      <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', padding: '0.2rem 0.4rem', backgroundColor: '#fff', borderRadius: '4px', border: '1px solid #eee' }}>
                                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '0.5rem' }}>
                                            {u.status === 'done' && u.data ? (
                                              <a href={(u.data.url || u.data.key || '').startsWith('http') ? (u.data.url || u.data.key) : `${UPLOAD_BASE}${(u.data.url || u.data.key || '').startsWith('/') ? '' : '/'}${u.data.url || u.data.key}`} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 500 }}>
                                                {u.file.name}
                                              </a>
                                            ) : (
                                              <span>{u.file.name} <small style={{ color: u.status === 'error' ? '#ef4444' : '#64748b' }}>({u.status})</small></span>
                                            )}
                                          </div>
                                          <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                                              {u.status === 'error' && <button onClick={() => handleRetry(d.id, u.id)} style={{ fontSize: '0.7rem' }}>Retry</button>}
                                              <button onClick={() => handleRemoveUpload(d.id, u.id)} style={{ fontSize: '0.7rem' }}>Remove</button>
                                          </div>
                                      </div>
                                  ))}
                              </div>
                          )}
                      </div>
                    )}

                          <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>{d.name || '(No Name)'}</h4>
                          <div style={{ fontSize: '0.9rem', color: '#475569' }}>
                            <span style={{ fontWeight: 500 }}>Pattern:</span> {d.pattern || '(None)'}
                          </div>
                          {d.upload_files && d.upload_files.length > 0 && (
                            <div style={{ marginTop: '0.5rem' }}>
                              <span style={{ fontWeight: 500, fontSize: '0.85rem' }}>Files:</span>
                              <ul style={{ margin: '0.25rem 0 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem' }}>
                                {d.upload_files.map(file => (
                                  <li key={file.id}>
                                    <a href={file.url} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'none' }}>
                                      {file.file_name || file.name}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    
                    {/* File upload section */}
                    {d.isEditing && (
                      <div style={{ marginTop: '0.5rem', padding: '0.5rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.8rem' }}>Files:</h4>
                          <input 
                              type="file" 
                              multiple 
                              onChange={(e) => {
                                  if (e.target.files) handleUploadFiles(d.id, Array.from(e.target.files));
                                  e.target.value = '';
                              }} 
                              style={{ marginBottom: '0.5rem', fontSize: '0.8rem' }}
                          />
                          {d.uploads.length > 0 && (
                              <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                  {d.uploads.map(u => (
                                      <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', padding: '0.2rem', backgroundColor: '#fff', borderRadius: '4px' }}>
                                          <span title={u.file.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '0.5rem' }}>{u.file.name} ({u.status})</span>
                                          <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                                              {u.status === 'done' && u.data && <a href={u.data.url} target="_blank" rel="noopener noreferrer">Download</a>}
                                              {u.status === 'error' && <button onClick={() => handleRetry(d.id, u.id)}>Retry</button>}
                                              <button onClick={() => handleRemoveUpload(d.id, u.id)}>Remove</button>
                                          </div>
                                      </div>
                                  ))}
                              </div>
                          )}
                      </div>
                    )}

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

