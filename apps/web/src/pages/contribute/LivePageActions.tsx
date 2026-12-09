import type { LivePage } from '@labsafe/shared';
import { Link, useNavigate } from 'react-router';
import { useMe } from '../../api/auth';
import { DeletePageConfirmation } from '../../components/DeletePageConfirmation';
import { RequestDeletionConfirmation } from './RequestDeletionConfirmation';

type LivePageActionsProps = {
  /** The public address of the page students see now. */
  slug: string;
  /** The live version's name, for the delete and request confirmations. */
  name: string;
  livePage: LivePage;
};

/**
 * Where "Suggest an update" leads (S05.1 AC1, AC5): the open update's edit form when there is
 * one, else the suggest page. The server still decides who may suggest.
 */
function suggestLink(slug: string, livePage: LivePage): string {
  return livePage.openUpdate === null
    ? `/contribute/suggest-update/${slug}`
    : `/contribute/submissions/${livePage.openUpdate.id}`;
}

// The actions of the "My submissions" row whose revision students see now (S05.1), and for an
// approved admin "Delete page" with its confirmation (S05.3 AC1), for an approved contributor the
// deletion request (S05.4 AC1, AC5); an admin never requests, they delete.
export function LivePageActions({ slug, name, livePage }: LivePageActionsProps) {
  const navigate = useNavigate();
  const user = useMe().data?.user;
  const isAdmin = user?.role === 'ADMIN' && user.status === 'APPROVED';
  const isContributor = user?.role === 'CONTRIBUTOR' && user.status === 'APPROVED';
  return (
    <div className="flex flex-wrap gap-3 pt-1">
      <Link
        to={suggestLink(slug, livePage)}
        className="inline-flex min-h-11 items-center rounded border border-blue-700 px-4 py-2 text-base font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        Suggest an update
      </Link>
      {isAdmin && (
        <DeletePageConfirmation
          slug={slug}
          name={name}
          headingLevel={3}
          onDeleted={(deleted) =>
            void navigate('/admin/review', {
              state: { confirmation: `${deleted.name} was deleted.`, publicPath: null },
            })
          }
        />
      )}
      {isContributor && (
        <RequestDeletionConfirmation
          slug={slug}
          name={name}
          deletionRequest={livePage.deletionRequest}
        />
      )}
    </div>
  );
}
