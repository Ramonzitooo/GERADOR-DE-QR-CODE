import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error instanceof Error
          ? error.message
          : 'Erro inesperado durante a renderização da interface.',
    };
  }

  componentDidCatch(error: unknown, errorInfo: React.ErrorInfo): void {
    console.error('[QR PRO Studio ErrorBoundary]', error, errorInfo);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleResetState = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--fg)]"
        >
          <div className="brutal-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center gap-3 border-b-2 border-[var(--border-col)] pb-3">
              <div className="w-11 h-11 bg-[var(--error)] text-white border-2 border-[var(--border-col)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-lg uppercase">Falha na Interface</h1>
                <p className="text-xs font-mono-tabular text-[var(--fg-muted)]">
                  Ocorreu uma exceção de renderização no QR PRO Studio.
                </p>
              </div>
            </div>

            <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] font-mono-tabular text-xs break-words">
              {this.state.errorMessage}
            </div>

            <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
              Seus dados locais permanecem protegidos no navegador. Caso o conteúdo do QR Code tenha
              excedido a capacidade máxima da Versão 20, tente restaurar a visualização ou recarregar
              o aplicativo.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleResetState}
                className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
              >
                Tentar Continuar
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Recarregar Aplicativo
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
