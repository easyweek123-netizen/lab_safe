import { DeletionRequestIdParam } from '@labsafe/shared';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { useDeletionRequest } from '../../api/review';
import { DeletePageConfirmation } from '../../components/DeletePageConfirmation';
import { deletionRequestDeleteFailure } from '../../components/deletion-request-messages';
import { formatDate } from '../../components/format-date';
import { SafetyPageView } from '../../components/safety-page-view/SafetyPageView';
import { NotFoundPage } from '../not-found/NotFoundPage';
import { RejectRequestForm } from './RejectRequestForm';

/** The text for a request that is no longer pending (S05.4 AC4). */
const REQUEST_ALREADY_REVIEWED_MESSAGE = 'This request has already been reviewed.';

/** A 404 (unknown id, or the page was deleted) or a 400 (malformed id) means "Page not found". */
function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

// `/admin/deletion-requests/:id` (S05.4 "UI states"), behind `RequireAccount level="admin"`: who
// requested the deletion and when, then the live page exactly as the public sees it, with its
// "Last approved" line (`SafetyPageView` under this h1, so its title is a level-2 heading), then
// "Delete page" (S05.3, with the S05.4 AC10 failure texts) and the reject form. A malformed id
// sends no request; an unknown one shows "Page not found". Once loaded, a failed background
// refresh keeps the page (E03-D7), but a 404 means the request is gone (its page was deleted),
// so it shows "Page not found". A request no longer pending says so under the requester line,
// with no actions.
export function DeletionRequestPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const validId = DeletionRequestIdParam.safeParse({ id }).success;
  const { data, error, isError, isFetching, refetch } = useDeletionRequest(id, {
    enabled: validId,
  });

  if (!validId || isNotFound(error)) {
    return <NotFoundPage />;
  }

  function renderBody() {
    if (data) {
      const name = data.page.content.name;
      const pending = data.status === 'PENDING';
      return (
        <>
          <p className="text-base break-words text-slate-700">
            {`Requested by ${data.requestedBy.name} on `}
            <time dateTime={data.requestedAt}>{formatDate(data.requestedAt)}</time>
          </p>
          {!pending && (
            <div className="space-y-2 rounded border border-slate-400 bg-slate-50 px-4 py-3 text-base text-slate-900">
              <p>{REQUEST_ALREADY_REVIEWED_MESSAGE}</p>
              <Link
                to="/admin/review"
                className="inline-block font-medium text-blue-700 underline hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Back to pages to review
              </Link>
            </div>
          )}
          <SafetyPageView page={data.page} headingLevel={2} />
          {pending && (
            <section aria-label="Decision" className="space-y-6">
              <DeletePageConfirmation
                slug={data.slug}
                name={name}
                headingLevel={2}
                failureFor={deletionRequestDeleteFailure}
                onDeleted={(deleted) =>
                  void navigate('/admin/review', {
                    state: { confirmation: `${deleted.name} was deleted.`, publicPath: null },
                  })
                }
              />
              <RejectRequestForm id={data.id} name={name} />
            </section>
          )}
        </>
      );
    }
    // No data yet: the error state, unless a Retry is running (then loading again).
    if (isError && !isFetching) {
      return (
        <div className="space-y-3">
          <p role="alert" className="text-base text-slate-900">
            Couldn't load this request, try again.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-11 rounded bg-blue-700 px-5 py-2 text-base font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Retry
          </button>
        </div>
      );
    }
    return (
      <p role="status" className="text-base text-slate-700">
        Loading…
      </p>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Review a deletion request
      </h1>
      {renderBody()}
    </div>
  );
}
