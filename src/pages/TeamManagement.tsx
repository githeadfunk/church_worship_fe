import { useEffect, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { getWorshipRoles, WorshipRole, setAccessTokenProvider } from '../services/api';
import EditRolesModal from '../components/EditRolesModal';

const TeamManagement = () => {
  const { getAccessTokenSilently } = useAuth0();
  const [roles, setRoles] = useState<WorshipRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  useEffect(() => {
    setAccessTokenProvider(getAccessTokenSilently);
    fetchRoles();
  }, [getAccessTokenSilently]);

  const fetchRoles = async () => {
    try {
      setLoading(true);
      const result = await getWorshipRoles();
      if (result.success) {
        setRoles(result.data.roles);
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError('An unexpected error occurred while fetching roles.');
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

      <EditRolesModal 
        isOpen={isEditModalOpen} 
        onClose={() => setIsEditModalOpen(false)} 
        onSave={fetchRoles}
      />
    </div>
  );
};

export default TeamManagement;
