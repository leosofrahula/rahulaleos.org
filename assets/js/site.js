/* rahulaleos.org — public site behaviour */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Site root ('' on a domain, '/repo' on GitHub project pages)
  const SITE_ROOT = (() => {
    const src = (document.currentScript && document.currentScript.src) || '';
    const m = src.match(/^(.*?)\/assets\/js\/site\.js/);
    return m ? m[1] : '';
  })();
  const media = (u) => {
    const v = String(u || '');
    if (!v) return SITE_ROOT + '/assets/img/hero.jpg';
    if (/^(https?:)?\/\//.test(v) || v.startsWith('data:')) return v;
    return SITE_ROOT + (v.startsWith('/') ? v : '/' + v);
  };
  const fmtDate = (iso) => {
    const d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00' : iso);
    return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const fmtDay = (iso) => {
    const d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00' : iso);
    return isNaN(d) ? { d: '—', m: '' } : { d: String(d.getDate()).padStart(2, '0'), m: d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase() };
  };

  /* ---------- nav ---------- */
  const nav = $('#siteNav');
  const drawer = $('#navDrawer');
  const burger = $('#navBurger');
  const onScroll = () => nav && nav.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  if (burger && drawer) {
    const setOpen = (open) => {
      drawer.classList.toggle('is-open', open);
      nav.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', String(open));
      drawer.setAttribute('aria-hidden', String(!open));
      document.body.style.overflow = open ? 'hidden' : '';
    };
    burger.addEventListener('click', () => setOpen(!drawer.classList.contains('is-open')));
    drawer.addEventListener('click', (e) => { if (e.target === drawer) setOpen(false); });
    $$('.drawer__links a', drawer).forEach((a) => a.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  }
  const y = $('#year'); if (y) y.textContent = new Date().getFullYear();

  /* ---------- reveal on scroll ---------- */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }) : null;
  const observeReveals = (root = document) => {
    $$('.reveal:not(.in)', root).forEach((el) => io ? io.observe(el) : el.classList.add('in'));
  };
  observeReveals();

  /* ---------- counters ---------- */
  const animateCount = (el) => {
    const target = Number(el.dataset.count || 0);
    const dur = 1400, start = performance.now();
    const suffix = el.dataset.suffix || '';
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-US') + suffix;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const cio = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { animateCount(en.target); cio.unobserve(en.target); } });
  }, { threshold: 0.4 }) : null;
  const observeCounters = (root = document) => {
    $$('[data-count]', root).forEach((el) => cio ? cio.observe(el) : (el.textContent = Number(el.dataset.count || 0).toLocaleString('en-US') + (el.dataset.suffix || '')));
  };
  observeCounters();

  /* ---------- API ---------- */
  /* Data source: the live server's API, or the static public.json used on
     GitHub Pages / any static host. Resolved relative to where site.js lives. */
  const STATIC_DATA = (() => {
    const src = (document.currentScript && document.currentScript.src) || '';
    const m = src.match(/^(.*?)\/assets\/js\/site\.js/);
    return (m ? m[1] : '') + '/assets/data/public.json';
  })();

  const api = {
    async get() {
      // 1) try the API (only when this is the Node server, not a static host)
      if (!document.querySelector('meta[name="static-host"]')) {
        try {
          const res = await fetch('/api/public/bootstrap', { headers: { Accept: 'application/json' }, cache: 'no-store' });
          if (res.ok) return await res.json();
        } catch (e) { /* fall through */ }
      }
      // 2) static build (GitHub Pages)
      const res2 = await fetch(STATIC_DATA, { headers: { Accept: 'application/json' } });
      if (!res2.ok) throw new Error('Could not load club content');
      return res2.json();
    },
    async contact(payload) {
      try {
        const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (res.ok) return await res.json();
      } catch (e) { /* static host — fall back to mailto */ }
      // Static build: hand the message to the visitor's email client
      const to = document.body.dataset.mailto || 'hello@rahulaleos.org';
      const subject = encodeURIComponent(`[Website] ${payload.subject || 'Enquiry'} — ${payload.name || ''}`);
      const body = encodeURIComponent(
        `Name: ${payload.name || ''}\nEmail: ${payload.email || ''}\nPhone: ${payload.phone || ''}\n\n${payload.message || ''}`);
      window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
      return { ok: true, static: true };
    },
  };

  /* ---------- render helpers ---------- */
  const chipFor = (cat) => {
    const c = String(cat || '').toLowerCase();
    if (c.includes('health')) return 'chip--maroon';
    if (c.includes('leader') || c.includes('education')) return 'chip--gold';
    if (c.includes('environment')) return 'chip--indigo';
    return '';
  };
  const projectCard = (p, opts = {}) => `
    <a class="card reveal${opts.feature ? ' card--feature' : ''}" href="/projects/${esc(p.slug)}">
      <div class="card__media">
        <img src="${esc(media(p.image))}" alt="${esc(p.title)}" loading="lazy">
        <div class="card__chips">
          ${p.featured ? '<span class="chip chip--gold">Signature</span>' : ''}
          <span class="chip ${chipFor(p.category)}">${esc(p.category || 'Project')}</span>
        </div>
      </div>
      <div class="card__body">
        <span class="card__date">${esc(fmtDate(p.date))}${p.location ? ' · ' + esc(p.location) : ''}</span>
        <h3 class="card__title">${esc(p.title)}${p.titleSi ? `<span class="sinhala">${esc(p.titleSi)}</span>` : ''}</h3>
        <p class="card__excerpt">${esc(p.excerpt || '')}</p>
        <div class="card__foot">
          <span class="card__more">Read the story <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
          ${p.beneficiaries ? `<span class="card__date">${Number(p.beneficiaries).toLocaleString('en-US')} lives</span>` : ''}
        </div>
      </div>
    </a>`;

  const newsletterCard = (n) => `
    <a class="nl-card reveal" href="/newsletters/${esc(n.slug)}">
      <div class="nl-card__cover"><img src="${esc(media(n.cover))}" alt="${esc(n.title)} cover" loading="lazy"></div>
      <div class="nl-card__body">
        <span class="nl-card__issue">${esc(n.issue || 'Newsletter')}</span>
        <h3 class="nl-card__title">${esc(n.title)}</h3>
        <span class="nl-card__meta">${esc(fmtDate(n.date))} · ${Array.isArray(n.pages) && n.pages.length ? n.pages.length + ' pages' : (n.pdf ? 'PDF edition' : 'Online edition')}</span>
        <p class="nl-card__excerpt">${esc(n.excerpt || '')}</p>
        <span class="card__more mt-1">Read edition <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
      </div>
    </a>`;

  const postRow = (p) => {
    const d = fmtDay(p.date);
    return `
    <article class="row reveal">
      <div class="row__date"><b>${esc(d.d)}</b><span>${esc(d.m)}</span></div>
      <div>
        <a class="row__title" href="/updates?post=${esc(p.slug)}">${esc(p.title)}</a>
        <div class="row__meta">
          <span>${esc(p.category || 'Update')}</span><span class="dot"></span>
          <span>${esc(p.excerpt || '').slice(0, 110)}${(p.excerpt || '').length > 110 ? '…' : ''}</span>
        </div>
      </div>
      <span class="row__cta card__more">Read <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
    </article>`;
  };

  const presidentCard = (p) => `
    <div class="pres-card reveal${!p.photo ? ' pres-card--empty' : ''}">
      <div class="pres-card__photo">
        ${p.photo ? `<img src="${esc(media(p.photo))}" alt="${esc(p.name)}" loading="lazy">` : `<span>${esc((p.name || 'L').replace(/^Leo\s+/i, '').split(' ').map((w) => w[0]).slice(0, 2).join(''))}</span>`}
      </div>
      <div class="pres-card__body">
        <span class="pres-card__year">${esc(p.year)}${p.current ? ' · Current' : ''}</span>
        <div class="pres-card__name">${esc(p.name)}</div>
        ${p.note ? `<div class="pres-card__note">${esc(p.note)}</div>` : ''}
      </div>
    </div>`;

  const emptyState = (title, text, cta) => `
    <div class="empty reveal">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z"/><path d="M12 22V12M3 7l9 5 9-5"/></svg>
      <b>${esc(title)}</b><p>${esc(text)}</p>
      ${cta ? `<a class="btn btn--gold btn--sm" href="${cta[1]}">${esc(cta[0])}</a>` : ''}
    </div>`;

  /* ---------- page binders ---------- */
  const binders = {
    async home() {
      const data = await api.get();
      // stats
      const s = data.settings.stats || {};
      const sc = { members: s.members, projects: s.projects, years: s.years, lives: s.lives };
      Object.entries(sc).forEach(([k, v]) => {
        const el = $(`[data-stat="${k}"]`);
        if (el) { el.dataset.count = v; el.dataset.suffix = el.closest('.stats__item') ? '' : '+'; }
      });
      observeCounters();
      // featured projects
      const grid = $('#homeProjects');
      if (grid) {
        const featured = data.projects.filter((p) => p.featured).slice(0, 3);
        const list = (featured.length ? featured : data.projects.slice(0, 3));
        grid.innerHTML = list.length
          ? list.map((p, i) => projectCard(p, { feature: i === 0 })).join('')
          : emptyState('Projects coming soon', 'Our next projects will be published here. Follow us on Facebook for the latest.', ['See all projects', '/projects']);
        observeReveals(grid);
      }
      // newsletters
      const shelf = $('#homeNewsletter');
      if (shelf) {
        const n = data.newsletters[0];
        shelf.innerHTML = n ? `
          <div class="cover-hero reveal">
            <img src="${esc(media(n.cover))}" alt="${esc(n.title)} cover">
            ${n.issue ? `<span class="cover-hero__badge">${esc(n.issue.split('·')[0].trim())}</span>` : ''}
          </div>
          <div class="reveal" data-delay="1" style="display:flex;flex-direction:column;gap:20px;align-items:flex-start">
            <span class="eyebrow eyebrow--light">Latest edition</span>
            <h2 class="display display--light">${esc(n.title)}, <span class="accent">${esc(n.issue || '')}</span></h2>
            <p class="lede">${esc(n.excerpt || '')}</p>
            <div style="display:flex;gap:12px;flex-wrap:wrap">
              <a class="btn btn--gold" href="/newsletters/${esc(n.slug)}">Read the edition
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
              <a class="btn btn--ghost" href="/newsletters">All newsletters</a>
            </div>
            <p class="form-note" style="color:var(--muted-dark)">${esc(fmtDate(n.date))} · ${esc(n.editor || 'Editorial Committee')}</p>
          </div>` : `<div class="reveal">${emptyState('Newsletters coming soon', 'The Editorial Committee is preparing the next edition.', null)}</div>`;
        observeReveals(shelf);
      }
      // news & updates rows
      const rows = $('#homeUpdates');
      if (rows) {
        rows.innerHTML = data.posts.slice(0, 4).map(postRow).join('') ||
          '<li style="padding:20px 0;color:var(--muted)">Updates will appear here soon.</li>';
        observeReveals(rows);
      }
      // upcoming/events strip → latest newsletter + awards
      const awards = $('#homeAwards');
      if (awards && data.awards.length) {
        awards.innerHTML = data.awards.map((a) => `
          <div class="ach__item reveal">
            <span class="medal"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M9 13.5 8 22l4-2.5L16 22l-1-8.5"/></svg></span>
            <span>${esc(a.year || '')}</span>
            <h3>${esc(a.title)}</h3>
            <p>${esc(a.body || '')}</p>
          </div>`).join('');
        observeReveals(awards);
      }
      // gallery
      const g = $('#homeGallery');
      if (g) {
        const imgs = [
          ['/assets/img/project-manudamin.jpg', 'Manudamin Perata · family visits'],
          ['/assets/img/project-suwasariya.jpg', 'Suwasariyata Athwelak · health camp'],
          ['/assets/img/fellowship.jpg', 'Fellowship after a project'],
          ['/assets/img/project-nayakathwaya.jpg', 'Nayakathwayata Athwelak · workshop'],
          ['/assets/img/project-beach.jpg', 'Coastal cleanup · Polhena'],
          ['/assets/img/hero.jpg', 'Golden hour on the south coast'],
        ];
        g.innerHTML = imgs.map(([src, cap], i) => `
          <figure class="gallery__item reveal${i === 0 ? ' gallery__item--wide' : ''}" style="margin:0">
            <img src="${esc(media(src))}" alt="${esc(cap)}" loading="lazy"><figcaption class="gallery__cap">${esc(cap)}</figcaption>
          </figure>`).join('');
        observeReveals(g);
      }
    },

    async projects() {
      const data = await api.get();
      const grid = $('#projectGrid');
      const filters = $('#projectFilters');
      const count = $('#projectCount');
      if (!grid) return;
      const cats = ['All', ...Array.from(new Set(data.projects.map((p) => p.category).filter(Boolean)))];
      let active = 'All';
      const draw = () => {
        const list = active === 'All' ? data.projects : data.projects.filter((p) => p.category === active);
        grid.innerHTML = list.length ? list.map((p) => projectCard(p)).join('') : emptyState('Nothing here yet', 'Projects in this category will appear here soon.', null);
        const c = document.getElementById('projectCount') || count;
        if (c) c.textContent = `${list.length} project${list.length === 1 ? '' : 's'}`;
        observeReveals(grid);
      };
      if (filters && cats.length > 1) {
        filters.innerHTML = cats.map((c) => `<button class="filter${c === 'All' ? ' is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('') + `<span class="filters__count" id="projectCount"></span>`;
        filters.addEventListener('click', (e) => {
          const b = e.target.closest('.filter'); if (!b) return;
          active = b.dataset.cat;
          $$('.filter', filters).forEach((x) => x.classList.toggle('is-active', x === b));
          draw();
        });
      }
      draw();
    },

    async newsletters() {
      const data = await api.get();
      const grid = $('#newsletterGrid');
      if (!grid) return;
      grid.innerHTML = data.newsletters.length ? data.newsletters.map(newsletterCard).join('')
        : emptyState('No editions yet', 'The next edition of The Pride will be published here. Subscribe by following us on Facebook.', null);
      observeReveals(grid);
    },

    async updates() {
      const data = await api.get();
      const list = $('#updatesList');
      const single = $('#updateSingle');
      const params = new URLSearchParams(location.search);
      const slug = params.get('post');
      if (slug && single) {
        const post = data.posts.find((p) => p.slug === slug);
        if (post) {
          const d = fmtDate(post.date);
          single.innerHTML = `
            <article class="detail__body" style="max-width:820px;margin-inline:auto">
              <a class="link-arrow" href="/updates">← All updates</a>
              <div class="card__date mt-3">${esc(d)} · ${esc(post.category || 'Update')}</div>
              <h1 class="pagehero-none" style="font-family:var(--font-display);font-style:italic;font-weight:500;font-size:clamp(32px,4.4vw,52px);line-height:1.06;color:var(--ink);margin:12px 0 22px">${esc(post.title)}</h1>
              ${post.image ? `<div class="detail__cover"><img src="${esc(post.image)}" alt="${esc(post.title)}"></div>` : ''}
              ${String(post.body || '').split(/\n{2,}/).map((par) => `<p style="font-size:17px;line-height:1.8;color:#3C3C5C;margin-bottom:18px">${esc(par)}</p>`).join('')}
            </article>`;
          $('#updatesHead')?.remove();
        } else {
          single.innerHTML = emptyState('Update not found', 'The update you are looking for may have been removed.', ['Back to updates', '/updates']);
        }
        return;
      }
      if (list) {
        list.innerHTML = data.posts.length ? data.posts.map(postRow).join('') : emptyState('No updates yet', 'Club news and announcements will be posted here.', null);
        observeReveals(list);
      }
    },

    async history() {
      const data = await api.get();
      const grid = $('#presidentsGrid');
      if (grid) {
        grid.innerHTML = data.presidents.length ? data.presidents.map(presidentCard).join('') : emptyState('No presidents listed', 'Use the admin panel to add past presidents.', null);
        observeReveals(grid);
      }
    },

    async about() {
      const data = await api.get();
      const s = data.settings.stats || {};
      Object.entries({ members: s.members, projects: s.projects, years: s.years, lives: s.lives }).forEach(([k, v]) => {
        const el = $(`[data-stat="${k}"]`);
        if (el) { el.dataset.count = v; el.dataset.suffix = el.closest('.stats__item') ? '' : '+'; }
      });
      observeCounters();
    },
  };

  /* ---------- contact & join forms ---------- */
  const wireForm = (sel, okMsg) => {
    const form = $(sel);
    if (!form) return;
    const status = $('.form-status', form) || form.parentElement.querySelector('.form-status');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const data = Object.fromEntries(new FormData(form).entries());
      if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = 'Sending…'; }
      try {
        await api.contact(data);
        if (status) { status.className = 'form-status is-ok'; status.textContent = okMsg; }
        form.reset();
        toast(okMsg);
      } catch (err) {
        if (status) { status.className = 'form-status is-err'; status.textContent = err.message; }
        else toast(err.message);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label || 'Send'; }
      }
    });
  };

  const toast = (msg) => {
    let t = $('.toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4 10-11"/></svg><span>${esc(msg)}</span>`;
    requestAnimationFrame(() => t.classList.add('is-in'));
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('is-in'), 4200);
  };

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    wireForm('#contactForm', 'Your email app is opening with the message — just press send.');
    wireForm('#joinForm', 'Your email app is opening with your application — just press send.');
    wireForm('#staticContact', 'Your email app is opening with the message — just press send.');
    wireForm('#staticJoin', 'Your email app is opening with your application — just press send.');
    const page = document.body.dataset.page;
    const fn = binders[page];
    if (fn) {
      try { await fn(); }
      catch (err) { console.error(err); }
    }
    observeReveals();
  });
})();
