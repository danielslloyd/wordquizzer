# Practice modes

The assessment half is in `docs/learn.md`.

- **Sorting** (`word-sort-*` screens, `ws*` in `app.js`) — drag six words into
  alphabetical order, timed, with a best time per level. Easy and Medium draw
  from word pools; Hard uses fixed groups that share their first three or more
  letters. The run ends by itself when the order comes out right; **Check Order**
  marks the words that are in the wrong place.
- **Vocabulary, Capitals, Punctuation, Subject/Verb, Diagramming** (`la-*`
  screens, all in `language-arts.js` + `language-arts.css`) — tappable language
  puzzles, each with easy / hard / mixed.
- **Sounds** (`sounds-screen`, `vs*` functions, all in `sounds.js` + `sounds.css`) — lazily loaded plug-in, a sandbox over the on-device vowel analyser in `audio.js`. A square plot of the vowel space shows all eight vowels where they sit for the current speaker, the three calibration corners ringed, and a live red dot with a fading trail for whatever the microphone is hearing; readouts give F1, F2, pitch, level and the nearest vowel with its confidence. Three controls: start/stop listening, **Calibrate** (the same three-noise warm-up the Learn runner uses — eee, ahh, ooo — with a hold meter), and a **smoothing** slider. `audio.js` could already hear a vowel but could not show you; this is the picture. Notes worth keeping: calibration writes the same `voice.v1` record (and `window.irVoiceAnchors`) the Learn runner reads, so recalibrating here fixes vowel items everywhere — and a **degenerate calibration is discarded rather than saved**, because three noises that are not three different noises leave a space in which every later reading is meaningless. Smoothing is a plain exponential moving average whose coefficient is the slider **squared** (`vsAlpha`), since the useful range is all at the smooth end. A frame that is silent, unvoiced or missing a formant **does not move the dot** — its formant estimate is not a quiet reading but a meaningless one, and letting it in sends the dot to a corner on every breath. The plot uses one scale for both axes so the distances you see are the distances the classifier works in. The render loop checks whether its own screen is still active and shuts the microphone down if not. `window.__VS` is a debug handle used by the smoke test.
