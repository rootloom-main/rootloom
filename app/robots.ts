import { MetadataRoute } from 'next';
import { SEO_SITE_URL } from '@/lib/seo/site-url';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = SEO_SITE_URL;

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/feeds/google-merchant', '/api/feed.xml'],
        disallow: ['/admin/', '/api/', '/account/', '/checkout/', '/sentry-test/'],
      },
      {
        userAgent: ['Googlebot', 'Googlebot-Image', 'Google-Extended'],
        allow: ['/', '/api/feeds/google-merchant', '/image-sitemap.xml', '/sitemap.xml'],
        disallow: ['/admin/', '/account/', '/checkout/'],
      },
    ],
    sitemap: [
      `${baseUrl}/sitemap.xml`,
      `${baseUrl}/image-sitemap.xml`,
    ],
  };
}
