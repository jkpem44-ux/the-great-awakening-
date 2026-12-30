import { Component, type ErrorInfo, type ReactNode } from 'react';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';
import { performSafeBundleRollback } from '../utils/appUpdates';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  recovering: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '', recovering: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatFriendlyFirestoreError(error),
      recovering: false,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '', recovering: false });
    window.location.reload();
  };

  private handleSafeRollback = () => {
    this.setState({ recovering: true });
    void performSafeBundleRollback(true);
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070705] text-[#F4EFE6] flex items-center justify-center px-6 py-16">
          <div className="max-w-lg w-full border border-[#D4AF37]/30 bg-[#0E0D0A] p-8 md:p-10 text-center">
            <p className="text-xs tracking-[0.16em] text-[#D4AF37]">
              The Great Awakening Fellowship
            </p>
            <h1 className="mt-4 font-display text-2xl md:text-3xl tracking-[0.04em] text-[#FAF5E9]">
              Something went wrong
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#CFC7B6]">
              {this.state.message || 'An unexpected error interrupted this page.'}
            </p>
            <p className="mt-2 text-xs text-[#9E9484]">
              Your offline Bible, highlights, notes, and sign-in remain safely stored.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full sm:w-auto inline-flex items-center justify-center px-7 py-3 text-sm font-medium tracking-[0.05em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
              >
                Reload Page
              </button>
              <button
                type="button"
                disabled={this.state.recovering}
                onClick={this.handleSafeRollback}
                className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 text-xs font-medium tracking-[0.04em] border border-[#D4AF37]/45 text-[#EED486] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer disabled:opacity-60"
              >
                {this.state.recovering ? 'Recovering...' : 'Safe Cache Recovery'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
