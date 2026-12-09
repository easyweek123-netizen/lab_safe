import { type ReviewSubmission, SubmissionIdParam } from '@labsafe/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { useReviewSubmission } from '../../api/review';
import { formatDate } from '../../components/format-date';
import { SafetyPageView } from '../../components/safety-page-view/SafetyPageView';
import { NotFoundPage } from '../not-found/NotFoundPage';
import { DecisionPanel } from './DecisionPanel';
import { ALREADY_REVIEWED_MESSAGE, RELOAD_FAILED_MESSAGE } from './decision-messages';
import { LiveVersion } from './LiveVersion';
import { VersionSection } from './VersionSection';

/** A 404 (unknown id) or a 400 (malformed id) means "Page not found". */
function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

/** "Reload the page" after a 409 `SUBMISSION_CHANGED` (S05.2 AC10): not asked, running, failed. */
type ReloadState = 'idle' | 'reloading' | 'failed';

// `/admin/review/:id` (S04.1 "UI states"), behind `RequireAccount level="admin"`: who submitted
// the page and when, then the page exactly as the public page shows it (`SafetyPageView` under
// this h1, so its title is a level-2 heading). A malformed id sends no request; an unknown one
// shows "Page not found". Once loaded, a failed background refresh keeps the preview (E03-D7).
// A pending page has the decision panel (S04.2) between the submitter line and the view; a page
// that is no longer pending says so there instead, with no decision buttons (S04.2 AC8).
// An update (S05.2 AC2) is titled "Review an update" and is a section "Update"; "Show the live
// version" adds the section "Live version" next to it (two columns from 1024 px, one below).
// A reload the admin asked for ("Reload the page", "Try again") hides the old preview, the
// decision panel and the live version until the current version is loaded: `status` "Loading…"
// while it runs, and after a failure the `alert` with "Try again" (S05.2 AC10, S04.2 F3).
export function ReviewSubmissionPage() {
  const { id = '' } = useParams();
  const validId = SubmissionIdParam.safeParse({ id }).success;
  const { data, error, isError, isFetching, refetch } = useReviewSubmission(id, {
    enabled: validId,
  });
  const [showLive, setShowLive] = useState(false);
  const [reload, setReload] = useState<ReloadState>('idle');

  if (!validId || (!data && isNotFound(error))) {
    return <NotFoundPage />;
  }

  async function reloadCurrentVersion() {
    setReload('reloading');
    const result = await refetch();
    setReload(result.isSuccess ? 'idle' : 'failed');
  }

  function renderBody() {
    if (reload === 'reloading') {
      return renderLoading();
    }
    if (reload === 'failed') {
      return (
        <div
          role="alert"
          className="space-y-3 rounded border border-red-700 bg-red-50 px-4 py-3 text-base break-words text-slate-900"
        >
          <p>{RELOAD_FAILED_MESSAGE}</p>
          <button
            type="button"
            onClick={() => void reloadCurrentVersion()}
            className="min-h-11 rounded bg-blue-700 px-5 py-2 text-base font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Try again
          </button>
        </div>
      );
    }
    if (data) {
      return (
        <>
          <p className="text-base break-words text-slate-700">
            {`Submitted by ${data.submittedBy.name} on `}
            <time dateTime={data.submittedAt}>{formatDate(data.submittedAt)}</time>
          </p>
          {data.status === 'PENDING' ? (
            <DecisionPanel
              id={data.id}
              version={data.version}
              name={data.page.content.name}
              onReload={() => void reloadCurrentVersion()}
            />
          ) : (
            <div className="space-y-2 rounded border border-slate-400 bg-slate-50 px-4 py-3 text-base text-slate-900">
              <p>{ALREADY_REVIEWED_MESSAGE}</p>
              <Link
                to="/admin/review"
                className="inline-block font-medium text-blue-700 underline hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Back to pages to review
              </Link>
            </div>
          )}
          {data.liveSlug === null ? (
            <SafetyPageView page={data.page} headingLevel={2} />
          ) : (
            renderUpdate(data, data.liveSlug)
          )}
        </>
      );
    }
    return renderWithoutData();
  }

  function renderUpdate(submission: ReviewSubmission, liveSlug: string) {
    return (
      <>
        <button
          type="button"
          aria-expanded={showLive}
          onClick={() => setShowLive(!showLive)}
          className="min-h-11 rounded border border-blue-700 px-5 py-2 text-base font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          {showLive ? 'Hide the live version' : 'Show the live version'}
        </button>
        <div className={showLive ? 'grid gap-8 lg:grid-cols-2' : 'grid'}>
          <VersionSection label="Update">
            <SafetyPageView page={submission.page} headingLevel={2} />
          </VersionSection>
          {showLive && (
            <VersionSection label="Live version">
              <LiveVersion slug={liveSlug} />
            </VersionSection>
          )}
        </div>
      </>
    );
  }

  function renderWithoutData() {
    // No data yet: the error state, unless a Retry is running (then loading again).
    if (isError && !isFetching) {
      return (
        <div className="space-y-3">
          <p role="alert" className="text-base text-slate-900">
            Couldn't load this page, try again.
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
    return renderLoading();
  }

  function renderLoading() {
    return (
      <p role="status" className="text-base text-slate-700">
        Loading…
      </p>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        {data?.kind === 'UPDATE' ? 'Review an update' : 'Review a new page'}
      </h1>
      {renderBody()}
    </div>
  );
}
