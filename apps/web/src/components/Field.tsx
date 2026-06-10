// Tiny form-field building blocks shared across auth pages. Keeps each page
// focused on its own logic instead of repeating Tailwind classes.
//
// Important: <Input> uses forwardRef so React Hook Form's `register('field')`
// can attach its ref. Without forwardRef the ref is dropped silently, RHF
// thinks every field is empty, and Zod reports "required" on submit.
import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700">{label}</span>
      <div className="mt-1">{children}</div>
      {error ? <p className="mt-1 text-sm text-red-600">{error}</p> : null}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input(props, ref) {
    return (
      <input
        {...props}
        ref={ref}
        className={
          'block w-full rounded border border-gray-300 px-3 py-2 text-sm shadow-sm ' +
          'focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 ' +
          (props.className ?? '')
        }
      />
    );
  },
);

export function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={
        'inline-flex items-center justify-center rounded bg-gray-900 px-4 py-2 text-sm font-medium ' +
        'text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 ' +
        (props.className ?? '')
      }
    />
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">
      {message}
    </div>
  );
}

export function FormNotice({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="rounded border border-green-200 bg-green-50 p-2 text-sm text-green-700">
      {message}
    </div>
  );
}
