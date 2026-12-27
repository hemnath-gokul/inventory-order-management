import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import start from '../../index.html?raw';
import { ProfileDialog } from '../components/ProfileDialogs';
import { AuthContext } from '../context/auth-context';
import { Look } from '../context/Look';
import { makeAuth } from '../test/purchaseOrderTestUtils';
import { dark, light, LOOK_KEY } from '../utils/theme';

const shown = () => document.documentElement.getAttribute('data-look');

function onDevice(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: dark && query.includes('dark'), media: query, addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
}

function openProfile() {
  return render(
    <Look>
      <MemoryRouter>
        <AuthContext.Provider value={makeAuth('ROLE_DEMO')}>
          <ProfileDialog onSignOut={vi.fn()} onChangePassword={vi.fn()} onClose={vi.fn()} />
        </AuthContext.Provider>
      </MemoryRouter>
    </Look>,
  );
}

describe('light and dark', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    document.documentElement.removeAttribute('data-look');
  });

  it('follows the device until the person chooses, and then keeps the choice', async () => {
    onDevice(true);
    const { unmount } = openProfile();
    expect(shown()).toBe('dark');
    expect(screen.getByRole('button', { name: 'As on this device' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(shown()).toBe('light');
    unmount();
    openProfile();
    expect(shown()).toBe('light');
    expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('prints light, and shows the screen as before afterwards', () => {
    onDevice(true);
    openProfile();
    fireEvent(window, new Event('beforeprint'));
    expect(shown()).toBe('light');
    fireEvent(window, new Event('afterprint'));
    expect(shown()).toBe('dark');
  });

  it.each([
    [null, false, 'light'],
    [null, true, 'dark'],
    ['system', true, 'dark'],
    ['light', true, 'light'],
    ['dark', false, 'dark'],
  ])('is right before the application starts: chosen %s, device dark %s', (chosen, device, expected) => {
    onDevice(device);
    if (chosen) localStorage.setItem(LOOK_KEY, chosen);
    const script = /<script>([\s\S]*?)<\/script>/.exec(start)![1];
    new Function(script)();
    expect(shown()).toBe(expected);
  });

  it('starts with the colors of the theme', () => {
    expect(start).toContain(`html { background: ${light.background.default}; }`);
    expect(start).toContain(`html[data-look='dark'] { background: ${dark.background.default};`);
  });
});
