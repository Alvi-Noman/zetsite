import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui';

/** Keeps the rest of the admin usable when one page fails to open. */
export default class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
        <p className="text-sm font-medium text-ink">This page didn’t open</p>
        <p className="mb-4 mt-1 text-sm text-ink-secondary">Reload to try again. Your store is not affected.</p>
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}
