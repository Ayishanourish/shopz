// Lands users from the password-reset email. ?token=... + new password.
import { zodResolver } from '@hookform/resolvers/zod';
import { ResetPasswordSchema, type ResetPasswordInput } from '@shopping-app/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';

import { Field, FormError, FormNotice, Input, PrimaryButton } from '../components/Field';
import { ApiError, authApi } from '../lib/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // We use the shared schema's password rules but the token comes from the URL.
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(ResetPasswordSchema),
    defaultValues: { token, password: '' },
  });

  if (!token) {
    return (
      <div className="mx-auto max-w-sm space-y-2">
        <h1 className="text-2xl font-semibold">Reset password</h1>
        <p className="text-red-700">Missing token.</p>
        <Link className="underline" to="/forgot-password">
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Reset password</h1>

      {done ? (
        <>
          <FormNotice message="Password updated. Please log in." />
          <Link className="underline" to="/login">
            Continue to log in
          </Link>
        </>
      ) : (
        <>
          <FormError message={serverError ?? undefined} />
          <form
            className="space-y-3"
            onSubmit={handleSubmit(async (data) => {
              setServerError(null);
              try {
                await authApi.resetPassword(data.token, data.password);
                setDone(true);
              } catch (err) {
                setServerError(
                  err instanceof ApiError && err.status === 400
                    ? 'Invalid or expired link.'
                    : 'Reset failed. Try again.',
                );
              }
            })}
          >
            <input type="hidden" {...register('token')} />
            <Field label="New password" error={errors.password?.message}>
              <Input type="password" autoComplete="new-password" {...register('password')} />
            </Field>
            <PrimaryButton type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? 'Updating…' : 'Update password'}
            </PrimaryButton>
          </form>
        </>
      )}
    </div>
  );
}
