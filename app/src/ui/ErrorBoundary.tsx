import { Component, type ReactNode } from 'react';

/**
 * Catches a fault in any screen, so that people see what to do next and not
 * a blank page. The commonest cause is a part of the app that a new version
 * has replaced since this page was opened; reloading fetches the new one.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('A screen failed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="screen">
        <h1>Something went wrong</h1>
        <p role="alert">
          This screen could not be shown. What you have saved is safe. Reloading usually fixes it.
        </p>
        <div className="button-row">
          <button type="button" className="button primary" onClick={() => window.location.reload()}>
            Reload
          </button>
          <a className="button as-link" href="/">
            Go to the start
          </a>
        </div>
      </main>
    );
  }
}
