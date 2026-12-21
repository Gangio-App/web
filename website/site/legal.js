(() => {
 const lang = document.documentElement.lang;
 const body = document.body;
 const slug = body.dataset.page;
 const $$ = (s, r = document) => [...r.querySelectorAll(s)];

 
 // display + accessibility preferences, kept in this browser only
 const root = document.documentElement;
 let prefs = {};
 try { prefs = JSON.parse(localStorage.getItem('gangio.legal') || '{}'); } catch {}
 const save = () => { try { localStorage.setItem('gangio.legal', JSON.stringify(prefs)); } catch {} };
 const apply = () => {
  for (const k of ['theme', 'size', 'contrast', 'spacing', 'font', 'links', 'motion']) {
   if (prefs[k]) root.dataset[k] = prefs[k]; else delete root.dataset[k];
  }
  $$('[data-set="theme"]').forEach(b => b.setAttribute('aria-pressed', String((prefs.theme || '') === b.dataset.val)));
  $$('[data-toggle]').forEach(b => b.setAttribute('aria-checked', String(!!prefs[b.dataset.toggle])));
  const size = Number(prefs.size || 0);
  const out = document.querySelector('#size-val');
  if (out) out.textContent = [80, 90, 100, 112, 124, 140][size + 2] + '%';
  $$('[data-size]').forEach(b => b.disabled = size + Number(b.dataset.size) < -2 || size + Number(b.dataset.size) > 3);
 };
 $$('[data-set="theme"]').forEach(b => b.onclick = () => { prefs.theme = b.dataset.val; save(); apply(); });
 $$('[data-toggle]').forEach(b => b.onclick = () => { prefs[b.dataset.toggle] = prefs[b.dataset.toggle] ? '' : '1'; save(); apply(); });
 $$('[data-size]').forEach(b => b.onclick = () => { prefs.size = String(Math.max(-2, Math.min(3, Number(prefs.size || 0) + Number(b.dataset.size)))); if (prefs.size === '0') prefs.size = ''; save(); apply(); });
 document.querySelector('.reset')?.addEventListener('click', () => { prefs = {}; save(); apply(); });
 if (matchMedia('(prefers-reduced-motion: reduce)').matches && prefs.motion === undefined) prefs.motion = '1';
 apply();
 const btn = document.querySelector('#a11y-btn'), panel = document.querySelector('#a11y-panel');
 const open = on => { panel.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
 btn.onclick = () => open(panel.hidden);
 document.addEventListener('pointerdown', e => { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) open(false); });
 document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { open(false); btn.focus(); } });

 // reading progress + back to top
 const bar = document.querySelector('.progress i'), up = document.querySelector('.totop');
 const scroll = () => {
  const h = document.documentElement.scrollHeight - innerHeight;
  bar.style.width = (h > 0 ? Math.min(100, scrollY / h * 100) : 0) + '%';
  up.hidden = scrollY < 700;
 };
 addEventListener('scroll', scroll, { passive: true }); scroll();
 up.onclick = () => { scrollTo({ top: 0 }); document.querySelector('#top')?.focus?.(); };

 // Contents: numbered links to every section
 function toc() {
  const heads = $$('.text h2');
  const nav = document.querySelector('.toc');
  if (!nav || heads.length < 3) return;
  nav.querySelector('ol').replaceChildren(...heads.map(h => {
   const li = document.createElement('li');
   const a = Object.assign(document.createElement('a'), { href: '#' + h.id, textContent: h.textContent.replace(/^\d+\.\s*/, '') });
   li.append(a);
   return li;
  }));
  nav.hidden = false;
 }

 if (lang === 'en') return toc();

 // other languages: the text blocks and labels come from legal-<lang>.json
 body.dataset.pending = '';
 fetch('/site/legal-' + lang + '.json?v=75')
  .then(r => r.json())
  .then(d => {
   $$('[data-h]').forEach(el => { const t = d.h[el.dataset.h]; if (t !== undefined) el.innerHTML = t; });
   $$('[data-ui]').forEach(el => { const t = d.ui[el.dataset.ui]; if (t !== undefined) el.textContent = t; });
   $$('[data-ui-label]').forEach(el => { const t = d.ui['l.' + el.dataset.uiLabel]; if (t !== undefined) el.setAttribute('aria-label', t); });
   const when = document.querySelector('time');
   if (when) when.textContent = new Date(when.dateTime + 'T00:00:00Z').toLocaleDateString(lang, { dateStyle: 'long', timeZone: 'UTC' });
   const head = document.querySelector('h1'), sum = document.querySelector('.short p');
   if (head) {
    document.title = head.textContent + ' | Gangio';
    const desc = (sum ? sum.textContent : '').replace(/<[^>]+>/g, '');
    document.querySelectorAll('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]').forEach(m => m.content = desc);
    document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]').forEach(m => m.content = document.title);
   }
  })
  .catch(() => {})
  .finally(() => { toc(); delete body.dataset.pending; });
})();
