import { useState, useEffect } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { getWorshipMembers, WorshipMember, setAccessTokenProvider, getUserByAuth0Id, createUser, updateUser } from '../services/api';
import '../components/shared.css';

const Profile = () => {
  const { user, getAccessTokenSilently } = useAuth0();

  const [fullName, setFullName] = useState(user?.name || user?.email || '');
  const [isNewUser, setIsNewUser] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<number | ''>('');
  const [isNotAMember, setIsNotAMember] = useState(false);
  const [members, setMembers] = useState<WorshipMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);

  const handleSave = async () => {
    if (!user?.sub) return;
    setSaving(true);
    setSaveMessage(null);
    setSaveError(false);
    try {
      const payload = {
        auth0_sub: user.sub,
        full_name: fullName || undefined,
        member_id:
          isNotAMember
            ? null
            : typeof selectedMemberId === 'number'
            ? selectedMemberId
            : undefined,
      };

      const result = isNewUser
        ? await createUser(payload)
        : await updateUser(user.sub, payload);

      if (result.success) {
        setSaveMessage(isNewUser ? 'Profile created successfully!' : 'Profile updated successfully!');
        setIsNewUser(false);
        setSaveError(false);
        if (result.data) {
          const savedName = result.data.full_name || result.data.name;
          if (savedName) {
            setFullName(savedName);
          }
        }
      } else {
        setSaveMessage(result.error?.message || (isNewUser ? 'Failed to create profile.' : 'Failed to update profile.'));
        setSaveError(true);
      }
    } catch {
      setSaveMessage(isNewUser ? 'Failed to create profile.' : 'Failed to update profile.');
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
  }, [getAccessTokenSilently]);

  useEffect(() => {
    if (!user?.sub) return;
    setAccessTokenProvider(getAccessTokenSilently);
    getUserByAuth0Id(user.sub)
      .then((result) => {
        if (result.success && result.data) {
          // User exists — hide the "new user" message.
          setIsNewUser(false);
          // Use full name (full_name or name) from database profile if available, otherwise fall back to Auth0 email
          const savedName = result.data.full_name || result.data.name;
          if (savedName) {
            setFullName(savedName);
          } else if (user?.email) {
            setFullName(user.email);
          }
          if (result.data?.member_id !== undefined && result.data?.member_id !== null) {
            setSelectedMemberId(result.data.member_id);
            setIsNotAMember(false);
          } else if (result.data?.member_id === null) {
            setSelectedMemberId('');
            setIsNotAMember(true);
          }
        } else {
          setIsNewUser(true);
          // Fall back to Auth0 email when no database record found
          if (user?.email) {
            setFullName(user.email);
          }
        }
      })
      .catch(() => {
        // Ignore errors; fall back to Auth0 email.
        if (user?.email) {
          setFullName(user.email);
        }
      });
  }, [user?.sub, getAccessTokenSilently, user?.email]);

  useEffect(() => {
    if (!user?.sub) return;
    setLoadingMembers(true);
    getWorshipMembers()
      .then((result) => {
        if (result.success) {
          setMembers(result.data.members || []);
        }
      })
      .finally(() => setLoadingMembers(false));
  }, [user?.sub]);

  if (!user) {
    return null;
  }

  return (
    <div className="page profile-page">
      <h1>User Profile</h1>

      <section style={{ maxWidth: '480px', margin: '1.5rem auto', padding: '1.5rem', backgroundColor: '#f9f9f9', borderRadius: '8px', border: '1px solid #eee' }}>
        {isNewUser && (
          <div style={{ marginBottom: '1rem' }}>
            <p className="error-message">Welcome! We couldn't find your account yet.</p>
            <p className="error-message">Please update your Full Name below to complete your profile.</p>
          </div>
        )}

        <div className="form-group">
          <label style={{ fontSize: '0.9rem', color: '#666', fontWeight: 500, textAlign: 'left' }} htmlFor="fullName">Full Name</label>
          <input
            id="fullName"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Enter your full name"
            style={{ width: '100%', height: '32px', padding: '0.2rem 0.5rem', fontSize: '0.9rem', boxSizing: 'border-box' }}
          />
        </div>

        <div className="form-group">
          <label style={{ fontSize: '0.9rem', color: '#666', fontWeight: 500, textAlign: 'left' }}>Are you a worship member?</label>
          {loadingMembers ? (
            <p>Loading members...</p>
          ) : (
            <select
              value={selectedMemberId}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '') {
                  setIsNotAMember(true);
                  setSelectedMemberId('');
                } else {
                  setIsNotAMember(false);
                  setSelectedMemberId(Number(val));
                }
              }}
              disabled={loadingMembers}
              className="member-role-select"
              style={{ height: '32px', padding: '0.2rem 0.5rem', fontSize: '0.9rem', boxSizing: 'border-box' }}
            >
              <option value="">Not a member</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="form-group" style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
          <button
            className="btn-primary"
            onClick={handleSave}
            disabled={saving || !fullName?.trim()}
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
          {saveMessage && (
            <p className="error-message" style={{ margin: 'auto 0', color: saving ? '#646cff' : (saveError ? '#ff4d4f' : '#52c41a'), backgroundColor: saving ? 'rgba(100, 108, 255, 0.05)' : (saveError ? 'rgba(255, 77, 79, 0.05)' : 'rgba(82, 196, 26, 0.05)'), borderLeftColor: saving ? '#646cff' : (saveError ? '#ff4d4f' : '#52c41a') }}>
              {saveMessage}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};

export default Profile;
