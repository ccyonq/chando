import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedPath: string | null = null;
    let parsedOp: string | null = null;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed && typeof parsed === 'object') {
        parsedPath = parsed.path ?? null;
        parsedOp = parsed.operationType ?? null;
      }
    } catch {
      // Plain error message
    }

    return (
      <div className="min-h-screen bg-black text-[#E7E9EA] flex items-center justify-center p-6">
        <div className="max-w-md w-full border border-[#2F3336] rounded-2xl bg-[#0D0F12] p-6 space-y-4">
          <div className="flex items-center gap-3 text-[#F4212E]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h1 className="text-lg font-display font-bold text-[#E7E9EA]">
              Something went wrong
            </h1>
          </div>
          <p className="text-sm text-[#71767B] leading-relaxed">
            {parsedOp
              ? `A database ${parsedOp} request${parsedPath ? ` on "${parsedPath}"` : ''} was blocked or failed.`
              : this.state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#D4FF2A] text-black font-semibold text-sm hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Chando
          </button>
        </div>
      </div>
    );
  }
}
