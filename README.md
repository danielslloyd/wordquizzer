# Wordquizzer

Elementary English, drilled and assessed. A static single-page app: no build
step, no dependencies, no framework, no server. Split out of
[Numberquizzer](https://github.com/danielslloyd/Numberquizzer), which keeps the
maths.

- **Learn** — 88 curated proficiencies in nine ladders: phonological awareness,
  phonics, sight words, fluency, word parts, vocabulary, comprehension, spelling
  and grammar. Some are answered by reading aloud or making a vowel sound.
- **Practice** — alphabetical sorting, vocabulary, capitals, punctuation,
  subject/verb agreement, sentence diagramming, and a vowel-sound sandbox.

There are no grade levels and nothing is locked. "Proficient" takes at least
eight scored answers, 80% accuracy and two different days; for skills where
speed matters, answers must be quick too.

Progress is stored in the browser only. **Progress & backup** on the Learn page
saves it to a file. English progress made in Numberquizzer is copied over on the
first visit when both are on the same site; otherwise a Numberquizzer backup
file restores here.

Reading aloud uses the browser's speech recognition (Chrome, Edge, Safari),
which usually sends audio away to be recognised. Vowel sounds are measured on
the device. Everything can also be answered by tapping or typing.

## Development

```bash
python3 -m http.server 8765            # then open http://localhost:8765

node tools/validate-curriculum.js      # graph integrity, doc/data agreement
node tools/smoke-generators.js         # every item's own answer must grade correct
node tools/smoke-audio.js              # the vowel analyser
NODE_PATH=/opt/node22/lib/node_modules node tools/smoke-browser.js
```

See `CLAUDE.md` for the invariants, `docs/learn.md` for the engine, and
`docs/modes.md` for the practice modes.
