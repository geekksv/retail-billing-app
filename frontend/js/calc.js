// The billing formula. The browser uses this for the live totals and the
// server uses the same file when saving, so the two can never disagree.
// All amounts are whole paise.

function calculateBill(items, discountPercent, isInterstate = false) {
  let subtotal = 0;
  let discountAmount = 0;
  let totalGst = 0;

  for (const item of items) {
    const lineAmount = item.price * item.quantity;
    const lineDiscount = Math.round((lineAmount * discountPercent) / 100);
    const taxableAmount = lineAmount - lineDiscount;

    subtotal += lineAmount;
    discountAmount += lineDiscount;
    totalGst += Math.round((taxableAmount * item.gst_percent) / 100);
  }

  // A customer from another state pays all the GST as IGST.
  // Otherwise it is split equally; if it is an odd number of paise, SGST gets the extra one.
  const igst = isInterstate ? totalGst : 0;
  const cgst = isInterstate ? 0 : Math.floor(totalGst / 2);
  const sgst = isInterstate ? 0 : totalGst - cgst;

  return {
    subtotal,
    discount_amount: discountAmount,
    cgst,
    sgst,
    igst,
    grand_total: subtotal - discountAmount + totalGst,
  };
}

// Only true on the server (Node.js); browsers skip this line.
if (typeof module !== 'undefined') {
  module.exports = { calculateBill };
}
