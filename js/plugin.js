const STORAGE_KEY = 'ebookServerBase';
const DEFAULT_SERVER_BASE = 'http://localhost:8000';
const POLL_INTERVAL_MS = 900;

let serverBase = localStorage.getItem(STORAGE_KEY) || DEFAULT_SERVER_BASE;
let isPolling = false;
let lastStatus = 'starting';

function $(id) {
  return document.getElementById(id);
}

function normalizeServerBase(value) {
  return (value || DEFAULT_SERVER_BASE).trim().replace(/\/+$/, '');
}

function setStatus(message, isError = false) {
  lastStatus = message;
  const status = $('status');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function log(message) {
  console.log(`[ebook-folder-api] ${message}`);
  const logNode = $('log');
  if (!logNode) return;
  const line = document.createElement('div');
  line.textContent = `${new Date().toLocaleTimeString()} ${message}`;
  logNode.prepend(line);
  while (logNode.children.length > 40) {
    logNode.removeChild(logNode.lastChild);
  }
}

async function fetchJson(path, options = {}) {
  const response = await fetch(`${serverBase}${path}`, {
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function getEagleItemById(itemId) {
  if (!window.eagle || !eagle.item) {
    throw new Error('Eagle plugin API is not available');
  }
  if (typeof eagle.item.getById === 'function') {
    return eagle.item.getById(itemId);
  }
  if (typeof eagle.item.get === 'function') {
    return eagle.item.get(itemId);
  }
  if (typeof eagle.item.getByIds === 'function') {
    const items = await eagle.item.getByIds([itemId]);
    return (items || [])[0];
  }
  if (typeof eagle.item.getAll === 'function') {
    const items = await eagle.item.getAll();
    return (items || []).find((item) => item && item.id === itemId);
  }
  throw new Error('This Eagle version does not expose an item lookup API');
}

async function saveEagleItem(item) {
  if (item && typeof item.save === 'function') {
    await item.save();
    return;
  }
  if (window.eagle && eagle.item && typeof eagle.item.save === 'function') {
    await eagle.item.save(item);
    return;
  }
  throw new Error('This Eagle version does not expose an item save API');
}

async function setItemFolders(payload) {
  const itemId = payload && payload.itemId;
  const folderIds = Array.isArray(payload && payload.folderIds) ? payload.folderIds : [];
  if (!itemId) {
    throw new Error('Missing itemId');
  }

  const item = await getEagleItemById(itemId);
  if (!item) {
    throw new Error(`Item not found: ${itemId}`);
  }

  item.folders = folderIds;
  await saveEagleItem(item);
  return {
    itemId,
    folderIds: Array.isArray(item.folders) ? item.folders : folderIds,
  };
}

async function runJob(job) {
  if (!job || !job.id) return;
  try {
    let result;
    if (job.command === 'setItemFolders') {
      result = await setItemFolders(job.payload || {});
    } else {
      throw new Error(`Unknown command: ${job.command}`);
    }
    await fetchJson(`/api/eagle-plugin/jobs/${encodeURIComponent(job.id)}`, {
      method: 'POST',
      body: JSON.stringify({ ok: true, result }),
    });
    log(`completed ${job.command} ${job.id}`);
  } catch (error) {
    await fetchJson(`/api/eagle-plugin/jobs/${encodeURIComponent(job.id)}`, {
      method: 'POST',
      body: JSON.stringify({ ok: false, error: error.message || String(error) }),
    }).catch(() => {});
    log(`failed ${job.command}: ${error.message || error}`);
  }
}

async function pollOnce() {
  if (isPolling) return;
  isPolling = true;
  try {
    const data = await fetchJson('/api/eagle-plugin/jobs?worker=eagle-folder-api');
    const jobs = Array.isArray(data.jobs) ? data.jobs : [];
    setStatus(`connected: ${jobs.length} job(s)`);
    for (const job of jobs) {
      await runJob(job);
    }
  } catch (error) {
    setStatus(`server not reachable: ${error.message || error}`, true);
  } finally {
    isPolling = false;
  }
}

function setupUI() {
  const input = $('serverBase');
  if (input) input.value = serverBase;
  const save = $('saveServerBase');
  if (save) {
    save.addEventListener('click', () => {
      serverBase = normalizeServerBase(input.value);
      localStorage.setItem(STORAGE_KEY, serverBase);
      setStatus(`server set: ${serverBase}`);
      pollOnce();
    });
  }
  setStatus(lastStatus);
}

if (window.eagle) {
  eagle.onPluginCreate((plugin) => {
    console.log('eagle.onPluginCreate', plugin);
  });

  eagle.onPluginRun(() => {
    console.log('eagle.onPluginRun');
  });

  eagle.onPluginShow(() => {
    setupUI();
    pollOnce();
  });

  eagle.onPluginHide(() => {
    console.log('eagle.onPluginHide');
  });
} else {
  console.warn('Eagle plugin API is not available outside Eagle.');
}

window.addEventListener('DOMContentLoaded', () => {
  setupUI();
  pollOnce();
  setInterval(pollOnce, POLL_INTERVAL_MS);
});
