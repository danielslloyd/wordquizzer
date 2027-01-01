/*
 * GENERATED FILE — do not edit by hand.
 *   node tools/smoke-generators.js
 *
 * Declares which nodes each pack can generate, so the ladder can show what
 * is built without fetching every pack. Written from the packs themselves,
 * so it cannot disagree with them.
 */
(function () {
    'use strict';
    const MANIFEST = {
        'ela-comp': [
            'comp.anaphora',
            'comp.evidence',
            'comp.inference.local',
            'comp.mainIdea',
            'comp.textStructure',
        ],
        'ela-flu': [
            'flu.phrase',
            'flu.wordList',
        ],
        'ela-gram': [
            'gram.apostrophe',
            'gram.capitalisation',
            'gram.comma',
            'gram.conjunctions',
            'gram.endPunctuation',
            'gram.fragmentRunOn',
            'gram.partsOfSpeech',
            'gram.pronouns',
            'gram.quotation',
            'gram.sentence',
            'gram.sentenceTypes',
            'gram.subjectVerb',
            'gram.tense',
        ],
        'ela-morph': [
            'morph.absorbedPrefix',
            'morph.baseWord',
            'morph.compound',
            'morph.decomposeLong',
            'morph.inferMeaning',
            'morph.inflect.plural',
            'morph.inflect.tense',
            'morph.prefix.common',
            'morph.roots.greek',
            'morph.roots.latin',
            'morph.suffix.common',
            'morph.suffix.posShift',
            'morph.wordFamily',
        ],
        'ela-omap': [
            'omap.autoRecognition',
            'omap.heartWords',
            'omap.hfWords.early',
            'omap.hfWords.extended',
        ],
        'ela-pa': [
            'pa.blend',
            'pa.isolate',
            'pa.manipulate',
            'pa.onsetRime',
            'pa.rhyme',
            'pa.segment',
            'pa.syllable',
        ],
        'ela-phon': [
            'phon.blends.final',
            'phon.blends.initial',
            'phon.consonantLe',
            'phon.consonants',
            'phon.cvc',
            'phon.digraphs',
            'phon.diphthongs',
            'phon.ffllss',
            'phon.inflections',
            'phon.letterNames',
            'phon.multisyllable',
            'phon.rControlled',
            'phon.schwa',
            'phon.shortVowels',
            'phon.silentLetters',
            'phon.softCG',
            'phon.syllableDivision',
            'phon.syllableTypes',
            'phon.tchDge',
            'phon.twoSyllable',
            'phon.vce',
            'phon.vowelTeams.exceptions',
            'phon.vowelTeams.long',
            'phon.vowelTeams.more',
            'phon.yAsVowel',
        ],
        'ela-spell': [
            'spell.cvcPatterns',
            'spell.irregularHF',
            'spell.phonetic',
            'spell.plurals',
            'spell.positionRules',
            'spell.rControlled',
            'spell.suffixRules',
            'spell.vceVowelTeams',
        ],
        'ela-vocab': [
            'vocab.categories',
            'vocab.contextClues',
            'vocab.figurative.literal',
            'vocab.homograph',
            'vocab.homophone',
            'vocab.idiom',
            'vocab.multipleMeaning',
            'vocab.shadesOfMeaning',
            'vocab.simileMetaphor',
            'vocab.synonymAntonym',
            'vocab.tier2Academic',
        ],
    };

    if (typeof CUR !== 'undefined') {
        Object.keys(MANIFEST).forEach((p) => CUR.declareBuilt(p, MANIFEST[p]));
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = MANIFEST;
})();
