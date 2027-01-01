import { AssistantReply } from '@labsafe/shared';
import { useMutation } from '@tanstack/react-query';
import { apiSend } from './client';

/** The client's backstop: a question with no reply after this long fails (S07.1 AC9). */
export const ASK_TIMEOUT_MS = 20_000;

/**
 * `POST /api/assistant/ask` with one trimmed question → 200 `AssistantReply`, the same for everyone
 * (S07.1). A mutation, so the reply lives only in memory and the next question replaces it; nothing
 * goes to the address, storage or a cookie. Sent at once even offline and never retried, so a
 * failure shows at once; a request with no reply after `ASK_TIMEOUT_MS` is aborted (status 0).
 * Nothing is cached about it, so nothing is invalidated. The question sent is `variables`.
 */
export function useAskAssistant() {
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (question: string) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
      try {
        return await apiSend(
          'POST',
          '/assistant/ask',
          AssistantReply,
          { question },
          { signal: controller.signal },
        );
      } finally {
        clearTimeout(timer);
      }
    },
  });
}
