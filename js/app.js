import {
  POSITIONS, WATER, SUNLIGHT, MINIMUM, MAXIMUM, WATER_MULTIPLIERS, SEASONS,
  validateCode, decodeCode, encodeCode, getSeasonalWatering, decodeSeason,
} from './naban.js';

const DEFAULT_CODE = '44247174';
const ASSET_QUERY = new URL(import.meta.url).search;
const SITE_ROOT = new URL('../', import.meta.url);
const PAGE = document.body.dataset.page;
const PAGE_PARAMS = new URLSearchParams(location.search);
const PLANT_KEY = PAGE_PARAMS.get('plant');
const LANGUAGES = ['en', 'ar', 'fr'];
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
let encoderCode = '';
let plants;
let catalogueEntries;
let selectedPlant;
let encoderDigits = POSITIONS.map(() => '');
let decoderProfile;
let labelNameEdited = false;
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
  const url = new URL('read/', SITE_ROOT);
  url.searchParams.set('code', code);
  if (profileId) url.searchParams.set('profile', profileId);
  return url.href;
}

function labelHref(code, { profileId, plantSlug } = {}) {
  const url = new URL('label/', SITE_ROOT);
  url.searchParams.set('code', code);
  if (profileId) url.searchParams.set('profile', profileId);
  if (plantSlug) url.searchParams.set('plant', plantSlug);
  return url.href;
}

function plantLabelLink(plant, className) {
  const link = el('a', className, t('printLabel'));
  link.href = labelHref(plant.code, { profileId: plant.id });
  link.setAttribute('aria-label', t('printLabelFor', { name: plant.names[language] }));
  return link;
}

function readCodeFromUrl() {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const input = $('decode-input');
  input.value = normalizeDigits(code?.replace(/[\r\n]/g, '�') ?? '');
  decoderProfile = plants.find(plant => plant.id === params.get('profile') && plant.code === input.value);
  renderDecoder();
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
  if (PAGE === 'home') renderSpecimen();
  if (PAGE === 'read') renderDecoder();
  if (PAGE === 'make') renderEncoder();
  if (PAGE === 'trees') {
    if (selectedPlant) renderTreeGuide(selectedPlant);
    else renderCatalogue();
  }
  if (PAGE === 'guide') renderReference();
  if (PAGE === 'label') renderLabel();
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

function profileContext(plant) {
  const climate = plant.climate === 'Mediterranean' ? t('mediterraneanOutdoor') : plant.climate;
  const context = [profileAge(plant), plant.basis ? t(plant.basis.setting) : climate];
  if (plant.cultivar) context.push(t('profileCultivar', { cultivar: leftToRight(plant.cultivar) }));
  return context.join(' · ');
}

function appendProfileNotes(container, plant) {
  if (plant.status === 'provisional') {
    const note = plant.basis ? 'provisionalEstimate' : 'provisionalNote';
    container.append(el('p', 'profile-note', t(note)));
  }
  if (!plant.basis) return;

  const { waterModel, canopyDiameterM } = plant.basis;
  const sources = plant.sources.map(source => {
    const link = el('a', '', source.title || source.publisher);
    link.href = source.url;
    return el('li', '', link);
  });
  const method = el('a', '', t('profileMethod'));
  method.href = new URL('docs/1.0.0/#catalogue-estimates', SITE_ROOT);
  container.append(el('details', 'profile-basis',
    el('summary', '', t('profileBasis')),
    el('p', '', t(waterModel, { size: canopyDiameterM ? formatNumber(canopyDiameterM) : '' })),
    el('p', '', t('profileSeasonScope')),
    el('ul', '', ...sources),
    method));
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
  $('decode-label').hidden = !valid;
  if (valid) $('decode-label').href = labelHref(code, { profileId: decoderProfile?.id });
  const output = $('decode-output');
  output.replaceChildren();
  if (!valid) return;

  if (decoderProfile) {
    const plant = decoderProfile;
    const heading = el('div', 'decoded-profile',
      el('div', 'decoded-profile-heading',
        el('h3', '', plant.names[language]), el('span', 'status-badge', t(plant.status))),
      scientificLabel(plant),
      el('p', 'plant-age', profileContext(plant)));
    appendProfileNotes(heading, plant);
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
    const placeholder = el('option', '', t('chooseValue'));
    placeholder.value = '';
    placeholder.disabled = true;
    select.append(placeholder);
    options[index].forEach((label, optionIndex) => {
      const digit = String(optionIndex + (index < 4 ? 1 : 0));
      const option = el('option', '', digit + ' · ' + label);
      option.value = digit;
      select.append(option);
    });
    select.value = encoderDigits[index];
    const label = el('label', '', icon(index), t(position));
    label.htmlFor = select.id;
    return el('div', 'encode-field', label, select);
  }));
  if (selectedPlant) $('encoder-intro').textContent = t('encoderForPlant', { name: selectedPlant.names[language] });
  updateGeneratedCode();
}

function updateGeneratedCode() {
  encoderDigits = POSITIONS.map(position => $('encode-' + position).value);
  const digits = encoderDigits.join('');
  encoderCode = validateCode(digits) ? encodeCode(decodeCode(digits)) : '';
  $('encode-output').value = encoderCode || encoderDigits.map(digit => digit || '–').join('');
  $('copy-code').disabled = !encoderCode;
  $('copy-link').disabled = !encoderCode;
  $('encode-link').hidden = !encoderCode;
  $('encode-label').hidden = !encoderCode;
  if (encoderCode) {
    $('encode-link').href = decoderHref(encoderCode);
    $('encode-label').href = labelHref(encoderCode, { plantSlug: selectedPlant?.slug });
  }
}

function updateLabelName() {
  const name = $('label-name').value.trim();
  const printedName = $('label-printed-name');
  printedName.textContent = name;
  printedName.hidden = !name;
  printedName.classList.toggle('long-name', name.length > 28);
}

function renderLabel() {
  document.title = t('labelTitle') + ' · NABAN';
  const code = PAGE_PARAMS.get('code');
  const valid = validateCode(code);
  $('label-unavailable').hidden = valid;
  $('label-layout').hidden = !valid;
  if (!valid) return;

  const profile = plants.find(plant => plant.id === PAGE_PARAMS.get('profile') && plant.code === code);
  const plant = profile ?? selectedPlant;
  if (!labelNameEdited) $('label-name').value = plant?.names[language] ?? '';
  updateLabelName();
  $('label-code').textContent = code;
  $('label-scientific-name').textContent = plant?.scientificName ?? '';
  $('label-scientific-name').hidden = !plant;
  $('label-status').textContent = profile ? t(profile.status) : '';
  $('label-status').hidden = !profile;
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
  const codedOnly = $('catalogue-coded').checked;
  const collator = new Intl.Collator(language, { sensitivity: 'base' });
  const results = catalogueEntries
    .filter(plant => (!filter || plant.group === filter) && (!codedOnly || plant.code))
    .filter(plant => [...Object.values(plant.names), plant.scientificName, plant.code ?? '']
      .some(value => normalizeSearch(value).includes(query)))
    .sort((left, right) => collator.compare(left.names[language], right.names[language]));
  const codeCount = catalogueEntries.filter(plant => plant.code).length;
  $('catalogue-totals').textContent = t('catalogueTotals', {
    total: formatNumber(catalogueEntries.length), codes: formatNumber(codeCount),
  });
  $('catalogue-coded').closest('label').hidden = codeCount === catalogueEntries.length;
  $('catalogue-count').textContent = results.length ? t('catalogueCount', {
    total: formatNumber(results.length),
  }) : t('empty');
  $('catalogue-count').hidden = results.length === catalogueEntries.length && !query && !filter && !codedOnly;
  $('plant-list').replaceChildren(...results.map(renderPlantCard));
}

function treeUrl(page, plant) {
  const url = new URL(page + '/', SITE_ROOT);
  url.searchParams.set('plant', plant.slug);
  if (page === 'trees' && plant.id) url.searchParams.set('profile', plant.id);
  return url.href;
}

function plantPhoto(plant, className, alt = '') {
  const image = el('img', className);
  image.src = new URL(plant.photo.file, SITE_ROOT);
  image.alt = alt;
  image.width = 640;
  image.height = 384;
  image.loading = 'lazy';
  image.decoding = 'async';
  return image;
}

function plantPhotoFigure(plant) {
  const { title, author, source, license, licenseUrl } = plant.photo;
  const original = el('a', '', title);
  original.href = source;
  original.dir = 'auto';
  const terms = el('a', '', license);
  terms.href = licenseUrl;
  const caption = el('figcaption', 'tree-photo-credit',
    original, el('br', ''), t('photoBy') + ' ', el('bdi', '', author),
    ' · ', terms, ' · ', t('photoAdjusted'));
  return el('figure', 'tree-photo-figure',
    plantPhoto(plant, 'tree-guide-photo', t('plantPhotoAlt', { name: plant.names[language] })),
    caption);
}

function renderPlantCard(plant) {
  const name = plant.names[language];
  const title = el('h2', '', name);
  const copy = el('div', 'tree-title-copy', title, scientificLabel(plant),
    el('p', 'tree-card-summary', plant.guide.note[language]));
  const link = el('a', 'tree-title-link');
  link.href = treeUrl('trees', plant);
  link.setAttribute('aria-label', t('viewNamedTreeGuide', { name }));
  if (plant.photo) link.append(plantPhoto(plant, 'profile-photo'));
  link.append(copy);
  const card = el('article', 'plant-card', link);
  if (plant.code) {
    const decodeLink = el('a', 'plant-code', codeText(plant.code));
    decodeLink.href = decoderHref(plant.code, plant.id);
    decodeLink.setAttribute('aria-label', t('readCareCode') + ' · ' + name + ' · ' + plant.code);
    const profile = el('div', 'tree-card-profile', decodeLink,
      el('span', 'status-badge', t(plant.status)), el('p', 'plant-age', profileAge(plant)),
      plantLabelLink(plant, 'tree-card-label'));
    card.append(profile);
  }
  return card;
}

function renderTreeGuide(plant) {
  const back = el('a', 'tree-guide-back', t('backToTrees'));
  back.href = new URL('trees/', SITE_ROOT);
  const name = plant.names[language];
  const title = el('h1', '', name);
  title.id = 'tree-guide-title';
  const heading = el('div', 'tree-guide-heading',
    el('p', 'kicker', t(plant.group)), title, scientificLabel(plant));
  const masthead = el('header', 'tree-guide-masthead', heading);
  if (plant.photo) masthead.append(plantPhotoFigure(plant));
  const { guide } = plant;
  const notes = el('dl', 'tree-care-grid', ...[
    ['whereToGrow', t(guide.site)],
    ['wateringAndSoil', t(guide.soil)],
    ['seasonalCare', guide.note[language]],
  ].map(([label, value]) => el('div', '', el('dt', '', t(label)), el('dd', '', value))));
  const create = el('a', 'button primary', t('makePlantCode'));
  create.href = treeUrl('make', plant);
  const codePanel = el('section', 'panel tree-code-panel', el('h2', '', t('plantLabel')));
  if (plant.code) {
    const read = el('a', 'button secondary', t('readCareCode'), codeText(plant.code));
    read.href = decoderHref(plant.code, plant.id);
    codePanel.firstElementChild.textContent = t('catalogueProfile');
    codePanel.append(el('p', 'tree-profile-meta', profileContext(plant),
      el('span', 'status-badge', t(plant.status))));
    codePanel.append(el('div', 'actions', read, plantLabelLink(plant, 'button secondary'), create));
    appendProfileNotes(codePanel, plant);
  } else {
    codePanel.append(el('p', '', t('makeFromCareNotes')), create);
  }
  const source = el('a', '', plant.reference.publisher);
  source.href = plant.reference.url;
  source.setAttribute('aria-label', t('speciesReference', { name, publisher: plant.reference.publisher }));
  const container = $('tree-guide');
  container.replaceChildren(back, masthead, notes,
    el('p', 'tree-guide-source', t('guideSource') + ' ', source), codePanel);
  document.title = name + ' · NABAN';
  container.hidden = false;
  $('catalogue').hidden = true;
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
  const url = new URL(path, SITE_ROOT);
  url.search = ASSET_QUERY;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Unable to load ' + path);
  return response.json();
}

function redirectOldLink() {
  if (PAGE !== 'home') return false;
  const routes = {
    '#decoder': 'read/', '#encoder': 'make/', '#catalogue': 'trees/',
    '#reference': 'guide/', '#about': 'learn/#about',
  };
  const hasCode = new URLSearchParams(location.search).has('code');
  const route = hasCode ? 'read/' : routes[location.hash];
  if (!route) return false;
  const destination = new URL(route, SITE_ROOT);
  destination.search = location.search;
  location.replace(destination);
  return true;
}

function bindCatalogue() {
  $('search').addEventListener('input', renderCatalogue);
  $('catalogue-filter').addEventListener('change', renderCatalogue);
  $('catalogue-coded').addEventListener('change', renderCatalogue);
}

async function start() {
  if (redirectOldLink()) return;
  applyTheme();
  const header = document.querySelector('.site-header');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px');
  }).observe(header);
  const profileKey = PAGE_PARAMS.get('profile');
  const needsSpecies = PAGE === 'trees' || (['make', 'label'].includes(PAGE) && PLANT_KEY);
  const needsProfiles = ['home', 'read', 'trees'].includes(PAGE) || (PAGE === 'label' && profileKey);
  const [profiles, species, ...dictionaries] = await Promise.all([
    needsProfiles ? loadJson('data/plants.json') : [],
    needsSpecies ? loadJson('data/species.json') : [],
    ...LANGUAGES.map(lang => loadJson('data/translations/' + lang + '.json')),
  ]);
  plants = profiles;
  const speciesByName = new Map(species.map(entry => [entry.scientificName, entry]));
  const profiledSpecies = new Set(profiles.map(profile => profile.scientificName));
  catalogueEntries = [
    ...profiles.map(profile => ({ ...speciesByName.get(profile.scientificName), ...profile })),
    ...species.filter(entry => !profiledSpecies.has(entry.scientificName)),
  ];
  const matchingPlants = catalogueEntries.filter(plant => plant.slug === PLANT_KEY);
  selectedPlant = matchingPlants.find(plant => plant.id === profileKey) ?? matchingPlants[0];
  translations = Object.fromEntries(LANGUAGES.map((lang, index) => [lang, dictionaries[index]]));

  $('language').addEventListener('change', event => {
    language = event.target.value;
    settings.set('language', language);
    if ($('copy-status')) $('copy-status').hidden = true;
    translatePage();
  });
  $('theme').addEventListener('click', () => {
    theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    settings.set('theme', theme);
    applyTheme();
  });
  systemTheme.addEventListener('change', applyTheme);

  if (PAGE === 'read') {
    $('decode-input').addEventListener('input', updateDecoderInput);
    $('copy-link').addEventListener('click', () => {
      const code = $('decode-input').value;
      if (validateCode(code)) copyText(decoderHref(code, decoderProfile?.id), 'copiedLink');
    });
    addEventListener('popstate', readCodeFromUrl);
    readCodeFromUrl();
  }
  if (PAGE === 'make') {
    $('encode-fields').addEventListener('change', updateGeneratedCode);
    $('copy-code').addEventListener('click', () => copyText(encoderCode, 'copiedCode'));
    $('copy-link').addEventListener('click', () => copyText(decoderHref(encoderCode), 'copiedLink'));
  }
  if (PAGE === 'trees' && !selectedPlant) bindCatalogue();
  if (PAGE === 'label') {
    $('label-name').addEventListener('input', () => {
      labelNameEdited = true;
      updateLabelName();
    });
  }
  $('close-copy')?.addEventListener('click', () => $('copy-dialog').close());
  $('print')?.addEventListener('click', () => window.print());
  translatePage();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('sw.js', SITE_ROOT)).catch(console.warn);
}

start().catch(error => {
  console.error(error);
  const notice = $('load-error');
  notice.textContent = translations ? t('loadError')
    : 'The interactive tools could not load. Reload the page or open the documentation.';
  notice.hidden = false;
});
