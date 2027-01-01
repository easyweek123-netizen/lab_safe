import type { HazardPictogram } from '@labsafe/shared';
import { GHS_SYMBOLS } from '../ghs-symbols';
import type { HeadingLevel } from './Heading';
import { pictogramLabel } from './labels';
import { ViewSection } from './ViewSection';

type PictogramListProps = {
  pictograms: readonly HazardPictogram[];
  level: HeadingLevel;
};

// The GHS pictograms, each with its name as alt text (S06.5 AC3). The printed name stays
// visible and is aria-hidden so a screen reader reads the name once. No pictograms: no
// section, so no empty heading.
export function PictogramList({ pictograms, level }: PictogramListProps) {
  if (pictograms.length === 0) return null;
  return (
    <ViewSection title="GHS pictograms" level={level}>
      <ul className="flex flex-wrap gap-4">
        {pictograms.map((pictogram) => {
          const name = pictogramLabel(pictogram);
          return (
            <li
              key={pictogram}
              className="flex max-w-full items-center gap-2 text-base text-slate-800"
            >
              <img
                src={GHS_SYMBOLS[pictogram]}
                alt={name}
                width={48}
                height={48}
                className="size-12 shrink-0"
              />
              <span aria-hidden="true" className="break-words">
                {name}
              </span>
            </li>
          );
        })}
      </ul>
    </ViewSection>
  );
}
