import {
  POSITIONS, WATER, SUNLIGHT, MINIMUM, MAXIMUM, WATER_MULTIPLIERS, SEASONS,
  validateCode, decodeCode, encodeCode, getSeasonalWatering, decodeSeason,
} from './naban.js';

const DEFAULT_CODE = '44247174';
const ASSET_QUERY = new URL(import.meta.url).search;
const LANGUAGES = ['en', 'ar', 'fr'];
const CATALOGUE_PAGE_SIZE = 12;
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

function decoderHref(code) {
  return '?' + new URLSearchParams({ code }) + '#decoder';
}

function readCodeFromUrl() {
  const code = new URLSearchParams(location.search).get('code');
  $('decode-input').value = code?.replace(/[\r\n]/g, '�') ?? DEFAULT_CODE;
  renderDecoder();
  if (code !== null && !location.hash) $('decoder').scrollIntoView();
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
  if (code.length !== 8) return t('codeLength');
  return t('codePrefix');
}

function renderDecoder(code = $('decode-input').value) {
  const valid = validateCode(code);
  const error = !valid && code !== '' ? decoderError(code) : '';
  $('decode-help').textContent = error || t('codeHint');
  $('decode-help').classList.toggle('error', Boolean(error));
  $('decode-input').setAttribute('aria-invalid', String(Boolean(error)));
  $('copy-link').disabled = !valid;
  const output = $('decode-output');
  output.replaceChildren();
  if (!valid) return;

  const attributes = decodeCode(code);
  const weekly = getSeasonalWatering(code[0]);
  const seasonCards = SEASONS.map(season => el('div', 'watering-season',
    el('dt', '', t(season)), el('dd', '', t('litres', { value: formatNumber(weekly[season]) }))
  ));
  const water = el('div', 'water-summary',
    el('div', 'water-label', el('h3', '', icon(0), t('water')), el('p', '', t('waterUnit'))),
    el('dl', 'watering-grid', ...seasonCards)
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
    el('div', 'care-notes', el('p', '', t('waterNote')), el('p', '', t('temperatureNote'))));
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
  return value.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[’‘]/g, "'")
    .replace(/\s+[×x]\s+/g, ' ')
    .trim();
}

function renderCatalogue() {
  const query = normalizeSearch($('search').value);
  const filter = $('catalogue-filter').value;
  const collator = new Intl.Collator(language, { sensitivity: 'base' });
  const results = catalogueEntries
    .filter(plant => !filter || (filter === 'coded' ? Boolean(plant.code) : plant.group === filter))
    .filter(plant => [...Object.values(plant.names), plant.scientificName, plant.code ?? '']
      .some(value => normalizeSearch(value).includes(query)))
    .sort((left, right) => Number(left.group === 'otherPlant') - Number(right.group === 'otherPlant') ||
      Number(Boolean(right.code)) - Number(Boolean(left.code)) ||
      collator.compare(left.names[language], right.names[language]));
  const visible = results.slice(0, catalogueLimit);
  $('catalogue-count').textContent = results.length ? t('catalogueCount', {
    shown: formatNumber(visible.length), total: formatNumber(results.length),
  }) : t('empty');
  $('catalogue-more').hidden = visible.length === results.length;
  $('plant-list').replaceChildren(...visible.map(renderPlantCard));
}

function renderPlantCard(plant) {
  const name = plant.names[language];
  const scientificName = el('i', 'scientific-name', plant.scientificName);
  scientificName.lang = 'la';
  scientificName.dir = 'ltr';
  const card = el('article', 'panel plant-card', el('h3', '', name), scientificName);
  if (plant.code) {
    const ageKey = plant.referenceAgeYears === 1 ? 'ageOne'
      : plant.referenceAgeYears === 2 && language === 'ar' ? 'ageTwo' : 'age';
    const link = el('a', 'plant-code', codeText(plant.code), el('span', 'link-arrow', '↗'));
    link.href = decoderHref(plant.code);
    link.setAttribute('aria-label', t('openDecoder') + ' · ' + name + ' · ' + plant.code);
    link.lastElementChild.setAttribute('aria-hidden', 'true');
    card.append(el('p', 'plant-age', t(ageKey, { value: formatNumber(plant.referenceAgeYears) })),
      el('div', 'plant-card-footer', el('span', 'status-badge', t(plant.status)), link));
  }
  if (plant.reference) {
    const link = el('a', 'species-source', plant.reference.publisher);
    link.href = plant.reference.url;
    link.setAttribute('aria-label', t('speciesReference', { name, publisher: plant.reference.publisher }));
    card.append(link);
  }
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
  $('decode-input').addEventListener('input', () => renderDecoder());
  $('encode-fields').addEventListener('change', updateGeneratedCode);
  function updateCatalogueFilter() {
    catalogueLimit = CATALOGUE_PAGE_SIZE;
    renderCatalogue();
  }
  $('search').addEventListener('input', updateCatalogueFilter);
  $('catalogue-filter').addEventListener('change', updateCatalogueFilter);
  $('catalogue-more').addEventListener('click', () => {
    const firstNewIndex = catalogueLimit;
    catalogueLimit += CATALOGUE_PAGE_SIZE;
    renderCatalogue();
    const firstNewCard = $('plant-list').children[firstNewIndex];
    firstNewCard.tabIndex = -1;
    firstNewCard.focus();
  });
  $('copy-code').addEventListener('click', () => copyText(encoderCode, 'copiedCode'));
  $('copy-link').addEventListener('click', () => {
    const code = $('decode-input').value;
    if (validateCode(code)) copyText(new URL(decoderHref(code), location.href).href, 'copiedLink');
  });
  $('close-copy').addEventListener('click', () => $('copy-dialog').close());
  $('print').addEventListener('click', () => window.print());

  // Handle same-site decoder links in place and preserve back/forward navigation.
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="?code="]');
    if (!anchor || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState(null, '', anchor.href);
    readCodeFromUrl();
    $('decode-input').focus({ preventScroll: true });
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
