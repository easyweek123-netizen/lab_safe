import type { DeletedInstrument } from '@labsafe/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { useDeleteInstrument } from '../api/instruments';
import { type DeleteFailure, deleteFailure } from './delete-messages';

interface DeletePageConfirmationProps {
  /** The published page's address. */
  slug: string;
  /** The page's name, for the heading "Delete <name>?". */
  name: string;
  /** The confirmation heading's level under the caller's headings (2 on the public page, 3 in a row). */
  headingLevel: 2 | 3;
  /** What to do once the page is deleted; the callers go to `/admin/review` with the confirmation. */
  onDeleted: (deleted: DeletedInstrument) => void;
  /**
   * When given, a 404 calls this instead of the in-place `alert` with "Back to pages to review"
   * (S06.3 search rows). Without it, behaviour is unchanged.
   */
  onNotFound?: () => void;
  /**
   * The `alert` of a failed delete; by default the S05.3 AC7 texts (`deleteFailure`). The
   * deletion request's page passes the S05.4 AC10 texts.
   */
  failureFor?: (error: unknown) => DeleteFailure;
}

const DELETE_BUTTON_CLASS =
  'min-h-11 rounded bg-red-700 px-5 py-2 text-base font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60';

const OPEN_BUTTON_CLASS =
  'min-h-11 rounded border border-red-700 px-5 py-2 text-base font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700';

const CANCEL_BUTTON_CLASS =
  'min-h-11 rounded border border-slate-500 px-5 py-2 text-base font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60';

/** A stable ref callback: focuses the element once, when it is mounted. */
function focusOnMount(element: HTMLElement | null) {
  element?.focus();
}

// "Delete page" and its confirmation in place (S05.3 AC2, AC3, AC7), for an admin on the public
// page, in their own live row of My submissions, and in a search result row (S06.3); the callers
// show it only to approved admins, the server still decides. Opening moves the focus to the
// heading; Cancel and Escape (on the document, so also after the focus left) close it, send
// nothing and return the focus to "Delete page". While sent: "Deleting…" and both buttons
// disabled; Escape does nothing then. A failure keeps the confirmation open with one `alert`
// (the mutation drops its error when it runs again); a 404 adds "Back to pages to review"
// unless `onNotFound` is given (search rows).
export function DeletePageConfirmation({
  slug,
  name,
  headingLevel,
  onDeleted,
  onNotFound,
  failureFor = deleteFailure,
}: DeletePageConfirmationProps) {
  const [open, setOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const deletion = useDeleteInstrument(slug);
  // Still disabled after success, until the caller has left the page.
  const busy = deletion.isPending || deletion.isSuccess;
  const notFoundHandled =
    onNotFound !== undefined &&
    deletion.isError &&
    deletion.error instanceof ApiError &&
    deletion.error.status === 404;
  const failure = deletion.isError && !notFoundHandled ? failureFor(deletion.error) : null;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';

  function close() {
    deletion.reset();
    // Render the opening button first, so it can take the focus back.
    flushSync(() => setOpen(false));
    openButton.current?.focus();
  }

  // Escape from anywhere while open (S05.3 B2 / S06.3 AC6); subscription only, no computed state.
  useEffect(() => {
    if (!open || busy) {
      return;
    }
    function onDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        deletion.reset();
        flushSync(() => setOpen(false));
        openButton.current?.focus();
      }
    }
    document.addEventListener('keydown', onDocumentKeyDown);
    return () => {
      document.removeEventListener('keydown', onDocumentKeyDown);
    };
  }, [open, busy, deletion]);

  function confirm() {
    deletion.mutate(undefined, {
      onSuccess: (deleted) => onDeleted(deleted),
      onError: (error) => {
        if (onNotFound !== undefined && error instanceof ApiError && error.status === 404) {
          onNotFound();
        }
      },
    });
  }

  if (!open) {
    return (
      <button
        ref={openButton}
        type="button"
        onClick={() => setOpen(true)}
        className={OPEN_BUTTON_CLASS}
      >
        Delete page
      </button>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="w-full min-w-0 space-y-3 rounded border border-red-700 px-4 py-3"
    >
      <Heading
        id={headingId}
        ref={focusOnMount}
        tabIndex={-1}
        className="text-xl font-semibold break-words text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        {`Delete ${name}?`}
      </Heading>
      <p className="text-base text-slate-900">
        Students will no longer find this page. Its photos and any update or deletion request
        waiting for review are removed too. This can't be undone.
      </p>
      {failure && (
        <div
          role="alert"
          className="space-y-3 rounded border border-red-700 bg-red-50 px-4 py-3 text-base break-words text-slate-900"
        >
          <p>{failure.message}</p>
          {failure.backToQueue && (
            <Link
              to="/admin/review"
              className="inline-block font-medium text-blue-700 underline hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Back to pages to review
            </Link>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={confirm} disabled={busy} className={DELETE_BUTTON_CLASS}>
          {deletion.isPending ? 'Deleting…' : 'Delete page'}
        </button>
        <button type="button" onClick={close} disabled={busy} className={CANCEL_BUTTON_CLASS}>
          Cancel
        </button>
      </div>
    </section>
  );
}
