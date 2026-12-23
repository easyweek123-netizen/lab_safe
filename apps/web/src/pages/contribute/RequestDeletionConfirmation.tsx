import type { LivePage } from '@labsafe/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRequestDeletion } from '../../api/submissions';
import { deletionRequestFailure } from '../../components/deletion-request-messages';

interface RequestDeletionConfirmationProps {
  /** The published page's address. */
  slug: string;
  /** The live version's name, for the heading "Request deletion of <name>?". */
  name: string;
  /** The page's deletion request from My submissions, or null. */
  deletionRequest: LivePage['deletionRequest'];
}

const SEND_BUTTON_CLASS =
  'min-h-11 rounded bg-red-700 px-5 py-2 text-base font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60';

const OPEN_BUTTON_CLASS =
  'min-h-11 rounded border border-red-700 px-5 py-2 text-base font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700';

const CANCEL_BUTTON_CLASS =
  'min-h-11 rounded border border-slate-500 px-5 py-2 text-base font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60';

/** A stable ref callback: focuses the element once, when it is mounted. */
function focusOnMount(element: HTMLElement | null) {
  element?.focus();
}

// The deletion request of a contributor's live row in My submissions (S05.4 AC1, AC5, AC10). The
// state comes from `livePage.deletionRequest` only: pending shows "Deletion requested"; none or
// rejected (with "Deletion request rejected" and the admin's note, line breaks kept) offers
// "Request deletion" with its confirmation in place, as `DeletePageConfirmation`: the focus moves
// to its heading, Cancel and Escape (on the document, so also after the focus left) send nothing
// and return the focus, "Sending…" disables both buttons (Escape does nothing then), and a
// failure keeps it open with one `alert`. Once My submissions shows the request pending, the
// `status` "Deletion of <name> was requested." takes the focus. The caller shows this only to
// approved contributors; the server still decides.
export function RequestDeletionConfirmation({
  slug,
  name,
  deletionRequest,
}: RequestDeletionConfirmationProps) {
  const [open, setOpen] = useState(false);
  // Whether the request was sent from this row, for the success `status`.
  const [sent, setSent] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const request = useRequestDeletion(slug);
  const failure = request.isError ? deletionRequestFailure(request.error) : null;
  const busy = request.isPending;

  function close() {
    request.reset();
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
        request.reset();
        flushSync(() => setOpen(false));
        openButton.current?.focus();
      }
    }
    document.addEventListener('keydown', onDocumentKeyDown);
    return () => {
      document.removeEventListener('keydown', onDocumentKeyDown);
    };
  }, [open, busy, request]);

  function send() {
    request.mutate(undefined, {
      onSuccess: () => {
        setSent(true);
        setOpen(false);
      },
    });
  }

  if (deletionRequest?.status === 'PENDING') {
    return (
      <>
        <p className="basis-full text-base text-slate-900">Deletion requested</p>
        {sent && (
          <p
            role="status"
            ref={focusOnMount}
            tabIndex={-1}
            className="basis-full text-base break-words text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {`Deletion of ${name} was requested.`}
          </p>
        )}
      </>
    );
  }

  return (
    <>
      {deletionRequest?.status === 'REJECTED' && (
        <>
          <p className="basis-full text-base text-slate-900">Deletion request rejected</p>
          {deletionRequest.reviewNote !== null && (
            <p className="basis-full text-base break-words whitespace-pre-wrap text-slate-900">
              {`Admin's note: ${deletionRequest.reviewNote}`}
            </p>
          )}
        </>
      )}
      {open ? (
        <section
          aria-labelledby={headingId}
          className="w-full min-w-0 space-y-3 rounded border border-red-700 px-4 py-3"
        >
          <h3
            id={headingId}
            ref={focusOnMount}
            tabIndex={-1}
            className="text-xl font-semibold break-words text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {`Request deletion of ${name}?`}
          </h3>
          <p className="text-base text-slate-900">
            An admin will review your request. The page stays public until an admin deletes it.
          </p>
          {failure !== null && (
            <p
              role="alert"
              className="rounded border border-red-700 bg-red-50 px-4 py-3 text-base break-words text-slate-900"
            >
              {failure}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={send}
              disabled={request.isPending}
              className={SEND_BUTTON_CLASS}
            >
              {request.isPending ? 'Sending…' : 'Request deletion'}
            </button>
            <button
              type="button"
              onClick={close}
              disabled={request.isPending}
              className={CANCEL_BUTTON_CLASS}
            >
              Cancel
            </button>
          </div>
        </section>
      ) : (
        <button
          ref={openButton}
          type="button"
          onClick={() => {
            request.reset();
            setOpen(true);
          }}
          className={OPEN_BUTTON_CLASS}
        >
          Request deletion
        </button>
      )}
    </>
  );
}
