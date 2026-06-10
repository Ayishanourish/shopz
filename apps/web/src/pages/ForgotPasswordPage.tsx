// Request-a-password-reset form. The API returns the same response whether
// or not the email exists, so the UX is identical for both — say nothing
// concrete and keep enumeration impossible.
import { zodResolver } from '@hookform/resolvers/zod';
import { RequestPasswordResetSchema, type RequestPasswordResetInput } from '@shopping-app/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { Field, FormError, FormNotice, Input, PrimaryButton } from '../components/Field';
import { authApi, ApiError } from '../lib/api';

export function ForgotPasswordPage() {
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RequestPasswordResetInput>({ resolver: zodResolver(RequestPasswordResetSchema) });

  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Forgot password</h1>

      {done ? (
        <FormNotice message="If that email exists, a reset link is on its way." />
      ) : (
        <>
          <FormError message={serverError ?? undefined} />
          <form
            className="space-y-3"
            onSubmit={handleSubmit(async (data) => {
              setServerError(null);
              try {
                await authApi.requestPasswordReset(data.email);
                setDone(true);
              } catch (err) {
                setServerError(err instanceof ApiError ? `Error ${err.status}` : 'Network error');
              }
            })}
          >
            <Field label="Email" error={errors.email?.message}>
              <Input type="email" autoComplete="email" {...register('email')} />
            </Field>
            <PrimaryButton type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? 'Sending…' : 'Send reset link'}
            </PrimaryButton>
          </form>
        </>
      )}

      <p className="text-sm text-gray-500">
        Remember your password?{' '}
        <Link className="underline" to="/login">
          Log in
        </Link>
      </p>
    </div>
  );
}
