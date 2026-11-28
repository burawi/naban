export const VERSION = '1.0.0';

export const POSITIONS = Object.freeze([
  'water', 'sunlight', 'minimumTemperature', 'maximumTemperature',
  'planting', 'flowering', 'harvest', 'dormancy',
]);

export const WATER = Object.freeze([5, 10, 20, 40]);
export const SUNLIGHT = Object.freeze([
  Object.freeze({ minHours: 0, maxHours: 2 }),
  Object.freeze({ minHours: 2, maxHours: 4 }),
  Object.freeze({ minHours: 4, maxHours: 6 }),
  Object.freeze({ minHours: 6, maxHours: null }),
]);
export const MINIMUM = Object.freeze([-15, -5, 0, 10]);
export const MAXIMUM = Object.freeze([25, 35, 40, 45]);

export const WATER_MULTIPLIERS = Object.freeze({
  spring: 0.5, summer: 1, autumn: 0.5, winter: 0.25,
});
export const SEASONS = Object.freeze(Object.keys(WATER_MULTIPLIERS));

const SEASON_CODES = [
  [], ['spring'], ['summer'], ['autumn'], ['winter'],
  ['spring', 'summer'], ['summer', 'autumn'], ['autumn', 'winter'],
  ['winter', 'spring'], SEASONS,
];

export function validateCode(code) {
  return typeof code === 'string' && code.length === 8 && /^[1-4]{4}[0-9]{4}$/.test(code);
}

function digitIndex(digit, min, max) {
  if (typeof digit === 'string' && /^[0-9]$/.test(digit) && digit.length === 1) {
    digit = Number(digit);
  }
  if (!Number.isInteger(digit) || digit < min || digit > max) {
    throw new RangeError(`Expected a single digit between ${min} and ${max}.`);
  }
  return digit - min;
}

export function getSeasonalWatering(waterDigit) {
  const litres = WATER[digitIndex(waterDigit, 1, 4)];
  return Object.fromEntries(SEASONS.map(season => [season, litres * WATER_MULTIPLIERS[season]]));
}

export function decodeSeason(seasonDigit) {
  return [...SEASON_CODES[digitIndex(seasonDigit, 0, 9)]];
}

export function decodeCode(code) {
  if (!validateCode(code)) throw new RangeError('Invalid NABAN code.');
  const [water, sun, low, high, planting, flowering, harvest, dormancy] = code;
  return {
    water: WATER[Number(water) - 1],
    sunlight: { ...SUNLIGHT[Number(sun) - 1] },
    minimumTemperature: MINIMUM[Number(low) - 1],
    maximumTemperature: MAXIMUM[Number(high) - 1],
    planting: decodeSeason(planting),
    flowering: decodeSeason(flowering),
    harvest: decodeSeason(harvest),
    dormancy: decodeSeason(dormancy),
  };
}

function seasonIndex(seasons) {
  if (!Array.isArray(seasons)) return -1;
  const unique = new Set(seasons);
  return SEASON_CODES.findIndex(candidate =>
    candidate.length === seasons.length &&
    candidate.length === unique.size &&
    candidate.every(season => unique.has(season))
  );
}

export function encodeCode(attributes) {
  if (!attributes || typeof attributes !== 'object') throw new TypeError('Expected NABAN attributes.');
  const { water, sunlight, minimumTemperature, maximumTemperature } = attributes;
  const digits = [
    WATER.indexOf(water) + 1,
    SUNLIGHT.findIndex(option => option.minHours === sunlight?.minHours &&
      option.maxHours === sunlight?.maxHours) + 1,
    MINIMUM.indexOf(minimumTemperature) + 1,
    MAXIMUM.indexOf(maximumTemperature) + 1,
    ...POSITIONS.slice(4).map(position => seasonIndex(attributes[position])),
  ];
  if (digits.slice(0, 4).includes(0) || digits.includes(-1)) {
    throw new RangeError('Attributes must use the predefined NABAN values.');
  }
  return digits.join('');
}

export function getCurrentSeason(date = new Date(), hemisphere = 'north') {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new TypeError('Expected a valid Date.');
  }
  if (hemisphere !== 'north' && hemisphere !== 'south') {
    throw new RangeError('Hemisphere must be north or south.');
  }
  const offset = hemisphere === 'south' ? 2 : 0;
  return SEASONS[(Math.floor((date.getMonth() + 1) / 3) + 3 + offset) % 4];
}
