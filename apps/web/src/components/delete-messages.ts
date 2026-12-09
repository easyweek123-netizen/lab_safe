import { ApiError } from '../api/client';

// The texts of a failed delete in `DeletePageConfirmation` (S05.3 AC7), as `decision-messages.ts`.

/** The delete failed with a network error, also while offline. */
export const DELETE_UNREACHABLE_MESSAGE =
  "Couldn't reach LabSafe. Check your connection and try again.";

/** A 404: the page is no longer published (deleted in another tab or by another admin). */
export const ALREADY_DELETED_MESSAGE = 'This page has already been deleted.';

/** A 401 while the confirmation is open. */
export const DELETE_SESSION_ENDED_MESSAGE =
  'Your session has ended. Log in again in another tab, then try again here.';

/** A 403 while the confirmation is open. */
export const DELETE_FORBIDDEN_MESSAGE = 'Only admins can delete pages.';

/** A 500, an answer outside the contract or anything else. */
export const DELETE_FAILED_MESSAGE = 'Something went wrong on our side. Try again.';

/** The `alert` of a failed delete: its text, and whether it comes with "Back to pages to review". */
export interface DeleteFailure {
  message: string;
  backToQueue: boolean;
}

/** The `alert` text of a failed delete, and whether it comes with "Back to pages to review". */
export function deleteFailure(error: unknown): DeleteFailure {
  const status = error instanceof ApiError ? error.status : null;
  switch (status) {
    case 0:
      return { message: DELETE_UNREACHABLE_MESSAGE, backToQueue: false };
    case 404:
      return { message: ALREADY_DELETED_MESSAGE, backToQueue: true };
    case 401:
      return { message: DELETE_SESSION_ENDED_MESSAGE, backToQueue: false };
    case 403:
      return { message: DELETE_FORBIDDEN_MESSAGE, backToQueue: false };
    default:
      return { message: DELETE_FAILED_MESSAGE, backToQueue: false };
  }
}
