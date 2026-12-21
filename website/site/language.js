(() => {
  const language = document.documentElement.lang;
  const selector = document.querySelector('#language');
  const tr = window.gangioTR;
  const translate = value => language === 'tr' && Object.hasOwn(tr,value) ? tr[value] : value;
  window.siteText = translate;
  if (language === 'tr') {
    const texts = document.createTreeWalker(document, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode;
      if (node.parentElement?.closest('style,script,svg,select')) continue;
      const key = node.data.trim().replace(/\s+/g,' ');
      if (Object.hasOwn(tr,key)) node.data = node.data.replace(node.data.trim(), () => tr[key]);
    }
    const heading = document.querySelector('.download .intro h1');
    if (heading) heading.innerHTML = '<span lang="en">Gangio</span> <br><em>her yerde</em>';
    const title = document.querySelector('.intro h1');
    if (title?.textContent.trim() === 'Genesis') title.lang = 'en';
    for (const attr of ['alt','aria-label','title']) {
      document.querySelectorAll('['+attr+']').forEach(el => el.setAttribute(attr,translate(el.getAttribute(attr))));
    }
    const description = document.querySelector('.intro p')?.textContent;
    for(const tag of document.querySelectorAll('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]'))
      tag.content = document.body.classList.contains('download') ? tr['Take your servers, messages and voice channels with you.'] : description || document.title;
    document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]').forEach(el => el.content = document.title);
  }
  selector.value = language;
  selector.onchange = () => {
    const lang = selector.value;
    try { localStorage.setItem('gangio.site.language',lang); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('lang',lang);
    const change = () => location.replace(url.href);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) change();
    else {
      document.body.animate([{opacity:1},{opacity:.25,transform:'translateY(-3px)'}],{duration:140,fill:'forwards'}).finished.then(change,change);
    }
  };
})();
