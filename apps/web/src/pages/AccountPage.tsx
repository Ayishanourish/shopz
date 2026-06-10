// Minimal "you're logged in" page. Shows the user's profile and a logout button.
// Real account features (orders, addresses) land in later phases.
import { useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { PrimaryButton } from '../components/Field';

export function AccountPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null; // ProtectedRoute already guards; defensive guard for type narrowing.

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Your account</h1>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-gray-500">Name</dt>
        <dd>{user.name}</dd>
        <dt className="text-gray-500">Email</dt>
        <dd>{user.email}</dd>
        <dt className="text-gray-500">Role</dt>
        <dd>{user.role}</dd>
        <dt className="text-gray-500">Verified</dt>
        <dd>{user.emailVerifiedAt ? 'yes' : 'no'}</dd>
      </dl>
      <PrimaryButton
        onClick={async () => {
          await logout();
          navigate('/');
        }}
      >
        Log out
      </PrimaryButton>
    </div>
  );
}
