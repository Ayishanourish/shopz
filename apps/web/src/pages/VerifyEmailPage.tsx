// Landing page for email-verify links. Reads ?token=... from the URL and
// posts it to the API. We do this in a useEffect rather than waiting for a
// click so users hitting the link from their email get instant feedback.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { ApiError, authApi } from '../lib/api';

type Status = 'pending' | 'success' | 'error';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [status, setStatus] = useState<Status>('pending');
  // Guard against React 18 strict-mode double-mount in dev firing the request twice.
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    if (!token) {
      setStatus('error');
      return;
    }
    authApi
      .verifyEmail(token)
      .then(() => setStatus('success'))
      .catch((err: unknown) => {
        if (err instanceof ApiError) setStatus('error');
        else setStatus('error');
      });
  }, [token]);

  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Email verification</h1>
      {status === 'pending' && <p className="text-gray-600">Verifying…</p>}
      {status === 'success' && (
        <>
          <p className="text-green-700">Your email is verified.</p>
          <Link className="underline" to="/login">
            Continue to log in
          </Link>
        </>
      )}
      {status === 'error' && (
        <>
          <p className="text-red-700">This link is invalid or expired.</p>
          <Link className="underline" to="/signup">
            Sign up again
          </Link>
        </>
      )}
    </div>
  );
}
