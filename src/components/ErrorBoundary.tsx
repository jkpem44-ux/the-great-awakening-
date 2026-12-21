import { Component, type ErrorInfo, type ReactNode } from 'react';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatFriendlyFirestoreError(error),
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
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
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-8 inline-flex items-center justify-center px-7 py-3 text-sm font-medium tracking-[0.05em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
