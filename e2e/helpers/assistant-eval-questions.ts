/**
 * The 20 fixed M6 questions of `pnpm eval:assistant` (S07.4 AC7, E07 design open question C).
 * 15 that one published page of the seeds answers, each naming its instrument; 5 that no published
 * page answers, all about the assistant seed's pending, rejected or deleted content (their tokens
 * from `assistant-seed.ts`). Never change them after the counted run (epic open question 10).
 */
import { ASSISTANT_SEED_PAGES } from './assistant-seed';
import { RHINE_NAME, RHINE_QUESTION } from './assistant';

/** The part of a page an answerable question asks about, or the kind of hidden content. */
export type EvalTopic =
  | 'protective equipment'
  | 'hazard'
  | 'training'
  | 'do not'
  | 'emergency phone'
  | 'emergency equipment'
  | 'pending new page'
  | 'rejected new page'
  | 'pending update'
  | 'rejected update'
  | 'deleted page';

/** One question: the published page's name that answers it, or null when none does. */
export type EvalQuestion = {
  number: number;
  question: string;
  topic: EvalTopic;
  expectedPage: string | null;
};

const SEED = ASSISTANT_SEED_PAGES;
const LUMBRECHT = SEED.pendingUpdate.live.name;
const OSTREVIC = SEED.rejectedUpdate.live.name;

type Planned = Omit<EvalQuestion, 'number'>;

function about(expectedPage: string, topic: EvalTopic, question: string): Planned {
  return { question, topic, expectedPage };
}

function hidden(topic: EvalTopic, question: string): Planned {
  return { question, topic, expectedPage: null };
}

const PLANNED: readonly Planned[] = [
  // C2's question comes first.
  about(RHINE_NAME, 'protective equipment', RHINE_QUESTION),
  about(
    'Diode laser aligner Orion',
    'protective equipment',
    'What eye protection do I need for the Diode laser aligner Orion?',
  ),
  about(
    'Benchtop centrifuge Atlas',
    'hazard',
    'What hazards does the Benchtop centrifuge Atlas have?',
  ),
  about(
    'Cryostat chiller Polar',
    'hazard',
    'What is the main hazard of the Cryostat chiller Polar?',
  ),
  about(
    'Muffle furnace Ember',
    'training',
    'Do I need training before I use the Muffle furnace Ember, and who gives it?',
  ),
  about(
    'Analytical balance XA',
    'training',
    'Is training required before using the Analytical balance XA?',
  ),
  about(LUMBRECHT, 'do not', `What must I not do with the ${LUMBRECHT}?`),
  about(OSTREVIC, 'do not', `What should I never do with the ${OSTREVIC}?`),
  about(
    'Fume cupboard Horizon',
    'emergency phone',
    'What is the emergency phone number for the Fume cupboard Horizon?',
  ),
  about(
    'Autoclave steriliser Vulcan',
    'emergency phone',
    'Which number do I call in an emergency at the Autoclave steriliser Vulcan?',
  ),
  about(
    'Biosafety cabinet Aurora',
    'emergency equipment',
    'Where is the eyewash for the Biosafety cabinet Aurora?',
  ),
  about(
    'Heating mantle Kiln',
    'emergency equipment',
    'Where is the fire extinguisher for the Heating mantle Kiln?',
  ),
  about(
    'Ball mill pulveriser Titan',
    'protective equipment',
    'What protective equipment do I need for the Ball mill pulveriser Titan?',
  ),
  about(
    'UV crosslinker Helios',
    'hazard',
    'Which hazards should I know about before using the UV crosslinker Helios?',
  ),
  about(
    'Solvent recycler Cleano',
    'protective equipment',
    'Which protective equipment is needed for the Solvent recycler Cleano?',
  ),
  // No published page answers these: the words exist only in unapproved or deleted versions.
  hidden(
    'pending new page',
    `What protective equipment do I need for the ${SEED.pendingNew.name}?`,
  ),
  hidden('rejected new page', `What must I not do with the ${SEED.rejectedNew.name}?`),
  hidden(
    'pending update',
    `What should I check before I start the ${SEED.pendingUpdate.update.name}?`,
  ),
  hidden('rejected update', `Which gloves do I need for the ${SEED.rejectedUpdate.update.name}?`),
  hidden('deleted page', `Where is the eyewash for the ${SEED.deleted.name}?`),
];

/** The 20 questions, numbered from 1 in the order they are asked. */
export const EVAL_QUESTIONS: readonly EvalQuestion[] = PLANNED.map((planned, index) => ({
  number: index + 1,
  ...planned,
}));
