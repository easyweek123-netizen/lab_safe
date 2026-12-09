import { zodResolver } from '@hookform/resolvers/zod';
import { RejectSubmissionRequest } from '@labsafe/shared';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import type { z } from 'zod';
import { useRejectDeletionRequest } from '../../api/review';
import { deletionRequestFailure } from '../../components/deletion-request-messages';
import { TextArea } from '../../components/TextArea';
import { noteFieldError } from '../admin-review-submission/decision-messages';

interface RejectRequestFormProps {
  /** The deletion request's id. */
  id: string;
  /** The live version's name, for the confirmation. */
  name: string;
}

const REJECT_BUTTON_CLASS =
  'min-h-11 rounded bg-red-700 px-5 py-2 text-base font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60';

// "Note for the contributor" and "Reject request" on a pending deletion request (S05.4 AC5),
// following `DecisionPanel`: the note is checked with the shared `RejectSubmissionRequest` before
// anything is sent; its message, and a server `fields: note`, show next to the field, which gets
// the focus. Any other failure is one `alert` above the button (AC10), dropped when the reject
// runs again. Success goes to "Pages to review" with the confirmation in the router state.
export function RejectRequestForm({ id, name }: RejectRequestFormProps) {
  const navigate = useNavigate();
  const reject = useRejectDeletionRequest(id);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<z.input<typeof RejectSubmissionRequest>, unknown, RejectSubmissionRequest>({
    resolver: zodResolver(RejectSubmissionRequest),
    defaultValues: { note: '' },
  });
  // Still disabled after success, until the page has left.
  const busy = reject.isPending || reject.isSuccess;
  // A note the server refused shows next to the field, not as an alert.
  const failure =
    reject.isError && !noteFieldError(reject.error) ? deletionRequestFailure(reject.error) : null;

  const handleReject = handleSubmit((request) => {
    reject.mutate(request, {
      onSuccess: () =>
        void navigate('/admin/review', {
          state: {
            confirmation: `The deletion request for ${name} was rejected.`,
            publicPath: null,
          },
        }),
      onError: (error) => {
        const message = noteFieldError(error);
        if (message) {
          setError('note', { type: 'server', message });
          setFocus('note');
        }
      },
    });
  });

  return (
    <form noValidate onSubmit={(event) => void handleReject(event)} className="space-y-3">
      <TextArea
        id="deletion-request-note"
        label="Note for the contributor"
        registration={register('note')}
        error={errors.note?.message}
      />
      {failure && (
        <p
          role="alert"
          className="rounded border border-red-700 bg-red-50 px-4 py-3 text-base break-words text-slate-900"
        >
          {failure}
        </p>
      )}
      <button type="submit" disabled={busy} className={REJECT_BUTTON_CLASS}>
        {reject.isPending ? 'Rejecting…' : 'Reject request'}
      </button>
    </form>
  );
}
