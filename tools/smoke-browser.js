#!/usr/bin/env node
/*
 * Browser smoke test.
 *
 *   python3 -m http.server 8765 &
 *   NODE_PATH=/opt/node22/lib/node_modules node tools/smoke-browser.js
 *
 * Checks the things that are easy to break and invisible in a diff: that every
 * tab still opens and highlights, that the lazily-loaded modules are genuinely
 * not fetched at boot, and that the curriculum registry came up.
 */
'use strict';

const { chromium } = require('playwright');

const BASE = process.env.SMOKE_URL || 'http://localhost:8765/index.html';

const TABS = ['learn', 'sorting', 'la-vocab', 'la-cap', 'la-punct', 'la-subj', 'la-diag', 'sounds'];

const results = [];
function check(name, ok, detail) {
    results.push({ name, ok, detail });
    console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail && !ok ? '  — ' + detail : ''}`);
}

(async () => {
    const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium/chrome-linux/chrome' })
        .catch(() => chromium.launch());
    const page = await browser.newPage();
    // A missing element should fail its check, not stall the suite for 30s.
    page.setDefaultTimeout(5000);

    const consoleErrors = [];
    const requested = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    page.on('request', (r) => requested.push(r.url()));

    // A visitor arriving with progress made in Numberquizzer on the same site.
    await page.addInitScript(() => {
        if (localStorage.getItem('nq.progress.v1.l1')) return;
        const rec = { n: 9, sn: 9, c: 9, m: 0.9, lvl: 2, box: 2, due: 1, last: 1, days: ['2020-01-01'], times: [], since3: 0 };
        localStorage.setItem('nq.progress.v1.l1', JSON.stringify({ v: 1, updatedAt: 1, sessions: [], badges: {},
            nodes: { 'vocab.idiom': rec, 'mult.facts': rec } }));
        localStorage.setItem('wordSortBest_letters_easy', '42');
    });

    console.log('\nLoading ' + BASE + '\n');
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 });
    // TAB_ENTRY is a top-level `const` in app.js, so it lives in the global
    // lexical environment rather than on `window` — probe the bare name.
    await page.waitForFunction(() => typeof TAB_ENTRY !== 'undefined' && !!window.CUR, { timeout: 15000 });

    // ---- lazy loading -------------------------------------------------
    const fetched = (name) => requested.some((u) => u.includes(name));
    check('language-arts.js not fetched at boot', !fetched('language-arts.js'));
    check('sounds.js not fetched at boot', !fetched('sounds.js'));
    check('app.js fetched at boot', fetched('app.js'));

    // ---- registry -----------------------------------------------------
    const reg = await page.evaluate(() => {
        const l = CUR.ladder('phon'), a = CUR.rng(42), b = CUR.rng(42);
        return {
            n: CUR.all().length,
            english: CUR.all().every((x) => x.subject === 'english'),
            built: CUR.all().every((x) => CUR.isBuilt(x.id)),
            ladder: l.length === 25 && l[0].rung === 1 && l[24].rung === 25,
            gates: CUR.gates('phon.cvc').length,
            rng: a() === b() && a.int(1, 100) === b.int(1, 100),
            noGrade: CUR.all().every((x) => x.grade === undefined && !('gradeLevel' in x)),
        };
    });
    check('88 English nodes, all buildable, and nothing else',
        reg.n === 88 && reg.english && reg.built, JSON.stringify(reg));
    check('phonics ladder ordered by rung, reverse edges derived', reg.ladder && reg.gates === 7, JSON.stringify(reg));
    check('seeded RNG is deterministic, and no node carries a grade', reg.rng && reg.noGrade, JSON.stringify(reg));

    // ---- progress carried over from Numberquizzer -----------------------
    const adopted = await page.evaluate(() => ({
        idiom: prGet('vocab.idiom').n,
        maths: Object.keys(window.__PR.raw().nodes).includes('mult.facts'),
        original: Object.keys(JSON.parse(localStorage.getItem('nq.progress.v1.l1')).nodes).length,
        again: prAdoptNumberquizzer(),
    }));
    check('English progress is copied from Numberquizzer, once, leaving the original alone',
        adopted.idiom === 9 && !adopted.maths && adopted.original === 2 && adopted.again === false,
        JSON.stringify(adopted));

    // ---- tabs and sections ----------------------------------------------
    const tabs = await page.$$eval('#tab-bar .tab-btn', (els) => els.map((e) => e.dataset.tab));
    check('the tabs are exactly the English ones', JSON.stringify(tabs) === JSON.stringify(TABS), tabs.join(','));
    check('two sections, opening on Learn', await page.evaluate(() =>
        [...document.querySelectorAll('.section-btn')].map((e) => e.dataset.section).join() === 'learn,practice'
        && document.querySelector('.screen.active').id === 'lb-strands-screen'
        && document.getElementById('tab-bar').classList.contains('hidden')));
    const strandCards = await page.$$eval('[data-strand]', (els) => els.map((e) => e.dataset.strand));
    check('all 9 strands listed', strandCards.length === 9, 'got ' + strandCards.length);

    await page.click('.section-btn[data-section="practice"]');
    await page.waitForTimeout(100);
    for (const tab of TABS.slice(1)) {
        await page.click(`#tab-bar .tab-btn[data-tab="${tab}"]`);
        await page.waitForFunction((t) => {
            const b = document.querySelector(`.tab-btn[data-tab="${t}"]`);
            return b.classList.contains('active');
        }, tab, { timeout: 8000 }).catch(() => {});
        const st = await page.evaluate((t) => ({
            screen: (document.querySelector('.screen.active') || {}).id,
            active: [...document.querySelectorAll('.tab-btn.active')].map((b) => b.dataset.tab).join(),
            tabs: document.querySelectorAll('#tab-bar .tab-btn').length,
        }), tab);
        check(`tab ${tab}: screen shown + highlighted, none duplicated`,
            st.active === tab && st.screen === (tab === 'sorting' ? 'word-sort-menu-screen' : tab + '-screen')
            && st.tabs === TABS.length, JSON.stringify(st));
    }

    // ---- Sorting ----------------------------------------------------------
    await page.click('#tab-bar .tab-btn[data-tab="sorting"]');
    const sort = await page.evaluate(() => {
        const errs = [];
        if (document.getElementById('ws-best-current').textContent !== '00:42') errs.push('old best time not shown');
        ['easy', 'medium', 'hard'].forEach((d) => {
            document.querySelector(`.ws-diff-btn[data-diff="${d}"]`).click();
            document.getElementById('ws-start-btn').click();
            const list = document.getElementById('ws-word-list');
            const words = () => [...list.children].map((b) => b.dataset.word);
            const want = words().sort((a, b) => a.localeCompare(b));
            if (want.length !== 6 || want.some((w) => !/^[a-z]+$/.test(w))) errs.push(d + ': not six words');
            want.slice().reverse().forEach((w) => list.appendChild(list.querySelector(`[data-word="${w}"]`)));
            document.getElementById('ws-check-btn').click();
            if (!list.querySelector('.ws-wrong')) errs.push(d + ': a wrong order was accepted');
            want.forEach((w) => list.appendChild(list.querySelector(`[data-word="${w}"]`)));
            document.getElementById('ws-check-btn').click();
            if (document.querySelector('.screen.active').id !== 'word-sort-results-screen') errs.push(d + ': sorted order not accepted');
        });
        if (!localStorage.getItem('wordSortBest_letters_hard')) errs.push('best time not saved');
        return errs;
    });
    check('sorting: three levels play through and keep a best time', sort.length === 0, sort.join(' | '));

    // ---- Sounds: the vowel sandbox --------------------------------------
    await page.evaluate(() => lbApplySection('practice'));
    await page.waitForTimeout(60);
    await page.click('#tab-bar .tab-btn[data-tab="sounds"]');
    await page.waitForFunction(() => !!window.__VS && !!document.getElementById('vs-plot'), { timeout: 15000 })
        .catch(() => {});
    await page.waitForTimeout(300);
    check('sounds.js fetched on click', fetched('sounds.js'));

    const vsState = await page.evaluate(() => {
        const V = window.__VS, S = V.state, errs = [];
        const frame = (f1, f2, o) => Object.assign(
            { rms: 0.05, f0: 200, voiced: true, f1: f1, f2: f2, centroid: 3000 }, o || {});

        // Smoothing: 0 is raw, 100 is heavy, and it only ever gets smoother.
        const alphas = [0, 25, 50, 75, 100].map((n) => { S.smoothing = n; return V.vsAlpha(); });
        if (Math.abs(alphas[0] - 1) > 1e-9) errs.push('smoothing 0 is not raw');
        if (alphas[4] > 0.05) errs.push('smoothing 100 is not heavy');
        for (let i = 1; i < alphas.length; i++) if (alphas[i] >= alphas[i - 1]) errs.push('alpha is not monotonic');

        S.smoothing = 0; S.pt = null; S.trail.length = 0;
        const want = auNormalise(300, 2300, S.anchors);
        const raw = V.vsPush(frame(300, 2300));
        if (Math.abs(raw.x - want.x) > 1e-9) errs.push('unsmoothed dot did not land on the reading');

        S.smoothing = 100; S.pt = { x: 0, y: 0 }; S.trail.length = 0;
        const one = V.vsPush(frame(300, 2300));
        if (Math.hypot(one.x, one.y) > Math.hypot(want.x, want.y) * 0.1) errs.push('heavy smoothing jumped');
        for (let i = 0; i < 400; i++) V.vsPush(frame(300, 2300));
        if (Math.hypot(S.pt.x - want.x, S.pt.y - want.y) > 0.01) errs.push('smoothed dot never converged');

        // A frame with no vowel in it is meaningless, not quiet — it must not
        // move the dot, or the dot bolts for a corner on every breath.
        const held = Object.assign({}, S.pt);
        [frame(300, 2300, { voiced: false }), frame(300, 2300, { rms: 0.001 }),
            frame(0, 2300), frame(300, 0), null].forEach((f) => {
            if (V.vsPush(f) !== null) errs.push('a frame with no vowel moved the dot');
        });
        if (Math.abs(S.pt.x - held.x) > 1e-9) errs.push('the dot drifted on a dead frame');

        for (let i = 0; i < 500; i++) V.vsPush(frame(400 + (i % 40), 1900));
        if (S.trail.length > 45) errs.push('the trail grows without bound');

        // Calibration, end to end.
        if (typeof stRemove === 'function') stRemove('voice.v1');
        window.irVoiceAnchors = null;
        S.anchors = null;
        S.on = false;
        V.vsCalibrateStart();
        if (S.mode === 'calibrating') errs.push('calibration started with the microphone off');

        S.on = true;
        V.vsCalibrateStart();
        const SAY = { i: frame(300, 2300), a: frame(750, 1100), u: frame(320, 850) };
        const order = [];
        let guard = 0;
        while (S.mode === 'calibrating' && guard++ < 300) {
            const key = auCalibrationSteps[S.cal.step].key;
            if (order[order.length - 1] !== key) order.push(key);
            V.vsCalibrateFrame(SAY[key]);
        }
        if (order.join(',') !== 'i,a,u') errs.push('calibration steps ran out of order: ' + order.join(','));
        if (!S.anchors) errs.push('calibration produced no anchors');
        const saved = typeof stJSON === 'function' ? stJSON('voice.v1', null) : null;
        if (!saved || !saved.i || !saved.a || !saved.u) errs.push('anchors were not persisted to voice.v1');
        if (!window.irVoiceAnchors) errs.push('anchors were not published for the Learn runner');

        // The same noise three times is a degenerate space. It must be refused,
        // and it must not destroy anchors that already worked.
        const good = JSON.stringify(S.anchors);
        V.vsCalibrateStart();
        guard = 0;
        while (S.mode === 'calibrating' && guard++ < 300) V.vsCalibrateFrame(frame(500, 1500));
        if (JSON.stringify(S.anchors) !== good) errs.push('a degenerate calibration overwrote good anchors');
        if (JSON.stringify(stJSON('voice.v1', null)) !== good) errs.push('a degenerate calibration was saved');

        // The plot: every vowel on the canvas, and the axes the right way round.
        const cv = document.getElementById('vs-plot');
        V.vsDraw();
        const P = V.vsProject(cv);
        const at = {};
        (window.auVowels || []).forEach((v) => {
            const t = auTarget(v.id);
            at[v.id] = { x: P.x(t), y: P.y(t) };
            if (at[v.id].x < 0 || at[v.id].x > cv.width || at[v.id].y < 0 || at[v.id].y > cv.height) {
                errs.push(v.id + ' is plotted off the canvas');
            }
        });
        if (!(at['long-e'].x > at['long-oo'].x)) errs.push('the front/back axis is reversed');
        if (!(at['short-o'].y > at['long-e'].y)) errs.push('the close/open axis is reversed');

        return { errs: Array.from(new Set(errs)), screen: (document.querySelector('.screen.active') || {}).id,
            tabCount: document.querySelectorAll('#tab-bar .tab-btn').length };
    });
    check('sounds screen opened after lazy load', vsState.screen === 'sounds-screen', JSON.stringify(vsState));
    check('sounds lazy load did not duplicate the tab', vsState.tabCount === TABS.length, JSON.stringify(vsState));
    check('sounds: smoothing, calibration and the vowel plot are sound',
        vsState.errs.length === 0, vsState.errs.join(' | '));

    // The microphone must not be left open against a screen nobody is on.
    const vsMic = await page.evaluate(() => {
        const V = window.__VS, S = V.state;
        let stops = 0;
        const realStop = window.auStop, realStart = window.auStart, realAvail = window.auAvailable, realFrame = window.auFrame;
        window.auStop = () => { stops++; };
        window.auAvailable = () => true;
        window.auStart = () => Promise.resolve(true);
        window.auFrame = () => ({ rms: 0.05, f0: 200, voiced: true, f1: 400, f2: 2000, centroid: 3000 });
        V.vsMicOn();
        return new Promise((resolve) => setTimeout(() => {
            const wasOn = S.on;
            document.querySelector('.tab-btn[data-tab="sorting"]').click();
            V.vsLoop();
            const out = { wasOn: wasOn, stillOn: S.on, stops: stops };
            window.auStop = realStop; window.auStart = realStart; window.auAvailable = realAvail; window.auFrame = realFrame;
            resolve(out);
        }, 150));
    });
    check('sounds: the microphone closes when its tab is left',
        vsMic.wasOn && !vsMic.stillOn && vsMic.stops > 0, JSON.stringify(vsMic));

    // ---- an English node, end to end, on a multiple-choice type ---------
    await page.evaluate(() => { lbApplySection('learn', { enter: true }); location.hash = '#/morph/morph.inferMeaning'; });
    await page.waitForTimeout(250);
    await page.click('[data-act="check"]');
    await page.waitForFunction(() => document.querySelectorAll('.ir-choice').length > 0, { timeout: 10000 })
        .catch(() => {});

    const mcRun = await page.evaluate(async () => {
        const S = window.__IR;
        const item = S.items[S.idx];
        const btns = [...document.querySelectorAll('.ir-choice')];
        return {
            choices: btns.length,
            hasStem: !!(item && item.stem),
            speakable: typeof idrSpeakable(item) === 'string' && idrSpeakable(item).length > 10,
        };
    });
    check('English multiple-choice item renders its options', mcRun.choices >= 2, JSON.stringify(mcRun));
    check('item is speakable for a learner who cannot read it', mcRun.speakable);

    // Choosing the wrong option must mark wrong and reveal the right one, since
    // seeing the correct answer beside your own is most of the teaching.
    const wrongFlow = await page.evaluate(async () => {
        const S = window.__IR;
        const item = S.items[S.idx];
        const wrongIdx = (Number(item.answer) + 1) % item.choices.length;
        document.querySelectorAll('.ir-choice')[wrongIdx].click();
        await new Promise((r) => setTimeout(r, 300));
        return {
            marked: !!document.querySelector('.ir-feedback.ir-fb-wrong'),
            revealed: !!document.querySelector('.ir-choice.is-correct'),
            waitsForNext: !document.getElementById('ir-next').classList.contains('hidden'),
        };
    });
    check('a wrong answer is marked, the right one revealed, and it waits',
        wrongFlow.marked && wrongFlow.revealed && wrongFlow.waitsForNext, JSON.stringify(wrongFlow));

    // ---- mastery rules ----------------------------------------------------
    const mastery = await page.evaluate(() => {
        for (let i = 0; i < 9; i++) prRecord('spell.plurals', { correct: true, partial: 1, ms: 2000 });
        const r = window.__PR.raw().nodes['spell.plurals'];
        const dayOne = r.lvl, why = (prBlockedBy('spell.plurals') || {}).reason;
        r.days = ['2020-01-01', '2020-01-02'];
        prRecord('spell.plurals', { correct: true, partial: 1, ms: 2000 });
        for (let i = 0; i < 40; i++) prRecord('gram.quotation', { correct: true, partial: 1, ms: 60 });
        const m = window.__PR.raw().nodes['gram.quotation'];
        return { dayOne: dayOne, why: why, dayTwo: r.lvl, mashed: m.lvl, mashedScored: m.sn };
    });
    check('proficient needs two days, and mashing earns nothing',
        mastery.dayOne === 2 && mastery.why === 'comeBack' && mastery.dayTwo === 3
        && mastery.mashed < 3 && mastery.mashedScored === 0, JSON.stringify(mastery));

    // ---- backup round-trip ------------------------------------------------
    // With no server this file is the only copy of a learner's progress, so a
    // broken round-trip loses everything with no way to notice.
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForTimeout(200);
    const backup = await page.evaluate(() => {
        const before = JSON.stringify(window.__PR.raw().nodes);
        const dump = prExport();
        prReset();
        const wiped = Object.keys(window.__PR.raw().nodes).length;
        prImport(dump);
        return { wiped: wiped, restored: JSON.stringify(window.__PR.raw().nodes) === before };
    });
    check('reset clears progress', backup.wiped === 0, 'left ' + backup.wiped);
    check('export/import round-trips progress exactly', backup.restored);

    // A restore must survive the debounced writer. Recording leaves a blob
    // queued; if the pre-restore blob is later flushed it silently undoes the
    // restore, and nobody would know why their progress came back wrong.
    const restoreSticks = await page.evaluate(async () => {
        prReset();
        prRecord('vocab.idiom', { correct: true, partial: 1, ms: 1200 });
        const dump = prExport();                 // snapshot WITH vocab.idiom
        prRecord('vocab.idiom', { correct: false, partial: 0, ms: 1500 });  // queues newer state
        prImport(dump);                          // restore the snapshot
        // Wait past the debounce interval rather than calling a flush helper, so
        // this exercises the timer that actually caused the bug.
        await new Promise((r) => setTimeout(r, 900));
        const onDisk = JSON.parse(localStorage.getItem('wq.progress.v1.l1') || '{}');
        const rec = (onDisk.nodes || {})['vocab.idiom'] || {};
        return { n: rec.n, c: rec.c };
    });
    check('a restore is not overwritten by the queued pre-restore blob',
        restoreSticks.n === 1 && restoreSticks.c === 1, JSON.stringify(restoreSticks));

    const badImport = await page.evaluate(() => {
        try { prImport('{"not":"a backup"}'); return 'accepted'; }
        catch (e) { return 'rejected'; }
    });
    check('a file that is not a backup is rejected', badImport === 'rejected', badImport);

    // ---- storage helper -------------------------------------------------
    const stOk = await page.evaluate(() => {
        stSetJSON('smoke.test', { a: 1 });
        const back = stJSON('smoke.test');
        const namespaced = localStorage.getItem('wq.smoke.test') !== null;
        stRemove('smoke.test');
        return back && back.a === 1 && namespaced && stJSON('smoke.test') === null;
    });
    check('storage helper round-trips and namespaces', stOk);

    // ---- a mixed review run -----------------------------------------------
    // Several nodes at once, of different item types, interleaved. This is the
    // path the Review button takes and nothing else in the suite covers it.
    const mixed = await page.evaluate(async () => {
        const ids = ['pa.syllable', 'vocab.contextClues', 'spell.plurals',
            'comp.anaphora', 'morph.prefix.common'];
        await new Promise((resolve) => {
            irStart({ nodeIds: ids, count: 15, mode: 'review', onDone: resolve });
            // Answer everything correctly, as fast as the runner allows.
            const tick = setInterval(() => {
                const S = window.__IR;
                const active = (document.querySelector('.screen.active') || {}).id;
                if (active === 'ir-results-screen') { clearInterval(tick); resolve(); return; }
                const item = S.items[S.idx];
                if (!item || S.locked) return;
                const host = document.getElementById('ir-response-host');
                if (item.type === 'mc') {
                    const btn = host.querySelectorAll('.ir-choice')[Number(item.answer)];
                    if (btn) btn.click();
                } else if (item.type === 'multi') {
                    item.answer.forEach((i) => host.querySelectorAll('.ir-choice')[i].click());
                    document.getElementById('ir-submit').click();
                } else if (item.type === 'tap-token') {
                    item.answer.forEach((i) => host.querySelector(`.ir-tok[data-i="${i}"], .ir-slot[data-i="${i}"]`).click());
                    document.getElementById('ir-submit').click();
                } else if (item.type === 'match') {
                    item.answer.forEach((p) => ['left', 'right'].forEach((side, k) =>
                        host.querySelector(`.ir-match-item.is-${side}[data-i="${p[k]}"]`).click()));
                    document.getElementById('ir-submit').click();
                } else if (item.type === 'fraction') {
                    host.querySelector('.ir-frac-num').value = item.answer.num;
                    host.querySelector('.ir-frac-den').value = item.answer.den;
                    document.getElementById('ir-submit').click();
                } else {
                    const input = host.querySelector('.ir-input');
                    if (input) { input.value = String(item.answer); document.getElementById('ir-submit').click(); }
                    else if (item.type === 'numberline') {
                        // Drive the value directly; pointer geometry is covered elsewhere.
                        host.__nlValue = () => item.answer;
                        document.getElementById('ir-submit').click();
                    }
                }
            }, 120);
            setTimeout(() => { clearInterval(tick); resolve(); }, 25000);
        });
        const S = window.__IR;
        return {
            screen: (document.querySelector('.screen.active') || {}).id,
            items: S.items.length,
            distinctNodes: new Set(S.items.map((i) => i.node)).size,
            types: [...new Set(S.items.map((i) => i.type))].sort(),
            answered: S.results.length,
            correct: S.results.filter((r) => r.correct).length,
        };
    });
    check('mixed review draws from every node asked for',
        mixed.distinctNodes === 5, JSON.stringify(mixed));
    check('mixed review interleaves several item types',
        mixed.types.length >= 3, JSON.stringify(mixed));
    check('a full mixed run completes on the results screen',
        mixed.screen === 'ir-results-screen', JSON.stringify(mixed));
    check('every answer in the mixed run graded correct',
        mixed.answered > 0 && mixed.correct === mixed.answered, JSON.stringify(mixed));

    // ---- phone viewport ---------------------------------------------------
    // Two stacked nav rows is exactly the shape that overflows
    // a narrow screen, so this is checked rather than assumed.
    await page.setViewportSize({ width: 375, height: 700 });
    await page.waitForTimeout(250);

    const screensToCheck = [
        ['#/', 'Learn home'],
        ['#/phon', 'a ladder'],
        ['#/phon/phon.cvc', 'a node'],
    ];
    for (const [hash, label] of screensToCheck) {
        await page.evaluate((h) => { location.hash = h; }, hash);
        await page.waitForTimeout(200);
        const overflow = await page.evaluate(() => ({
            doc: document.documentElement.scrollWidth,
            win: window.innerWidth,
        }));
        check(`375px: ${label} does not scroll sideways`,
            overflow.doc <= overflow.win + 1, JSON.stringify(overflow));
    }

    // Both nav rows must wrap rather than push the page wide.
    await page.evaluate(() => lbApplySection('practice'));
    await page.waitForTimeout(150);
    const navFit = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth,
        win: window.innerWidth,
        sectionH: document.getElementById('section-bar').getBoundingClientRect().height,
    }));
    check('375px: both nav rows wrap without widening the page',
        navFit.doc <= navFit.win + 1 && navFit.sectionH > 0, JSON.stringify(navFit));

    await page.setViewportSize({ width: 1280, height: 900 });

    // ---- the shared recogniser ------------------------------------------
    // Headless Chromium defines SpeechRecognition but has no speech service
    // behind it, so nothing here can test *hearing*. What it can test is the
    // claim bookkeeping — one microphone, handed between callers — which is the
    // whole reason the recogniser moved out of app.js, and the part that used to
    // be untestable because there was no seam.
    const claims = await page.evaluate(() => {
        const log = [];
        const noop = () => {};
        const a = spListen({ onText: noop, onEnd: (why) => log.push('a:' + why) });
        const activeAfterA = spActive() === a;

        const b = spListen({ onText: noop, onEnd: (why) => log.push('b:' + why) });
        const activeAfterB = spActive() === b;

        spRelease(a);                       // stale token — must not disturb b
        const afterStale = { active: spActive() === b, log: log.slice() };

        spRelease(b);
        const idleAfterRelease = spActive() === null;

        return { activeAfterA, activeAfterB, afterStale, idleAfterRelease, log };
    });
    check('a claim makes its holder the active listener',
        claims.activeAfterA && claims.activeAfterB, JSON.stringify(claims));
    check('a second claim supersedes the first and says so',
        claims.log[0] === 'a:superseded', JSON.stringify(claims.log));
    check('releasing a stale token does not steal the microphone',
        claims.afterStale.active && claims.afterStale.log.length === 1,
        JSON.stringify(claims.afterStale));
    check('releasing the live claim frees the microphone',
        claims.idleAfterRelease && claims.log.includes('b:released'),
        JSON.stringify(claims.log));

    // ---- read aloud ------------------------------------------------------
    // Headless Chromium has SpeechRecognition but no speech service behind it,
    // so it hears nothing — which is exactly the path worth testing, because
    // "the microphone heard nothing" is the outcome the whole design turns on.
    // A silence must record nothing, lengthen the run to make up for the
    // question it failed to ask, and eventually give up on the microphone.
    // Hash routing deliberately only drives navigation from inside Learn — so enter Learn the way a
    // learner would, then let it route.
    await page.evaluate(() => { location.hash = '#/phon/phon.cvc'; TAB_ENTRY.learn(); });
    await page.waitForSelector('[data-act="read"]', { timeout: 5000 }).catch(() => {});
    check('a decoding node offers to be read aloud',
        await page.evaluate(() => !!document.querySelector('[data-act="read"]')),
        await page.evaluate(() => JSON.stringify({
            screen: (document.querySelector('.screen.active') || {}).id,
            hash: location.hash,
            sp: typeof spSupported === 'function' && spSupported(),
        })));
    check('and says where the audio goes',
        await page.evaluate(() => /speech recognition/i.test(
            (document.querySelector('.lb-mic-note') || {}).textContent || '')));

    // Driven with a fixed seed rather than by clicking the button, because the
    // assertions below depend on how many read-aloud items the run contains and
    // an unseeded draw makes that a coin toss — a test that sometimes checks
    // three things and sometimes one is not checking anything reliably.
    await page.evaluate(() => irStart({
        nodeIds: ['phon.cvc'], count: 10, mode: 'assess', mic: true, seed: 20260729,
    }));
    await page.waitForFunction(() => window.__IR.items.length > 0, { timeout: 10000 }).catch(() => {});

    const micRun = await page.evaluate(() => ({
        speech: window.__IR.items.filter((i) => i.type === 'speech').length,
        reserve: window.__IR.reserve.length,
        mic: window.__IR.mic,
    }));
    check('a read-aloud run actually contains read-aloud items',
        micRun.speech > 0 && micRun.mic, JSON.stringify(micRun));
    check('and carries spare tap items for the ones it cannot hear',
        micRun.reserve > 0, JSON.stringify(micRun));
    check('the run holds the microphone', await page.evaluate(() => spActive() !== null));

    // What happens when something IS heard — the two outcomes a silence cannot
    // reach. There is no speech service here, so deliver the transcript through
    // the same callback a real result arrives on.
    const toSpeechItem = async () => {
        for (let i = 0; i < 12; i++) {
            const t = await page.evaluate(() =>
                (window.__IR.items[window.__IR.idx] || {}).type);
            if (t === 'speech') return true;
            await page.evaluate(() => { window.__IR.idx++; });
            await page.evaluate(() => { window.__IR.idx--; });
            await page.evaluate(() => { const S = window.__IR; S.locked = true; });
            await page.evaluate(() => { document.getElementById('ir-next').click(); });
            await page.waitForTimeout(120);
        }
        return false;
    };

    check('found a read-aloud item to drive', await toSpeechItem());

    const misread = await page.evaluate(() => {
        const before = JSON.stringify(prGet('phon.cvc'));
        window.__SP.feed('elephant');
        return { before: before, fb: document.getElementById('ir-feedback').textContent,
                 status: document.querySelector('.ir-speech-msg').textContent };
    });
    check('a different word does not end the item — it may yet be corrected',
        misread.fb === '' && /elephant/.test(misread.status), JSON.stringify(misread));

    await page.click('#ir-response-host [data-act="skip"]');
    await page.waitForTimeout(250);
    const misreadOut = await page.evaluate(() => ({
        fb: document.getElementById('ir-feedback').className,
        detail: document.getElementById('ir-feedback').textContent,
        stats: JSON.stringify(prGet('phon.cvc')),
    }));
    check('but a clear misread is scored, unlike a silence',
        /ir-fb-wrong/.test(misreadOut.fb) && misreadOut.stats !== misread.before,
        JSON.stringify(misreadOut));
    check('and it says what it heard',
        /elephant/.test(misreadOut.detail), misreadOut.detail);

    await page.evaluate(() => { document.getElementById('ir-next').click(); });
    await page.waitForTimeout(150);
    check('found a second read-aloud item', await toSpeechItem());

    const heardRight = await page.evaluate(() => {
        const want = String(window.__IR.items[window.__IR.idx].answer);
        const before = JSON.stringify(prGet('phon.cvc'));
        window.__SP.feed(want);
        return { want: want, before: before };
    });
    await page.waitForTimeout(250);
    const readOutcome = await page.evaluate(() => ({
        fb: document.getElementById('ir-feedback').className,
        stats: JSON.stringify(prGet('phon.cvc')),
    }));
    check('reading the word correctly is heard and marked right',
        /ir-fb-correct/.test(readOutcome.fb), JSON.stringify(readOutcome));
    check('and it is recorded, unlike a silence',
        readOutcome.stats !== heardRight.before,
        heardRight.before + ' -> ' + readOutcome.stats);

    // Back to a fresh run for the silence walk, so the record above does not
    // muddle the "records nothing" comparison.
    await page.evaluate(() => irStart({
        nodeIds: ['phon.cvc'], count: 10, mode: 'assess', mic: true, seed: 20260729,
    }));
    await page.waitForFunction(() => window.__IR.items.length > 0, { timeout: 10000 }).catch(() => {});

    // Walk the whole run, answering tap items and pressing "Move on" for every
    // read-aloud one, until the microphone has been given up on.
    let unheardSeen = 0;
    let recordedAcrossSilences = true;
    for (let i = 0; i < 24; i++) {
        const st = await page.evaluate(() => ({
            done: (document.querySelector('.screen.active') || {}).id === 'ir-results-screen',
            type: (window.__IR.items[window.__IR.idx] || {}).type,
            len: window.__IR.items.length,
            stats: JSON.stringify(prGet('phon.cvc')),
        }));
        if (st.done) break;

        if (st.type === 'speech') {
            await page.click('#ir-response-host [data-act="skip"]');
            await page.waitForTimeout(150);
            unheardSeen++;

            const after = await page.evaluate(() => ({
                len: window.__IR.items.length,
                fb: document.getElementById('ir-feedback').textContent,
                stats: JSON.stringify(prGet('phon.cvc')),
            }));
            check(`silence ${unheardSeen}: the run grows to keep asking as many questions`,
                after.len === st.len + 1, JSON.stringify({ was: st.len, now: after.len }));
            check(`silence ${unheardSeen}: says so rather than marking it wrong`,
                /didn't hear/i.test(after.fb), after.fb);
            if (after.stats !== st.stats) recordedAcrossSilences = false;
        } else {
            // Answer it correctly, pausing past the anti-mash floor.
            await page.evaluate(() => {
                const S = window.__IR;
                const item = S.items[S.idx];
                const input = document.querySelector('#ir-response-host .ir-input');
                if (input) input.value = String(item.answer);
            });
            await page.waitForTimeout(450);
            await page.evaluate(() => {
                const item = window.__IR.items[window.__IR.idx];
                const choice = document.querySelectorAll('#ir-response-host .ir-choice')[Number(item.answer)];
                // A choice submits itself; anything typed needs Check.
                if (choice) choice.click(); else document.getElementById('ir-submit').click();
            });
            await page.waitForTimeout(200);
        }

        const nextBtn = await page.$('#ir-next:not(.hidden)');
        if (nextBtn) await nextBtn.click().catch(() => {});
        await page.waitForTimeout(150);
        if (unheardSeen >= 3) break;
    }

    const afterMic = await page.evaluate(() => ({
        mic: window.__IR.mic,
        speechLeft: window.__IR.items.slice(window.__IR.idx).filter((i) => i.type === 'speech').length,
    }));
    check('the run reached three silences', unheardSeen === 3, 'saw ' + unheardSeen);
    check('a silence records nothing at all against the node', recordedAcrossSilences);
    check('three silences and it stops asking for the microphone',
        !afterMic.mic && afterMic.speechLeft === 0,
        JSON.stringify(Object.assign({ unheardSeen: unheardSeen }, afterMic)));

    await page.evaluate(() => { const b = document.getElementById('ir-quit'); if (b) b.click(); });
    await page.waitForTimeout(200);
    check('leaving the runner gives the microphone back',
        await page.evaluate(() => spActive() === null));

    // ---- making the sound ------------------------------------------------
    // This container has no /dev/snd at all, so getUserMedia fails outright —
    // which is the one thing worth testing here and cannot be tested anywhere a
    // microphone exists. A child on a device with no working microphone must
    // get a sentence, not a dead screen and a run that will not advance.
    const dspInBrowser = await page.evaluate(() => {
        // Synthesise /ah/ at a child's pitch and run it through the same code
        // that would see a microphone frame. audio.js uses Float64Array and a
        // hand-rolled FFT, so "it worked in Node" is not the same claim.
        const SR = 48000, n = 24000, out = new Float32Array(n);
        const period = SR / 300; let next = 0, seed = 12345;
        const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
        for (let i = 0; i < n; i++) if (i >= next) { out[i] = 1; next += period * (1 + 0.02 * (rnd() - 0.5)); }
        let prev = 0;
        for (let i = 0; i < n; i++) { prev = out[i] + 0.97 * prev; out[i] = prev * 0.02; }
        [[1058, 60], [1580, 90], [4200, 120], [5200, 150]].forEach(([F, bw]) => {
            const r = Math.exp(-Math.PI * bw / SR), th = 2 * Math.PI * F / SR;
            const a1 = 2 * r * Math.cos(th), a2 = -r * r, g = (1 - 2 * r * Math.cos(th) + r * r);
            let y1 = 0, y2 = 0;
            for (let i = 0; i < n; i++) { const y = g * out[i] + a1 * y1 + a2 * y2; y2 = y1; y1 = y; out[i] = y; }
        });
        let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i]));
        for (let i = 0; i < n; i++) out[i] /= pk * 1.2;
        const a = auAnalyse(out.subarray(11000, 13048), SR);
        return { f0: Math.round(a.f0), f1: Math.round(a.f1), f2: Math.round(a.f2), voiced: a.voiced };
    });
    check('the vowel analysis gives the same answers in a browser as in node',
        Math.abs(dspInBrowser.f0 - 300) < 12 && Math.abs(dspInBrowser.f1 - 1058) < 120
            && Math.abs(dspInBrowser.f2 - 1580) < 200 && dspInBrowser.voiced,
        JSON.stringify(dspInBrowser));

    const micGone = await page.evaluate(async () => {
        let err = null;
        try { await auStart(); } catch (e) { err = e.name; }
        return { err: err, running: auRunning(), frame: auFrame() };
    });
    check('with no microphone at all, opening it fails cleanly rather than throwing',
        micGone.err === 'NotFoundError' && !micGone.running && micGone.frame === null,
        JSON.stringify(micGone));

    await page.evaluate(() => { location.hash = '#/phon/phon.shortVowels'; TAB_ENTRY.learn(); });
    await page.waitForTimeout(300);
    check('a vowel-sound node offers to be spoken into',
        await page.evaluate(() => !!document.querySelector('[data-act="make"]')));
    check('and says the audio stays on the device',
        await page.evaluate(() => /never leaves this device/i.test(
            (document.querySelector('.lb-mic-note') || {}).textContent || '')));

    await page.evaluate(() => irStart({
        nodeIds: ['phon.shortVowels'], count: 6, mode: 'assess', sound: true, seed: 3,
    }));
    await page.waitForFunction(() => window.__IR.items.length > 0, { timeout: 10000 }).catch(() => {});
    const soundRun = await page.evaluate(() => ({
        sound: window.__IR.items.filter((i) => i.type === 'sound').length,
        reserve: window.__IR.reserve.length,
    }));
    check('a sound run contains sound items and spare tap ones',
        soundRun.sound > 0 && soundRun.reserve > 0, JSON.stringify(soundRun));

    await page.waitForFunction(() => document.querySelector('.ir-sound'), { timeout: 5000 })
        .catch(() => {});
    await page.waitForTimeout(400);
    const soundUi = await page.evaluate(() => ({
        canvas: !!document.querySelector('.ir-sound-space'),
        msg: (document.querySelector('.ir-sound .ir-speech-msg') || {}).textContent || '',
    }));
    check('the sound mirror explains itself instead of hanging when the microphone fails',
        soundUi.canvas && /did not open/i.test(soundUi.msg), JSON.stringify(soundUi));

    const beforeSound = await page.evaluate(() => JSON.stringify(prGet('phon.shortVowels')));
    await page.click('.ir-sound [data-act="skip"]');
    await page.waitForTimeout(250);
    check('and a run with no microphone records nothing against the node',
        await page.evaluate((b) => JSON.stringify(prGet('phon.shortVowels')) === b, beforeSound));

    await page.evaluate(() => { const b = document.getElementById('ir-quit'); if (b) b.click(); });
    await page.waitForTimeout(150);

    // ---- saying a number -------------------------------------------------
    // A different contract from reading aloud, and the difference is the point:
    // the keyboard is right there, so a misheard number must cost nothing. The
    // microphone may only ever produce a correct answer here.
    await page.evaluate(() => { location.hash = '#/pa/pa.segment'; TAB_ENTRY.learn(); });
    await page.waitForTimeout(300);
    const sayBtn = await page.evaluate(() => {
        const b = document.querySelector('[data-act="read"]');
        return b ? b.textContent : null;
    });
    check('a typed-number node offers to be answered out loud',
        sayBtn === 'Say the answers', String(sayBtn));

    // This node mixes typed counts with tapped answers, so start on a typed one.
    await page.evaluate(async () => {
        let seed = 1;
        while ((await CUR.generate('pa.segment', 1, seed, { mic: true }))[0].type !== 'numeric') seed++;
        irStart({ nodeIds: ['pa.segment'], count: 1, mode: 'practice', mic: true, seed: seed });
    });
    await page.waitForFunction(() => document.querySelector('#ir-response-host .ir-input'),
        { timeout: 10000 }).catch(() => {});
    check('the number pad still listens alongside the keyboard',
        await page.evaluate(() => !!document.querySelector('.ir-numeric-mic') && spActive() !== null));

    // Deliver a wrong number, then the right one, through the same callback a
    // real recogniser result arrives on.
    const beforeSpoken = await page.evaluate(() => ({
        want: Number(window.__IR.items[window.__IR.idx].answer),
        idx: window.__IR.idx,
    }));
    const afterWrong = await page.evaluate((want) => {
        window.__SP.feed(String(want === 3 ? 4 : 3));
        return {
            idx: window.__IR.idx,
            locked: window.__IR.locked,
            input: document.querySelector('#ir-response-host .ir-input').value,
        };
    }, beforeSpoken.want);
    check('a misheard number does nothing at all — no mark, no text, no advance',
        afterWrong.idx === beforeSpoken.idx && !afterWrong.locked && afterWrong.input === '',
        JSON.stringify({ beforeSpoken, afterWrong }));

    await page.evaluate((want) => { window.__SP.feed(String(want)); }, beforeSpoken.want);
    await page.waitForTimeout(250);
    const afterRight = await page.evaluate(() => ({
        input: (document.querySelector('#ir-response-host .ir-input') || {}).value,
        fb: document.getElementById('ir-feedback').className,
    }));
    check('the right number spoken is taken as the answer',
        /ir-fb-correct/.test(afterRight.fb), JSON.stringify(afterRight));

    await page.evaluate(() => { const b = document.getElementById('ir-quit'); if (b) b.click(); });
    await page.waitForTimeout(200);
    check('the number pad gives the microphone back too',
        await page.evaluate(() => spActive() === null));

    await page.evaluate(() => { location.hash = '#/'; });

    // ---- console --------------------------------------------------------
    const ignorable = /favicon|ERR_CONNECTION|ERR_NAME|ERR_INTERNET|fonts\.g/i;
    const realErrors = consoleErrors.filter((e) => !ignorable.test(e));
    check('no console errors', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));

    await browser.close();

    const failed = results.filter((r) => !r.ok);
    console.log(`\n${results.length - failed.length}/${results.length} passed\n`);
    if (failed.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
