import { ApiError } from '../../api/client';
import { useAskAssistant } from '../../api/assistant';
import { AssistantReplyView } from './AssistantReplyView';
import { BUSY_MESSAGE, LOADING_MESSAGE } from './assistant-messages';
import { QuestionForm } from './QuestionForm';

/** The server's `fields: question` message of a 400, if any (S07.1 AC7). */
function questionFieldError(error: Error | null): string | undefined {
  if (!(error instanceof ApiError) || error.status !== 400) {
    return undefined;
  }
  return error.fields?.find((field) => field.path === 'question')?.message;
}

// `/assistant` (S07.1 "UI states"), for anyone with no login: one question at a time. One polite
// live region, present from the start, holds "Searching the safety pages…" and then the reply,
// so both are announced while the focus stays where it was (AC12); a new question replaces the
// earlier question and reply (AC8). Every failure but a 400 with `fields: question` is the one
// `alert` "The assistant is busy. Try again later.", with no answer and no note (AC9).
export function AssistantPage() {
  const ask = useAskAssistant();
  const serverError = questionFieldError(ask.error);
  const busy = ask.isError && serverError === undefined;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ask the safety assistant</h1>
      <QuestionForm
        onAsk={(question) => ask.mutate(question)}
        pending={ask.isPending}
        serverError={serverError}
      />
      {busy && (
        <p role="alert" className="text-base text-slate-900">
          {BUSY_MESSAGE}
        </p>
      )}
      <div role="status" aria-live="polite">
        {ask.isPending && <p className="text-base text-slate-700">{LOADING_MESSAGE}</p>}
        {ask.isSuccess && <AssistantReplyView question={ask.variables} reply={ask.data} />}
      </div>
    </div>
  );
}
