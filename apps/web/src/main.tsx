// Entry point. Wires up the providers that wrap the entire React tree:
//   - QueryClientProvider: gives every component access to TanStack Query (server state)
//   - BrowserRouter: provides routing context
//   - StrictMode: catches accidental side effects in dev (intentional double-renders)

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import { App } from './App.js';
import { AuthProvider } from './auth/AuthContext.js';
import { initSentry } from './lib/sentry.js';
import './index.css';

// Init Sentry before rendering so it captures even early-render errors.
initSentry();

// One QueryClient instance lives for the lifetime of the app.
// Defaults chosen to be safe-but-not-chatty:
//   - staleTime 30s: don't re-fetch on every focus while data is "fresh enough"
//   - retry 1: retry transient network errors once, then surface to the UI
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

// `index.html` ships with <div id="root">, so the lookup can't be null at runtime.
const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Mount point #root missing');

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
