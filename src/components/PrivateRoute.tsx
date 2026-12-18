import { withAuthenticationRequired } from '@auth0/auth0-react';
import Loading from './Loading';
import { ComponentType } from 'react';

interface PrivateRouteProps {
  component: ComponentType<object>;
}

const PrivateRoute = ({ component }: PrivateRouteProps) => {
  const Component = withAuthenticationRequired(component, {
    onRedirecting: () => <Loading />,
  });

  return <Component />;
};

export default PrivateRoute;
