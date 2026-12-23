import type { InstrumentSearchResult } from '@labsafe/shared';
import { Link } from 'react-router';
import { useMe } from '../../api/auth';
import { photoUrl } from '../../api/photos';
import { DeletePageConfirmation } from '../../components/DeletePageConfirmation';
import { HazardLevelBadge } from '../../components/safety-page-view/HazardLevelBadge';

type SearchResultRowProps = {
  result: InstrumentSearchResult;
  /** Page-level outcome after a successful delete or a handled 404 (S06.3). */
  onDeleteOutcome: (message: string) => void;
};

// One result (S06.1 AC1): the name as an h2 link to the public page, the photo in a fixed box that
// loads lazily, the lab room and the hazard level as a word with its icon. An approved admin also
// gets "Delete page" in the row (S06.3 AC1); while `me` loads or fails there is none.
export function SearchResultRow({ result, onDeleteOutcome }: SearchResultRowProps) {
  const user = useMe().data?.user;
  const isAdmin = user?.role === 'ADMIN' && user.status === 'APPROVED';

  return (
    <li className="flex flex-wrap gap-3 rounded border border-slate-200 p-3">
      <img
        src={photoUrl(result.photoId)}
        alt={`Photo of ${result.name}`}
        loading="lazy"
        width={96}
        height={72}
        className="h-18 w-24 shrink-0 rounded bg-slate-100 object-cover"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <h2 className="text-lg font-semibold break-words">
          <Link
            to={`/instruments/${encodeURIComponent(result.slug)}`}
            className="rounded text-blue-700 underline hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {result.name}
          </Link>
        </h2>
        <p className="text-base break-words text-slate-700">
          {`Lab room: ${result.labRoom.name} (${result.labRoom.code})`}
        </p>
        <HazardLevelBadge level={result.hazardLevel} />
        {isAdmin && (
          <div className="pt-1">
            <DeletePageConfirmation
              slug={result.slug}
              name={result.name}
              headingLevel={3}
              onDeleted={(deleted) => onDeleteOutcome(`${deleted.name} was deleted.`)}
              onNotFound={() =>
                onDeleteOutcome(`${result.name} was not found. It may have been deleted already.`)
              }
            />
          </div>
        )}
      </div>
    </li>
  );
}
