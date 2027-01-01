import type { CurrentUser } from '@labsafe/shared';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  adminUser,
  approvedUser,
  meHandler,
  pendingUser,
  publishedPageFixture,
  publishedPageHandler,
  rejectedUser,
  server,
} from '../test/msw';
import { renderApp } from '../test/render';

const SCREENS: [string, string][] = [
  ['the search page', '/'],
  ['a safety page', `/instruments/${publishedPageFixture.slug}`],
  ['the contributor area', '/contribute'],
  ['an admin screen', '/admin/review'],
  ['the not-found page', '/does-not-exist'],
  ['the assistant', '/assistant'],
];

const VISITORS: [string, CurrentUser | null][] = [
  ['an anonymous visitor', null],
  ['a pending account', pendingUser],
  ['a rejected account', rejectedUser],
  ['an approved contributor', approvedUser],
  ['an admin', adminUser],
];

describe('AppShell', () => {
  describe.each(VISITORS)('for %s', (_who, user) => {
    it.each(SCREENS)(
      'S07.1 AC1 has the header link "Ask the assistant" to /assistant on %s',
      async (_screen, path) => {
        server.use(meHandler(user), publishedPageHandler(publishedPageFixture));
        renderApp(path);

        const banner = screen.getByRole('banner');
        expect(within(banner).getByRole('link', { name: 'Ask the assistant' })).toHaveAttribute(
          'href',
          '/assistant',
        );
      },
    );
  });
});
