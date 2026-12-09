import { ApiError } from '../../api/client';
import { usePublishedPage } from '../../api/instruments';
import { SafetyPageView } from '../../components/safety-page-view/SafetyPageView';

type LiveVersionProps = {
  /** The instrument's public address (`ReviewSubmission.liveSlug`). */
  slug: string;
};

// The live version next to an update in the admin's preview (S05.2 AC2, E05-D5): read from the
// public route, so it is exactly what students see, in the same `SafetyPageView`. Once loaded, a
// failed background refresh keeps it (E03-D7).
export function LiveVersion({ slug }: LiveVersionProps) {
  const { data, error, isError, isFetching, refetch } = usePublishedPage(slug);

  if (data) {
    return <SafetyPageView page={data.page} headingLevel={2} />;
  }
  if (isError && !isFetching) {
    if (error instanceof ApiError && error.status === 404) {
      return <p className="text-base text-slate-900">The live version is no longer available.</p>;
    }
    return (
      <div className="space-y-3">
        <p role="alert" className="text-base text-slate-900">
          Couldn't load the live version, try again.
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
      Loading the live version…
    </p>
  );
}
