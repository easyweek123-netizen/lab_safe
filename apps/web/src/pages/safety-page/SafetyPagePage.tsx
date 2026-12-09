import { InstrumentSlugParam } from '@labsafe/shared';
import { useNavigate, useParams } from 'react-router';
import { useMe } from '../../api/auth';
import { ApiError } from '../../api/client';
import { usePublishedPage } from '../../api/instruments';
import { DeletePageConfirmation } from '../../components/DeletePageConfirmation';
import { SafetyPageView } from '../../components/safety-page-view/SafetyPageView';
import { NotFoundPage } from '../not-found/NotFoundPage';

/** A 404 (unknown or unpublished slug) or a 400 (slug too long) means "Page not found". */
function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

// `/instruments/:slug` (S04.2 "UI states"), outside every `RequireAccount`: the published page
// for anyone, in the same `SafetyPageView` as the admin's preview, with its title as the page's
// only h1 and the "Last approved" line. A slug outside `InstrumentSlugParam` sends no request;
// an unknown or unpublished one shows "Page not found". Once loaded, a failed background
// refresh keeps the page (E03-D7). An approved admin also gets "Delete page" after the page, so
// the first screen is unchanged (S05.3 AC1); while `me` loads or fails there is none.
export function SafetyPagePage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const user = useMe().data?.user;
  const isAdmin = user?.role === 'ADMIN' && user.status === 'APPROVED';
  const validSlug = InstrumentSlugParam.safeParse({ slug }).success;
  const { data, error, isError, isFetching, refetch } = usePublishedPage(slug, {
    enabled: validSlug,
  });

  if (!validSlug || (!data && isNotFound(error))) {
    return <NotFoundPage />;
  }
  if (data) {
    return (
      <div className="space-y-8">
        <SafetyPageView page={data.page} headingLevel={1} />
        {isAdmin && (
          <DeletePageConfirmation
            slug={data.slug}
            name={data.page.content.name}
            headingLevel={2}
            onDeleted={(deleted) =>
              void navigate('/admin/review', {
                state: { confirmation: `${deleted.name} was deleted.`, publicPath: null },
              })
            }
          />
        )}
      </div>
    );
  }
  // No data yet, so no title: a hidden h1 keeps one h1 per page. The error state shows unless a
  // Retry is running (then loading again).
  return (
    <section className="space-y-3">
      <h1 className="sr-only">Safety page</h1>
      {isError && !isFetching ? (
        <>
          <p role="alert" className="text-base text-slate-900">
            Couldn't load this safety page, try again.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-11 rounded bg-blue-700 px-5 py-2 text-base font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Retry
          </button>
        </>
      ) : (
        <p role="status" className="text-base text-slate-700">
          Loading safety page…
        </p>
      )}
    </section>
  );
}
