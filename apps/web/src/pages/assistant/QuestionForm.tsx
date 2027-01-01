import { AskAssistantRequest, QUESTION_MAX } from '@labsafe/shared';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { EMPTY_QUESTION_MESSAGE, PRIVACY_LINE } from './assistant-messages';

type QuestionFormProps = {
  /** Called with the trimmed question once it passes `AskAssistantRequest`. */
  onAsk: (question: string) => void;
  /** While a reply is coming: "Ask" is `aria-disabled` and a submit sends nothing (S07.1 AC8). */
  pending: boolean;
  /** The server's `fields: question` message of a 400, shown next to the box (S07.1 AC7). */
  serverError?: string;
};

// The labelled question box and "Ask" (S07.1 AC1, AC7, AC8, AC12). The box keeps what was typed
// through every reply and failure (AC9); `maxLength` holds it to `QUESTION_MAX` (pasted text too).
// Enter without Shift asks; Shift+Enter adds a line. An empty or only-spaces question shows
// "Type a question." next to the box with the focus on it and sends nothing. "Ask" uses
// `aria-disabled`, not `disabled`, so it keeps the focus while the reply is coming.
export function QuestionForm({ onAsk, pending, serverError }: QuestionFormProps) {
  const boxId = useId();
  const privacyId = `${boxId}-privacy`;
  const errorId = `${boxId}-error`;
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [emptyError, setEmptyError] = useState(false);
  const error = emptyError ? EMPTY_QUESTION_MESSAGE : serverError;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const parsed = AskAssistantRequest.safeParse({ question: text });
    if (!parsed.success) {
      // Only an empty or only-spaces question can fail here: `maxLength` stops a longer one.
      setEmptyError(true);
      boxRef.current?.focus();
      return;
    }
    setEmptyError(false);
    onAsk(parsed.data.question);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2">
      <label htmlFor={boxId} className="block text-base font-medium text-slate-900">
        Your question
      </label>
      <textarea
        id={boxId}
        ref={boxRef}
        name="question"
        rows={3}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        maxLength={QUESTION_MAX}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${privacyId} ${errorId}` : privacyId}
        className="block w-full min-w-0 rounded border border-slate-500 px-3 py-2 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 aria-invalid:border-red-700"
      />
      <p id={privacyId} className="text-base text-slate-700">
        {PRIVACY_LINE}
      </p>
      {error && (
        <p id={errorId} className="text-base break-words text-red-800">
          {error}
        </p>
      )}
      <button
        type="submit"
        aria-disabled={pending ? true : undefined}
        className="min-h-11 rounded bg-blue-700 px-5 py-2 text-base font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 aria-disabled:opacity-60"
      >
        Ask
      </button>
    </form>
  );
}
