import type { AssistantReply } from '@labsafe/shared';
import { Link } from 'react-router';
import { CHECK_THE_PAGE_NOTE, UNKNOWN_REPLY } from './assistant-messages';

type AssistantReplyViewProps = {
  /** The question as it was sent. */
  question: string;
  reply: AssistantReply;
};

// One reply (S07.1 AC2, AC3, AC6): "You asked: …", h2 "Answer" with the answer or "I don't know",
// for an answer h2 "Sources" with one link per page, and the "check the page" note. The answer and
// the question are text nodes with their line breaks kept: nothing the model writes becomes HTML,
// Markdown, a link or an image, so the only links are the sources.
export function AssistantReplyView({ question, reply }: AssistantReplyViewProps) {
  return (
    <div className="space-y-3">
      <p className="text-base break-words whitespace-pre-line text-slate-700">
        You asked: {question}
      </p>
      <h2 className="text-xl font-semibold text-slate-900">Answer</h2>
      {reply.status === 'answered' ? (
        <>
          <p className="text-base break-words whitespace-pre-line text-slate-900">{reply.answer}</p>
          <h2 className="text-xl font-semibold text-slate-900">Sources</h2>
          <ul className="space-y-1">
            {reply.sources.map((source) => (
              <li key={source.slug}>
                <Link
                  to={`/instruments/${encodeURIComponent(source.slug)}`}
                  className="inline-flex min-h-11 items-center rounded text-base font-medium break-words text-blue-700 underline hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  {source.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-base text-slate-900">{UNKNOWN_REPLY}</p>
      )}
      <p className="text-base font-medium text-slate-900">{CHECK_THE_PAGE_NOTE}</p>
    </div>
  );
}
