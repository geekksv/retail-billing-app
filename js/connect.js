// Connects the app to the shop's data folder before any page uses data.
// Shows a screen over the page when the user has to do something:
// pick a folder, allow access again, or choose how to start a new shop.
import { createStore } from './data/database.js';
import { createRouter } from './data/router.js';
import { canUse, folderFiles, folderSupported, pickFolder, savedFolder } from './folder.js';
import { esc } from './format.js';

const here = (file) => new URL(file, import.meta.url).href;

async function loadText(file) {
  const response = await fetch(here(file));
  if (!response.ok) throw new Error(`Could not load ${file}`);
  return response.text();
}

const STEPS = ['Connect a folder', 'Choose your data', 'Start billing'];

// The welcome page, shown over the whole app until the data folder is ready.
// It has a title, some text, buttons and (with step) the three steps, with the
// current one marked. When a button is clicked its action runs; if the action
// returns a value the page closes and the promise gives that value. If it fails,
// the message is shown and the user can try again.
function screen({ title, text, buttons = [], step = 0 }) {
  return new Promise((resolve) => {
    let overlay = document.getElementById('connect');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'connect';
      overlay.className = 'connect';
      document.body.append(overlay);
    }
    overlay.innerHTML = `
      <div class="welcome">
        <div class="welcome-brand">Retail Billing</div>
        <p class="welcome-tagline">GST billing, stock and sales reports for your shop.
          Your data stays in a folder on this computer.</p>
        <div class="connect-box card" role="dialog" aria-modal="true" aria-labelledby="connectTitle">
          <h1 id="connectTitle">${title}</h1>
          ${text}
          <div id="connectMessage" class="message"></div>
          <div class="connect-actions">
            ${buttons.map((button, index) => `
              <button class="btn ${button.secondary ? 'secondary' : ''} ${button.main ? 'main' : ''}" data-index="${index}">${button.label}</button>`).join('')}
          </div>
        </div>
        ${step ? `<ol class="welcome-steps">${STEPS.map((name, index) => `
          <li class="${index + 1 < step ? 'done' : index + 1 === step ? 'current' : ''}"${index + 1 === step ? ' aria-current="step"' : ''}>
            <span>${index + 1 < step ? '✓' : index + 1}</span>${name}
          </li>`).join('')}</ol>` : ''}
      </div>`;

    overlay.onclick = async (event) => {
      const clicked = event.target.closest('button[data-index]');
      if (!clicked) return;
      const message = overlay.querySelector('#connectMessage');
      message.textContent = '';
      message.className = 'message';
      overlay.querySelectorAll('button').forEach((button) => { button.disabled = true; });
      const { busy } = buttons[clicked.dataset.index];
      if (busy) {
        message.textContent = busy;
        message.className = 'message success';
      }

      try {
        const result = await buttons[clicked.dataset.index].action();
        if (result !== undefined) {
          overlay.remove();
          resolve(result);
          return;
        }
      } catch (error) {
        // AbortError means the user closed the folder picker: nothing to show.
        message.textContent = '';
        message.className = 'message';
        if (error.name !== 'AbortError') {
          message.textContent = error.message;
          message.className = 'message error';
        }
      }
      overlay.querySelectorAll('button').forEach((button) => { button.disabled = false; });
    };
  });
}

const ABOUT = `
  <p>All your products, bills and invoices are kept in a folder on this computer.
     Nothing is uploaded to the internet.</p>`;

// Returns a folder the page may use, asking the user if needed.
function askForFolder(saved) {
  if (saved) {
    return screen({
      step: 1,
      title: 'Open your shop data',
      text: `${ABOUT}<p>Your data is in the folder <strong>${esc(saved.name)}</strong>.
             Click below, then choose <strong>Allow</strong>.</p>`,
      buttons: [
        {
          label: 'Open my data',
          main: true,
          action: async () => {
            if (await canUse(saved, true)) return saved;
            throw new Error('Access was not allowed. Click "Open my data" again and choose "Allow".');
          },
        },
        { label: 'Use a different folder', secondary: true, action: pickFolder },
      ],
    });
  }

  return screen({
    step: 1,
    title: 'Connect your data folder',
    text: `${ABOUT}
      <ul>
        <li>For a new shop, make a new empty folder, for example <strong>Shop Data</strong> in Documents.</li>
        <li>Used the app before? Connect the same folder and your data will appear.</li>
      </ul>
      <p class="hint">Tip: a folder inside Google Drive or OneDrive on this computer is also backed up online.</p>`,
    buttons: [{ label: 'Connect folder', main: true, action: pickFolder }],
  });
}

function askHowToStart(store, folderName) {
  return screen({
    step: 2,
    title: 'Start your shop',
    text: `<p>The folder <strong>${esc(folderName)}</strong> has no shop data yet. How do you want to start?</p>
           <p class="hint">The sample shop has 12 products and five weeks of sales, so you can try every page.
              For your real shop, start empty.</p>`,
    buttons: [
      {
        label: 'Try the sample shop',
        busy: 'Creating the sample shop...',
        action: () => store.create({ sample: true, sales: true }).then(() => 'ready'),
      },
      { label: 'Start with an empty shop', secondary: true, action: () => store.create({ sample: false }).then(() => 'ready') },
      { label: 'Choose a different folder', secondary: true, action: () => pickFolder() },
    ],
  });
}

// Gives { request, folderName } once the data folder is ready.
export async function openData() {
  if (!folderSupported()) {
    screen({
      title: 'Please use Chrome or Edge',
      text: `${ABOUT}<p>Only <strong>Google Chrome</strong> and <strong>Microsoft Edge</strong> on a laptop or
             desktop computer can do this. Please open this page in one of them.</p>`,
    });
    return new Promise(() => {}); // the app can't continue in this browser
  }

  // SQLite (about 700 KB) starts loading now, while the user deals with the folder.
  const loading = Promise.all([
    window.initSqlJs({ locateFile: (file) => here(`../lib/${file}`) }),
    loadText('../db/schema.sql'),
    loadText('../db/seed.sql'),
  ]);
  loading.catch(() => {}); // the error is shown when it is awaited below

  let handle = await savedFolder();
  if (!handle || !(await canUse(handle))) handle = await askForFolder(handle);
  const [SQL, schemaSql, seedSql] = await loading;

  for (;;) {
    const store = createStore({ SQL, folder: folderFiles(handle), schemaSql, seedSql });
    if (await store.hasData()) return { request: createRouter(store), store, folderName: store.folderName };
    const choice = await askHowToStart(store, store.folderName);
    if (choice !== 'ready') handle = choice; // a different folder was picked
  }
}
