// Signup flow. Doesn't auto-login on success — instead asks the user to check
// their email. Why? Two reasons:
//   1. Verifying email before granting full access reduces fake-account spam.
//   2. It exercises the email pipeline early — easier to debug while you have
//      one user (you) than after launch.
import { zodResolver } from '@hookform/resolvers/zod';
import { SignupSchema, type SignupInput } from '@shopping-app/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { Field, FormError, FormNotice, Input, PrimaryButton } from '../components/Field';
import { authApi, ApiError } from '../lib/api';

export function SignupPage() {
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({ resolver: zodResolver(SignupSchema) });

  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Create an account</h1>

      <FormNotice message={serverMessage ?? undefined} />
      <FormError message={serverError ?? undefined} />

      <form
        className="space-y-3"
        onSubmit={handleSubmit(async (data) => {
          setServerError(null);
          try {
            const res = await authApi.signup(data);
            setServerMessage(res.message);
          } catch (err) {
            setServerError(err instanceof ApiError ? `Error: ${err.status}` : 'Network error');
          }
        })}
      >
        <Field label="Name" error={errors.name?.message}>
          <Input type="text" autoComplete="name" {...register('name')} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <Input type="password" autoComplete="new-password" {...register('password')} />
        </Field>
        <PrimaryButton type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Creating…' : 'Sign up'}
        </PrimaryButton>
      </form>

      <p className="text-sm text-gray-500">
        Already have an account?{' '}
        <Link className="underline" to="/login">
          Log in
        </Link>
      </p>
    </div>
  );
}
