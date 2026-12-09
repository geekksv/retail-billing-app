// Keeps the data folder's invoices folder complete: one file per bill.
// Writing a file in a real folder takes the browser a moment (it checks every file it
// writes), so this runs in the background after a page opens and never makes the user
// wait. If the page is closed half-way, the next page that opens writes the rest.

let status;

// A small note at the bottom of the page while files are being written.
function showStatus(text) {
  if (!status) {
    status = document.createElement('div');
    status.className = 'file-status';
    status.setAttribute('role', 'status');
    document.body.append(status);
  }
  status.textContent = text;
  status.hidden = !text;
}

// Writes the invoice files that are missing (or, with all = true, every invoice file
// again). Only one tab does this at a time: another tab skips it, or with all = true waits.
// Gives the number of files written, or null if another tab was already doing it.
export function saveInvoiceFiles(store, { all = false, onProgress } = {}) {
  const work = async (lock) => {
    if (!lock) return null;
    const files = await store.invoiceFiles({ all });
    await store.writeInvoiceFiles(files, onProgress);
    return files.length;
  };
  if (!navigator.locks) return work(true);
  return navigator.locks.request('retail-billing-invoices', { ifAvailable: !all }, work);
}

// Run by every page once the data folder is connected.
export async function keepInvoiceFiles(store) {
  try {
    const written = await saveInvoiceFiles(store, {
      onProgress: (done, total) => showStatus(`Saving invoice files to your folder: ${done} of ${total}`),
    });
    if (written) {
      showStatus(`All invoice files saved (${written} new)`);
      setTimeout(() => showStatus(''), 2500);
    }
  } catch (error) {
    console.error(error);
    showStatus(`Could not save invoice files: ${error.message}`);
  }
}
