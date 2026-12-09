import {
  DeletedInstrument,
  PublishedSafetyPage,
  Submission,
  type SafetyPageContent,
} from '@labsafe/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from './client';
import { REVIEW_QUEUE_KEY } from './review';
import { MY_SUBMISSIONS_KEY } from './submissions';

/** The query key of `usePublishedPage(slug)`. */
export function publishedPageKey(slug: string) {
  return ['instruments', slug] as const;
}

/**
 * A published safety page for anyone, no login needed (`GET /api/instruments/:slug`, S04.2). The
 * server answers 404 for an unknown or unpublished slug. A failed background refresh keeps the
 * cached page (E03-D7); the page decides that. Not sent while `enabled` is false (a slug outside
 * `InstrumentSlugParam`).
 */
export function usePublishedPage(slug: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: publishedPageKey(slug),
    queryFn: () => apiGet(`/instruments/${encodeURIComponent(slug)}`, PublishedSafetyPage),
    enabled,
  });
}

/**
 * `POST /api/instruments/:slug/updates` with the changed page → 201 `Submission` (`kind:
 * "UPDATE"`, S05.1 AC3), as `useSubmitPage`: sent at once even offline, no `me` refresh on 401 or
 * 403 (S03.1 AC17). Success reloads My submissions and settles once that has answered; the public
 * page is unchanged, so it is not reloaded.
 */
export function useSuggestUpdate(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (content: SafetyPageContent) =>
      apiSend('POST', `/instruments/${encodeURIComponent(slug)}/updates`, Submission, content),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_SUBMISSIONS_KEY }),
  });
}

/**
 * `DELETE /api/admin/instruments/:slug` → 200 `DeletedInstrument` with the live version's name
 * (S05.3 AC3). Admins only; the server decides. Sent at once even offline, no `me` refresh on 401
 * or 403, so the confirmation stays with its message (AC7). Success drops the cached public page
 * (it no longer exists, and nothing should show or reload it) and reloads the queue (also while it
 * is not on screen, so a pending update of the page is gone when the admin lands on it) and My
 * submissions, and settles once both have answered.
 */
export function useDeleteInstrument(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: () =>
      apiSend('DELETE', `/admin/instruments/${encodeURIComponent(slug)}`, DeletedInstrument),
    onSuccess: async (deleted) => {
      queryClient.removeQueries({ queryKey: publishedPageKey(deleted.slug), exact: true });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: REVIEW_QUEUE_KEY, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: MY_SUBMISSIONS_KEY }),
      ]);
    },
  });
}
