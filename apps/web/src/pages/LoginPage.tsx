// Login form. On success, redirects to wherever the user was trying to go
// before being redirected to /login (carried in location.state.from).
import { zodResolver } from '@hookform/resolvers/zod';
import { LoginSchema, type LoginInput } from '@shopping-app/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { Field, FormError, Input, PrimaryButton } from '../components/Field';
import { ApiError } from '../lib/api';

type LocationState = { from?: { pathname?: string } } | null;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(LoginSchema) });

  const from = (location.state as LocationState)?.from?.pathname ?? '/';

  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Log in</h1>
      <FormError message={serverError ?? undefined} />

      <form
        className="space-y-3"
        onSubmit={handleSubmit(async (data) => {
          setServerError(null);
          try {
            await login(data.email, data.password);
            navigate(from, { replace: true });
          } catch (err) {
            setServerError(
              err instanceof ApiError && err.status === 401
                ? 'Invalid email or password.'
                : 'Login failed.',
            );
          }
        })}
      >
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...register('password')} />
        </Field>
        <PrimaryButton type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Logging in…' : 'Log in'}
        </PrimaryButton>
      </form>

      <div className="flex justify-between text-sm text-gray-500">
        <Link className="underline" to="/forgot-password">
          Forgot password?
        </Link>
        <Link className="underline" to="/signup">
          Create account
        </Link>
      </div>
    </div>
  );
}
