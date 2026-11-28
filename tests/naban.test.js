import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  validateCode, decodeCode, encodeCode, getSeasonalWatering, decodeSeason, getCurrentSeason,
} from '../js/naban.js';

test('validation requires exactly eight ASCII digits and a care prefix of 1–4', () => {
  for (const code of ['11110000', '44449999', '44247174']) {
    assert.equal(validateCode(code), true);
  }
  for (const code of [
    null, 44247174, '', '4424717', '442471740', '44247174\n', '4424717\n',
    ' 44247174', '４４２４７１７４', '٤٤٢٤٧١٧٤', '44247a74', '04247174', '44257174',
  ]) {
    assert.equal(validateCode(code), false);
    assert.throws(() => decodeCode(code), RangeError);
  }
});

test('the olive example resolves to measured care values and named seasons', () => {
  assert.deepEqual(decodeCode('44247174'), {
    water: 40,
    sunlight: { minHours: 6, maxHours: null },
    minimumTemperature: -5,
    maximumTemperature: 45,
    planting: ['autumn', 'winter'],
    flowering: ['spring'],
    harvest: ['autumn', 'winter'],
    dormancy: ['winter'],
  });
});

test('irrigation quantities match the specification for every digit', () => {
  const expected = [
    [2.5, 5, 2.5, 1.25],
    [5, 10, 5, 2.5],
    [10, 20, 10, 5],
    [20, 40, 20, 10],
  ];
  expected.forEach(([spring, summer, autumn, winter], index) => {
    assert.deepEqual(getSeasonalWatering(String(index + 1)), { spring, summer, autumn, winter });
  });
  assert.throws(() => getSeasonalWatering(0), RangeError);
  assert.throws(() => getSeasonalWatering('1\n'), RangeError);
});

test('universal seasons decode exactly and encode regardless of array order', () => {
  const expected = [
    [], ['spring'], ['summer'], ['autumn'], ['winter'],
    ['spring', 'summer'], ['summer', 'autumn'], ['autumn', 'winter'],
    ['winter', 'spring'], ['spring', 'summer', 'autumn', 'winter'],
  ];
  expected.forEach((seasons, digit) => {
    assert.deepEqual(decodeSeason(digit), seasons);
    assert.equal(encodeCode({
      ...decodeCode('44247174'), planting: [...seasons].reverse(),
    }), '4424' + digit + '174');
  });
  assert.throws(() => decodeSeason('09'), RangeError);
});

test('encoder rejects unsupported values and season combinations', () => {
  const attributes = decodeCode('44247174');
  for (const change of [
    { water: 30 }, { sunlight: { minHours: 3, maxHours: 5 } },
    { minimumTemperature: -12 }, { maximumTemperature: 50 },
    { planting: ['autumn', 'spring'] },
    { flowering: ['spring', 'summer', 'autumn'] },
    { dormancy: ['spring', 'spring'] },
  ]) {
    assert.throws(() => encodeCode({ ...attributes, ...change }), RangeError);
  }
  assert.throws(() => encodeCode(null), TypeError);
});

test('meteorological seasons begin in March, June, September and December', () => {
  const north = [
    'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
    'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
  ];
  for (let month = 0; month < 12; month++) {
    const date = new Date(2026, month, 1);
    assert.equal(getCurrentSeason(date), north[month]);
    assert.equal(getCurrentSeason(date, 'south'), north[(month + 6) % 12]);
  }
  assert.throws(() => getCurrentSeason(new Date(NaN)), TypeError);
  assert.throws(() => getCurrentSeason(new Date(), 'unknown'), RangeError);
});

test('all 2,560,000 valid codes round-trip', () => {
  for (let prefix = 0; prefix < 256; prefix++) {
    const digits = prefix.toString(4).padStart(4, '0').replace(/[0-3]/g, digit => Number(digit) + 1);
    for (let suffix = 0; suffix < 10000; suffix++) {
      const code = digits + String(suffix).padStart(4, '0');
      const encoded = encodeCode(decodeCode(code));
      if (encoded !== code) assert.equal(encoded, code);
    }
  }
});

test('the four original provisional two-year profiles retain their published codes', () => {
  const profiles = JSON.parse(readFileSync(new URL('../data/plants.json', import.meta.url)));
  const expected = {
    olive: '44247174', fig: '34247664', pomegranate: '34247564', 'dragon-fruit': '23321560',
  };
  for (const [id, code] of Object.entries(expected)) {
    const profile = profiles.find(plant => plant.id === id);
    assert.equal(profile.code, code);
    assert.equal(profile.status, 'provisional');
    assert.equal(profile.referenceAgeYears, 2);
    assert.equal(profile.climate, 'Mediterranean');
  }
});

test('every species has a valid, distinct catalogue profile with a documented estimate', () => {
  const readData = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
  const species = readData('species.json');
  const byName = new Map(species.map(plant => [plant.scientificName, plant]));
  const profiles = readData('plants.json');
  const dictionaries = ['en', 'ar', 'fr'].map(lang => readData('translations/' + lang + '.json'));
  const original = new Set(['olive', 'fig', 'pomegranate', 'dragon-fruit']);
  const ids = new Set();
  const represented = new Set();

  for (const profile of profiles) {
    const { id, code, scientificName, names } = profile;
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(!ids.has(id), 'Duplicate profile ID ' + id);
    ids.add(id);
    const guide = byName.get(scientificName);
    assert.ok(guide, 'Missing guide for ' + id);
    represented.add(scientificName);
    assert.deepEqual(names, guide.names);
    assert.ok(validateCode(code), 'Invalid code for ' + id);
    assert.equal(encodeCode(decodeCode(code)), code);
    assert.ok(Number.isFinite(profile.referenceAgeYears) && profile.referenceAgeYears > 0);
    assert.ok(profile.climate);
    if (original.has(id)) continue;

    const { setting, waterModel, canopyDiameterM } = profile.basis;
    assert.equal(profile.status, 'provisional');
    for (const dictionary of dictionaries) {
      assert.ok(dictionary[setting]?.trim(), 'Missing translation for ' + setting);
      assert.ok(dictionary[waterModel]?.trim(), 'Missing translation for ' + waterModel);
    }
    if (waterModel === 'landscape') {
      const litres = 35 * 0.5 * Math.PI * (canopyDiameterM / 2) ** 2;
      assert.ok(Math.abs(litres - decodeCode(code).water) < 1, id + ' canopy estimate');
    }
    assert.ok(profile.sources.length >= 2, id + ' growing and method references');
    for (const { publisher, url } of profile.sources) {
      assert.ok(publisher.trim());
      assert.equal(new URL(url).protocol, 'https:');
    }
  }

  assert.deepEqual(represented, new Set(byName.keys()));
});

test('each catalogue entry has a unique guide link and complete localized growing notes', () => {
  const readData = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
  const species = readData('species.json');
  const languages = ['en', 'ar', 'fr'];
  const dictionaries = Object.fromEntries(languages.map(lang =>
    [lang, readData('translations/' + lang + '.json')]));
  const slugs = new Set();

  for (const { slug, names, guide, reference, scientificName, group } of species) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(!slugs.has(slug), 'Duplicate guide link for ' + scientificName);
    slugs.add(slug);
    assert.equal(new URL(reference.url).protocol, 'https:');
    assert.ok(reference.publisher.trim());
    for (const lang of languages) {
      const translations = dictionaries[lang];
      assert.ok(names[lang]?.trim(), scientificName + ' name in ' + lang);
      assert.ok(guide.note[lang]?.trim(), scientificName + ' care note in ' + lang);
      assert.ok(translations[guide.site]?.trim(), scientificName + ' site advice in ' + lang);
      assert.ok(translations[guide.soil]?.trim(), scientificName + ' soil advice in ' + lang);
      assert.ok(translations[group]?.trim(), scientificName + ' group in ' + lang);
    }
  }
});

test('every catalogue entry has a distinct local photograph and reuse credit', () => {
  const species = JSON.parse(readFileSync(new URL('../data/species.json', import.meta.url)));
  const files = new Set();
  const sources = new Set();
  for (const { scientificName, photo } of species) {
    assert.ok(photo, scientificName + ' photo');
    assert.match(photo.file, /^assets\/(?:plants\/)?[a-z0-9-]+\.webp$/);
    assert.ok(!files.has(photo.file), 'Duplicate photo file ' + photo.file);
    assert.ok(!sources.has(photo.source), 'Duplicate original photo ' + photo.source);
    files.add(photo.file);
    sources.add(photo.source);
    const image = readFileSync(new URL('../' + photo.file, import.meta.url));
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    assert.ok(photo.title.trim());
    assert.ok(photo.author.trim());
    assert.match(photo.license, /^(CC0|CC BY(?:-SA)? [1-4]\.\d|Public domain)$/);
    assert.equal(new URL(photo.source).protocol, 'https:');
    assert.equal(new URL(photo.licenseUrl).origin, 'https://creativecommons.org');
  }
});
