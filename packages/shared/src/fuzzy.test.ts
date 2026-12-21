import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPartialTitleHint,
  computeTitleSimilarity,
  evaluateArtistGuess,
  evaluateSongGuess,
  normalizeRomanian,
} from './fuzzy.js';

describe('Romanian Fuzzy Song Matching Engine', () => {
  const amAvut = {
    title: 'Am avut multe femei',
    aliases: [],
    artists: ['Nicolae Guță'],
  };

  it('matches exact and diacritic-less Romanian titles', () => {
    const res = evaluateSongGuess('Asa sunt zilele mele', {
      title: 'Așa sunt zilele mele',
      aliases: [],
      artists: ['Adrian Minune'],
    });
    assert.equal(res.status, 'correct');
    assert.ok(res.score >= 0.99);
  });

  it('matches user example: "am av multe fmei" -> "Am avut multe femei"', () => {
    const res = evaluateSongGuess('am av multe fmei', amAvut, 'normal');
    assert.equal(res.status, 'correct', `Expected correct, got ${res.status} (${res.score})`);
  });

  it('matches user example: "am multe femei" -> "Am avut multe femei"', () => {
    const res = evaluateSongGuess('am multe femei', amAvut, 'normal');
    assert.equal(res.status, 'correct', `Expected correct, got ${res.status} (${res.score})`);
  });

  it('handles Romanian texting shortcuts (tz, sh, repeated letters, numbers)', () => {
    assert.equal(
      evaluateSongGuess('of viatza meaaaa', {
        title: 'Of, viața mea',
        aliases: [],
        artists: ['Nicolae Guță'],
      }).status,
      'correct'
    );

    assert.equal(
      evaluateSongGuess('7 trandafiri', {
        title: 'Șapte trandafiri',
        aliases: [],
        artists: ['Florin Salam'],
      }).status,
      'correct'
    );

    assert.equal(
      evaluateSongGuess('sa rupt lantul de iubire', {
        title: 'S-a rupt lanțul de iubire',
        aliases: [],
        artists: ['Georgiana Lobonț'],
      }).status,
      'correct'
    );
  });

  it('matches accepted chorus aliases', () => {
    const res = evaluateSongGuess('saint tropez', {
      title: 'Marrakech Saint-Tropez',
      aliases: ['Saint Tropez', 'St Tropez'],
      artists: ['Florin Salam'],
    });
    assert.equal(res.status, 'correct');
  });

  it('detects when player types the artist name instead of the song', () => {
    const res = evaluateSongGuess('Nicolae Guta', amAvut);
    assert.equal(res.status, 'artist');
  });

  it('rejects stopword-only / unrelated guesses and avoids false positives', () => {
    const r1 = evaluateSongGuess('am avut o', amAvut);
    assert.notEqual(r1.status, 'correct');

    const r2 = evaluateSongGuess('chef de chef', amAvut);
    assert.equal(r2.status, 'wrong');

    const r3 = evaluateSongGuess('a', amAvut);
    assert.equal(r3.status, 'wrong');
  });

  it('gives close feedback when almost right', () => {
    const res = evaluateSongGuess('multe femei', amAvut, 'normal');
    assert.equal(res.status, 'close', `Expected close, got ${res.status} (${res.score})`);
  });

  it('strictly guards 1-word titles', () => {
    const havana = { title: 'Havana', aliases: [], artists: ['Tzanca Uraganu'] };
    assert.equal(evaluateSongGuess('havana', havana).status, 'correct');
    assert.equal(evaluateSongGuess('havna', havana).status, 'correct'); // 1 char missing (83%)
    assert.notEqual(evaluateSongGuess('banana', havana).status, 'correct');
    assert.equal(evaluateSongGuess('salut', havana).status, 'wrong');
  });

  it('builds readable partial title hints', () => {
    const hint = buildPartialTitleHint('Am avut multe femei');
    assert.ok(hint.startsWith('A _'));
    assert.ok(hint.includes('_'));
  });

  it('normalizes parenthetical video noise cleanly', () => {
    assert.equal(normalizeRomanian('Saint Tropez (Official Video) [HD]'), 'saint tropez');
    assert.ok(computeTitleSimilarity('toate diamantele', 'Toate Diamantele (Official Video)') > 0.99);
  });

  it('matches Romanian artist guesses including multi-artist tracks and nicknames', () => {
    const duet = {
      title: 'Fără tine',
      aliases: [],
      artists: ['Theo Rose', 'Bogdan DLP'],
      artistDisplay: 'Theo Rose & Bogdan DLP',
    };
    assert.equal(evaluateArtistGuess('Theo Rose', duet).status, 'correct');
    assert.equal(evaluateArtistGuess('Bogdan DLP', duet).status, 'correct');
    assert.equal(evaluateArtistGuess('bdlp', duet).status, 'correct');
    assert.equal(evaluateArtistGuess('Fara tine', duet).status, 'artist');

    const salam = {
      title: 'Saint Tropez',
      artists: ['Florin Salam'],
    };
    assert.equal(evaluateArtistGuess('salam', salam).status, 'correct');
    assert.equal(evaluateArtistGuess('florin salam', salam).status, 'correct');
    assert.equal(evaluateArtistGuess('Nicolae Guta', salam).status, 'wrong');

    // Ambiguous family surnames (cercel/pustiu/minune) should not blindly match wrong siblings
    assert.notEqual(
      evaluateArtistGuess('cercel', { title: 'Made in Romania', artists: ['Ionuț Cercel'] }).status,
      'correct'
    );
    assert.equal(
      evaluateArtistGuess('ionut cercel', { title: 'Made in Romania', artists: ['Ionuț Cercel'] }).status,
      'correct'
    );
    assert.equal(
      evaluateArtistGuess('ciorba', { title: 'Dalibomba', artists: ['Sandu Ciorbă'] }).status,
      'correct'
    );
    assert.equal(
      evaluateArtistGuess('susanu', { title: 'Test', artists: ['Play AJ'] }).status,
      'correct'
    );
  });

  it('normalizes larger Romanian numbers and does not rewrite Romanian "st" to "saint"', () => {
    assert.equal(normalizeRomanian('st ceva'), 'st ceva');
    assert.equal(
      evaluateSongGuess('cinci sute de euro', {
        title: '500 de euro',
        aliases: [],
        artists: ['Nicolae Guță'],
      }).status,
      'correct'
    );
  });

  it('matches feminine and plural Romanian number inflections (doi/doua, unu/una/un, mie/mii, milion/milioane)', () => {
    assert.equal(
      evaluateSongGuess('doua inimi', {
        title: '2 inimi',
        aliases: [],
        artists: ['Florin Salam'],
      }).status,
      'correct'
    );
    assert.equal(
      evaluateSongGuess('2 femei', {
        title: 'Două femei',
        aliases: [],
        artists: ['Adrian Minune'],
      }).status,
      'correct'
    );
    assert.equal(
      evaluateSongGuess('o mie de nopti', {
        title: '1000 de nopți',
        aliases: [],
        artists: ['Nicolae Guță'],
      }).status,
      'correct'
    );
    assert.equal(
      evaluateSongGuess('doua mii de euro', {
        title: '2000 de euro',
        aliases: [],
        artists: ['Tzancă Uraganu'],
      }).status,
      'correct'
    );
    assert.equal(
      evaluateSongGuess('un milion de trandafiri', {
        title: '1 milion de trandafiri',
        aliases: [],
        artists: ['Florin Salam'],
      }).status,
      'correct'
    );
  });

  it('accepts reordered words when all content words match strongly', () => {
    assert.equal(
      evaluateSongGuess('imi bate soarele in fata', {
        title: 'Soarele îmi bate în față',
        aliases: [],
        artists: ['Nicolae Guță'],
      }).status,
      'correct'
    );
  });
});
