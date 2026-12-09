import { InstrumentSlugParam, type SafetyPageContent } from '@labsafe/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { usePublishedPage, useSuggestUpdate } from '../../api/instruments';
import { useMetaLists } from '../../api/meta';
import { useMySubmissions } from '../../api/submissions';
import { fromContent } from '../../components/safety-page-form/form-values';
import { SafetyPageForm } from '../../components/safety-page-form/SafetyPageForm';
import { NotFoundPage } from '../not-found/NotFoundPage';

/** A 404 (unknown or unpublished slug) or a 400 (slug too long) means "Page not found". */
function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

// `/contribute/suggest-update/:slug` (S05.1 "UI states"): the author's suggested update of a
// published page, in the S03.1 form filled in once with the live version (`page.content` of
// `GET /api/instruments/:slug`). Whose page it is comes from "My submissions": only the row with
// `livePage` and this slug is the author's live version. No such row shows "Only the page's
// author can suggest an update."; a row with an open update shows its link instead of a form.
// Once the form is shown, a later refresh of either query, failed or not, never resets or hides
// it (E03-D7); a refusal on submit (a 409 from a second tab) shows in the form's alert. The web
// only displays; the server decides who may suggest (AC7).
export function SuggestUpdatePage() {
  const { slug = '' } = useParams();
  const validSlug = InstrumentSlugParam.safeParse({ slug }).success;
  const mine = useMySubmissions();
  const published = usePublishedPage(slug, { enabled: validSlug });
  const lists = useMetaLists();
  const suggestUpdate = useSuggestUpdate(slug);
  const navigate = useNavigate();
  // The slug whose form has been shown (UI state, not server data): once shown, it stays.
  const [formShownFor, setFormShownFor] = useState<string | null>(null);

  if (!validSlug || (!published.data && isNotFound(published.error))) {
    return <NotFoundPage />;
  }

  const onSubmit = async (content: SafetyPageContent) => {
    const submission = await suggestUpdate.mutateAsync(content);
    await navigate('/contribute', {
      state: {
        confirmation: `Your update of ${submission.content.name} was submitted and is waiting for review.`,
      },
    });
  };

  const liveRow = mine.data?.submissions.find((row) => row.livePage !== null && row.slug === slug);
  const loaded = mine.data && published.data && lists.data;
  const formOpen = formShownFor === slug;
  const showForm =
    loaded && (formOpen || (liveRow !== undefined && liveRow.livePage?.openUpdate === null));
  if (showForm && !formOpen) {
    // Stored during render (React's "information from previous renders" pattern), not in an effect.
    setFormShownFor(slug);
  }

  // The error state only while there is no data yet; a Retry shows the loading state again.
  const failed =
    (!mine.data && mine.isError) ||
    (!published.data && published.isError) ||
    (!lists.data && lists.isError);
  const retrying = failed && (mine.isFetching || published.isFetching || lists.isFetching);
  const retry = () => {
    if (!mine.data) {
      void mine.refetch();
    }
    if (!published.data) {
      void published.refetch();
    }
    if (!lists.data) {
      void lists.refetch();
    }
  };

  function renderBody() {
    if (showForm && published.data) {
      return (
        <SafetyPageForm
          key={slug}
          defaultValues={fromContent(published.data.page.content)}
          submitLabel="Submit for review"
          submittingLabel="Submitting…"
          onSubmit={onSubmit}
        />
      );
    }
    if (loaded && liveRow === undefined) {
      return (
        <p className="text-base text-slate-900">Only the page's author can suggest an update.</p>
      );
    }
    const openUpdate = liveRow?.livePage?.openUpdate;
    if (loaded && openUpdate) {
      return (
        <div className="space-y-3">
          <p className="text-base text-slate-900">This page already has an update in progress.</p>
          <p className="text-base">
            <Link
              to={`/contribute/submissions/${openUpdate.id}`}
              className="inline-flex min-h-11 items-center rounded py-1 text-blue-700 underline hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Open your update
            </Link>
          </p>
        </div>
      );
    }
    if (failed && !retrying) {
      return (
        <div className="space-y-3">
          <p role="alert" className="text-base text-slate-900">
            Couldn't load this page, try again.
          </p>
          <button
            type="button"
            onClick={retry}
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
    <section className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Suggest an update</h1>
      {renderBody()}
    </section>
  );
}
