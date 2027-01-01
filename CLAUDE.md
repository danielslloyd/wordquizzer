# CLAUDE.md — Wordquizzer

## Project overview

Elementary English, drilled and assessed. Static single-page app on GitHub
Pages, also served at `lloyd.studio/apps/wordquizzer/`. No build step, no
dependencies, no framework, and it is staying that way: classic scripts share
one global scope, and the plug-ins depend on that.

- **Learn** — 88 proficiencies in nine strands, a generic assessment runner and
  a mastery model. Detail in `docs/learn.md`.
- **Practice** — seven activity modes. Detail in `docs/modes.md`.

## Split from Numberquizzer

This repo was split out of `danielslloyd/Numberquizzer` on 2027-01-01, with its
history. Numberquizzer keeps the maths. The Learn engine exists in both repos
and was identical at the split:

`curriculum.js item-draw.js item-gen-helpers.js item-types.js item-runner.js
speech.js learn.css`

A fix to one of those usually belongs in the other repo too. They still hold
drawing and answer types only maths uses; leave those in, so that a fix can be
copied across whole. `storage.js`, `progress.js`, `library.js` and `boot.js`
differ on purpose.

The two apps can share a site, and so a `localStorage`. Keys here start `wq.`;
`nq.*` belongs to Numberquizzer. On the first visit `prAdoptNumberquizzer()`
copies the English progress and voice calibration across. Never write or delete
an `nq.*` key. **Node ids must not change**, or saved progress and old backup
files stop matching.

## File layout

```
index.html         page shell + the sorting screens
boot.js            THE script manifest and the single asset version
app.js             core: screens, tabs, spoken numbers, word sort
styles.css         core styles

curriculum/PROFICIENCIES.md    the curated proficiency list — source of authority
curriculum/nodes-english.js    the same list as data
curriculum.js                  registry, seeded RNG, lazy pack loader (CUR)
gen/                           item generators, lazily loaded; manifest.js is generated
content/                       word and language banks
item-draw.js item-types.js item-gen-helpers.js item-runner.js
progress.js library.js learn.css storage.js
speech.js                      THE page's one SpeechRecognition, claimed by token
audio.js                       on-device vowel/sibilant analysis (no network)

language-arts.js + .css        lazily loaded: vocabulary, capitals, punctuation,
                               subject/verb, diagramming
sounds.js + .css               lazily loaded: vowel sandbox over audio.js
tools/                         manually-run validators; never a build gate
```

## Architecture

### Screens and tabs
Every screen is a body-level `<div id="<name>-screen" class="screen">`.
`showScreen(name)` moves `.active` to it. `TAB_ENTRY` says what a tab click
does; `SCREEN_TAB` says which tab a screen highlights. `library.js` adds the
Learn / Practice row above the tabs and decides which tabs it shows
(`ACTIVITY_SECTION`).

`TAB_ENTRY`, `SCREEN_TAB`, `showScreen()`, screens inserted before
`#sprite-layer`, and `#tab-bar` accepting appended `.tab-btn` children are what
plug-ins build on. Do not change their shape. A new mode follows
`language-arts.js`: one IIFE that injects its own stylesheet, screens and tab.
Add it to `LAZY` in `boot.js`.

### Speech recognition
**One microphone, therefore one recogniser.** `speech.js` owns it; everything
else borrows it by claim. **Never construct a second `SpeechRecognition`** — two
instances fight over the input stream and the loser fails in a way that reads as
the recogniser being flaky.

```js
const tok = spListen({ onText, onEnd, onNotice, lang, alternatives, indicator });
spRelease(tok);      // stale tokens are ignored, so releasing twice is safe
```

- A new claim supersedes the old one and tells it so via `onEnd('superseded')`
- `onText` fires on every interim *and* final result, with all alternatives
- Restarts are the module's problem, not the caller's; callers never see `onend`;
  a caller that wants to *display* them asks for the optional `onNotice`
- `speechNumbers()` (in `app.js`, for counting nodes) returns **every** number a transcript could be, longest
  n-gram first, and the caller asks whether its target is among them. Returning
  only the first is how `"twenty three"` used to be read as 20.
- Mishearings are folded in three layers: an explicit table, then any word one
  edit from exactly one number word, then nothing. **The teen/ty pairs are never
  folded** — accepting "fifty" for 15 advances the card on a wrong answer, which
  is worse than not hearing a right one.
- The Learn runner falls back to tap items with no recogniser — see `docs/learn.md`

## Scripts and cache busting

**`boot.js` owns the script list and the version number.** Bump `ASSET_V` on any
change to a local `.js` or `.css`, and the `?v=` on `boot.js` and `styles.css`
in `index.html`. Do not add other `<script>` tags to `index.html`.

## Prefix table

Taken: `ws la vs` (activities), `cur ir lb pr st idr gen` (Learn), `sp` (the
shared recogniser), `au` (on-device audio analysis).

## Key constraints

### Learn
- **No grade level in UI code.** It lives in `node.provenance` for authoring only,
  and the validator fails if a UI file mentions it.
- **Nothing is gated.** Every rung opens from a cold profile.
- **Generators never call `Math.random()`** — they take a seeded `rng`.
- **Every item's own answer must grade correct through its own declared grader.**
- Ladder position is array order. Never hand-write a `rung`.
- An item's `sig` is a de-duplication key. Pass the *kind* of item; the
  helpers append the answer. A sig coarser than the item makes the runner
  throw away good questions as repeats.

### Sounds
- The sandbox writes the same `voice.v1` anchors the Learn runner reads, so a
  recalibration here fixes vowel items everywhere.
- A **degenerate calibration is discarded, not saved** — three noises that are
  not three different noises leave a space in which every later reading is
  meaningless, and silently keeping it is worse than staying uncalibrated.
- A frame that is silent or unvoiced **must not move the dot**. Its formant
  estimate is not a quiet reading, it is a meaningless one, and letting it in
  sends the dot to a corner every time the speaker breathes.

### Sorting
- Best times are kept under `wordSortBest_letters_<level>`, the key Numberquizzer
  used, so old best times still show.
- The hard groups share long openings on purpose, so the first letters never
  settle the order.

## Verification

```bash
node tools/validate-curriculum.js
node tools/smoke-generators.js          # also regenerates gen/manifest.js — commit it
node tools/smoke-audio.js
python3 -m http.server 8765 &
NODE_PATH=/opt/node22/lib/node_modules node tools/smoke-browser.js
```

None is a build gate. Run them before pushing. Finished changes go to `master`,
which GitHub Pages publishes.
