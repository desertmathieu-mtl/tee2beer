import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { dismissBootSplash } from '../lib/splash';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

/**
 * Filet de sécurité racine : masque toujours le splash screen en cas d'erreur
 * inattendue au démarrage (ex. chunk obsolète après déploiement) et propose
 * un rechargement propre en un clic.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    dismissBootSplash();
  }

  private handleHardReload = () => {
    if (typeof caches !== 'undefined') {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .finally(() => window.location.reload());
      return;
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#f5f5ef] px-6 text-center text-[#0f172a]">
        <img
          src="/icon-192.png"
          alt="Tee2Beer"
          width={64}
          height={64}
          className="h-16 w-16 rounded-full shadow-md"
        />
        <h1 className="font-display mt-4 text-lg font-extrabold">
          Mise à jour nécessaire
        </h1>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#5c6b66]">
          Une nouvelle version de Tee2Beer vient d’être publiée. Recharge la page pour continuer.
        </p>
        <button
          type="button"
          onClick={this.handleHardReload}
          className="hero-fairway mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 text-xs font-extrabold text-white shadow-md"
        >
          <RefreshCw className="h-4 w-4" />
          Recharger Tee2Beer
        </button>
      </div>
    );
  }
}
