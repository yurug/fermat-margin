// The French page is at the root: on a first visit, go to the browser's language, or to English if we do not have it.
if (!location.search && !document.referrer.startsWith(location.origin + '/')) {
  const ours = ['fr', 'en', 'de', 'es', 'it', 'pt', 'tr', 'ru', 'ar', 'zh', 'ja'];
  const code = navigator.languages.map((l) => l.slice(0, 2)).find((c) => ours.includes(c)) ?? 'en';
  if (code !== 'fr') {
    globalThis.leaving = true; // count.js: this is not a visit to the French page
    location.replace(`/${code}/${location.hash}`);
  }
}
