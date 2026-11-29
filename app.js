// Main dashboard logic: navigation, documents, categories, upload, preview.
(function () {
  'use strict';

  if (!API.token()) { window.location.href = '/login'; return; }

  // ---------- Helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const MAX_MB = 10;
  const ALLOWED_EXT = ['pdf', 'docx', 'doc', 'txt', 'jpg', 'jpeg', 'png', 'xlsx'];
  const ICONS = {
    pdf: ['bi-file-earmark-pdf-fill', 'text-danger'],
    doc: ['bi-file-earmark-word-fill', 'text-primary'],
    docx: ['bi-file-earmark-word-fill', 'text-primary'],
    xlsx: ['bi-file-earmark-excel-fill', 'text-success'],
    txt: ['bi-file-earmark-text-fill', 'text-secondary'],
    jpg: ['bi-file-earmark-image-fill', 'text-warning'],
    png: ['bi-file-earmark-image-fill', 'text-info'],
  };
  const PREVIEWABLE = ['pdf', 'jpg', 'png', 'txt'];

  const state = { categories: [], docs: [], editDocId: null, editCategoryId: null, confirmAction: null, previewUrl: null };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtSize = (b) => {
    if (!b) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), units.length - 1);
    return (b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1) + ' ' + units[i];
  };
  const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  const iconFor = (t) => { const x = ICONS[t] || ['bi-file-earmark-fill', 'text-secondary']; return `<i class="bi ${x[0]} ${x[1]} file-icon"></i>`; };
  const modal = (id) => bootstrap.Modal.getOrCreateInstance(document.getElementById(id));

  function toast(message, type) {
    const el = document.createElement('div');
    el.className = `toast align-items-center text-bg-${type || 'success'} border-0`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `<div class="d-flex"><div class="toast-body">${esc(message)}</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>`;
    $('#toastBox').appendChild(el);
    el.addEventListener('hidden.bs.toast', () => el.remove());
    new bootstrap.Toast(el, { delay: 3500 }).show();
  }

  function showErr(id, msg) { const b = $(id); b.textContent = msg; b.classList.remove('d-none'); }
  function hideErr(id) { $(id).classList.add('d-none'); }

  function confirmDialog(text, onYes) {
    $('#confirmText').textContent = text;
    state.confirmAction = onYes;
    modal('confirmModal').show();
  }
  $('#confirmYes').addEventListener('click', async () => {
    modal('confirmModal').hide();
    if (state.confirmAction) await state.confirmAction();
    state.confirmAction = null;
  });

  // ---------- Navigation ----------
  function showView(name) {
    ['dashboard', 'documents', 'categories'].forEach((v) => $('#view-' + v).classList.toggle('d-none', v !== name));
    document.querySelectorAll('.nav-link-item').forEach((a) => a.classList.toggle('active', a.dataset.view === name));
    closeSidebar();
    if (name === 'dashboard') loadDashboard();
    if (name === 'documents') loadDocuments();
    if (name === 'categories') loadCategories();
  }
  document.querySelectorAll('.nav-link-item').forEach((a) => a.addEventListener('click', () => showView(a.dataset.view)));
  $('#linkViewAll').addEventListener('click', (e) => { e.preventDefault(); showView('documents'); });

  const sidebar = $('#sidebar');
  const backdrop = $('#backdrop');
  function openSidebar() { sidebar.classList.add('open'); backdrop.classList.add('show'); }
  function closeSidebar() { sidebar.classList.remove('open'); backdrop.classList.remove('show'); }
  $('#btnMenu').addEventListener('click', openSidebar);
  backdrop.addEventListener('click', closeSidebar);
  $('#btnLogout').addEventListener('click', () => API.logout());

  // ---------- Profile ----------
  async function loadProfile() {
    const { user } = await API.request('/api/auth/me');
    $('#userName').textContent = user.name;
    $('#userEmail').textContent = user.email;
    $('#userAvatar').textContent = user.name.charAt(0).toUpperCase();
  }

  // ---------- Dashboard ----------
  async function loadDashboard() {
    try {
      const d = await API.request('/api/dashboard');
      $('#statDocs').textContent = d.totalDocuments;
      $('#statStorage').textContent = fmtSize(d.totalSize);
      $('#statCats').textContent = d.totalCategories;
      $('#statTypes').textContent = d.fileTypes.length;

      $('#recentList').innerHTML = d.recentDocuments.length
        ? d.recentDocuments.map((doc) => `
            <div class="d-flex align-items-center gap-3 py-2 border-bottom">
              ${iconFor(doc.fileType)}
              <div class="flex-grow-1 min-w-0">
                <div class="doc-name">${esc(doc.originalName)}</div>
                <div class="small text-secondary">${fmtSize(doc.fileSize)} &middot; ${fmtDate(doc.uploadDate)}</div>
              </div>
              <span class="badge-cat d-none d-sm-inline">${esc(doc.category ? doc.category.name : 'Uncategorized')}</span>
            </div>`).join('')
        : emptyState('bi-cloud-arrow-up', 'No documents yet. Upload your first one!');

      const max = d.fileTypes.reduce((m, t) => Math.max(m, t.count), 0);
      $('#typeStats').innerHTML = d.fileTypes.length
        ? d.fileTypes.map((t) => `
            <div class="type-row">
              <div class="d-flex justify-content-between small mb-1"><span class="fw-semibold text-uppercase">${esc(t.type)}</span><span class="text-secondary">${t.count} file${t.count > 1 ? 's' : ''} &middot; ${fmtSize(t.size)}</span></div>
              <div class="progress"><div class="progress-bar" style="width:${Math.round((t.count / max) * 100)}%"></div></div>
            </div>`).join('')
        : '<div class="text-secondary">No data yet.</div>';
    } catch (err) { toast(err.message, 'danger'); }
  }

  const emptyState = (icon, text) => `<div class="empty-state"><i class="bi ${icon}"></i><p class="mt-2 mb-0">${esc(text)}</p></div>`;

  // ---------- Categories ----------
  async function fetchCategories() {
    const { categories } = await API.request('/api/categories');
    state.categories = categories;
    fillCategorySelects();
    return categories;
  }

  function fillCategorySelects() {
    const opts = state.categories.map((c) => `<option value="${esc(c._id)}">${esc(c.name)}</option>`).join('');
    const current = $('#filterCategory').value;
    $('#filterCategory').innerHTML = '<option value="">All categories</option><option value="none">Uncategorized</option>' + opts;
    $('#filterCategory').value = current;
    $('#uploadCategory').innerHTML = '<option value="none">Uncategorized</option>' + opts;
    $('#editCategory').innerHTML = '<option value="none">Uncategorized</option>' + opts;
  }

  async function loadCategories() {
    try {
      await fetchCategories();
      $('#categoryGrid').innerHTML = state.categories.length
        ? state.categories.map((c) => `
            <div class="col-12 col-md-6 col-xl-4">
              <div class="card-box d-flex align-items-center gap-3">
                <div class="stat-icon"><i class="bi bi-folder-fill"></i></div>
                <div class="flex-grow-1 min-w-0">
                  <div class="fw-semibold text-truncate">${esc(c.name)}</div>
                  <div class="small text-secondary">${c.documentCount} document${c.documentCount === 1 ? '' : 's'}</div>
                </div>
                <button class="action-btn" data-cat-action="view" data-id="${esc(c._id)}" title="View documents"><i class="bi bi-eye"></i></button>
                <button class="action-btn" data-cat-action="edit" data-id="${esc(c._id)}" title="Edit"><i class="bi bi-pencil"></i></button>
                <button class="action-btn danger" data-cat-action="delete" data-id="${esc(c._id)}" title="Delete"><i class="bi bi-trash"></i></button>
              </div>
            </div>`).join('')
        : `<div class="col-12">${emptyState('bi-tags', 'No categories yet. Create one!')}</div>`;
    } catch (err) { toast(err.message, 'danger'); }
  }

  $('#categoryGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat-action]');
    if (!btn) return;
    const cat = state.categories.find((c) => c._id === btn.dataset.id);
    if (!cat) return;
    const action = btn.dataset.catAction;

    if (action === 'view') {
      showView('documents');
      $('#filterCategory').value = cat._id;
      loadDocuments();
    } else if (action === 'edit') {
      state.editCategoryId = cat._id;
      $('#categoryModalTitle').textContent = 'Edit Category';
      $('#categoryName').value = cat.name;
      hideErr('#categoryError');
      modal('categoryModal').show();
    } else if (action === 'delete') {
      confirmDialog(`Delete "${cat.name}"? Its documents will become Uncategorized.`, async () => {
        try {
          await API.request('/api/categories/' + cat._id, { method: 'DELETE' });
          toast('Category deleted');
          loadCategories();
        } catch (err) { toast(err.message, 'danger'); }
      });
    }
  });

  $('#btnNewCategory').addEventListener('click', () => {
    state.editCategoryId = null;
    $('#categoryModalTitle').textContent = 'New Category';
    $('#categoryName').value = '';
    hideErr('#categoryError');
    modal('categoryModal').show();
  });

  $('#categoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideErr('#categoryError');
    const name = $('#categoryName').value.trim();
    if (!name) return showErr('#categoryError', 'Please enter a category name');
    try {
      if (state.editCategoryId) await API.request('/api/categories/' + state.editCategoryId, { method: 'PUT', body: { name } });
      else await API.request('/api/categories', { method: 'POST', body: { name } });
      modal('categoryModal').hide();
      toast(state.editCategoryId ? 'Category updated' : 'Category created');
      loadCategories();
    } catch (err) { showErr('#categoryError', err.message); }
  });

  // ---------- Documents ----------
  async function loadDocuments() {
    try {
      if (!state.categories.length) await fetchCategories();
      const p = new URLSearchParams();
      const q = $('#globalSearch').value.trim();
      if (q) p.set('q', q);
      if ($('#filterCategory').value) p.set('category', $('#filterCategory').value);
      if ($('#filterType').value) p.set('type', $('#filterType').value);
      if ($('#filterFrom').value) p.set('from', $('#filterFrom').value);
      if ($('#filterTo').value) p.set('to', $('#filterTo').value);
      p.set('sort', $('#filterSort').value);

      const data = await API.request('/api/documents?' + p.toString());
      state.docs = data.documents;
      $('#docCount').textContent = `${data.count} document${data.count === 1 ? '' : 's'} found`;
      renderDocuments();
    } catch (err) { toast(err.message, 'danger'); }
  }

  function renderDocuments() {
    const tbody = $('#docTable');
    if (!state.docs.length) {
      tbody.innerHTML = `<tr><td colspan="5">${emptyState('bi-folder-x', 'No documents match your search or filters.')}</td></tr>`;
      return;
    }
    tbody.innerHTML = state.docs.map((d) => `
      <tr>
        <td>
          <div class="d-flex align-items-center gap-3">
            ${iconFor(d.fileType)}
            <div class="min-w-0">
              <div class="doc-name" title="${esc(d.originalName)}">${esc(d.originalName)}</div>
              ${d.description ? `<div class="doc-desc">${esc(d.description)}</div>` : ''}
            </div>
          </div>
        </td>
        <td class="d-none d-md-table-cell"><span class="badge-cat">${esc(d.category ? d.category.name : 'Uncategorized')}</span></td>
        <td class="d-none d-lg-table-cell">${fmtSize(d.fileSize)}</td>
        <td class="d-none d-lg-table-cell">${fmtDate(d.uploadDate)}</td>
        <td class="text-end text-nowrap">
          <button class="action-btn" data-action="preview" data-id="${esc(d._id)}" title="Preview"><i class="bi bi-eye"></i></button>
          <button class="action-btn" data-action="download" data-id="${esc(d._id)}" title="Download"><i class="bi bi-download"></i></button>
          <button class="action-btn" data-action="edit" data-id="${esc(d._id)}" title="Rename / edit"><i class="bi bi-pencil"></i></button>
          <button class="action-btn danger" data-action="delete" data-id="${esc(d._id)}" title="Delete"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`).join('');
  }

  $('#docTable').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const doc = state.docs.find((d) => d._id === btn.dataset.id);
    if (!doc) return;
    const action = btn.dataset.action;
    if (action === 'preview') previewDoc(doc);
    if (action === 'download') downloadDoc(doc);
    if (action === 'edit') openEdit(doc);
    if (action === 'delete') {
      confirmDialog(`Delete "${doc.originalName}" permanently?`, async () => {
        try {
          await API.request('/api/documents/' + doc._id, { method: 'DELETE' });
          toast('Document deleted');
          loadDocuments();
        } catch (err) { toast(err.message, 'danger'); }
      });
    }
  });

  // Filters
  ['#filterCategory', '#filterType', '#filterSort', '#filterFrom', '#filterTo'].forEach((s) => $(s).addEventListener('change', loadDocuments));
  $('#btnClearFilters').addEventListener('click', () => {
    $('#filterCategory').value = '';
    $('#filterType').value = '';
    $('#filterSort').value = 'newest';
    $('#filterFrom').value = '';
    $('#filterTo').value = '';
    $('#globalSearch').value = '';
    loadDocuments();
  });

  // Search (waits 300 ms after typing stops)
  let searchTimer = null;
  $('#globalSearch').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if ($('#view-documents').classList.contains('d-none')) showView('documents');
      else loadDocuments();
    }, 300);
  });

  // ---------- Download ----------
  async function downloadDoc(doc) {
    try {
      const blob = await API.blob(`/api/documents/${doc._id}/download`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) { toast(err.message, 'danger'); }
  }

  // ---------- Preview ----------
  async function previewDoc(doc) {
    const body = $('#previewBody');
    $('#previewTitle').textContent = doc.originalName;
    body.innerHTML = '<div class="spinner-border text-primary my-5"></div>';
    modal('previewModal').show();

    if (!PREVIEWABLE.includes(doc.fileType)) {
      body.innerHTML = `<div class="empty-state">${iconFor(doc.fileType)}<p class="mt-3">Preview is not available for .${esc(doc.fileType)} files.</p><button class="btn btn-primary" id="btnPreviewDownload"><i class="bi bi-download me-2"></i>Download instead</button></div>`;
      $('#btnPreviewDownload').addEventListener('click', () => downloadDoc(doc));
      return;
    }

    try {
      const blob = await API.blob(`/api/documents/${doc._id}/preview`);
      body.innerHTML = '';
      if (doc.fileType === 'txt') {
        const pre = document.createElement('pre');
        pre.className = 'preview-text text-start';
        pre.textContent = await blob.text(); // textContent = safe, no HTML injection
        body.appendChild(pre);
      } else {
        state.previewUrl = URL.createObjectURL(blob);
        if (doc.fileType === 'pdf') {
          const frame = document.createElement('iframe');
          frame.className = 'preview-frame';
          frame.src = state.previewUrl;
          body.appendChild(frame);
        } else {
          const img = document.createElement('img');
          img.className = 'preview-img';
          img.alt = doc.originalName;
          img.src = state.previewUrl;
          body.appendChild(img);
        }
      }
    } catch (err) {
      body.innerHTML = `<div class="text-danger py-4">${esc(err.message)}</div>`;
    }
  }
  $('#previewModal').addEventListener('hidden.bs.modal', () => {
    $('#previewBody').innerHTML = '';
    if (state.previewUrl) { URL.revokeObjectURL(state.previewUrl); state.previewUrl = null; }
  });

  // ---------- Edit / rename ----------
  function openEdit(doc) {
    state.editDocId = doc._id;
    hideErr('#editError');
    $('#editName').value = doc.originalName;
    $('#editDesc').value = doc.description || '';
    $('#editCategory').value = doc.category ? doc.category._id : 'none';
    modal('editModal').show();
  }

  $('#editForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideErr('#editError');
    const name = $('#editName').value.trim();
    if (!name) return showErr('#editError', 'Document name cannot be empty');
    try {
      await API.request('/api/documents/' + state.editDocId, {
        method: 'PUT',
        body: { originalName: name, description: $('#editDesc').value.trim(), category: $('#editCategory').value },
      });
      modal('editModal').hide();
      toast('Document updated');
      loadDocuments();
    } catch (err) { showErr('#editError', err.message); }
  });

  // ---------- Upload ----------
  async function openUpload() {
    if (!state.categories.length) { try { await fetchCategories(); } catch (e) { /* ignore */ } }
    $('#uploadForm').reset();
    hideErr('#uploadError');
    $('#uploadProgressWrap').classList.add('d-none');
    $('#btnUploadSubmit').disabled = false;
    modal('uploadModal').show();
  }
  ['#btnUploadSide', '#btnUploadTop', '#btnUploadDocs'].forEach((s) => $(s).addEventListener('click', () => { closeSidebar(); openUpload(); }));

  $('#uploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideErr('#uploadError');
    const file = $('#uploadFile').files[0];
    if (!file) return showErr('#uploadError', 'Please choose a file');
    const ext = file.name.split('.').pop().toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) return showErr('#uploadError', 'This file type is not allowed');
    if (file.size > MAX_MB * 1024 * 1024) return showErr('#uploadError', `File is larger than ${MAX_MB} MB`);
    if (file.size === 0) return showErr('#uploadError', 'File is empty');

    const fd = new FormData();
    fd.append('category', $('#uploadCategory').value);
    fd.append('description', $('#uploadDesc').value.trim());
    fd.append('file', file); // file goes last

    const wrap = $('#uploadProgressWrap');
    const bar = $('#uploadProgress');
    wrap.classList.remove('d-none');
    bar.style.width = '0%';
    bar.textContent = '0%';
    $('#btnUploadSubmit').disabled = true;

    try {
      await API.upload('/api/documents', fd, (pct) => { bar.style.width = pct + '%'; bar.textContent = pct + '%'; });
      modal('uploadModal').hide();
      toast('Document uploaded successfully');
      if (!$('#view-documents').classList.contains('d-none')) loadDocuments();
      else if (!$('#view-dashboard').classList.contains('d-none')) loadDashboard();
      else loadCategories();
    } catch (err) {
      showErr('#uploadError', err.message);
      wrap.classList.add('d-none');
      $('#btnUploadSubmit').disabled = false;
    }
  });

  // ---------- Start ----------
  (async function init() {
    try {
      await loadProfile();
      await fetchCategories();
      loadDashboard();
    } catch (err) { toast(err.message, 'danger'); }
  })();
})();
