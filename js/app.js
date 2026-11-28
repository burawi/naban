import {
  POSITIONS, WATER, SUNLIGHT, MINIMUM, MAXIMUM, WATER_MULTIPLIERS, SEASONS,
  validateCode, decodeCode, encodeCode, getSeasonalWatering, decodeSeason,
} from './naban.js';

const DEFAULT_CODE = '44247174';
const ASSET_QUERY = new URL(import.meta.url).search;
const LANGUAGES = ['en', 'ar', 'fr'];
const CATALOGUE_PAGE_SIZE = 12;
const PROFILE_PHOTOS = new Set(['olive', 'fig', 'pomegranate', 'dragon-fruit']);
const SYMBOLS = 'WSLUPFHD';
const ICONS = ['', '☀', '❄', '♨', '', '✿', '', '☾'];
const $ = id => document.getElementById(id);
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const settings = {
  get(key) {
    try { return localStorage.getItem('naban-' + key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem('naban-' + key, value); } catch { /* Session preferences still work. */ }
  },
};

const preferredLanguage = settings.get('language') || navigator.language.split('-')[0];
let language = LANGUAGES.includes(preferredLanguage) ? preferredLanguage : 'en';
let theme = settings.get('theme');
let encoderCode = DEFAULT_CODE;
let plants;
let catalogueEntries;
let catalogueLimit = CATALOGUE_PAGE_SIZE;
let codedOnly = false;
let decoderProfile;
let translations;
let copyTimer;

function t(key, values = {}) {
  return (translations[language][key] ?? translations.en[key] ?? key)
    .replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder);
}

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function codeText(value) {
  const node = el('code', '', value);
  node.dir = 'ltr';
  return node;
}

function formatNumber(value) {
  return new Intl.NumberFormat(language, { numberingSystem: 'latn' }).format(value);
}

function temperature(value) {
  return String(value).replace('-', '−') + ' °C';
}

function formatSun({ minHours, maxHours }) {
  return maxHours === null ? minHours + '+' : minHours + '–' + maxHours;
}

function leftToRight(value) {
  return language === 'ar' ? '\u2066' + value + '\u2069' : value;
}

function seasonLabel(seasons) {
  if (seasons.length === 0) return t('none');
  if (seasons.length === 4) return t('allYear');
  return seasons.map(season => t(season)).join(' + ');
}

function icon(index) {
  const glyph = ICONS[index];
  const node = el('span', 'attribute-icon icon-' + POSITIONS[index], glyph ? glyph + '\uFE0E' : '');
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function decoderHref(code, profileId) {
  const params = new URLSearchParams({ code });
  if (profileId) params.set('profile', profileId);
  return '?' + params + '#decoder';
}

function readCodeFromUrl() {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const input = $('decode-input');
  input.value = normalizeDigits(code?.replace(/[\r\n]/g, '�') ?? '');
  decoderProfile = plants.find(plant => plant.id === params.get('profile') && plant.code === input.value);
  renderDecoder();
  if (code !== null && !location.hash) $('decoder').scrollIntoView();
}

function normalizeDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, digit => String(digit.charCodeAt(0) & 15));
}

function updateDecoderInput(event) {
  const input = event.target;
  const code = normalizeDigits(input.value);
  if (code !== input.value) {
    const { selectionStart, selectionEnd } = input;
    input.value = code;
    input.setSelectionRange(selectionStart, selectionEnd);
  }
  if (decoderProfile?.code !== code) decoderProfile = undefined;
  const url = new URL(location.href);
  if (validateCode(code)) {
    url.searchParams.set('code', code);
    url.hash = 'decoder';
  } else {
    url.searchParams.delete('code');
  }
  if (!decoderProfile) url.searchParams.delete('profile');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  renderDecoder(code);
}

function applyTheme() {
  const dark = theme ? theme === 'dark' : systemTheme.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('theme').setAttribute('aria-pressed', String(dark));
  $('theme').firstElementChild.textContent = dark ? '☀' : '☾';
}

function translatePage() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  $('language').value = language;
  document.querySelectorAll('[data-i18n]').forEach(node => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll('[data-aria]').forEach(node => {
    node.setAttribute('aria-label', t(node.dataset.aria));
  });
  document.querySelectorAll('[data-placeholder]').forEach(node => {
    node.placeholder = t(node.dataset.placeholder);
  });
  renderSpecimen();
  renderDecoder();
  renderEncoder();
  renderCatalogue();
  renderReference();
}

function renderSpecimen() {
  const { water, sunlight } = decodeCode(DEFAULT_CODE);
  $('example-name').textContent = plants.find(plant => plant.id === 'olive').names[language];
  $('example-water-digit').textContent = t('firstDigit', { value: DEFAULT_CODE[0] });
  $('example-water-value').textContent = t('exampleWater', { value: formatNumber(water) });
  $('example-sun-digit').textContent = t('secondDigit', { value: DEFAULT_CODE[1] });
  $('example-sun-value').textContent = t('exampleSun', { value: leftToRight(formatSun(sunlight)) });
}

function decoderError(code) {
  if (/[^0-9]/.test(code)) return t('codeAscii');
  if (code.length > 8) return t('codeLength');
  if (/[05-9]/.test(code.slice(0, 4))) return t('codePrefix');
  return '';
}

function profileAge(plant) {
  const ageKey = plant.referenceAgeYears === 1 ? 'ageOne'
    : plant.referenceAgeYears === 2 && language === 'ar' ? 'ageTwo' : 'age';
  return t(ageKey, { value: formatNumber(plant.referenceAgeYears) });
}

function scientificLabel(plant) {
  const label = el('i', 'scientific-name', plant.scientificName);
  label.lang = 'la';
  label.dir = 'ltr';
  return label;
}

function renderDecoder(code = $('decode-input').value) {
  const valid = validateCode(code);
  const error = !valid && code !== '' ? decoderError(code) : '';
  $('decode-help').textContent = error || (code && !valid ?
    t('codeProgress', { count: formatNumber(code.length) }) : t('codeHint'));
  $('decode-help').classList.toggle('error', Boolean(error));
  $('decode-input').setAttribute('aria-invalid', String(Boolean(error)));
  $('copy-link').disabled = !valid;
  const output = $('decode-output');
  output.replaceChildren();
  if (!valid) return;

  if (decoderProfile) {
    const plant = decoderProfile;
    const climate = plant.climate === 'Mediterranean' ? t('mediterraneanOutdoor') : plant.climate;
    const heading = el('div', 'decoded-profile',
      el('div', 'decoded-profile-heading',
        el('h3', '', plant.names[language]), el('span', 'status-badge', t(plant.status))),
      scientificLabel(plant),
      el('p', 'plant-age', profileAge(plant) + ' · ' + climate));
    if (plant.status === 'provisional') heading.append(el('p', 'profile-note', t('provisionalNote')));
    output.append(heading);
  }

  const attributes = decodeCode(code);
  const weekly = getSeasonalWatering(code[0]);
  const seasonCards = SEASONS.map(season => el('div', 'watering-season',
    el('dt', '', t(season)), el('dd', '', t('litres', { value: formatNumber(weekly[season]) }))
  ));
  const water = el('div', 'water-summary',
    el('div', 'water-label', el('h3', '', icon(0), t('water')), el('p', '', t('waterUnit'))),
    el('dl', 'watering-grid', ...seasonCards),
    el('p', 'water-note', t('waterNote'))
  );
  const values = [
    t('directHours', { value: leftToRight(formatSun(attributes.sunlight)) }),
    temperature(attributes.minimumTemperature),
    temperature(attributes.maximumTemperature),
    ...POSITIONS.slice(4).map(key => seasonLabel(attributes[key])),
  ];
  const cards = POSITIONS.slice(1).map((position, index) => {
    const value = el('dd', '', values[index]);
    if (index === 1 || index === 2) value.dir = 'ltr';
    return el('div', 'attribute-card',
      el('dt', '', icon(index + 1), t(position)), value);
  });
  output.append(water, el('dl', 'attribute-grid', ...cards),
    el('div', 'care-notes', el('p', '', t('temperatureNote'))));
}

function optionLabels() {
  return [
    WATER.map(value => t('weeklyLitres', { value }) + ' · ' + t('summer')),
    SUNLIGHT.map(value => t('directHours', { value: leftToRight(formatSun(value)) })),
    MINIMUM.map(value => leftToRight(temperature(value))),
    MAXIMUM.map(value => leftToRight(temperature(value))),
    ...POSITIONS.slice(4).map(() =>
      Array.from({ length: 10 }, (_, digit) => seasonLabel(decodeSeason(digit)))
    ),
  ];
}

function renderEncoder() {
  const options = optionLabels();
  $('encode-fields').replaceChildren(...POSITIONS.map((position, index) => {
    const select = el('select', '');
    select.id = 'encode-' + position;
    options[index].forEach((label, optionIndex) => {
      const digit = String(optionIndex + (index < 4 ? 1 : 0));
      const option = el('option', '', digit + ' · ' + label);
      option.value = digit;
      select.append(option);
    });
    select.value = encoderCode[index];
    const label = el('label', '', icon(index), t(position));
    label.htmlFor = select.id;
    return el('div', 'encode-field', label, select);
  }));
  updateGeneratedCode();
}

function updateGeneratedCode() {
  const digits = POSITIONS.map(position => $('encode-' + position).value).join('');
  encoderCode = encodeCode(decodeCode(digits));
  $('encode-output').value = encoderCode;
  $('encode-link').href = decoderHref(encoderCode);
}

function normalizeSearch(value) {
  return normalizeDigits(value).toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’‘]/g, "'")
    .replace(/\s+[×x]\s+/g, ' ')
    .trim();
}

function renderCatalogue() {
  const query = normalizeSearch($('search').value);
  const filter = $('catalogue-filter').value;
  const collator = new Intl.Collator(language, { sensitivity: 'base' });
  const results = catalogueEntries
    .filter(plant => (!filter || plant.group === filter) && (!codedOnly || plant.code))
    .filter(plant => [...Object.values(plant.names), plant.scientificName, plant.code ?? '']
      .some(value => normalizeSearch(value).includes(query)))
    .sort((left, right) => Number(Boolean(right.code)) - Number(Boolean(left.code)) ||
      Number(left.group === 'otherPlant') - Number(right.group === 'otherPlant') ||
      collator.compare(left.names[language], right.names[language]));
  const visible = results.slice(0, catalogueLimit);
  $('catalogue-totals').textContent = t('catalogueTotals', {
    total: formatNumber(catalogueEntries.length), coded: formatNumber(plants.length),
  });
  $('catalogue-all').setAttribute('aria-pressed', String(!codedOnly));
  $('catalogue-coded').setAttribute('aria-pressed', String(codedOnly));
  $('catalogue-count').textContent = results.length ? t('catalogueCount', {
    shown: formatNumber(visible.length), total: formatNumber(results.length),
  }) : t('empty');
  $('catalogue-more').hidden = visible.length === results.length;
  const profiles = visible.filter(plant => plant.code);
  const species = visible.filter(plant => !plant.code);
  $('profile-cards').replaceChildren(...profiles.map(renderPlantCard));
  $('species-rows').replaceChildren(...species.map(renderPlantCard));
  $('profile-cards').hidden = !profiles.length;
  $('species-rows').hidden = !species.length;
}

function renderPlantCard(plant) {
  const name = plant.names[language];
  const info = el('div', 'plant-info', el('h3', '', name), scientificLabel(plant));
  const card = el('article', plant.code ? 'plant-card profile-card' : 'plant-card species-row');
  if (plant.code) {
    if (PROFILE_PHOTOS.has(plant.id)) {
      const photo = el('img', 'profile-photo');
      photo.src = './assets/' + plant.id + '.webp';
      photo.alt = '';
      photo.width = 600;
      photo.height = 360;
      photo.loading = 'lazy';
      card.append(photo);
    }
    const link = el('a', 'plant-code', el('span', '', t('readCareCode')), codeText(plant.code));
    link.href = decoderHref(plant.code, plant.id);
    link.setAttribute('aria-label', t('readCareCode') + ' · ' + name + ' · ' + plant.code);
    info.append(el('p', 'plant-age', profileAge(plant)),
      el('span', 'status-badge', t(plant.status)), link);
  }
  if (plant.reference) {
    const link = el('a', 'species-source', t('openSpeciesReference'));
    link.href = plant.reference.url;
    link.setAttribute('aria-label', t('speciesReference', { name, publisher: plant.reference.publisher }));
    const source = el('div', 'species-reference', link, el('span', 'publisher', plant.reference.publisher));
    if (plant.code) info.append(source);
    else return el('article', 'plant-card species-row', info, source);
  }
  card.append(info);
  return card;
}

function table(caption, headings, rows) {
  const header = el('tr', '', ...headings.map(text => {
    const th = el('th', '', text);
    th.scope = 'col';
    return th;
  }));
  const body = rows.map(([label, ...values]) => {
    const th = el('th', '', label);
    th.scope = 'row';
    return el('tr', '', th, ...values.map(value => el('td', '', value)));
  });
  return el('table', '', el('caption', '', caption), el('thead', '', header), el('tbody', '', ...body));
}

function renderReference() {
  const positions = table(t('positions'), [t('position'), t('symbol'), t('attribute'), t('values')],
    POSITIONS.map((position, index) => [
      codeText(String(index + 1)), codeText(SYMBOLS[index]),
      el('span', 'table-attribute', icon(index), t(position)), codeText(index < 4 ? '1–4' : '0–9'),
    ]));
  const watering = table(t('watering') + ' · ' + t('waterUnit'),
    [t('digit'), ...SEASONS.map(season => t(season))], [
      ...WATER.map((_, index) => [
        codeText(String(index + 1)),
        ...Object.values(getSeasonalWatering(index + 1)).map(formatNumber),
      ]),
      [t('multiplier'), ...SEASONS.map(season => codeText('×' + formatNumber(WATER_MULTIPLIERS[season])))],
    ]);
  const climate = table(t('sunUnit'),
    [t('digit'), t('sunlight'), t('minimumTemperature'), t('maximumTemperature')],
    SUNLIGHT.map((value, index) => [
      codeText(String(index + 1)), codeText(formatSun(value)),
      codeText(temperature(MINIMUM[index])), codeText(temperature(MAXIMUM[index])),
    ]));
  const seasonCodes = table(t('seasonCodes'), [t('digit'), t('season')],
    Array.from({ length: 10 }, (_, digit) => [codeText(String(digit)), seasonLabel(decodeSeason(digit))]));
  const months = table(t('northernMonths'), [t('season'), t('months')],
    SEASONS.map(season => [t(season), t(season + 'Months')]));
  $('reference-content').replaceChildren(
    el('div', 'reference-column', positions, watering, climate),
    el('div', 'reference-column', seasonCodes, months),
    el('div', 'reference-notes', el('p', '', t('limitsReference')),
      el('p', '', t('waterNote')), el('p', '', t('temperatureNote')))
  );
}

async function copyText(value, successKey) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      const status = $('copy-status');
      status.hidden = false;
      status.textContent = t(successKey);
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { status.hidden = true; }, 3000);
      return;
    } catch { /* Offer a selectable value when automatic copying fails. */ }
  }
  const dialog = $('copy-dialog');
  $('copy-value').value = value;
  dialog.showModal();
  $('copy-value').select();
}

async function loadJson(path) {
  const response = await fetch(path + ASSET_QUERY);
  if (!response.ok) throw new Error('Unable to load ' + path);
  return response.json();
}

async function start() {
  applyTheme();
  const header = document.querySelector('.site-header');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px');
  }).observe(header);
  const [profiles, species, ...dictionaries] = await Promise.all([
    loadJson('./data/plants.json'),
    loadJson('./data/species.json'),
    ...LANGUAGES.map(lang => loadJson('./data/translations/' + lang + '.json')),
  ]);
  plants = profiles;
  const speciesByName = new Map(species.map(entry => [entry.scientificName, entry]));
  const profiledSpecies = new Set(profiles.map(profile => profile.scientificName));
  catalogueEntries = [
    ...profiles.map(profile => ({ ...speciesByName.get(profile.scientificName), ...profile })),
    ...species.filter(entry => !profiledSpecies.has(entry.scientificName)),
  ];
  translations = Object.fromEntries(LANGUAGES.map((lang, index) => [lang, dictionaries[index]]));

  $('language').addEventListener('change', event => {
    language = event.target.value;
    settings.set('language', language);
    $('copy-status').hidden = true;
    translatePage();
  });
  $('theme').addEventListener('click', () => {
    theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    settings.set('theme', theme);
    applyTheme();
  });
  systemTheme.addEventListener('change', applyTheme);
  $('decode-input').addEventListener('input', updateDecoderInput);
  $('encode-fields').addEventListener('change', updateGeneratedCode);
  function updateCatalogueFilter() {
    catalogueLimit = CATALOGUE_PAGE_SIZE;
    renderCatalogue();
  }
  $('search').addEventListener('input', updateCatalogueFilter);
  $('catalogue-filter').addEventListener('change', updateCatalogueFilter);
  function setCatalogueMode(coded) {
    codedOnly = coded;
    if (coded) $('catalogue-filter').value = '';
    updateCatalogueFilter();
  }
  $('catalogue-all').addEventListener('click', () => setCatalogueMode(false));
  $('catalogue-coded').addEventListener('click', () => setCatalogueMode(true));
  $('catalogue-more').addEventListener('click', () => {
    const firstNewIndex = catalogueLimit;
    catalogueLimit += CATALOGUE_PAGE_SIZE;
    renderCatalogue();
    const firstNewCard = $('plant-list').querySelectorAll('article')[firstNewIndex];
    firstNewCard.tabIndex = -1;
    firstNewCard.focus();
  });
  $('copy-code').addEventListener('click', () => copyText(encoderCode, 'copiedCode'));
  $('copy-link').addEventListener('click', () => {
    const code = $('decode-input').value;
    if (validateCode(code)) {
      copyText(new URL(decoderHref(code, decoderProfile?.id), location.href).href, 'copiedLink');
    }
  });
  $('close-copy').addEventListener('click', () => $('copy-dialog').close());
  $('print').addEventListener('click', () => window.print());

  // Handle same-site decoder links in place and preserve back/forward navigation.
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[data-read-code], a[href^="?code="]');
    if (!anchor || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState(null, '', anchor.href);
    readCodeFromUrl();
    const target = anchor.hasAttribute('data-read-code') ? $('decode-input') : $('decoder');
    target.focus({ preventScroll: true });
    $('decoder').scrollIntoView();
  });
  addEventListener('popstate', readCodeFromUrl);

  translatePage();
  readCodeFromUrl();
  if (location.hash === '#decoder') $('decoder').scrollIntoView();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
}

start().catch(error => {
  console.error(error);
  const notice = $('load-error');
  notice.textContent = translations ? t('loadError')
    : 'The interactive tools could not load. Reload the page or open the documentation.';
  notice.hidden = false;
});
