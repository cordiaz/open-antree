// When a branch hands out tickets: from opensAt up to and including the
// last-order minute closesAt ("HH:MM", in the tenant's timezone). A closing
// time before the opening time runs past midnight, e.g. 18:00-02:00. Without
// hours a branch is always open. Operators keep serving after closing.
export type OpeningHours = { opensAt: string; closesAt: string };

export const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function minuteOfDay(timezone: string, now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  return get('hour') * 60 + get('minute');
}

export function isOpen(
  hours: OpeningHours | null,
  timezone: string,
  now = new Date(),
): boolean {
  if (!hours) {
    return true;
  }
  const minute = minuteOfDay(timezone, now);
  const opens = toMinutes(hours.opensAt);
  const closes = toMinutes(hours.closesAt);
  return opens <= closes
    ? minute >= opens && minute <= closes
    : minute >= opens || minute <= closes;
}

// Indonesian time zone abbreviations, for messages to customers.
const ZONES: Record<string, string> = {
  'Asia/Jakarta': 'WIB',
  'Asia/Pontianak': 'WIB',
  'Asia/Makassar': 'WITA',
  'Asia/Jayapura': 'WIT',
};

export const zoneLabel = (timezone: string) => ZONES[timezone] ?? timezone;

// "06.00-22.00", the Indonesian way of writing times.
export function formatHours(hours: OpeningHours): string {
  return `${hours.opensAt.replace(':', '.')}-${hours.closesAt.replace(':', '.')}`;
}

export function hoursOf(branch: {
  opensAt: string | null;
  closesAt: string | null;
}): OpeningHours | null {
  return branch.opensAt && branch.closesAt
    ? { opensAt: branch.opensAt, closesAt: branch.closesAt }
    : null;
}
