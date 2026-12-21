(() => {
  const language = document.documentElement.lang;
  const selector = document.querySelector('#language');
  const tr = window['gangio'+language.toUpperCase()] || {};
  const translate = value => Object.hasOwn(tr,value) ? tr[value] : value;
  window.siteText = translate;
  if (language !== 'en') {
    const texts = document.createTreeWalker(document, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode;
      if (node.parentElement?.closest('style,script,svg,select')) continue;
      const key = node.data.trim().replace(/\s+/g,' ');
      if (Object.hasOwn(tr,key)) node.data = node.data.replace(node.data.trim(), () => tr[key]);
    }
    const heading = document.querySelector('.download .intro h1');
    if (heading && language === "tr") heading.innerHTML = '<span lang="en">Gangio</span> <br><em>her yerde</em>';
    const title = document.querySelector('.intro h1');
    if (title && language === 'tr' && document.body.classList.contains('home')) {
      title.innerHTML = 'Gang’in <em style="display:block;margin-left:0">burada.</em>';
    }
    if (title?.textContent.trim() === 'Genesis') title.lang = 'en';
    for (const attr of ['alt','aria-label','title']) {
      document.querySelectorAll('['+attr+']').forEach(el => el.setAttribute(attr,translate(el.getAttribute(attr))));
    }
    const description = document.querySelector('.intro p')?.textContent;
    for(const tag of document.querySelectorAll('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]'))
      tag.content = document.body.classList.contains('download') ? tr['Take your servers, messages and voice channels with you.'] : description || document.title;
    document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]').forEach(el => el.content = document.title);
  }
  const names = {en:'English',tr:'Türkçe',de:'Deutsch',pl:'Polski',ru:'Русский'};
  const list = document.querySelector('#language-list');
  const label = selector.querySelector('span');
  label.textContent = names[language];
  label.lang = language;
  function show(open,focus=false) {
    list.hidden = !open;
    selector.setAttribute('aria-expanded',String(open));
    if(focus) (open ? list.querySelector('[aria-current]') : selector).focus({preventScroll:true});
  }
  selector.onclick=()=>show(list.hidden,true);
  for(const [code,name] of Object.entries(names)){
    const item=document.createElement('button');
    item.type='button';
    item.lang=code;
    item.textContent=name;
    if(code===language) item.setAttribute('aria-current','true');
    item.onclick=()=>{show(false,true);if(code!==language)changeLanguage(code)};
    list.append(item);
  }
  const container=selector.parentElement;
  document.addEventListener('pointerdown',e=>{if(!container.contains(e.target))show(false)});
  container.addEventListener('focusout',e=>{if(!container.contains(e.relatedTarget))show(false)});
  container.addEventListener('keydown',e=>{
    if(e.key==='Escape') return show(false,true);
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    e.preventDefault();
    if(list.hidden)return show(true,true);
    const options=[...list.children],i=options.indexOf(document.activeElement);
    options[e.key==='Home'?0:e.key==='End'?options.length-1:(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length].focus();
  });
  function changeLanguage(lang) {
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
