/** This optional policy is private manifest configuration, never public metadata. */
export function unlockKind(config) {
  if (config === undefined) return 'generated';
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('Invalid private unlock configuration.');
  }
  if (config.kind === 'generated' && Object.keys(config).every(key => key === 'kind')) return 'generated';
  if (config.kind === 'birthday' && config.format === 'DDMMYYYY' &&
      Object.keys(config).every(key => ['kind', 'format'].includes(key))) return 'birthday';
  throw new Error('Invalid private unlock configuration.');
}

export function isCalendarBirthday(secret) {
  if (typeof secret !== 'string' || !/^\d{8}$/.test(secret)) return false;
  const day = Number(secret.slice(0, 2));
  const month = Number(secret.slice(2, 4));
  const year = Number(secret.slice(4));
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1];
}

export function validateUnlockSecret(secret, config) {
  const kind = unlockKind(config);
  if (kind === 'birthday') {
    if (!isCalendarBirthday(secret)) throw new Error('Birthday unlock requires a valid eight-digit calendar date.');
  } else if (typeof secret !== 'string' || secret.length < 32 || secret.length > 256 || /\s/.test(secret)) {
    throw new Error('Generated unlock requires a local passphrase of at least 32 characters without whitespace.');
  }
  return kind;
}

export function readUnlockSecret(text) {
  return text.replace(/\r?\n$/, '');
}

export function unlockSecretNeedles(secret, config) {
  const kind = validateUnlockSecret(secret, config);
  const needles = new Set([secret.toLowerCase()]);
  if (kind !== 'birthday') return [...needles];
  const day = secret.slice(0, 2), month = secret.slice(2, 4), year = secret.slice(4);
  const days = [...new Set([day, String(Number(day))])];
  const months = [...new Set([month, String(Number(month))])];
  needles.add(`${year}${month}${day}`);
  for (const d of days) for (const m of months) for (const separator of ['/', '-', '.', ' ']) {
    needles.add([d, m, year].join(separator));
    needles.add([year, m, d].join(separator));
    needles.add([m, d, year].join(separator));
  }
  const monthIndex = Number(month) - 1;
  const monthNames = [
    ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'][monthIndex],
    ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'][monthIndex],
    ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'][monthIndex],
    ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][monthIndex],
  ];
  for (const d of days) for (const name of monthNames) {
    needles.add(`${d} ${name} ${year}`);
    needles.add(`${name} ${d}, ${year}`);
    needles.add(`${name} ${d} ${year}`);
  }
  return [...needles];
}
