import { Component, Suspense, type ReactNode } from 'react';
import { Button } from '@mui/material';
import { EmptyState } from './EmptyState';
import { LoadingState } from './LoadingState';

/** A page that is no longer on the server means that a new version was published since this one was opened. */
class NewVersionBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(error: unknown) {
    if (/dynamically imported module|Importing a module script failed|error loading/i.test(String(error))) {
      return { failed: true };
    }
    throw error;
  }

  render() {
    return this.state.failed ? (
      <EmptyState
        title="This page did not load"
        description="A new version may be ready, or the connection was lost. Nothing was changed."
        action={
          <Button variant="contained" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      />
    ) : (
      this.props.children
    );
  }
}

/** Around every page: shows that it is loading, and what to do when it does not load. */
export function PageFrame({ children }: { children: ReactNode }) {
  return (
    <NewVersionBoundary>
      <Suspense fallback={<LoadingState variant="table" message="Opening the page…" />}>{children}</Suspense>
    </NewVersionBoundary>
  );
}
