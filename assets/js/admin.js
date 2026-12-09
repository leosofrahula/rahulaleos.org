/* rahulaleos.org — admin panel logic (vanilla JS, no build step) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00' : iso);
    return isNaN(d) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const initials = (s) => String(s || '?').replace(/^Leo\s+/i, '').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  /* ---------------- api ---------------- */
  /* The preview iframe may block HttpOnly cookies, so we also keep the
     token in sessionStorage and send it as a Bearer header. */
  const BUILD = 'v3';
  const TOKEN_KEY = 'rl_admin_token';
  const WN = 'rl_tok=';
  let memToken = null;
  const readStore = () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } };
  const writeStore = (t) => { try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* blocked */ } };
  // window.name survives reloads and is NOT blocked by sandboxed iframes
  const readWin = () => { try { const v = String(window.name || ''); return v.startsWith(WN) ? v.slice(WN.length) : null; } catch { return null; } };
  const writeWin = (t) => { try { window.name = t ? WN + t : ''; } catch { /* ignore */ } };
  const getToken = () => memToken || readWin() || readStore();
  const setToken = (t) => { memToken = t || null; writeWin(t); writeStore(t); };
  memToken = readWin() || readStore();

  const api = {
    async req(method, url, body) {
      const headers = {};
      if (body) headers['Content-Type'] = 'application/json';
      const tok = getToken();
      if (tok) headers['Authorization'] = 'Bearer ' + tok;
      const res = await fetch('/api' + url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
        cache: 'no-store',
      });
      let data = null;
      try { data = await res.json(); } catch { /* noop */ }
      if (res.status === 401 && !url.includes('login')) {
        setToken(null);
        showLogin();
        throw new Error('Your browser blocked the admin session (cookies and storage are restricted inside the preview frame). Reload the page and sign in again — or open the site in its own browser tab.');
      }
      if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
      return data;
    },
    get: (u) => api.req('GET', u),
    post: (u, b) => api.req('POST', u, b),
    put: (u, b) => api.req('PUT', u, b),
    del: (u) => api.req('DELETE', u),
    patch: (u, b) => api.req('PATCH', u, b || {}),
  };

  async function uploadFile(file) {
    if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name} is larger than 10 MB.`);
    const data = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error('Could not read file'));
      fr.readAsDataURL(file);
    });
    const out = await api.post('/admin/upload', { data, name: file.name });
    return out.url;
  }
  async function uploadFiles(files) {
    const urls = [];
    for (const f of files) urls.push(await uploadFile(f));
    return urls;
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  function toast(msg, isErr) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.classList.toggle('toast--err', !!isErr);
    t.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${isErr ? '<path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/>' : '<path d="M5 13l4 4 10-11"/>'}</svg><span>${esc(msg)}</span>`;
    requestAnimationFrame(() => t.classList.add('is-in'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-in'), 3800);
  }

  /* ---------------- state ---------------- */
  let data = null;
  let view = 'dashboard';
  const meta = {
    dashboard: ['Dashboard', 'A quick look at what the club is publishing.'],
    projects: ['Projects', 'Every service project, with photos, stories and impact numbers.'],
    newsletters: ['Newsletters', 'Publish editions of The Pride — pages, PDFs or both.'],
    posts: ['Updates', 'Announcements and news for the noticeboard.'],
    presidents: ['Past presidents', 'The line of presidents, year by year.'],
    messages: ['Inbox', 'Messages from the website contact and join forms.'],
    settings: ['Settings', 'Announcement bar, contact details, counters and password.'],
  };
  const actionsFor = {
    projects: '<button class="btn btn--primary" data-new="projects">+ New project</button>',
    newsletters: '<button class="btn btn--primary" data-new="newsletters">+ New edition</button>',
    posts: '<button class="btn btn--primary" data-new="posts">+ New update</button>',
    presidents: '<button class="btn btn--primary" data-new="presidents">+ Add president</button>',
  };

  /* ---------------- boot ---------------- */
  function showLogin() {
    $('#appView').hidden = true;
    $('#loginView').hidden = false;
    const p = $('#loginPass'); if (p) setTimeout(() => p.focus(), 60);
  }
  function showApp() {
    $('#loginView').hidden = true;
    $('#appView').hidden = false;
    $('#msgPill').hidden = !(data && data.counts && data.counts.messages);
    if (data && data.counts) $('#msgPill').textContent = data.counts.messages;
  }
  async function boot() {
    try {
      const session = await api.get('/admin/session');
      if (!session || !session.authed) return showLogin();
      data = await api.get('/admin/content');
      showApp(); render();
    } catch (e) { showLogin(); }
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#loginForm button[type=submit]');
    const status = $('#loginStatus');
    btn.disabled = true; status.textContent = '';
    try {
      const out = await api.post('/admin/login', { password: $('#loginPass').value });
      if (!out || !out.token) throw new Error('The server did not return a session token.');
      setToken(out.token);
      try {
        data = await api.get('/admin/content');
      } catch (inner) {
        // retry once with the token explicitly attached
        const r2 = await fetch('/api/admin/content', {
          headers: { Authorization: 'Bearer ' + out.token }, credentials: 'same-origin', cache: 'no-store',
        });
        if (!r2.ok) throw new Error('Login succeeded but the session was rejected (' + r2.status + '). Please tell the developer this code.');
        data = await r2.json();
      }
      showApp(); render();
      const stamp = document.getElementById('build');
      toast('Signed in. Welcome back! (' + BUILD + ')');
    } catch (err) {
      status.textContent = /incorrect/i.test(err.message)
        ? 'Incorrect password. The default is "rahulaleos" (change it in Settings).'
        : err.message;
    } finally { btn.disabled = false; }
  });
  $('#logoutBtn').addEventListener('click', async () => {
    try { await api.post('/admin/logout'); } catch { /* ignore */ }
    setToken(null); data = null; showLogin(); toast('Signed out.');
  });
  $('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('is-open'));
  document.addEventListener('click', (e) => {
    if (e.target.closest('.snav') && window.innerWidth <= 960) $('#sidebar').classList.remove('is-open');
  });

  /* ---------------- navigation ---------------- */
  document.addEventListener('click', (e) => {
    const nav = e.target.closest('.snav[data-view]');
    if (nav) { view = nav.dataset.view; render(); return; }
    const nw = e.target.closest('[data-new]');
    if (nw) { openEditor(nw.dataset.new, null); return; }
    const ed = e.target.closest('[data-edit]');
    if (ed) { openEditor(ed.dataset.edit, ed.dataset.id); return; }
    const dl = e.target.closest('[data-del]');
    if (dl) { removeItem(dl.dataset.del, dl.dataset.id, dl.dataset.name || 'this item'); return; }
    const mkm = e.target.closest('[data-markread]');
    if (mkm) { markRead(mkm.dataset.markread); return; }
    const dlmsg = e.target.closest('[data-delmsg]');
    if (dlmsg) { removeMessage(dlmsg.dataset.delmsg); return; }
  });

  async function refresh() {
    data = await api.get('/admin/content');
    $('#msgPill').hidden = !data.counts.messages;
    $('#msgPill').textContent = data.counts.messages;
    render();
  }

  /* ---------------- render ---------------- */
  function render() {
    if (!data) return;
    $$('.snav[data-view]').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
    $('#pageTitle').textContent = meta[view][0];
    $('#pageSub').textContent = meta[view][1];
    $('#pageActions').innerHTML = actionsFor[view] || '';
    const c = $('#content');
    c.innerHTML = ({
      dashboard: viewDashboard, projects: () => viewList('projects'), newsletters: () => viewList('newsletters'),
      posts: () => viewList('posts'), presidents: viewPresidents, messages: viewMessages, settings: viewSettings,
    })[view]();
    if (view === 'settings') wireSettings();
    if (view === 'projects' || view === 'newsletters' || view === 'posts') wireSearch();
  }

  function viewDashboard() {
    const p = data.projects, n = data.newsletters, po = data.posts, pre = data.presidents;
    const recent = [...p.map((x) => ({ ...x, kind: 'Project' })), ...po.map((x) => ({ ...x, kind: 'Update' }))]
      .sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date)).slice(0, 5);
    const dash = `
      <div class="cards">
        <div class="statcard"><b>${p.length}</b><span>Projects</span></div>
        <div class="statcard"><b>${n.length}</b><span>Newsletter editions</span></div>
        <div class="statcard"><b>${po.length}</b><span>Updates</span></div>
        <div class="statcard statcard--gold"><b>${data.counts.messages}</b><span>Unread messages</span></div>
      </div>
      <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:22px;align-items:start" class="dash-grid">
        <div class="panel">
          <div class="panel__head"><div><h2>Recently added</h2><p>The latest projects and updates in the club's archive.</p></div></div>
          <div class="panel__body panel__body--flush">
            ${recent.length ? `<table class="tbl"><tbody>
              ${recent.map((r) => `<tr>
                <td style="width:60px"><span class="badge ${r.kind === 'Project' ? 'badge--indigo' : 'badge--gold'}">${r.kind}</span></td>
                <td class="title-cell"><b>${esc(r.title)}</b><span>${fmtDate(r.date)} · ${esc(r.status === 'draft' ? 'Draft' : 'Published')}</span></td>
                <td style="text-align:right"><a class="btn btn--ghost btn--sm" href="${r.kind === 'Project' ? '/projects/' + esc(r.slug) : '/updates?post=' + esc(r.slug)}" target="_blank">View</a></td>
              </tr>`).join('')}
            </tbody></table>` : `<div class="empty"><b>Nothing yet</b><p>Start by adding your first project.</p><button class="btn btn--primary btn--sm" data-new="projects">+ New project</button></div>`}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:18px">
          <div class="panel" style="margin:0">
            <div class="panel__head"><div><h2>Quick actions</h2></div></div>
            <div class="panel__body" style="display:flex;flex-direction:column;gap:9px">
              <button class="btn btn--primary btn--block" data-new="projects">+ Add a project</button>
              <button class="btn btn--ghost btn--block" data-new="newsletters">+ Add a newsletter edition</button>
              <button class="btn btn--ghost btn--block" data-new="posts">+ Post an update</button>
              <a class="btn btn--ghost btn--block" href="/" target="_blank">Open the live site ↗</a>
            </div>
          </div>
          <div class="panel" style="margin:0">
            <div class="panel__head"><div><h2>At a glance</h2></div></div>
            <div class="panel__body" style="display:flex;flex-direction:column;gap:10px;font-size:13.5px">
              <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Published projects</span><b>${p.filter((x) => x.status !== 'draft').length}</b></div>
              <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Draft projects</span><b>${p.filter((x) => x.status === 'draft').length}</b></div>
              <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Presidents listed</span><b>${pre.length}</b></div>
              <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Signature projects</span><b>${p.filter((x) => x.featured).length}</b></div>
            </div>
          </div>
        </div>
      </div>
      <style>@media(max-width:1050px){.dash-grid{grid-template-columns:1fr!important}}</style>`;
    return dash;
  }

  /* ---------------- generic lists ---------------- */
  const listCfg = {
    projects: {
      title: 'All projects', sub: 'Click a row to edit. Drafts are hidden from the public site.',
      rows: (x) => `
        <td style="width:64px">${x.image ? `<img class="thumb" src="${esc(x.image)}" alt="">` : '<div class="thumb"></div>'}</td>
        <td class="title-cell"><b>${esc(x.title)}</b><span>${esc(x.category || '')}${x.featured ? ' · ⭐ Signature' : ''}</span></td>
        <td class="col-hide" style="white-space:nowrap">${fmtDate(x.date)}</td>
        <td class="col-hide"><span class="badge ${x.status === 'draft' ? 'badge--draft' : 'badge--pub'}">${x.status === 'draft' ? 'Draft' : 'Published'}</span></td>
        <td><div class="actions">
          <a class="iconbtn" href="/projects/${esc(x.slug)}" target="_blank" title="View on site"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6H5V6h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg></a>
          <button class="iconbtn" data-edit="projects" data-id="${x.id}" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="iconbtn iconbtn--danger" data-del="projects" data-id="${x.id}" data-name="${esc(x.title)}" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
        </div></td>`,
    },
    newsletters: {
      title: 'All editions', sub: 'Each edition is readable page-by-page on the site.',
      rows: (x) => `
        <td style="width:64px">${x.cover ? `<img class="thumb" src="${esc(x.cover)}" alt="" style="width:44px;height:58px">` : '<div class="thumb" style="width:44px;height:58px"></div>'}</td>
        <td class="title-cell"><b>${esc(x.title)}</b><span>${esc(x.issue || '')} · ${Array.isArray(x.pages) ? x.pages.length : 0} page(s)${x.pdf ? ' · PDF' : ''}</span></td>
        <td class="col-hide" style="white-space:nowrap">${fmtDate(x.date)}</td>
        <td class="col-hide"><span class="badge ${x.status === 'draft' ? 'badge--draft' : 'badge--pub'}">${x.status === 'draft' ? 'Draft' : 'Published'}</span></td>
        <td><div class="actions">
          <a class="iconbtn" href="/newsletters/${esc(x.slug)}" target="_blank" title="Read on site"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6H5V6h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg></a>
          <button class="iconbtn" data-edit="newsletters" data-id="${x.id}" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="iconbtn iconbtn--danger" data-del="newsletters" data-id="${x.id}" data-name="${esc(x.title)}" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
        </div></td>`,
    },
    posts: {
      title: 'All updates', sub: 'Short announcements shown on the noticeboard and home page.',
      rows: (x) => `
        <td style="width:64px">${x.image ? `<img class="thumb" src="${esc(x.image)}" alt="">` : '<div class="thumb"></div>'}</td>
        <td class="title-cell"><b>${esc(x.title)}</b><span>${esc(x.category || 'Update')}${x.pinned ? ' · 📌 Pinned' : ''}</span></td>
        <td class="col-hide" style="white-space:nowrap">${fmtDate(x.date)}</td>
        <td class="col-hide"><span class="badge ${x.status === 'draft' ? 'badge--draft' : 'badge--pub'}">${x.status === 'draft' ? 'Draft' : 'Published'}</span></td>
        <td><div class="actions">
          <button class="iconbtn" data-edit="posts" data-id="${x.id}" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="iconbtn iconbtn--danger" data-del="posts" data-id="${x.id}" data-name="${esc(x.title)}" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
        </div></td>`,
    },
  };

  function viewList(kind) {
    const cfg = listCfg[kind];
    const items = data[kind] || [];
    return `
      <div class="panel">
        <div class="panel__head">
          <div><h2>${cfg.title}</h2><p>${cfg.sub}</p></div>
          <span class="badge badge--indigo">${items.length} item${items.length === 1 ? '' : 's'}</span>
        </div>
        <div class="toolbar">
          <div class="search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input type="search" placeholder="Search ${kind}…" data-search>
          </div>
          <select data-filter style="padding:8px 10px;border:1.5px solid var(--line);border-radius:9px;background:var(--paper);font-size:13px">
            <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option>
          </select>
        </div>
        <div class="panel__body panel__body--flush">
          ${items.length ? `<table class="tbl"><thead><tr>
            <th></th><th>Title</th><th class="col-hide">Date</th><th class="col-hide">Status</th><th style="text-align:right">Actions</th>
          </tr></thead><tbody data-rows>
            ${items.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).map((x) => `<tr data-status="${x.status || 'published'}" data-searchkey="${esc((x.title + ' ' + (x.category || '')).toLowerCase())}">${cfg.rows(x)}</tr>`).join('')}
          </tbody></table>` : `<div class="empty"><b>No ${kind} yet</b><p>Create the first one — it appears on the public site as soon as it is published.</p><button class="btn btn--primary btn--sm" data-new="${kind}">+ Create</button></div>`}
        </div>
      </div>`;
  }

  function wireSearch() {
    const input = $('[data-search]');
    const filter = $('[data-filter]');
    const rows = $$('[data-rows] tr');
    const apply = () => {
      const q = (input.value || '').toLowerCase().trim();
      const st = filter.value;
      rows.forEach((r) => {
        const matchQ = !q || (r.dataset.searchkey || '').includes(q);
        const matchS = !st || r.dataset.status === st;
        r.style.display = matchQ && matchS ? '' : 'none';
      });
    };
    input.addEventListener('input', apply);
    filter.addEventListener('change', apply);
  }

  /* ---------------- presidents ---------------- */
  function viewPresidents() {
    const list = data.presidents.slice().sort((a, b) => String(b.year).localeCompare(String(a.year)));
    return `
      <div class="panel">
        <div class="panel__head"><div><h2>Past presidents</h2><p>Shown on the History page, newest first. Tick “current” for this year's president.</p></div><span class="badge badge--indigo">${list.length} listed</span></div>
        <div class="panel__body panel__body--flush">
          ${list.length ? `<table class="tbl"><thead><tr><th></th><th>President</th><th class="col-hide">Leostic year</th><th>Note</th><th style="text-align:right">Actions</th></tr></thead><tbody>
            ${list.map((p) => `<tr>
              <td style="width:52px">${p.photo ? `<img class="thumb" src="${esc(p.photo)}" alt="" style="width:40px;height:46px;border-radius:50%">` : `<div class="thumb" style="width:40px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--indigo);font-size:12px">${esc(initials(p.name))}</div>`}</td>
              <td class="title-cell"><b>${esc(p.name)}</b><span>${p.current ? 'Current president' : 'Past president'}</span></td>
              <td class="col-hide">${esc(p.year || '—')}</td>
              <td style="color:var(--muted);font-size:12.5px">${esc(p.note || '')}</td>
              <td><div class="actions">
                <button class="iconbtn" data-edit="presidents" data-id="${p.id}" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
                <button class="iconbtn iconbtn--danger" data-del="presidents" data-id="${p.id}" data-name="${esc(p.name)}" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
              </div></td>
            </tr>`).join('')}
          </tbody></table>` : `<div class="empty"><b>No presidents listed</b><p>Add each Leostic year's president so the history page fills up.</p><button class="btn btn--primary btn--sm" data-new="presidents">+ Add president</button></div>`}
        </div>
      </div>`;
  }

  /* ---------------- messages ---------------- */
  function viewMessages() {
    const list = data.messages || [];
    return `
      <div class="panel">
        <div class="panel__head"><div><h2>Inbox</h2><p>Messages sent from the contact and join forms. Replies go to the sender's email address.</p></div><span class="badge badge--indigo">${list.length} total</span></div>
        <div class="panel__body panel__body--flush">
          ${list.length ? list.map((m) => `
            <div class="msg ${m.read ? '' : 'msg--unread'}">
              <div class="msg__avatar">${esc(initials(m.name))}</div>
              <div>
                <div class="msg__top"><span class="msg__name">${esc(m.name)}</span><a class="msg__email" href="mailto:${esc(m.email)}">${esc(m.email)}</a><span class="msg__time">${fmtDate(m.at)}</span></div>
                <div class="msg__subject">${esc(m.subject || 'General enquiry')}</div>
                <div class="msg__body">${esc(m.message)}</div>
                ${m.phone ? `<div style="font-size:12px;color:var(--muted);margin-top:6px">Phone: ${esc(m.phone)}</div>` : ''}
              </div>
              <div class="msg__actions">
                ${m.read ? '' : `<button class="iconbtn" data-markread="${m.id}" title="Mark read"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4 10-11"/></svg></button>`}
                <a class="iconbtn" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: ' + (m.subject || 'Your message to the Leo Club of Rahula College'))}" title="Reply"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg></a>
                <button class="iconbtn iconbtn--danger" data-delmsg="${m.id}" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
              </div>
            </div>`).join('') : `<div class="empty"><b>Inbox is empty</b><p>Messages from the website's contact and join forms will land here.</p></div>`}
        </div>
      </div>`;
  }

  async function markRead(id) {
    try { await api.patch('/admin/messages/' + id); await refresh(); } catch (e) { toast(e.message, true); }
  }
  async function removeMessage(id) {
    if (!confirm('Delete this message?')) return;
    try { await api.del('/admin/messages/' + id); toast('Message deleted'); await refresh(); } catch (e) { toast(e.message, true); }
  }

  /* ---------------- settings ---------------- */
  function viewSettings() {
    const s = data.settings || {};
    const st = s.stats || {};
    return `
      <form id="settingsForm" autocomplete="off">
        <div class="panel">
          <div class="panel__head"><div><h2>Announcement bar</h2><p>A single line shown under the navigation on every page.</p></div></div>
          <div class="panel__body">
            <div class="switch-row"><div><b style="font-size:13.5px">Show announcement</b><p style="font-size:12.5px;color:var(--muted)">Toggle off to hide the bar site-wide.</p></div>
              <label class="switch"><input type="checkbox" name="announcementOn" ${s.announcementOn !== false ? 'checked' : ''}></label></div>
            <div class="field" style="margin-top:14px"><label for="anx">Announcement text</label>
              <input id="anx" name="announcement" value="${esc(s.announcement || '')}" placeholder="e.g. The Pride — Volume 01 is coming. Submissions open.">
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel__head"><div><h2>Club counters</h2><p>Shown in the stats strips across the site.</p></div></div>
          <div class="panel__body">
            <div class="grid3" style="margin-bottom:0">
              <div class="field"><label>Active Leos</label><input type="number" min="0" name="stats.members" value="${Number(st.members) || 0}"></div>
              <div class="field"><label>Projects</label><input type="number" min="0" name="stats.projects" value="${Number(st.projects) || 0}"></div>
              <div class="field"><label>Leostic years</label><input type="number" min="0" name="stats.years" value="${Number(st.years) || 0}"></div>
            </div>
            <div class="field" style="max-width:240px"><label>Lives touched</label><input type="number" min="0" name="stats.lives" value="${Number(st.lives) || 0}"></div>
          </div>
        </div>

        <div class="panel">
          <div class="panel__head"><div><h2>Contact details</h2><p>Used in the footer and contact page.</p></div></div>
          <div class="panel__body">
            <div class="grid2">
              <div class="field"><label>Contact email</label><input name="contactEmail" value="${esc(s.contactEmail || '')}"></div>
              <div class="field"><label>Membership email</label><input name="joinEmail" value="${esc(s.joinEmail || '')}"></div>
              <div class="field"><label>Phone</label><input name="contactPhone" value="${esc(s.contactPhone || '')}"></div>
              <div class="field"><label>Postal address</label><input name="address" value="${esc(s.address || '')}"></div>
            </div>
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <button type="submit" class="btn btn--primary">Save settings</button>
          <span style="font-size:12.5px;color:var(--muted)">Changes go live immediately.</span>
        </div>
      </form>

      <div class="panel" style="margin-top:26px">
        <div class="panel__head"><div><h2>Change password</h2><p>Use at least 8 characters. Everyone who can edit the site should know it.</p></div></div>
        <div class="panel__body">
          <form id="passwordForm" class="grid3" style="align-items:end;margin-bottom:0">
            <div class="field"><label>Current password</label><input type="password" name="current" autocomplete="current-password" required></div>
            <div class="field"><label>New password</label><input type="password" name="next" autocomplete="new-password" minlength="8" required></div>
            <div class="field"><button class="btn btn--ink btn--block" type="submit">Update password</button></div>
          </form>
        </div>
      </div>`;
  }

  function wireSettings() {
    const form = $('#settingsForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = {
        announcement: fd.get('announcement'), announcementOn: !!fd.get('announcementOn'),
        contactEmail: fd.get('contactEmail'), joinEmail: fd.get('joinEmail'),
        contactPhone: fd.get('contactPhone'), address: fd.get('address'),
        stats: {
          members: Number(fd.get('stats.members')), projects: Number(fd.get('stats.projects')),
          years: Number(fd.get('stats.years')), lives: Number(fd.get('stats.lives')),
        },
      };
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      try { await api.put('/admin/settings', payload); toast('Settings saved'); data = await api.get('/admin/content'); }
      catch (err) { toast(err.message, true); }
      finally { btn.disabled = false; }
    });
    const pf = $('#passwordForm');
    pf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(pf);
      try {
        await api.post('/admin/password', { current: fd.get('current'), next: fd.get('next') });
        pf.reset(); toast('Password updated');
      } catch (err) { toast(err.message, true); }
    });
  }

  /* ---------------- modal ---------------- */
  const modal = $('#modal');
  function closeModal() { modal.classList.remove('is-open'); $('#modalBody').innerHTML = ''; }
  modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal(); });

  const uploadBlock = (name, label, hint, value, accept = 'image/*', multiple = false) => `
    <div class="field">
      <label>${label}<span class="hint">${hint}</span></label>
      <div class="upload" data-drop>
        <input type="file" accept="${accept}" data-upload="${name}" ${multiple ? 'multiple' : ''}>
        <div class="upload__icon"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></div>
        <div><b>Click or drop a file</b><span>JPG, PNG, WebP or AVIF · up to 10 MB</span></div>
      </div>
      <input type="hidden" name="${name}" value="${esc(value || '')}">
      <div class="upload__preview" data-preview="${name}">${value ? `<div class="pv"><img src="${esc(value)}" alt=""><button type="button" data-clear="${name}">×</button></div>` : ''}</div>
    </div>`;

  const docBlock = (name, label, value) => `
    <div class="field">
      <label>${label}<span class="hint">Optional PDF — or paste a link below</span></label>
      <div class="upload upload--doc" data-drop>
        <input type="file" accept="application/pdf" data-upload="${name}">
        <div class="upload__icon"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg></div>
        <div><b>Upload PDF</b><span>or use the URL field</span></div>
      </div>
      <input type="hidden" name="${name}" value="${esc(value || '')}">
      <div class="upload__preview" data-preview="${name}">${value ? `<div class="pv"><span style="display:block;padding:10px 12px;font-size:12px;color:var(--indigo);font-weight:700">PDF attached</span><button type="button" data-clear="${name}">×</button></div>` : ''}</div>
    </div>`;

  const galleryBlock = (value) => `
    <div class="field">
      <label>Gallery photos<span class="hint">Up to 8 images, shown below the story</span></label>
      <div class="upload" data-drop>
        <input type="file" accept="image/*" multiple data-gallery-input>
        <div class="upload__icon"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg></div>
        <div><b>Add gallery images</b><span>Select several files at once</span></div>
      </div>
      <div class="upload__preview" data-gallery-preview></div>
    </div>`;

  function bindUploads(root, state) {
    // single uploads
    $$('[data-upload]', root).forEach((input) => {
      if (input.dataset.upload === 'pages') return; // handled by the multi-page uploader
      input.addEventListener('change', async () => {
        const files = Array.from(input.files || []);
        if (!files.length) return;
        const name = input.dataset.upload;
        const zone = input.closest('[data-drop]');
        zone.classList.add('is-drag');
        try {
          const url = await uploadFile(files[0]);
          root.querySelector(`input[type=hidden][name="${name}"]`).value = url;
          drawPreview(root, name, url);
          if (name === 'pdf') {
            const urlField = root.querySelector('input[name="pdfUrl"]');
            if (urlField) urlField.value = url;
          }
          toast('File uploaded');
        } catch (e) { toast(e.message, true); }
        finally { zone.classList.remove('is-drag'); input.value = ''; }
      });
    });
    // gallery
    const gi = $('[data-gallery-input]', root);
    if (gi) {
      state.gallery = Array.isArray(state.gallery) ? state.gallery : [];
      drawGallery(root, state);
      gi.addEventListener('change', async () => {
        const files = Array.from(gi.files || []).slice(0, 8 - state.gallery.length);
        if (!files.length) { toast('Gallery is full (8 images)', true); return; }
        gi.closest('[data-drop]').classList.add('is-drag');
        try {
          const urls = await uploadFiles(files);
          state.gallery.push(...urls);
          drawGallery(root, state);
          toast(urls.length + ' image(s) added');
        } catch (e) { toast(e.message, true); }
        finally { gi.closest('[data-drop]').classList.remove('is-drag'); gi.value = ''; }
      });
    }
    // clears
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-clear]');
      if (c) {
        const name = c.dataset.clear;
        const hidden = root.querySelector(`input[type=hidden][name="${name}"]`);
        if (hidden) hidden.value = '';
        drawPreview(root, name, '');
      }
      const gr = e.target.closest('[data-gallery-remove]');
      if (gr && state.gallery) {
        state.gallery.splice(Number(gr.dataset.galleryRemove), 1);
        drawGallery(root, state);
      }
    });
  }
  function drawPreview(root, name, url) {
    const box = root.querySelector(`[data-preview="${name}"]`);
    if (!box) return;
    box.innerHTML = url
      ? `<div class="pv"><img src="${esc(url)}" alt=""><button type="button" data-clear="${name}">×</button></div>`
      : '';
  }
  function drawGallery(root, state) {
    const box = $('[data-gallery-preview]', root);
    if (!box) return;
    box.innerHTML = state.gallery.map((u, i) => `<div class="pv"><img src="${esc(u)}" alt=""><button type="button" data-gallery-remove="${i}">×</button><span>${i + 1}</span></div>`).join('');
  }

  const editorConfig = {
    projects: {
      titleNew: 'New project', titleEdit: 'Edit project', sub: 'Publishes to /projects — the story is rendered at /projects/slug.',
      save: (b) => b.id ? api.put('/admin/projects/' + b.id, b) : api.post('/admin/projects', b),
      form: (x, state) => `
        <div class="help"><b>Tip:</b> the story supports simple formatting — <span class="kbd">## Heading</span>, <span class="kbd">- bullet</span>, <span class="kbd">**bold**</span> and <span class="kbd">*italic*</span>. Press <span class="kbd">Ctrl/⌘ + S</span> to publish.</div>
        <div class="grid2">
          <div class="field"><label>Project title *</label><input name="title" required value="${esc(x.title || '')}" placeholder="e.g. Manudamin Perata"></div>
          <div class="field"><label>Sinhala title <span class="hint">optional</span></label><input name="titleSi" value="${esc(x.titleSi || '')}" placeholder="e.g. මනුදමින් පෙරට" style="font-family:var(--sinhala)"></div>
          <div class="field"><label>Category</label>
            <select name="category">${['Hunger & Livelihood', 'Health & Eldercare', 'Leadership & Youth', 'Education & Motivation', 'Environment', 'Culture & Community', 'Community service'].map((c) => `<option ${x.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Date</label><input type="date" name="date" value="${esc((x.date || today()).slice(0, 10))}"></div>
          <div class="field"><label>Location</label><input name="location" value="${esc(x.location || '')}" placeholder="e.g. Matara District"></div>
          <div class="field"><label>Status</label>
            <select name="status"><option value="published" ${x.status !== 'draft' ? 'selected' : ''}>Published</option><option value="draft" ${x.status === 'draft' ? 'selected' : ''}>Draft (hidden)</option></select>
          </div>
        </div>
        ${uploadBlock('image', 'Cover image', 'shown on cards and the story page', x.image)}
        <div class="field"><label>Short excerpt <span class="hint">1–2 sentences, shown on cards</span></label><textarea name="excerpt" style="min-height:74px" placeholder="What did the project do, in one or two sentences?">${esc(x.excerpt || '')}</textarea></div>
        <div class="field"><label>Full story</label><textarea class="tall" name="body" placeholder="## How it started&#10;&#10;Write the story of the project…">${esc(x.body || '')}</textarea></div>
        ${galleryBlock()}
        <div class="grid3">
          <div class="field"><label>Leos involved</label><input name="participants" value="${esc(x.participants || '')}" placeholder="32"></div>
          <div class="field"><label>Lives touched</label><input name="beneficiaries" value="${esc(x.beneficiaries || '')}" placeholder="180"></div>
          <div class="field"><label>Volunteer hours</label><input name="hours" value="${esc(x.hours || '')}" placeholder="410"></div>
        </div>
        <div class="field"><label>Video embed URL <span class="hint">optional — YouTube embed link</span></label><input name="videoUrl" value="${esc(x.videoUrl || '')}" placeholder="https://www.youtube.com/embed/…"></div>
        <div class="grid2">
          <label class="check"><input type="checkbox" name="featured" ${x.featured ? 'checked' : ''}> Mark as signature project (shown first on home)</label>
          <div></div>
        </div>`,
      collect: (root, state) => {
        const fd = new FormData(root);
        return {
          title: fd.get('title'), titleSi: fd.get('titleSi'), category: fd.get('category'),
          date: fd.get('date'), location: fd.get('location'), status: fd.get('status'),
          image: fd.get('image'), excerpt: fd.get('excerpt'), body: fd.get('body'),
          videoUrl: fd.get('videoUrl'), participants: fd.get('participants'),
          beneficiaries: fd.get('beneficiaries'), hours: fd.get('hours'),
          featured: !!fd.get('featured'), gallery: state.gallery || [],
        };
      },
    },

    newsletters: {
      titleNew: 'New newsletter edition', titleEdit: 'Edit edition', sub: 'Publish The Pride — upload page images (JPG/PNG) or a PDF, or both.',
      save: (b) => b.id ? api.put('/admin/newsletters/' + b.id, b) : api.post('/admin/newsletters', b),
      form: (x, state) => `
        <div class="help"><b>How editions work:</b> upload the magazine pages as images — they appear in a reader on the site, one after another. You can also attach a PDF (readable and downloadable) or leave both empty to publish a text-only edition.</div>
        <div class="grid2">
          <div class="field"><label>Edition title *</label><input name="title" required value="${esc(x.title || '')}" placeholder="The Pride"></div>
          <div class="field"><label>Issue label</label><input name="issue" value="${esc(x.issue || '')}" placeholder="Volume 01 · 2025/26"></div>
          <div class="field"><label>Publish date</label><input type="date" name="date" value="${esc((x.date || today()).slice(0, 10))}"></div>
          <div class="field"><label>Editor</label><input name="editor" value="${esc(x.editor || '')}" placeholder="Editorial Committee"></div>
          <div class="field"><label>Status</label><select name="status"><option value="published" ${x.status !== 'draft' ? 'selected' : ''}>Published</option><option value="draft" ${x.status === 'draft' ? 'selected' : ''}>Draft (hidden)</option></select></div>

        </div>
        ${uploadBlock('cover', 'Cover image', 'portrait 3:4 looks best', x.cover)}
        <div class="field"><label>Summary <span class="hint">shown on the newsletter cards</span></label><textarea name="excerpt" style="min-height:74px">${esc(x.excerpt || '')}</textarea></div>
        ${uploadBlock('pages', 'Magazine pages', 'select all page images at once — they are kept in order', '', 'image/*', true)}
        <div class="upload__preview" data-pages-preview></div>
        ${docBlock('pdf', 'PDF edition', x.pdf)}
        <div class="field"><label>PDF link <span class="hint">alternative to uploading</span></label><input name="pdfUrl" value="${esc(x.pdf || '')}" placeholder="/assets/uploads/the-pride-01.pdf or https://…"></div>
        <div class="field"><label>Editors' note <span class="hint">optional, shown below the reader</span></label><textarea name="body" style="min-height:90px">${esc(x.body || '')}</textarea></div>`,
      collect: (root, state) => {
        const fd = new FormData(root);
        return {
          title: fd.get('title'), issue: fd.get('issue'), date: fd.get('date'),
          editor: fd.get('editor'), status: fd.get('status'), cover: fd.get('cover'),
          excerpt: fd.get('excerpt'), pdf: fd.get('pdf') || fd.get('pdfUrl') || '', body: fd.get('body'),
          pages: state.pages || [],
        };
      },
      special: (root, state, existing) => {
        state.pages = Array.isArray(existing && existing.pages) ? existing.pages.slice() : [];
        const drawPages = () => {
          const box = $('[data-pages-preview]', root);
          box.innerHTML = state.pages.map((u, i) => `<div class="pv"><img src="${esc(u)}" alt=""><button type="button" data-page-remove="${i}">×</button><span>p${i + 1}</span></div>`).join('');
        };
        drawPages();
        // multiple pages uploader (separate from gallery)
        const zi = $('input[data-upload="pages"]', root);
        if (zi) {
          zi.addEventListener('change', async () => {
            const files = Array.from(zi.files || []);
            if (!files.length) return;
            zi.closest('[data-drop]').classList.add('is-drag');
            try {
              const urls = await uploadFiles(files);
              state.pages.push(...urls);
              drawPages();
              toast(urls.length + ' page(s) uploaded');
            } catch (e) { toast(e.message, true); }
            finally { zi.closest('[data-drop]').classList.remove('is-drag'); zi.value = ''; }
          });
        }
        root.addEventListener('click', (e) => {
          const r = e.target.closest('[data-page-remove]');
          if (r) { state.pages.splice(Number(r.dataset.pageRemove), 1); drawPages(); }
        });
      },
    },

    posts: {
      titleNew: 'New update', titleEdit: 'Edit update', sub: 'Short announcements for the noticeboard.',
      save: (b) => b.id ? api.put('/admin/posts/' + b.id, b) : api.post('/admin/posts', b),
      form: (x) => `
        <div class="grid2">
          <div class="field"><label>Headline *</label><input name="title" required value="${esc(x.title || '')}" placeholder="e.g. New executive committee installed"></div>
          <div class="field"><label>Category</label><input name="category" value="${esc(x.category || 'Update')}" placeholder="Award / Installation / Newsletter…"></div>
          <div class="field"><label>Date</label><input type="date" name="date" value="${esc((x.date || today()).slice(0, 10))}"></div>
          <div class="field"><label>Status</label><select name="status"><option value="published" ${x.status !== 'draft' ? 'selected' : ''}>Published</option><option value="draft" ${x.status === 'draft' ? 'selected' : ''}>Draft (hidden)</option></select></div>
        </div>
        ${uploadBlock('image', 'Image', 'optional', x.image)}
        <div class="field"><label>Short summary <span class="hint">1–2 sentences</span></label><textarea name="excerpt" style="min-height:74px">${esc(x.excerpt || '')}</textarea></div>
        <div class="field"><label>Full text</label><textarea class="tall" name="body" style="min-height:160px">${esc(x.body || '')}</textarea></div>
        <label class="check"><input type="checkbox" name="pinned" ${x.pinned ? 'checked' : ''}> Pin to the top of the noticeboard</label>`,
      collect: (root) => {
        const fd = new FormData(root);
        return {
          title: fd.get('title'), category: fd.get('category'), date: fd.get('date'),
          status: fd.get('status'), image: fd.get('image'), excerpt: fd.get('excerpt'),
          body: fd.get('body'), pinned: !!fd.get('pinned'),
        };
      },
    },

    presidents: {
      titleNew: 'Add president', titleEdit: 'Edit president', sub: 'Appears on the History page in year order.',
      save: (b) => b.id
        ? api.put('/admin/presidents/' + b.id, b)
        : api.post('/admin/presidents', b),
      form: (x) => `
        <div class="grid2">
          <div class="field"><label>Name *</label><input name="name" required value="${esc(x.name || '')}" placeholder="Leo Chathum Pathirana"></div>
          <div class="field"><label>Leostic year</label><input name="year" value="${esc(x.year || '')}" placeholder="2025/26"></div>
        </div>
        ${uploadBlock('photo', 'Photo', 'portrait crop looks best', x.photo)}
        <div class="field"><label>Note <span class="hint">optional</span></label><input name="note" value="${esc(x.note || '')}" placeholder="e.g. Most Outstanding School Leo President"></div>
        <label class="check"><input type="checkbox" name="current" ${x.current ? 'checked' : ''}> This is the current president</label>`,
      collect: (root) => {
        const fd = new FormData(root);
        return { name: fd.get('name'), year: fd.get('year'), photo: fd.get('photo'), note: fd.get('note'), current: !!fd.get('current') };
      },
      key: 'presidents',
    },
  };

  function openEditor(kind, id) {
    const cfg = editorConfig[kind];
    const listKey = cfg.key || kind;
    const existing = id ? (data[listKey] || []).find((x) => x.id === id) : null;
    const x = existing || {};
    const state = { gallery: Array.isArray(x.gallery) ? x.gallery.slice() : [] };
    $('#modalTitle').textContent = existing ? cfg.titleEdit : cfg.titleNew;
    $('#modalSub').textContent = cfg.sub;
    const body = $('#modalBody');
    body.innerHTML = `<form id="editorForm">${cfg.form(x, state)}</form>`;
    const form = $('#editorForm');
    bindUploads(form, state);
    if (cfg.special) cfg.special(form, state, existing);
    $('#modalFoot').innerHTML = `
      <div style="font-size:12px;color:var(--muted)">${existing ? 'Last saved ' + (x.updatedAt ? fmtDate(x.updatedAt) : 'at creation') : 'New item'}</div>
      <div class="right">
        <button class="btn btn--ghost" data-close type="button">Cancel</button>
        <button class="btn btn--primary" type="submit" form="editorForm">${existing ? 'Save changes' : 'Publish'}</button>
      </div>`;
    modal.classList.add('is-open');
    setTimeout(() => { const first = form.querySelector('input[name=title],input[name=name]'); if (first) first.focus(); }, 80);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#modalFoot button[type=submit]');
      btn.disabled = true; const label = btn.textContent; btn.textContent = 'Saving…';
      try {
        const payload = cfg.collect(form, state);
        if (existing) payload.id = existing.id;
        await cfg.save(payload);
        closeModal();
        toast(existing ? 'Changes saved' : 'Published');
        await refresh();
      } catch (err) {
        toast(err.message, true);
        btn.disabled = false; btn.textContent = label;
      }
    });
    // Ctrl/Cmd+S
    const keyHandler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); form.requestSubmit();
      }
    };
    document.addEventListener('keydown', keyHandler, { once: false });
    const removeHandler = () => document.removeEventListener('keydown', keyHandler);
    modal.addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) removeHandler(); }, { once: true });
  }

  async function removeItem(kind, id, name) {
    if (!confirm(`Delete “${name}”? This cannot be undone.`)) return;
    try {
      await api.del('/admin/' + kind + '/' + id);
      toast('Deleted');
      await refresh();
    } catch (e) { toast(e.message, true); }
  }

  boot();
})();
