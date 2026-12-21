import { useState, useEffect } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { setAccessTokenProvider, getSongs, createSong, updateSong, deleteSong, Song, ApiResponse } from '../services/api';
import '../components/AddWorshipModal.css';

interface SongDraft {
  id: number;
  name: string;
  pattern: string;
  originalName: string;
  originalPattern: string;
  isNew?: boolean;
}

const SongList = () => {
  const { isAuthenticated, getAccessTokenSilently } = useAuth0();
  const [songs, setSongs] = useState<Song[]>([]);
  const [drafts, setDrafts] = useState<SongDraft[]>([]);
  const [expanded, setExpanded] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState({ name: '' });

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
        setDrafts(list.map(s => ({ id: s.id, name: s.name, pattern: s.pattern ?? '', originalName: s.name, originalPattern: s.pattern ?? '' })));
      } else setError(res.error.message || 'Failed to load');
    } catch { setError('Unexpected error occurred'); }
    finally { setLoading(false); }
  };

  const handleAdd = () => setDrafts(prev => [{ id: Date.now() * -1, name: '', pattern: '', originalName: '', originalPattern: '', isNew: true }, ...prev]);
  const handleChange = (id: number, field: 'name' | 'pattern', val: string) => setDrafts(prev => prev.map(d => d.id === id ? { ...d, [field]: val } : d));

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

  const handleSave = async () => {
    const toCreate = drafts.filter(d => d.isNew && d.name.trim());
    const toUpdate = drafts.filter(d => !d.isNew && (d.name !== d.originalName || d.pattern !== d.originalPattern));
    if (!toCreate.length && !toUpdate.length) { setExpanded(false); return; }

    setSaving(true);
    setError(null);
    try {
      const promises = [
        ...toCreate.map(d => createSong({ name: d.name.trim(), pattern: d.pattern.trim() || undefined })),
        ...toUpdate.map(d => updateSong(d.id, { name: d.name.trim(), pattern: d.pattern.trim() || undefined })),
      ];
      const results = await Promise.all(promises);
      if (results.some(r => !r.success)) setError('Failed to save some songs');
      else await fetchData(filter.name);
    } catch { setError('Failed to save songs'); }
    finally { setSaving(false); }
  };

  const handleFilter = (val: string) => {
    const next = { name: val };
    setFilter(next);
    clearTimeout((window as any).__timer);
    (window as any).__timer = setTimeout(() => fetchData(next.name), 300);
  };

  return (
    <div className="page song-list-page">
      <h1>Song List</h1>
      <section style={{ padding: '1.5rem', backgroundColor: '#f9f9f9', borderRadius: '8px', border: '1px solid #eee', marginTop: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Songs:</h3>
          <button className="btn-secondary" style={{ padding: '0.25rem 0.75rem' }} onClick={() => {
            if (expanded) setDrafts(songs.map(s => ({ id: s.id, name: s.name, pattern: s.pattern ?? '', originalName: s.name, originalPattern: s.pattern ?? '' })));
            setExpanded(!expanded);
          }}>{expanded ? 'Collapse' : 'Expand'}</button>
          {expanded && (
            <>
              <button className="btn-secondary" style={{ padding: '0.25rem 0.75rem' }} onClick={handleAdd} disabled={saving || loading}>Add</button>
              <button className="btn-primary" style={{ padding: '0.25rem 0.75rem' }} onClick={handleSave} disabled={saving || loading}>{saving ? 'Saving...' : 'Save Changes'}</button>
            </>
          )}
        </div>

        {!expanded && (
          <div style={{ marginTop: '0.5rem', textAlign: 'left' }}>
            {loading ? <span>Loading...</span> : error ? <span style={{ color: 'red' }}>{error}</span> : <span>{songs.length === 0 ? 'No songs found.' : songs.map(s => s.name).join(', ')}</span>}
          </div>
        )}

        {expanded && (
          <div style={{ marginTop: '0.5rem', overflowX: 'auto', maxHeight: '60vh', overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '8px', backgroundColor: '#fff' }}>
            {error && <p style={{ color: 'red', padding: '0.5rem' }}>{error}</p>}
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #333' }}>
                  <th style={{ textAlign: 'left', padding: '0.75rem', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Name</th>
                  <th style={{ textAlign: 'left', padding: '0.75rem', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Pattern</th>
                  <th style={{ textAlign: 'left', padding: '0.75rem', backgroundColor: '#f5f5f5', position: 'sticky', top: 0, zIndex: 2 }}>Action</th>
                </tr>
                <tr style={{ borderBottom: '2px solid #333' }}>
                  <th style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1, padding: '0.5rem' }}><input type="text" placeholder="Filter by name..." value={filter.name} onChange={e => handleFilter(e.target.value)} style={{ width: '100%', padding: '0.4rem' }} /></th>
                  <th style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1, padding: '0.5rem' }}></th>
                  <th style={{ position: 'sticky', top: '2.85rem', backgroundColor: '#fff', zIndex: 1, padding: '0.5rem' }}></th>
                </tr>
              </thead>
              <tbody>
                {drafts.length === 0 ? (
                  <tr><td colSpan={3} style={{ padding: '0.75rem', color: '#666' }}>No songs found.</td></tr>
                ) : (
                  drafts.map((d, idx) => (
                    <tr key={d.id} style={{ borderBottom: '1px solid #e0e0e0', backgroundColor: d.isNew ? '#c8d0ff' : (idx % 2 === 0 ? '#fff' : '#fafafa') }}>
                      <td style={{ padding: '0.75rem' }}><input type="text" value={d.name} disabled={saving} onChange={e => handleChange(d.id, 'name', e.target.value)} placeholder="Song Name" style={{ width: '100%', padding: '0.5rem' }} /></td>
                      <td style={{ padding: '0.75rem' }}><input type="text" value={d.pattern} disabled={saving} onChange={e => handleChange(d.id, 'pattern', e.target.value)} placeholder="Pattern" style={{ width: '100%', padding: '0.5rem' }} /></td>
                      <td style={{ padding: '0.75rem' }}><button onClick={() => handleDelete(d)} disabled={saving} style={{ padding: '0.4rem 0.6rem', backgroundColor: '#f44336', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>✕</button></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default SongList;

