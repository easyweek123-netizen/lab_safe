import type { AssistantSource } from '@labsafe/shared';
import { describe, expect, it } from 'vitest';
import { checkSources } from '../../../../src/modules/assistant/source-check';
import { DANUBE, RHINE } from './assistant-stubs';

function readSet(...sources: AssistantSource[]): Map<string, AssistantSource> {
  return new Map(sources.map((source) => [source.slug, source]));
}

describe('checkSources', () => {
  it('S07.1 AC2 keeps a cited slug that was read, with the name as read', () => {
    expect(checkSources([RHINE.slug], readSet(RHINE))).toEqual([RHINE]);
  });

  it('S07.1 AC5 drops a slug that was not read in this question', () => {
    expect(checkSources(['pending-page', RHINE.slug, 'unknown'], readSet(RHINE))).toEqual([RHINE]);
  });

  it('S07.1 AC5 lists a source read and cited twice once, in the order of the model', () => {
    expect(checkSources([DANUBE.slug, RHINE.slug, DANUBE.slug], readSet(RHINE, DANUBE))).toEqual([
      DANUBE,
      RHINE,
    ]);
  });

  it('S07.1 AC5 leaves nothing when no cited slug was read', () => {
    expect(checkSources(['centrifuge-danube'], readSet(RHINE))).toEqual([]);
    expect(checkSources([], readSet(RHINE))).toEqual([]);
  });

  it('S07.1 AC5 matches slugs exactly, so a slug in other case or with spaces is not read', () => {
    expect(checkSources([RHINE.slug.toUpperCase(), ` ${RHINE.slug}`], readSet(RHINE))).toEqual([]);
  });
});
