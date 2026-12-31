// The page's language comes from <html lang>. Outside a browser (tests), it is French.
const page = globalThis.document?.documentElement.lang ?? 'fr';
export const localeOf = (language) => (language === 'ar' ? 'ar-u-nu-latn' : language); // digits as in the rest of the page
export const lang = localeOf(page);
export const t = (await import(`./messages/${page}.js`)).default;
