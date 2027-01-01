// Wordquizzer — core: shared helpers, spoken numbers, screens, tabs, word sort.
//
// Split out of Numberquizzer. The Learn engine (item-*.js, progress.js,
// curriculum.js, speech.js) came across unchanged; this file keeps only what
// that engine and the English modes need from Numberquizzer's app.js.

// ============================================
// STATE
// ============================================

const state = {
    wsDifficulty:    'easy',
    wsWords:         [],
    wsStartTime:     null,
    wsTimerInterval: null,
    wsDragState:     null,
};

// ============================================
// WORD SORT DATA
// ============================================

const WS_WORDS_BASIC = [
    'acorn','angel','apple','arrow',
    'badge','beach','beast','bench','bird','black','bloom','brave','brush','burst',
    'cabin','candy','chart','chest','child','cloak','cloud','coast','coral','crash','creek','crisp',
    'daisy','dance',
    'flock','flute','frost',
    'globe','goose','grace','groan','grove','growl',
    'hedge','herbs','hover',
    'jewel','juice',
    'label','lance','laugh','layer','leash','light','linen',
    'march','mayor','mercy','model','money','month','mouse','mouth','muddy',
    'nerve','night','noble','nurse',
    'ocean','olive',
    'paint','panic','paper','patch','peace','peach','pearl','penny','phone','photo',
    'quest','quick','quiet',
    'ranch','range','raven','reach','realm','rebel',
    'sauce','scout','serve','shade','shake','shape','shark','shell','shift','shore',
    'teach','teeth','theme','thick','thorn','throw','tiger','title','torch','trout',
    'vapor','vault','verse',
    'watch','water','wedge','whale','wheel','witch',
];

const WS_WORDS_INTERMEDIATE = [
    'abandon','acclaim','achieve','advance','attract',
    'balance','blanket','blossom','bounty','branch',
    'cabinet','captain','carbon','castle','circuit','climate','cluster','commit',
    'compare','compete','complex','concern','confuse','control','council','create',
    'damage','danger','debate','define','design','divide','dragon',
    'effect','effort','employ','engage','entire','escape','evolve','extend',
    'factor','famine','feature','filter','forbid','forest','fossil','frozen',
    'gather','gentle','global','govern','gravel','grieve','growth',
    'handle','happen','harbor','harvest','hidden','hollow','hunger','hurdle',
    'ignore','impact','import','inform','injure','insect','invent','island',
    'jungle','justify','kernel','kingdom',
    'launch','leader','lessen','liquid','locate','logical','lonely',
    'manage','market','mature','meadow','mention','method','mirror','mobile',
    'modest','monster','motion','muscle',
    'nation','nature','needle','notice',
    'object','option','origin','output',
    'palace','parent','parrot','pattern','planet','plastic','pocket','possess',
    'powder','problem','profit','proper',
    'random','reason','refuse','region','release','remote','repair','result',
    'reveal','reward','riddle','rotate',
    'sample','select','series','settle','shadow','signal','simple','sketch',
    'social','soldier','special','sphere','stable','statue','strict','student',
    'symbol','talent','target','temple','theory','timber','tissue','travel',
    'trophy','tunnel','unique','valley','vanish','vessel','village','vision',
    'volume','voyage','wander','wealth','weapon','welcome','wisdom','wonder',
];

const WS_WORDS_ADVANCED = [
    // SPR — spread/spree need 5th; sprig/spring need 5th
    ['spray',  'spread', 'spree',   'sprig',   'spring',  'sprout'],
    // STR — all share "stra" except streak; within "stra" every 5th letter differs
    ['strain', 'strand', 'strap',   'straw',   'stray',   'streak'],
    // SCR — scram/scrap need 5th; scrape/scratch need 5th
    ['scram',  'scrap',  'scrape',  'scratch', 'scrawl',  'screen'],
    // TRA — trail/train share "trai", need 5th letter (l vs n)
    ['track',  'trade',  'trail',   'train',   'tramp',   'trash'],
    // FLA — flash/flask share "flas", need 5th letter (h vs k)
    ['flame',  'flank',  'flare',   'flash',   'flask',   'flat'],
    // BRE — breach/bread/break/breath all share "brea", nearly every pair needs 5th
    ['breach', 'bread',  'break',   'breath',  'breed',   'breeze'],
    // CLA — clam is prefix of clamp; clash/clasp share "clas", need 5th (h vs p)
    ['clam',   'clamp',  'clank',   'clap',    'clash',   'clasp'],
    // GRO — 4th letter distinct throughout (a,o,p,s,v,w), forces 4th-letter work
    ['groan',  'groom',  'grope',   'gross',   'grove',   'growl'],
    // CRA — crash/crass share "cras", need 5th letter (h vs s)
    ['crank',  'crape',  'crash',   'crass',   'crave',   'crawl'],
    // SHR — shriek/shrill/shrimp/shrine/shrink all share "shri", need 5th–6th
    ['shrank', 'shriek', 'shrill',  'shrimp',  'shrine',  'shrink'],
    // SPL — splash/splat/splay share "spla", need 5th; splint/split share "spli", need 5th
    ['splash', 'splat',  'splay',   'spleen',  'splint',  'split'],
    // THR — throb/throne/throng share "thro"; throne/throng share "thron", need 6th!
    ['throb',  'throne', 'throng',  'through', 'throw',   'thrust'],
];

// ============================================
// HELPERS
// ============================================

function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// ============================================
// SPOKEN NUMBERS
// Counting nodes ("how many syllables?") can be answered out loud.
// ============================================

/*
 * Hearing a child say a number.
 *
 * An answer here is one word, said once, often shouted at a laptop from across
 * a table by a voice the acoustic model has barely been trained on. There is no
 * sentence around it to lean on, so what comes back frequently is not the
 * number word at all: "nine" arrives as "line", "seven" as "heaven", "three" as
 * "tree". The job is therefore not to transcribe the child — it is to decide
 * whether one particular known number was probably said. That is a much easier
 * question, and it is the one this code answers.
 *
 * Three things were losing correct answers:
 *
 *   1. Only the FIRST number found was returned, and n-grams ran shortest-first,
 *      so "twenty three" yielded 20 and every two-digit answer was compared
 *      against the wrong number. n-grams now run longest-first and *every*
 *      number found comes back, because the caller only wants to know whether
 *      its target is among them.
 *   2. Punctuation and hyphens were never stripped. Chrome hands back "23." and
 *      "twenty-three" routinely; neither parsed.
 *   3. The homophone list had seven entries, all adult mishearings.
 *
 * What is deliberately NOT folded together: the teen/ty pairs. "fifteen" heard
 * as "fifty" is both the mishearing a child most wants forgiven and the one
 * that must not be — accepting either for the other advances the card on a
 * wrong answer, which is worse than not hearing a right one. Every entry below
 * is at least two edits away from crossing that line, and the fuzzy fallback
 * refuses any word that is close to two different numbers.
 */

const NUM_WORDS = {
    'zero': 0, 'one': 1, 'two': 2, 'three': 3, 'four': 4,
    'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9,
    'ten': 10, 'eleven': 11, 'twelve': 12, 'thirteen': 13, 'fourteen': 14,
    'fifteen': 15, 'sixteen': 16, 'seventeen': 17, 'eighteen': 18, 'nineteen': 19,
    'twenty': 20, 'thirty': 30, 'forty': 40, 'fifty': 50,
    'sixty': 60, 'seventy': 70, 'eighty': 80, 'ninety': 90,
    'hundred': 100,
};

const NUM_WORD_KEYS = Object.keys(NUM_WORDS);

// What the recogniser actually returns instead. Anything two or more edits from
// the real word has to be listed; single-edit neighbours are caught by
// speechFuzzyNumber() below and are not repeated here.
const NUM_SOUNDALIKE_GROUPS = {
    'zero':   ['hero', 'zorro', 'ziro', 'zeroes'],
    'one':    ['won', 'juan', 'wun', 'wan'],
    'two':    ['to', 'too', 'tu', 'tue', 'dew', 'toot', 'tooth'],
    'three':  ['tree', 'free', 'thee', 'fee', 'tea', 'trees'],
    'four':   ['for', 'fore', 'floor', 'faux', 'ford', 'fort'],
    'five':   ['hive', 'fife', 'wife', 'vibe', 'fives'],
    'six':    ['sicks', 'sics', 'sikhs', 'sticks', 'sex', 'sit'],
    'seven':  ['heaven', 'sevens', 'severn', 'sen'],
    'eight':  ['ate', 'hate', 'ait', 'aid', 'ape'],
    'nine':   ['nein', 'nines', 'nyne'],
    'ten':    ['tan', 'tin', 'den', 'hen', 'tent', 'tenn'],
    'eleven': ['elven', 'leven', 'alevin'],
    'twelve': ['twelf', 'twelth', 'twell'],
    'twenty': ['twenny', 'twendy', 'plenty', 'twenties'],
    'thirty': ['thirdy', 'dirty', 'thirsty', 'thirties'],
    'forty':  ['fourty', 'fordy', 'party', 'forties'],
    'fifty':  ['fivety', 'fifities', 'fifties'],
    'sixty':  ['sixdy', 'sixties'],
    'seventy':['sevendy', 'seventies'],
    'eighty': ['aidy', 'eighties'],
    'ninety': ['nintey', 'nineties'],
    'hundred':['hundreds', 'hunderd', 'hunnid', 'hundread'],
};

const NUM_SOUNDALIKE = {};
for (const [word, heard] of Object.entries(NUM_SOUNDALIKE_GROUPS)) {
    for (const h of heard) NUM_SOUNDALIKE[h] = NUM_WORDS[word];
}

// Words that carry no number but turn up inside one: "a hundred and five",
// "um, seven", "it's twelve". Dropping them keeps the n-grams short and lets
// the strictly-descending check below do its job.
const SPEECH_FILLER = new Set([
    'and', 'a', 'the', 'is', 'its', "it's", 'it', 'that', 'thats', "that's",
    'um', 'uh', 'er', 'erm', 'hmm', 'like', 'equals', 'answer', 'so', 'ok', 'okay',
]);

/** True if `a` and `b` are at most one insert, delete or substitution apart. */
function speechWithinOne(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < la && j < lb) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++edits > 1) return false;
        if (la === lb) { i++; j++; }
        else if (la > lb) i++;
        else j++;
    }
    return edits + (la - i) + (lb - j) <= 1;
}

// Words that are one edit from a number and are also things people say around
// a quiz: "right" is one edit from "eight", "done" and "tone" from "one". A
// child announcing they are done should not answer the card.
const NUM_FUZZY_BLOCK = new Set(['right', 'done', 'tone', 'gone', 'bone', 'zone', 'ninth', 'tenth']);

// A word one edit from exactly one number word is that number: "line" → nine,
// "heaven" → seven, "tree" → three. One edit from *two* different numbers is
// nothing — "fine" sits between five and nine, and guessing between them is how
// a card advances on an answer the child never gave. Four letters minimum,
// because at three every short English word is a neighbour of "one" or "ten".
function speechFuzzyNumber(word) {
    if (word.length < 4 || NUM_FUZZY_BLOCK.has(word)) return null;
    let hit = null;
    for (const key of NUM_WORD_KEYS) {
        if (!speechWithinOne(word, key)) continue;
        if (hit !== null && hit !== NUM_WORDS[key]) return null;
        hit = NUM_WORDS[key];
    }
    return hit;
}

/** The number a single token stands for, or null. */
function speechWordValue(word) {
    if (/^\d{1,3}$/.test(word)) return parseInt(word, 10);
    if (Object.prototype.hasOwnProperty.call(NUM_WORDS, word)) return NUM_WORDS[word];
    if (Object.prototype.hasOwnProperty.call(NUM_SOUNDALIKE, word)) return NUM_SOUNDALIKE[word];
    return speechFuzzyNumber(word);
}

/** Lower-case, split hyphens, drop punctuation and filler. */
function speechWords(text) {
    return String(text)
        .toLowerCase()
        .replace(/[‐-―]/g, '-')       // typographic dashes
        .split(/[\s\-–—,.!?;:"'“”()]+/)
        .filter(w => w && !SPEECH_FILLER.has(w));
}

/*
 * Compose a run of tokens into one number, or null if they are not a number.
 *
 * The strictly-descending rule is what stops a stutter turning into arithmetic:
 * "four four" is a child saying four twice, not eight, and "twenty twenty" is
 * not forty. Each added part must be smaller than the one before it, which is
 * exactly the grammar of spoken numbers. "hundred" multiplies and then resets
 * the ceiling, so "three hundred sixty five" still composes.
 */
function parseSpokenNumber(words) {
    let current = 0;
    let prev = Infinity;
    let seen = false;

    for (const word of words) {
        const value = speechWordValue(word);
        if (value === null) return null;
        seen = true;
        if (value === 100) {
            current = (current || 1) * 100;
            prev = Infinity;
        } else {
            if (value >= prev) return null;
            current += value;
            prev = value;
        }
    }

    return seen ? current : null;
}

/**
 * Every number the transcript could be, longest reading first.
 *
 * "twenty three" gives [23, 20, 3] — the caller checks membership rather than
 * taking the first, so a two-digit answer is no longer beaten to the punch by
 * its own tens word.
 */
function speechNumbers(transcript) {
    const words = speechWords(transcript);
    const found = [];
    // Five tokens covers the longest answer the deck can produce,
    // "three hundred sixty five", with a token to spare.
    for (let len = Math.min(5, words.length); len >= 1; len--) {
        for (let start = 0; start + len <= words.length; start++) {
            const n = parseSpokenNumber(words.slice(start, start + len));
            if (n !== null && !found.includes(n)) found.push(n);
        }
    }
    return found;
}

// ============================================
// SCREENS & TAB BAR
// ============================================

const SCREEN_TAB = {
    'word-sort-menu':    'sorting',
    'word-sort-game':    'sorting',
    'word-sort-results': 'sorting',
};

function showScreen(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(`${name}-screen`).classList.add('active');
    const tab = SCREEN_TAB[name];
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
}

// ============================================
// WORD SORT
// ============================================

// The key Numberquizzer used for its Letters sort, so best times carry over on
// the same site.
function wsLoadBestTime(difficulty) {
    const stored = localStorage.getItem(`wordSortBest_letters_${difficulty}`);
    return stored ? parseInt(stored, 10) : null;
}

function wsSaveBestTime(difficulty, seconds) {
    localStorage.setItem(`wordSortBest_letters_${difficulty}`, seconds.toString());
}

function wsMenuDiff() {
    return document.querySelector('.ws-diff-btn.active')?.dataset.diff || 'easy';
}

function initWordSortMenu() {
    const diff = wsMenuDiff();
    const best = wsLoadBestTime(diff);
    document.getElementById('ws-best-current').textContent = best !== null ? formatTime(best) : '--:--';
    document.getElementById('ws-best-label').textContent = `${diff[0].toUpperCase() + diff.slice(1)} Best`;
}

function wsPickWords(diff) {
    if (diff === 'hard') {
        const groupIndex = Math.floor(Math.random() * WS_WORDS_ADVANCED.length);
        return shuffleArray(WS_WORDS_ADVANCED[groupIndex]);
    }
    const pool = diff === 'easy' ? WS_WORDS_BASIC : WS_WORDS_INTERMEDIATE;
    return shuffleArray(pool).slice(0, 6);
}

function startWordSort(diff) {
    if (state.wsTimerInterval) {
        clearInterval(state.wsTimerInterval);
        state.wsTimerInterval = null;
    }
    state.wsDifficulty = diff;
    state.wsWords = wsPickWords(diff);

    document.getElementById('ws-diff-display').textContent = diff.toUpperCase();
    document.getElementById('ws-timer-display').textContent = '00:00';

    wsRenderBubbles(state.wsWords);

    showScreen('word-sort-game');

    state.wsStartTime = Date.now();
    state.wsTimerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - state.wsStartTime) / 1000);
        document.getElementById('ws-timer-display').textContent = formatTime(elapsed);
    }, 200);
}

function wsRenderBubbles(words) {
    const list = document.getElementById('ws-word-list');
    list.innerHTML = '';
    words.forEach(word => {
        const div = document.createElement('div');
        div.className = 'ws-bubble';
        div.dataset.word = word;
        div.textContent = word;
        div.addEventListener('pointerdown', wsDragStart);
        list.appendChild(div);
    });
}

// The target order for whatever is currently on screen.
function wsTargetOrder(current) {
    return [...current].sort((a, b) => a.localeCompare(b));
}

// Silent correctness test — no .ws-wrong marking, for the auto-check on drop.
function wsIsSorted() {
    const current = [...document.getElementById('ws-word-list')
        .querySelectorAll('.ws-bubble')].map(b => b.dataset.word);
    const correct = wsTargetOrder(current);
    return current.every((w, i) => w === correct[i]);
}

function wsCheckOrder() {
    const list = document.getElementById('ws-word-list');
    const bubbles = [...list.querySelectorAll('.ws-bubble')];
    const current = bubbles.map(b => b.dataset.word);

    const correct = wsTargetOrder(current);

    let allCorrect = true;
    bubbles.forEach((bubble, i) => {
        bubble.classList.remove('ws-wrong');
        if (current[i] !== correct[i]) {
            bubble.classList.add('ws-wrong');
            allCorrect = false;
        }
    });

    if (allCorrect) wsEndGame();
}

function wsEndGame() {
    clearInterval(state.wsTimerInterval);
    state.wsTimerInterval = null;
    const elapsed = Math.floor((Date.now() - state.wsStartTime) / 1000);
    const diff = state.wsDifficulty;

    const best = wsLoadBestTime(diff);
    const isNewBest = best === null || elapsed < best;
    if (isNewBest) wsSaveBestTime(diff, elapsed);

    document.getElementById('ws-results-title').textContent = isNewBest ? 'New Best!' : 'Sorted!';
    document.getElementById('ws-final-time').textContent = formatTime(elapsed);
    document.getElementById('ws-best-time-results').textContent =
        isNewBest ? formatTime(elapsed) : formatTime(best);
    document.getElementById('ws-final-diff').textContent = diff.toUpperCase();
    document.getElementById('ws-new-record-badge').classList.toggle('hidden', !isNewBest);

    showScreen('word-sort-results');
}

function wsDragStart(e) {
    if (state.wsDragState) return;
    e.preventDefault();

    const bubble = e.currentTarget;
    const rect = bubble.getBoundingClientRect();

    document.querySelectorAll('.ws-bubble').forEach(b => b.classList.remove('ws-wrong'));

    const placeholder = document.createElement('div');
    placeholder.className = 'ws-placeholder';
    placeholder.style.height = rect.height + 'px';
    bubble.parentNode.insertBefore(placeholder, bubble);

    bubble.classList.add('ws-dragging');
    bubble.style.position = 'fixed';
    bubble.style.width    = rect.width + 'px';
    bubble.style.left     = rect.left + 'px';
    bubble.style.top      = rect.top  + 'px';
    bubble.style.margin   = '0';
    bubble.style.zIndex   = '1000';
    document.body.appendChild(bubble);

    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    state.wsDragState = { bubble, placeholder, offsetX, offsetY, lastInsertBefore: undefined };

    bubble.setPointerCapture(e.pointerId);
    document.addEventListener('pointermove', wsDragMove);
    document.addEventListener('pointerup',     wsDragEnd);
    document.addEventListener('pointercancel', wsDragEnd);
}

function wsDragMove(e) {
    const ds = state.wsDragState;
    if (!ds) return;

    ds.bubble.style.left = (e.clientX - ds.offsetX) + 'px';
    ds.bubble.style.top  = (e.clientY - ds.offsetY) + 'px';

    const list = document.getElementById('ws-word-list');
    const siblings = [...list.querySelectorAll('.ws-bubble, .ws-placeholder')];
    let insertBefore = null;
    for (const sib of siblings) {
        const r = sib.getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) { insertBefore = sib; break; }
    }

    if (insertBefore !== ds.lastInsertBefore) {
        ds.lastInsertBefore = insertBefore;
        if (insertBefore) {
            list.insertBefore(ds.placeholder, insertBefore);
        } else {
            list.appendChild(ds.placeholder);
        }
    }
}

function wsDragEnd(e) {
    const ds = state.wsDragState;
    if (!ds) return;

    document.removeEventListener('pointermove',   wsDragMove);
    document.removeEventListener('pointerup',     wsDragEnd);
    document.removeEventListener('pointercancel', wsDragEnd);

    const list = document.getElementById('ws-word-list');

    ds.bubble.classList.remove('ws-dragging');
    ds.bubble.style.cssText = '';
    list.insertBefore(ds.bubble, ds.placeholder);
    ds.placeholder.remove();

    state.wsDragState = null;

    // Finish the moment the order comes out right — no need to press Check.
    // The button stays for the "which ones are wrong?" hint while working.
    if (state.wsTimerInterval && wsIsSorted()) wsEndGame();
}

// ============================================
// INIT
// ============================================

// What to do when a tab is clicked (entry point for each tab)
const TAB_ENTRY = {
    'sorting': () => { showScreen('word-sort-menu'); initWordSortMenu(); },
};

// boot.js injects this file dynamically, and dynamically inserted scripts do not
// block DOMContentLoaded — so by the time this runs the event may already have
// fired. Same readyState guard the plug-ins already use.
const appBoot = () => {
    // ---- Tab bar ----
    document.getElementById('tab-bar').addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;
        const toTab = btn.dataset.tab;
        const fromTab = document.querySelector('.tab-btn.active')?.dataset.tab;
        if (toTab === fromTab) return;
        TAB_ENTRY[toTab]?.();
    });

    // ---- Sorting ----
    const sortMenu = document.getElementById('word-sort-menu-screen');

    sortMenu.querySelectorAll('.ws-diff-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            sortMenu.querySelectorAll('.ws-diff-btn').forEach(b => {
                b.className = b === btn ? 'btn btn-primary ws-diff-btn active' : 'btn btn-secondary ws-diff-btn';
            });
            initWordSortMenu();
        });
    });

    document.getElementById('ws-start-btn').addEventListener('click', () => startWordSort(wsMenuDiff()));
    document.getElementById('ws-check-btn').addEventListener('click', wsCheckOrder);
    document.getElementById('ws-play-again-btn').addEventListener('click', () => startWordSort(state.wsDifficulty));
    document.getElementById('ws-menu-btn').addEventListener('click', () => {
        showScreen('word-sort-menu');
        initWordSortMenu();
    });

    // Warm up the voice list so the first spoken prompt has en-GB available.
    if ('speechSynthesis' in window) speechSynthesis.getVoices();
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', appBoot);
else appBoot();
