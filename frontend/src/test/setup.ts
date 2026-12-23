import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// findBy and waitFor still return as soon as they succeed. This only stops them giving up after one
// second, which the first run on a cold machine can need for a single role lookup.
configure({ asyncUtilTimeout: 5_000 });

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof window !== 'undefined' && !('ResizeObserver' in window)) {
  Object.defineProperty(window, 'ResizeObserver', {
    writable: true,
    configurable: true,
    value: ResizeObserverStub,
  });
}
