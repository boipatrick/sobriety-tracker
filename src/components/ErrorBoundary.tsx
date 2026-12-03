import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-black px-6 text-center text-white">
          <div className="max-w-sm space-y-4">
            <h1 className="text-xl font-bold tracking-tight">
              Something went wrong
            </h1>
            <p className="text-sm leading-relaxed text-neutral-400">
              Your local progress is still saved. Reload the app to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[48px] rounded-2xl bg-[#FF6B1A] px-6 py-3 text-sm font-semibold text-black transition-opacity hover:opacity-95"
            >
              Reload Daymark
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
