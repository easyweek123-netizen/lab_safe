import { ApiError } from '../api/client';
import type { DeleteFailure } from './delete-messages';
import { PAGE_DELETED_MESSAGE } from './safety-page-form/failure-messages';

// The `alert` texts of a failed deletion-request action (S05.4 AC10): requesting in the live row
// of My submissions, and the admin's actions on the request's page.

/** The action failed with a network error, also while offline. */
export const DELETION_REQUEST_UNREACHABLE_MESSAGE =
  "Couldn't reach LabSafe. Check your connection and try again.";

/** A 401 while the confirmation or the request's page is open. */
export const DELETION_REQUEST_SESSION_ENDED_MESSAGE =
  'Your session has ended. Log in again in another tab, then try again here.';

/** A 500, an answer outside the contract, or a 403 or 409 without the server's message. */
export const DELETION_REQUEST_FAILED_MESSAGE = 'Something went wrong on our side. Try again.';

/** The `alert` text of a failed deletion-request action. */
export function deletionRequestFailure(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return DELETION_REQUEST_FAILED_MESSAGE;
  }
  switch (error.status) {
    case 0:
      return DELETION_REQUEST_UNREACHABLE_MESSAGE;
    case 401:
      return DELETION_REQUEST_SESSION_ENDED_MESSAGE;
    case 403:
    case 409:
      // The server's own message, e.g. "Deletion has already been requested."
      return error.code ? error.message : DELETION_REQUEST_FAILED_MESSAGE;
    case 404:
      return PAGE_DELETED_MESSAGE;
    default:
      return DELETION_REQUEST_FAILED_MESSAGE;
  }
}

/**
 * The `alert` of a failed "Delete page" on the request's page (S05.4 AC10): the texts above, and
 * "Back to pages to review" after a 404, as `DeletePageConfirmation` shows it by default.
 */
export function deletionRequestDeleteFailure(error: unknown): DeleteFailure {
  return {
    message: deletionRequestFailure(error),
    backToQueue: error instanceof ApiError && error.status === 404,
  };
}
