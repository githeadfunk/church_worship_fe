import { useState, useEffect } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { getWorshipMembers, WorshipMember, setAccessTokenProvider, getUserByAuth0Id, createUser } from '../services/api';

const Profile = () => {
  const { user, getAccessTokenSilently } = useAuth0();

  const [fullName, setFullName] = useState(user?.name || '');
  const [isNewUser, setIsNewUser] = useState(false);
  const [isWorshipMember, setIsWorshipMember] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<number | ''>('');
  const [members, setMembers] = useState<WorshipMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const handleSave = async () => {
    if (!user?.sub) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const result = await createUser({
        auth0_sub: user.sub,
        full_name: fullName || undefined,
        member_id: isWorshipMember && typeof selectedMemberId === 'number' ? selectedMemberId : undefined,
      });
      if (result.success) {
        setSaveMessage('Profile created successfully!');
        setIsNewUser(false);
      } else {
        setSaveMessage(result.error?.message || 'Failed to create profile.');
      }
    } catch {
      setSaveMessage('Failed to create profile.');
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
          if (result.data?.name) {
            setFullName(result.data.name);
          }
          if (result.data?.member_id) {
            setIsWorshipMember(true);
            setSelectedMemberId(result.data.member_id);
          }
        } else {
          setIsNewUser(true);
        }
      })
      .catch(() => {
        // Ignore errors; fall back to Auth0 user name.
      });
  }, [user?.sub, getAccessTokenSilently]);

  useEffect(() => {
    if (isWorshipMember) {
      setLoadingMembers(true);
      getWorshipMembers()
        .then((result) => {
          if (result.success) {
            setMembers(result.data.members || []);
          }
        })
        .finally(() => setLoadingMembers(false));
    }
  }, [isWorshipMember]);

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

        {isNewUser && (
          <div className="profile-details" style={{ color: '#d32f2f', marginBottom: '1rem' }}>
            <p>Welcome! We couldn't find your account yet.</p>
            <p>Please update your Full Name below to complete your profile.</p>
          </div>
        )}

        <div className="profile-details">
          <label htmlFor="fullName">Full Name</label>
          <input
            id="fullName"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Enter your full name"
          />
          <button
            className="btn-save"
            onClick={handleSave}
            disabled={saving || !fullName?.trim()}
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
          {saveMessage && (
            <p style={{ color: saving ? '#1976d2' : '#d32f2f', marginTop: '0.5rem' }}>
              {saveMessage}
            </p>
          )}
        </div>

        <div className="profile-details">
          <label>Are you a worship member?</label>
          <div>
            <label>
              <input
                type="radio"
                name="worshipMember"
                value="yes"
                checked={isWorshipMember}
                onChange={() => setIsWorshipMember(true)}
              />
              Yes
            </label>
            <label style={{ marginLeft: '1rem' }}>
              <input
                type="radio"
                name="worshipMember"
                value="no"
                checked={!isWorshipMember}
                onChange={() => setIsWorshipMember(false)}
              />
              No
            </label>
          </div>
        </div>

        {isWorshipMember && (
          <div className="profile-details">
            <h3>Which member from below is you?</h3>
            {loadingMembers ? (
              <p>Loading members...</p>
            ) : (
              <select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value ? Number(e.target.value) : '')}
                disabled={loadingMembers}
              >
                <option value="">-- Select a member --</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Profile;
