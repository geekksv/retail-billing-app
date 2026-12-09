// The data folder on the shopkeeper's computer.
// The browser's File System Access API lets the page read and write files in a folder
// the user picks. The folder is remembered (in the browser's IndexedDB), so it only
// has to be picked once; later the browser just asks to allow access again.

const IDB_NAME = 'retail-billing';
const IDB_STORE = 'settings';
const FOLDER_KEY = 'data-folder';

// The automatic tests can't click the folder picker, so they set this to use the
// browser's own private storage instead. It works exactly like a picked folder.
const testMode = () => localStorage.getItem('rb-test-folder') === 'browser';
// The tests can also make every file write slow, like writing to a real folder.
const testWriteDelay = () => (testMode() && Number(localStorage.getItem('rb-test-write-delay'))) || 0;

export function folderSupported() {
  return 'showDirectoryPicker' in window || testMode();
}

// Runs one request on the small IndexedDB store that remembers the folder.
function remembered(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(IDB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(IDB_STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction(IDB_STORE, mode);
      const request = action(transaction.objectStore(IDB_STORE));
      transaction.oncomplete = () => {
        open.result.close();
        resolve(request.result);
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

export const savedFolder = () => remembered('readonly', (store) => store.get(FOLDER_KEY));
export const forgetFolder = () => remembered('readwrite', (store) => store.delete(FOLDER_KEY));

// Opens the folder picker. Throws AbortError if the user closes it.
export async function pickFolder() {
  const handle = testMode()
    ? await navigator.storage.getDirectory()
    : await window.showDirectoryPicker({ id: 'retail-billing', mode: 'readwrite', startIn: 'documents' });
  await remembered('readwrite', (store) => store.put(handle, FOLDER_KEY));
  return handle;
}

// True if the page may read and write the folder. With ask = true the browser shows
// its "Allow" question; that only works right after a click.
export async function canUse(handle, ask = false) {
  const options = { mode: 'readwrite' };
  if (!handle.queryPermission) return true; // the tests' private storage is always allowed
  if ((await handle.queryPermission(options)) === 'granted') return true;
  return ask && (await handle.requestPermission(options)) === 'granted';
}

// Gives the data layer simple file methods on the folder. Paths may have one
// sub-folder, like "invoices/INV-0001.html"; sub-folders are made when needed.
export function folderFiles(root) {
  async function locate(filePath, create) {
    const parts = filePath.split('/');
    const name = parts.pop();
    let folder = root;
    for (const part of parts) folder = await folder.getDirectoryHandle(part, { create });
    return { folder, name };
  }

  const notFound = (error) => error.name === 'NotFoundError';

  return {
    name: root.name || 'browser storage',

    async read(filePath) {
      try {
        const { folder, name } = await locate(filePath, false);
        const file = await (await folder.getFileHandle(name)).getFile();
        return new Uint8Array(await file.arrayBuffer());
      } catch (error) {
        if (notFound(error)) return null;
        throw error;
      }
    },

    async exists(filePath) {
      try {
        const { folder, name } = await locate(filePath, false);
        await folder.getFileHandle(name);
        return true;
      } catch (error) {
        if (notFound(error)) return false;
        throw error;
      }
    },

    // createWritable() writes to a temporary file first. The real file is replaced
    // only by close(), so it is never left half-written.
    async write(filePath, data) {
      if (testWriteDelay()) await new Promise((resolve) => setTimeout(resolve, testWriteDelay()));
      const { folder, name } = await locate(filePath, true);
      const writable = await (await folder.getFileHandle(name, { create: true })).createWritable();
      await writable.write(data);
      await writable.close();
    },

    async list(folderPath) {
      try {
        const folder = await root.getDirectoryHandle(folderPath);
        const names = [];
        for await (const [name, handle] of folder.entries()) {
          if (handle.kind === 'file') names.push(name);
        }
        return names;
      } catch (error) {
        if (notFound(error)) return [];
        throw error;
      }
    },

    async remove(filePath) {
      const { folder, name } = await locate(filePath, false);
      await folder.removeEntry(name);
    },
  };
}
