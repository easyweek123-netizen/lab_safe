# UX and look-and-feel research

Written 2027-01-01 as step 1 of the look-and-feel plan. Input for a possible "Look and feel" epic; it changes no requirement. The screen audit (step 2) is added below once it is done.

## 1. What the app looks like today

- Plain Tailwind CSS with no theme of its own: `apps/web/src/index.css` is one line. No shared colours, type scale, spacing or components beyond `TextField` and `TextArea`.
- Strong base to keep: Lighthouse accessibility 100, no sideways scroll at 375 px, hazard level always a word plus an icon, every GHS pictogram named.
- One JavaScript bundle of 600 kB (180 kB gzipped); Vite warns about it.

## 2. What similar products teach us

### Chemical and lab safety references

- **PubChem Laboratory Chemical Safety Summary:** one fixed layout for every entry, so readers always know where to look; GHS pictograms shown as a compact row at the top of the summary. The PRD already borrows this ([Cornell guide](https://physicalsciences.library.cornell.edu/database/lcss-laboratory-chemical-safety-summary/), [PubChem GHS page](https://pubchem.ncbi.nlm.nih.gov/ghs/)).
- **University lab SOP pages** (e.g. [Cornell](https://bars.ehs.cornell.edu/node/1051), [Michigan State](https://ehs.msu.edu/lab-clinic/chem/sop.html), [Houston](https://www.uh.edu/ehs/labs/chemical-safety/guidelines-and-standard-operating-procedures/index.php)): always the same order, equipment and hazards, required protective equipment, steps, emergency. Most are PDFs or long text pages; scanning is hard. Our chance: the same order, but scannable.
- **Lesson:** the safety page is the product. Put the answer to "what do I need to wear, what must I never do, what if it goes wrong" on the first screen of a phone.

### Safety colour standards

- [ANSI Z535](https://en.wikipedia.com/wiki/ANSI_Z535) and [ISO 3864](https://WWW.wikipedia.org/wiki/ISO_3864): red = danger (high), orange = warning (medium), yellow = caution (low); white or black text for contrast. ISO 7010 supplies the pictograms.
- GHS pictograms are a red diamond on white; they must not be recoloured.
- **Lesson:** red, orange and yellow are reserved for hazard levels and errors. The brand colour must be something else (a blue or teal), so a coloured button is never mistaken for a warning. Hazard level stays word + icon + colour (NFR3).

### Public-service design systems

- [GOV.UK Design System](https://design-system.service.gov.uk/) (and the NHS and USWDS ones): content-first, large readable type, one clear action per page, WCAG 2.1 AA components; colour never the only signal ([colour](https://design-system.service.gov.uk/styles/colour)).
- Forms: ask one thing or one group per page, label every field, put an [error summary](https://design-system.service.gov.uk/components/error-summary) at the top linking to each field ([question pages](https://design-system.service.gov.uk/patterns/question-pages), [form structure](https://www.gov.uk/service-manual/design/form-structure)).
- **Lesson:** the contributor form (long, many sections) should become clear sections with a progress indicator and the error summary pattern; we already have an error summary to restyle.

### Search and result lists

- [Baymard](https://baymard.com/blog/ecommerce-filter-ui): show applied filters as removable chips above the results; keep the filter button visible on mobile; cards carry only what decides the click; show the search words at the top of the results.
- **Lesson:** result cards with name, room, hazard badge and up to 4 pictogram thumbnails; active filters as chips; "Filters (n)" stays.

### AI answers with sources

- Perplexity-style answers ([pattern overview](https://aiuxplayground.com/pattern/citations), [teardown](https://aiuxplayground.com/teardowns/perplexity/citations)): the answer first, then source cards in a row under it (title, short excerpt); the sources are what builds trust.
- **Lesson:** our reply becomes an answer card, the source page as a card with its hazard badge, and the "check the page" note as a distinct info box, never small grey text.

### Review queues

- [Discourse review queue](https://meta.discourse.org/t/a-new-review-queue-layout-with-all-new-features/388194), moderation blocks and the [AppMaster guide](https://appmaster.io/blog/content-moderation-queue-design): one row per item with a type badge ("New", "Update", "Deletion") and age; status badges kept separate from what the public sees; approve and reject always in the same place.
- **Lesson:** consistent status badges across "My submissions" and "Pages to review" (Pending, Rejected, Published, Update pending, Deletion requested); the update preview keeps live and new versions side by side on desktop, stacked on phones.

## 3. Component library options

| Option | What it is | For us |
| --- | --- | --- |
| Plain Tailwind + our own components | What we have | No new dependency; we build dialogs, menus and tabs by hand, which is where accessibility bugs hide |
| [shadcn/ui](https://ui.shadcn.com/docs/changelog/2026-07-react-aria) | Copy-in components on Radix, Base UI or React Aria, styled with Tailwind | Code lands in our repo and is ours to change; popular look; a few small dependencies |
| [React Aria Components](https://dev.to/_6638a39c349d7e9c85ee20/best-react-component-libraries-2026-shadcnui-vs-radix-ui-vs-headless-ui-vs-ark-ui-vs-react-aria-3o9b) | Adobe's unstyled accessible components | Strongest accessibility; styled by us with Tailwind |
| Radix Primitives | Unstyled accessible primitives | Mature, still maintained; momentum has moved to Base UI and React Aria |

**Recommendation:** stay with Tailwind and our own components for everything simple (buttons, cards, badges, alerts), and use **React Aria Components** only where behaviour is hard (dialog for delete confirmations, menu for the account menu, tabs if any). One new dependency, no major-version change of anything we have. shadcn/ui is a good alternative if you prefer its ready look.

## 4. Three design directions (to choose one)

| | A. Calm and civic | B. Modern neutral | C. Lab-safety branded |
| --- | --- | --- | --- |
| Feel | GOV.UK-like, plain, very large text | White and grey surfaces, soft cards, one accent | Neutral base, a deep teal brand, strong hazard badges |
| Brand colour | Dark blue | Indigo or blue | Teal |
| Type | System font, large scale | Inter, medium scale | Inter, medium scale, bold headings |
| Good at | Clarity, accessibility | Feels like a current app | Recognisable, safety-focused, still calm |
| Risk | Looks like a government form | Generic | Must keep hazard colours distinct from the brand |

**Recommendation: C**, with B's cards and spacing: a neutral, airy base; teal for actions and links; red, orange and yellow only for hazard levels; pictograms prominent.

## 5. Proposed design rules (for direction C)

- **Colour:** neutral greys for text and surfaces; teal for buttons, links and focus rings; hazard High red, Medium orange, Low yellow, each with its word and icon; success green and info blue for messages. Every pair meets WCAG AA contrast (4.5:1 for text).
- **Type:** Inter (self-hosted, no outside font service, NFR5); body 16 px, scale 14 / 16 / 18 / 24 / 32; line height 1.5.
- **Spacing and shape:** 4 px grid; cards with 12 px corners and a light border; at most one shadow level.
- **Building blocks:** Button (primary, secondary, danger, link), TextField, TextArea, Select, Checkbox, Card, HazardBadge, StatusBadge, PictogramRow, Alert (info, success, warning, error), ErrorSummary, EmptyState, Skeleton, PageHeader, header with navigation and account menu.
- **Keep:** every button and label text the tests use, unless we change it on purpose; focus always visible; 375 px with no sideways scroll; Lighthouse accessibility ≥ 90.

## 6. Screens in order of use

1. Home and search: search box first, result cards, filter chips.
2. Safety page: summary block at the top (hazard level, protective equipment, Do NOT), emergency box easy to reach on phones, print-friendly.
3. Assistant: answer card, source cards, note box.
4. Contributor form and "My submissions".
5. Admin: pages to review, preview and side-by-side update, sign-ups, accounts.
6. Log in, sign up, waiting notice, not found.

## 7. Decisions for the user

1. Direction A, B or C (recommended: C).
2. Component library: React Aria for dialogs and menus (recommended), shadcn/ui, or none.
3. Dark mode: skip (recommended; not required).
4. Scope: all screens (recommended) or public screens only.
5. Where it goes: a new epic "Look and feel" before deployment, as a requirement change recorded by the product-manager.

## 8. Screen audit

To do: screenshots of every screen at 1280 and 375 px, per role, on `pnpm qa:serve`, with the problems found on each.
