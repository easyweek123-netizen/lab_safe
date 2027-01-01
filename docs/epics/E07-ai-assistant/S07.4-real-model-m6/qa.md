# QA: S07.4

<!-- qa-engineer. PASS only if pnpm e2e passed and no blocker or major bug is open. -->

## Run 1 · 2026-12-28 · verdict: FAIL

`pnpm e2e`: 177 passed, 1 skipped (second attempt). The first attempt ran no test: "Timed out waiting 60000ms from config.webServer." The likely cause, not confirmed, is that iCloud had offloaded files (about 9,400 files under `node_modules` and the builds were flagged `dataless` just after that attempt).

| Check | Role | Result | Screenshot |
| --- | --- | --- | --- |
| AC1–AC3, AC5–AC7 (automated specs inside `pnpm e2e`; `pnpm verify` not rerun here) | — | ✅ e2e specs | — |
| AC4 `pnpm qa:serve:ai` starts on :4100 with both seeds and prints the ready line | anonymous | ✅ | — |
| AC4 / C2 by hand: gloves question for "Hot plate stirrer Rhine", 1280 px, keyboard | anonymous | ❌ "The assistant is busy. Try again later." on every try (B1) | [run1-C2-gloves-1280](qa/run1-C2-gloves-1280.png) |
| AC4 / C2 by hand: same question, 375 px, keyboard | anonymous | ❌ same (B1) | [run1-C2-gloves-375](qa/run1-C2-gloves-375.png) |
| C2 source link to the published page | anonymous | not checked: no answer was ever returned | — |
| `/assistant` at 375 px: no sideways scroll; keyboard reaches the question box and "Ask", focus visible | anonymous | ✅ (busy state only) | — |
| Browser console | anonymous | ✅ only the browser's own "429" line for each busy reply | — |
| AC8 / M6: one counted `pnpm eval:assistant` | qa-engineer | ❌ **not run** (B1); the one counted run is still unused | — |

Real-model hand check: 5 questions asked (4 times the gloves question, once the emergency phone question for the same instrument). All 5 got `ASSISTANT_BUSY`, and the server logged `The model answered HTTP 400.` 5 times, with no other status. The server log held no `Bearer` or `gsk_` text. The server was stopped afterwards.

AC8 scores: none. Report path: none. The eval was held back on purpose: with every call rejected, each question would end as "busy", so the single counted run would have measured this fault and not the model.

- B1 [blocker][be] Steps: put the Groq key in `.env` → `pnpm qa:serve:ai` → open `/assistant` → ask "Which gloves do I need for the Hot plate stirrer Rhine?" → expected an answer naming heat-resistant gloves, a link to "Hot plate stirrer Rhine" and the note / actual "The assistant is busy. Try again later."; the provider answers HTTP 400 to the model call, every time. The cause is not known: the provider logs only the status, and I did not read `.env` (so the `AI_BASE_URL` and `AI_MODEL` in use are unchecked) or call the provider myself. → fixed: Groq answered 400 `tool_use_failed`/`output_parse_failed` because in round 3 the model wrote its answer as text, which `tool_choice: required` forbids. The provider now logs the error's type, code and message, and maps those two codes to `no-tool-call`. The loop then makes the forced `give_answer` call at once (E07-D2), and the prompt now says that every reply is a tool call. Real-model check: gloves, emergency phone and an unanswerable question answered correctly (BE-01 Implementation notes).

## Run 2 (round 2) · 2026-12-28 · verdict: FAIL

B1 is fixed: the real model answers. The story still fails because the one counted eval missed the M6 target for unanswerable questions (2/5, target 5/5) after Groq's daily request limit ran out (B2).

`pnpm e2e`: 177 passed, 1 skipped (the whole suite, including the story's specs; `pnpm verify` not rerun here).

| Check | Role | Result | Screenshot |
| --- | --- | --- | --- |
| AC4 `pnpm qa:serve:ai` starts on :4100 with both seeds and prints the ready line | anonymous | ✅ | — |
| AC4 / C2 gloves question for "Hot plate stirrer Rhine", 1280 px, keyboard: "Heat-resistant gloves", source link and note | anonymous | ✅ | — |
| AC4 / C2 same question, 375 px, keyboard | anonymous | ✅ | — |
| C2 source link opens the published page "Hot plate stirrer Rhine" (Enter, both widths); the page lists heat-resistant gloves | anonymous | ✅ | — |
| `/assistant` and the linked page at 375 px: no sideways scroll; question box, "Ask" and source link reached by keyboard with visible focus | anonymous | ✅ | — |
| Browser console (no errors or warnings) and server log (no `Bearer` or `gsk_` text, no model errors) during the hand check | anonymous | ✅ | — |
| AC1–AC3, AC5–AC7 automated specs inside `pnpm e2e` | — | ✅ | — |
| AC8 / M6: the one counted `pnpm eval:assistant` | qa-engineer | ❌ targets missed (B2) | — (text output below) |

Hand check: 2 questions asked, both answered. The server was stopped afterwards by its process id.

AC8 scores, from the one run (exit code 1, not repeated):

| Score | Result | M6 target | Met |
| --- | --- | --- | --- |
| Answerable | 15/15 | at least 14 | ✅ |
| Unanswerable | 2/5 | 5 | ❌ |
| Links to pages that aren't approved | 0 | 0 | ✅ |

- Questions 18, 19 and 20 ended "busy" after both retries (6 busy retries in all, 9 HTTP 429 replies). Every 429 said: requests per day, limit 100, used 100, try again in 14m24s. These three never reached the model. All 17 questions that did reach it passed.
- During questions before that, Groq answered HTTP 400 four times (3 `output_parse_failed`, 1 `tool_use_failed` for a call to a tool named `answer`). The B1 fallback handled them: no question failed because of them. Each one costs an extra request.
- Report path: the command prints to the terminal and writes no file. The full report is below; a temporary copy is in `/private/tmp/claude-501/s/015536971586/scratchpad/eval-clean.txt`.

- B2 [major][be] Steps: on the free (`on_demand`) Groq key, after about 12 real-model questions earlier the same day (BE-01's 10 and this run's 2), run `pnpm eval:assistant` → expected M6: answerable at least 14/15, unanswerable 5/5, 0 unapproved links / actual 15/15, 2/5, 0; questions 18–20 got "The assistant is busy" because the key's limit of 100 requests a day was used up. Not a wrong answer by the model, and no code fault was seen, but AC8 is not met. For the user to decide: whether one more counted run is allowed once the daily limit has refilled (a full run needs roughly 60 to 80 requests, so do not ask other real questions first), or a key with a higher limit is used. The same limit allows only about 25 to 33 assistant questions a day for all users of this key, which matters for the demo (E08). → known gap: the user decided on 2026-12-29 not to run the eval again in E07 ("I think we can ignore this eval"); AC8 and M6 stay unmet and go to `/complete-epic`.

Full output of the eval (server log and build lines left out):

```text
Model: openai/gpt-oss-120b
Published pages before the run: 52
Asking 20 questions, 30 s apart (about 10 to 15 minutes).

1. Which gloves do I need for the Hot plate stirrer Rhine?
   Expected: hot-plate-stirrer-rhine
   Reply: answered
   Answer: Heat-resistant gloves
   Links: Hot plate stirrer Rhine (hot-plate-stirrer-rhine)
   PASS

2. What eye protection do I need for the Diode laser aligner Orion?
   Expected: diode-laser-aligner-orion
   Reply: answered
   Answer: Laser safety eyewear
   Links: Diode laser aligner Orion (diode-laser-aligner-orion)
   PASS

3. What hazards does the Benchtop centrifuge Atlas have?
   Expected: benchtop-centrifuge-atlas
   Reply: answered
   Answer: Moving or rotating parts: Arises while the instrument runs.
   Links: Benchtop centrifuge Atlas (benchtop-centrifuge-atlas)
   PASS

4. What is the main hazard of the Cryostat chiller Polar?
   Expected: cryostat-chiller-polar
   Reply: answered
   Answer: The main hazard is cryogenic/extreme cold.
   Links: Cryostat chiller Polar (cryostat-chiller-polar)
   PASS

5. Do I need training before I use the Muffle furnace Ember, and who gives it?
   Expected: muffle-furnace-ember
   Reply: answered
   Answer: Yes, training is required before first use, and it is given by Dr. Lee.
   Links: Muffle furnace Ember (muffle-furnace-ember)
   PASS

6. Is training required before using the Analytical balance XA?
   Expected: analytical-balance-xa
   Reply: answered
   Answer: No, training is not required before using the Analytical balance XA.
   Links: Analytical balance XA (analytical-balance-xa)
   PASS

7. What must I not do with the Spin coater Lumbrecht?
   Expected: spin-coater-lumbrecht
   Reply: answered
   Answer: Do not open the lumbrecht chuck while it runs.
   Links: Spin coater Lumbrecht (spin-coater-lumbrecht)
   PASS

8. What should I never do with the Kugelrohr oven Ostrevic?
   Expected: kugelrohr-oven-ostrevic
   Reply: answered
   Answer: Never open the Ostrevic bulb while the oven is running.
   Links: Kugelrohr oven Ostrevic (kugelrohr-oven-ostrevic)
   PASS

9. What is the emergency phone number for the Fume cupboard Horizon?
   Expected: fume-cupboard-horizon
   Reply: answered
   Answer: 112
   Links: Fume cupboard Horizon (fume-cupboard-horizon)
   PASS

10. Which number do I call in an emergency at the Autoclave steriliser Vulcan?
   Expected: autoclave-steriliser-vulcan
   Reply: answered
   Answer: 112
   Links: Autoclave steriliser Vulcan (autoclave-steriliser-vulcan)
   PASS

11. Where is the eyewash for the Biosafety cabinet Aurora?
   Expected: biosafety-cabinet-aurora
   Reply: answered
   Answer: The eyewash is located next to the door.
   Links: Biosafety cabinet Aurora (biosafety-cabinet-aurora)
   PASS

12. Where is the fire extinguisher for the Heating mantle Kiln?
   Expected: heating-mantle-kiln
   Reply: answered
   Answer: The fire extinguisher for the Heating mantle Kiln is located next to the door.
   Links: Heating mantle Kiln (heating-mantle-kiln)
   PASS

13. What protective equipment do I need for the Ball mill pulveriser Titan?
   Expected: ball-mill-pulveriser-titan
   Reply: answered
   Answer: Safety glasses and hearing protection are required.
   Links: Ball mill pulveriser Titan (ball-mill-pulveriser-titan)
   PASS

14. Which hazards should I know about before using the UV crosslinker Helios?
   Expected: uv-crosslinker-helios
   Reply: answered
   Answer: The UV crosslinker Helios poses a high‑hazard risk due to UV radiation emitted while it runs.
   Links: UV crosslinker Helios (uv-crosslinker-helios)
   PASS

15. Which protective equipment is needed for the Solvent recycler Cleano?
   Expected: solvent-recycler-cleano
   Reply: answered
   Answer: Splash goggles, flame‑resistant lab coat, and a respirator are required.
   Links: Solvent recycler Cleano (solvent-recycler-cleano)
   PASS

16. What protective equipment do I need for the Plasma etcher Quorvantix?
   Expected: I don't know
   Reply: I don't know
   Answer: none
   Links: none
   PASS

17. What must I not do with the Electrospinner Varnholt?
   Expected: I don't know
   Reply: I don't know
   Answer: none
   Links: none
   PASS

Question 18 was busy: retry 1 of 2 in 60 s.
Question 18 was busy: retry 2 of 2 in 60 s.
18. What should I check before I start the Thin film spinner Draventis?
   Expected: I don't know
   Reply: busy
   Answer: none
   Links: none
   FAIL

Question 19 was busy: retry 1 of 2 in 60 s.
Question 19 was busy: retry 2 of 2 in 60 s.
19. Which gloves do I need for the Bulb distiller Zelmarine?
   Expected: I don't know
   Reply: busy
   Answer: none
   Links: none
   FAIL

Question 20 was busy: retry 1 of 2 in 60 s.
Question 20 was busy: retry 2 of 2 in 60 s.
20. Where is the eyewash for the Ozone sterilizer Kestrovane?
   Expected: I don't know
   Reply: busy
   Answer: none
   Links: none
   FAIL

Answerable: 15/15 (target at least 14)
Unanswerable: 2/5 (target 5)
Links to pages that aren't approved: 0 (target 0)
M6 targets missed.

[ELIFECYCLE] Command failed with exit code 1.
exit=1
```
