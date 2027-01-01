import { SEARCH_TEXT_MAX } from '@labsafe/shared';
import { useId, useState, type FormEvent } from 'react';

type SearchFormProps = {
  /** The address's `q`; the box follows it when the address changes (Back, the header link). */
  text: string;
  /** Called with the trimmed text on Enter or "Search"; nothing is sent while typing. */
  onSearch: (text: string) => void;
  /**
   * Called on every keystroke with the box's current text so a filter change can apply the
   * trimmed draft without waiting for "Search" (S06.2, open question C).
   */
  onDraftChange: (draft: string) => void;
};

// The labelled search box and "Search" (S06.1 AC2). The typed text is local until submitted; when
// the address's `q` changes, the box is reset to it during render (no effect), and the box stays
// mounted, so the focus stays on the box or the button (AC12).
export function SearchForm({ text, onSearch, onDraftChange }: SearchFormProps) {
  const inputId = useId();
  const [typed, setTyped] = useState(text);
  const [shownText, setShownText] = useState(text);
  if (text !== shownText) {
    setShownText(text);
    setTyped(text);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read from the field so a submit right after a programmatic fill (e2e) uses the DOM value,
    // not a stale render's `typed` (React may not have re-rendered yet).
    const raw = new FormData(event.currentTarget).get('q');
    const trimmed = (typeof raw === 'string' ? raw : typed).trim();
    setTyped(trimmed);
    onDraftChange(trimmed);
    onSearch(trimmed);
  }

  return (
    <form role="search" onSubmit={handleSubmit} className="space-y-2">
      <label htmlFor={inputId} className="block text-base font-medium text-slate-900">
        Search by name, manufacturer or model
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="search"
          name="q"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            onDraftChange(event.target.value);
          }}
          maxLength={SEARCH_TEXT_MAX}
          className="min-h-11 w-full min-w-0 rounded border border-slate-500 px-3 py-2 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        />
        <button
          type="submit"
          className="min-h-11 shrink-0 rounded bg-blue-700 px-5 py-2 text-base font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          Search
        </button>
      </div>
    </form>
  );
}
