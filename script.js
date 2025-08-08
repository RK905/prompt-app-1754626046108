// script.js
(() => {
  // Constants
  const STORAGE_KEY = 'notes-pwa-v1';
  const AUTO_SAVE_DELAY = 700; // ms

  // DOM
  const notesListEl = document.getElementById('notes-list');
  const emptyMsgEl = document.getElementById('empty-msg');
  const addBtn = document.getElementById('add-note-btn');
  const searchEl = document.getElementById('search');

  const drawer = document.getElementById('editor-drawer');
  const closeEditorBtn = document.getElementById('close-editor');
  const deleteBtn = document.getElementById('delete-note');
  const titleEl = document.getElementById('note-title');
  const bodyEl = document.getElementById('note-body');
  const lastSavedEl = document.getElementById('last-saved');

  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const toast = document.getElementById('toast');

  // State
  let notes = [];
  let currentId = null;
  let saveTimer = null;

  // Init
  function init() {
    loadNotes();
    renderList();
    addEventListeners();
    updateOnlineStatus();
    registerServiceWorker();
  }

  // Storage helpers
  function loadNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      notes = raw ? JSON.parse(raw) : [];
    } catch (e) {
      notes = [];
    }

    // if no notes -> seed example
    if (!notes.length) {
      notes = [
        {
          id: Date.now().toString(),
          title: 'Welcome',
          body: 'This note app works offline. Create, edit, and delete notes. They are saved locally on your device.',
          updated: Date.now()
        }
      ];
      persist();
    }
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }

  // Create, update, delete
  function createNote() {
    const note = {
      id: Date.now().toString(),
      title: '',
      body: '',
      updated: Date.now()
    };
    notes.unshift(note);
    persist();
    renderList();
    openEditor(note.id);
  }

  function updateNote(id, fields) {
    const n = notes.find(x => x.id === id);
    if (!n) return;
    Object.assign(n, fields, { updated: Date.now() });
    persist();
    renderList();
  }

  function deleteNote(id) {
    notes = notes.filter(x => x.id !== id);
    persist();
    renderList();
    closeEditor();
  }

  // Rendering
  function renderList(filter = '') {
    notesListEl.innerHTML = '';

    const filtered = notes.filter(n => {
      const q = filter.trim().toLowerCase();
      if (!q) return true;
      return (n.title || '').toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q);
    });

    if (!filtered.length) {
      emptyMsgEl.classList.remove('hidden');
      return;
    } else {
      emptyMsgEl.classList.add('hidden');
    }

    filtered.forEach(note => {
      const card = document.createElement('button');
      card.className = 'text-left p-3 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow flex flex-col';
      card.setAttribute('aria-label', 'Open note');
      card.innerHTML = `
        <div class="flex justify-between items-start">
          <div class="flex-1 min-w-0">
            <div class="text-sm font-semibold text-slate-800 truncate">${escapeHtml(note.title) || '<span class="text-slate-400">Untitled</span>'}</div>
            <div class="mt-1 text-xs text-slate-500 truncate">${escapeHtml(truncate(note.body || '', 120))}</div>
          </div>
          <div class="ml-3 text-xs text-slate-400">${timeAgo(note.updated)}</div>
        </div>
      `;
      card.addEventListener('click', () => openEditor(note.id));
      notesListEl.appendChild(card);
    });
  }

  // Editor
  function openEditor(id) {
    const note = notes.find(n => n.id === id);
    if (!note) return;
    currentId = id;
    titleEl.value = note.title || '';
    bodyEl.value = note.body || '';
    lastSavedEl.textContent = timeAgo(note.updated);
    showDrawer();
  }

  function closeEditor() {
    hideDrawer();
    currentId = null;
    titleEl.value = '';
    bodyEl.value = '';
  }

  function showDrawer() {
    drawer.classList.remove('translate-y-full');
    drawer.style.transform = 'translateY(0)';
    setTimeout(() => titleEl.focus(), 150);
  }

  function hideDrawer() {
    drawer.classList.add('translate-y-full');
    drawer.style.transform = '';
  }

  // Auto-save with debounce
  function scheduleSave() {
    if (!currentId) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const title = titleEl.value.trim();
      const body = bodyEl.value;
      updateNote(currentId, { title, body });
      const n = notes.find(x => x.id === currentId);
      lastSavedEl.textContent = timeAgo(n.updated);
      showToast('Saved locally');
    }, AUTO_SAVE_DELAY);
  }

  // Utilities
  function timeAgo(ts) {
    if (!ts) return 'never';
    const diff = Date.now() - ts;
    const s = Math.floor(diff / 1000);
    if (s < 10) return 'just now';
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return `${d}d ago`;
  }

  function truncate(str, n) {
    if (!str) return '';
    return str.length > n ? str.slice(0, n - 1) + '…' : str;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // UI helpers
  function showToast(msg, t = 1500) {
    toast.textContent = msg;
    toast.style.opacity = '1';
    toast.style.pointerEvents = 'auto';
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.pointerEvents = 'none';
    }, t);
  }

  // Online status
  function updateOnlineStatus() {
    const online = navigator.onLine;
    if (online) {
      statusDot.classList.remove('bg-red-500');
      statusDot.classList.add('bg-emerald-400');
      statusText.textContent = 'Online';
    } else {
      statusDot.classList.remove('bg-emerald-400');
      statusDot.classList.add('bg-red-500');
      statusText.textContent = 'Offline';
    }
  }

  // Events
  function addEventListeners() {
    addBtn.addEventListener('click', createNote);
    closeEditorBtn.addEventListener('click', closeEditor);
    deleteBtn.addEventListener('click', () => {
      if (!currentId) return;
      if (confirm('Delete this note?')) {
        deleteNote(currentId);
      }
    });

    titleEl.addEventListener('input', scheduleSave);
    bodyEl.addEventListener('input', scheduleSave);

    searchEl.addEventListener('input', () => renderList(searchEl.value));

    window.addEventListener('online', () => {
      updateOnlineStatus();
      showToast('Back online');
    });
    window.addEventListener('offline', () => {
      updateOnlineStatus();
      showToast('You are offline');
    });

    // Close drawer by tapping outside on large screens (optional)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeEditor();
    });
  }

  // Service worker registration
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/service-worker.js', { scope: '/' })
        .then(() => console.log('Service worker registered'))
        .catch(err => console.warn('SW register failed:', err));
    }
  }

  // Start
  init();
})();