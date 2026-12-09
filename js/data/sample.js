// Sample sales for the sample shop: about five weeks of bills ending today, so every
// page (dashboard, history, reports) has something to show when the app is tried out.
// Each bill is saved through the normal addBill(), so its totals are worked out exactly
// like a real bill (its invoice file is written later, like for every bill). The sales follow a fixed pattern,
// so every sample shop looks the same, only moved to the day it was created.
import { addBill } from './bills.js';

const DAYS = 35;

const CUSTOMERS = [
  'Priya Sharma', 'Rahul Verma', 'Sunita Devi', 'Amit Singh', 'Neha Gupta', 'Vikash Yadav',
  'Pooja Kumari', 'Manoj Prasad', 'Anjali Mishra', 'Rakesh Jha', 'Kavita Sinha', 'Suresh Paswan',
];
const TRADERS = ['Shree Ganesh Traders', 'Om Sai Enterprises', 'Maa Durga Stores'];

// How often each sample product is bought (by product name), so the top products look real.
const POPULARITY = {
  'Toned Milk 1L': 9, 'Potato Chips 50g': 7, 'Sugar 1kg': 6, 'Bath Soap 100g': 5, 'Butter 100g': 4,
  'Basmati Rice 1kg': 4, 'Toothpaste 150g': 4, 'Wheat Flour 5kg': 3, 'Chocolate Biscuits': 3,
  'Sunflower Oil 1L': 3, 'Dishwash Liquid 500ml': 2, 'Shampoo 180ml': 2,
};

// A small random number maker that always gives the same numbers (mulberry32).
function randomNumbers(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function addSampleSales({ q, now }) {
  const random = randomNumbers(20);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const between = (low, high) => low + Math.floor(random() * (high - low + 1));

  const products = q.all('SELECT id, name, stock FROM products WHERE is_active = 1');
  const weighted = products.flatMap((product) => Array(POPULARITY[product.name] ?? 2).fill(product.id));

  // Enough stock for every sample bill. It is set back to the sample stock at the end:
  // the stock shown is what is left on the shelf today.
  q.run('UPDATE products SET stock = stock + 100000');

  for (let back = DAYS - 1; back >= 0; back--) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    // Busier at weekends, and a little busier as the weeks go on.
    let billCount = between(3, 6) + (weekend ? 3 : 0) + Math.floor((DAYS - back) / 12);

    // Bill times between 9 am and 9 pm. Today only has bills from before now.
    let times = Array.from({ length: billCount }, () => between(9 * 60, 21 * 60 - 1)).sort((a, b) => a - b);
    if (back === 0) {
      const minutesNow = now.getHours() * 60 + now.getMinutes();
      times = times.filter((minute) => minute < minutesNow);
      // Early in the morning there would be no bills today, so add a few from the last hours.
      if (times.length < 3) times = [150, 90, 35].map((ago) => minutesNow - ago).filter((minute) => minute >= 0);
    }

    for (const minute of times) {
      const when = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minute / 60), minute % 60, between(0, 59));
      const lines = new Map();
      const itemCount = between(1, 4);
      while (lines.size < itemCount) lines.set(pick(weighted), between(1, 3));

      const interstate = random() < 0.04;
      const named = interstate || random() < 0.55;
      const roll = random();
      addBill({
        q,
        now: when,
        body: {
          customer_name: interstate ? pick(TRADERS) : named ? pick(CUSTOMERS) : '',
          customer_phone: named && random() < 0.6 ? `9${between(100000000, 999999999)}` : '',
          payment_mode: roll < 0.5 ? 'UPI' : roll < 0.85 ? 'Cash' : 'Card',
          discount_percent: random() < 0.15 ? pick([5, 10]) : 0,
          is_interstate: interstate,
          items: [...lines].map(([product_id, quantity]) => ({ product_id, quantity })),
        },
      });
    }
  }

  for (const product of products) q.run('UPDATE products SET stock = ? WHERE id = ?', product.stock, product.id);
}
