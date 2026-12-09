import { type ReactNode, useId } from 'react';

type VersionSectionProps = {
  /** "Update" or "Live version": the visible label and the section's accessible name. */
  label: string;
  children: ReactNode;
};

// One of the two versions in the admin's preview of an update (S05.2 AC2): a `section` named by
// its visible label, which is not a heading, so the page's title stays the h2 under the h1.
export function VersionSection({ label, children }: VersionSectionProps) {
  const labelId = useId();
  return (
    <section aria-labelledby={labelId} className="min-w-0 space-y-3">
      <p
        id={labelId}
        className="rounded bg-slate-100 px-3 py-1 text-base font-semibold text-slate-900"
      >
        {label}
      </p>
      {children}
    </section>
  );
}
