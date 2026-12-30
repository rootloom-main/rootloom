/**
 * The address the site is actually served from: rootloom.in redirects to www.
 * Search engines need sitemaps and canonical links to use it, so it is fixed here
 * rather than read from NEXT_PUBLIC_SITE_URL, which other features rely on.
 */
export const SEO_SITE_URL = 'https://www.rootloom.in';
