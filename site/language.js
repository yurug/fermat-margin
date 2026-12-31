// The French page is at the root: on a first visit, offer the browser's language instead.
if (!location.search && !document.referrer.startsWith(location.origin + '/')) {
  for (const l of navigator.languages) {
    const code = l.slice(0, 2);
    if (code === 'fr') break;
    if (!['en', 'de', 'es', 'it', 'pt', 'tr', 'ru', 'ar', 'zh', 'ja'].includes(code)) continue;
    location.replace(`/${code}/${location.hash}`);
    break;
  }
}
