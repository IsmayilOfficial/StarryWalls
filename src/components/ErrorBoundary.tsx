import { Component, ErrorInfo, ReactNode } from "react";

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
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Unexpected studio error.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("StarryWalls ErrorBoundary caught:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#070f26] p-6 text-slate-100">
          <div className="max-w-md rounded-2xl border border-blue-300/20 bg-[#0c1738] p-6 text-center shadow-2xl">
            <h1 className="font-display text-xl font-bold text-amber-100">
              Something interrupted the atelier
            </h1>
            <p className="mt-2 text-xs text-blue-200/80 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#071029] hover:bg-amber-300 transition-colors cursor-pointer"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
