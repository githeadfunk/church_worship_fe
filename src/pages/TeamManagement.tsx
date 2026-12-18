import { useEffect, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { getWorshipRoles, getWorshipMembers, WorshipRole, WorshipMember, setAccessTokenProvider } from '../services/api';
import EditRolesModal from '../components/EditRolesModal';
import EditMembersModal from '../components/EditMembersModal';

const TeamManagement = () => {
  const { getAccessTokenSilently } = useAuth0();
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [members, setMembers] = useState<WorshipMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isMemberEditModalOpen, setIsMemberEditModalOpen] = useState(false);

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
    fetchRoles();
    fetchMembers();
  }, [getAccessTokenSilently]);

  const fetchRoles = async () => {
    try {
      const result = await getWorshipRoles();
      if (result.success) {
        setRoles(result.data.roles);
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('An unexpected error occurred while fetching roles.');
      console.error(err);
    }
  };

  const fetchMembers = async () => {
    try {
      const result = await getWorshipMembers();
      if (result.success) {
        setMembers(result.data.members);
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('An unexpected error occurred while fetching members.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page team-management-page">
      <h1>Team Management</h1>

      <section className="roles-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Roles:</h3>
          {loading ? (
            <span>Loading roles...</span>
          ) : error ? (
            <span className="error-message">Error: {error}</span>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span>
                {roles.length === 0 ? 'No roles found.' : roles.map(r => r.name).join(', ')}
              </span>
              <button
                className="btn-secondary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={() => setIsEditModalOpen(true)}
              >
                Edit
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="members-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Worship Members:</h3>
          {loading ? (
            <span>Loading members...</span>
          ) : error ? (
            <span className="error-message">Error: {error}</span>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span>
                {members.length === 0
                  ? 'No members found.'
                  : members.map(member => member.name).join(', ')}
              </span>
              <button
                className="btn-secondary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.9rem' }}
                onClick={() => setIsMemberEditModalOpen(true)}
              >
                Edit
              </button>
            </div>
          )}
        </div>
      </section>
      
      <EditRolesModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSave={fetchRoles}
      />

      <EditMembersModal
        isOpen={isMemberEditModalOpen}
        onClose={() => setIsMemberEditModalOpen(false)}
        onSave={() => {
          fetchMembers();
          fetchRoles();
        }}
      />
    </div>
  );
};

export default TeamManagement;

