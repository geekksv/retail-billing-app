// Helpers shared by every page.

// Calls the backend and returns its JSON reply, or throws the server's error message.
async function api(url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

// 21240 paise becomes "₹212.40"
function money(paise) {
  return '₹' + (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Discount shown as a deduction: 2000 becomes "-₹20.00", but 0 stays "₹0.00"
function minusMoney(paise) {
  return (paise > 0 ? '-' : '') + money(paise);
}

// "212.40" rupees becomes 21240 paise
function toPaise(rupees) {
  return Math.round(Number(rupees) * 100);
}

// "2026-11-02 14:05:00" becomes "2 Nov 2026, 2:05 pm"
function formatDate(text) {
  return new Date(text.replace(' ', 'T')).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

// A date as "2026-11-02" in the computer's own time zone
function localDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// Makes user-typed text safe to put inside HTML.
function esc(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replaceAll('"', '&quot;');
}

// Shows a message in the page's #message box. Pass an empty string to hide it.
function showMessage(text, type = 'error') {
  const box = document.getElementById('message');
  box.textContent = text;
  box.className = text ? `message ${type}` : 'message';
}

// Lets the browser install the app and open pages faster (see sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
