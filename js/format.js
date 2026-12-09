// Small formatting helpers. They use no browser features, so the data layer
// (and the tests in Node.js) can use them too.

// 21240 paise becomes "₹212.40"
export function money(paise) {
  return '₹' + (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Discount shown as a deduction: 2000 becomes "-₹20.00", but 0 stays "₹0.00"
export function minusMoney(paise) {
  return (paise > 0 ? '-' : '') + money(paise);
}

// "212.40" rupees becomes 21240 paise
export function toPaise(rupees) {
  return Math.round(Number(rupees) * 100);
}

// "2026-11-02 14:05:00" becomes "2 Nov 2026, 2:05 pm"
export function formatDate(text) {
  return new Date(text.replace(' ', 'T')).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

const twoDigits = (number) => String(number).padStart(2, '0');

// A date as "2026-11-02" in the computer's own time zone
export function localDate(date) {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

// A date and time as "2026-11-02 14:05:00" in the computer's own time zone
export function localDateTime(date) {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(twoDigits).join(':');
  return `${localDate(date)} ${time}`;
}

// Makes user-typed text safe to put inside HTML.
export function esc(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
