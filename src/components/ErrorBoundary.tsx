import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  fallbackTitle?: string;
  homeHref?: string;
  homeLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Ocorreu um erro inesperado ao renderizar esta página.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: "" });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const {
      fallbackTitle = "Não foi possível apresentar esta secção",
      homeHref = "/",
      homeLabel = "Voltar ao início",
    } = this.props;

    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-left shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div className="min-w-0 space-y-1.5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {fallbackTitle}
              </h2>
              <p className="text-sm text-muted-foreground">
                A interface encontrou um problema temporário. Podes tentar novamente ou recarregar
                a página.
              </p>
              {this.state.errorMessage && (
                <p className="rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => window.location.reload()}
              className="min-h-[40px] active:scale-[0.97]"
            >
              <RefreshCw className="h-4 w-4" /> Recarregar página
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={this.handleRetry}
              className="min-h-[40px] active:scale-[0.97]"
            >
              Tentar novamente
            </Button>
            <Button asChild size="sm" variant="ghost" className="min-h-[40px]">
              <Link to={homeHref}>
                <Home className="h-4 w-4" /> {homeLabel}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
