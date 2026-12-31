import { serializeJsonLd } from '@/lib/utils/json-ld';
import { META_PIXEL_ID } from '@/lib/analytics/meta-pixel-id';
import type { Metadata } from 'next';
import './globals.css';
import { StoreShell } from '@/components/layout/store-shell';
import { SupabaseAuthProvider } from '@/components/auth/supabase-auth-provider';
import { CartProvider } from '@/components/providers/cart-provider';
import { WishlistProvider } from '@/components/providers/wishlist-provider';
import { Toaster } from '@/components/ui/sonner';
import { ServiceWorkerCleanup } from '@/components/utils/service-worker-cleanup';
import { SEO_SITE_URL } from '@/lib/seo/site-url';

export const metadata: Metadata = {
	metadataBase: new URL(SEO_SITE_URL),
	title: 'Root & Loom | Rooted in Vibes. Loomed for the Journey.',
	description: 'Sustainable streetwear with main character energy. Weaving Gen Z heritage into modern drip. Ethical, viral, and crafted for your aesthetic journey.',
	keywords: ['Aesthetic Streetwear', 'Sustainable Fashion Gen Z', 'Main Character Energy Clothes', 'Ethical Drip', 'Root & Loom Heritage', 'Viral Fashion 2026', 'Y2K Revival', 'Eco-conscious Luxury'],
	openGraph: {
		title: 'Root & Loom | Rooted in Vibes. Loomed for the Journey.',
		description: 'Sustainable streetwear with main character energy. Ethical drip for the contemporary journey.',
		url: SEO_SITE_URL,
		siteName: 'Root & Loom',
		images: [
			{
				url: '/og-image.jpg',
				width: 1200,
				height: 630,
				alt: 'Root & Loom - Sustainable Streetwear',
			},
		],
		locale: 'en_IN',
		type: 'website',
	},
	twitter: {
		card: 'summary_large_image',
		title: 'Root & Loom | Rooted in Vibes. Loomed for the Journey.',
		description: 'Sustainable streetwear with main character energy. Ethical drip for the contemporary journey.',
		images: ['/og-image.jpg'],
		creator: '@rootloom.in',
	},
	robots: {
		index: true,
		follow: true,
		googleBot: {
			index: true,
			follow: true,
			'max-video-preview': -1,
			'max-image-preview': 'large',
			'max-snippet': -1,
		},
	},
	alternates: {
		// Resolves to each page's own path; a fixed URL here would mark every page as a copy of the homepage.
		canonical: './',
	},
	manifest: '/manifest.json',
};

export const viewport = {
	themeColor: [
		{ media: '(prefers-color-scheme: light)', color: '#ffffff' },
		{ media: '(prefers-color-scheme: dark)', color: '#000000' },
	],
	width: 'device-width',
	initialScale: 1,
	maximumScale: 5,
	userScalable: true,
};

const jsonLd = {
	'@context': 'https://schema.org',
	'@type': 'Organization',
	name: 'Root & Loom',
	url: SEO_SITE_URL,
	logo: `${SEO_SITE_URL}/logo.png`,
	sameAs: [
		'https://instagram.com/rootloom.in',
		'https://facebook.com/share/1D1ZrHGpBb',
		'https://wa.me/919913555532',
	],
};

const localBusinessJsonLd = {
	'@context': 'https://schema.org',
	'@type': 'ClothingStore',
	name: 'Root & Loom',
	url: SEO_SITE_URL,
	logo: `${SEO_SITE_URL}/logo.png`,
	image: `${SEO_SITE_URL}/hero.png`,
	description: 'The premier online destination for aesthetic streetwear and sustainable fashion.',
	telephone: '+919913555532',
	address: {
		'@type': 'PostalAddress',
		streetAddress: 'Shri Ram Folding Works, Shri Ram Industries park-3, Shed 19 Near Vaishalinagar OPP Cozy Hotel Shahwadi, Narol',
		addressLocality: 'Ahmedabad',
		addressRegion: 'Gujarat',
		postalCode: '382405',
		addressCountry: 'IN',
	},
	geo: {
		'@type': 'GeoCoordinates',
		latitude: '22.9734',
		longitude: '72.5850',
	},
	openingHoursSpecification: [
		{
			'@type': 'OpeningHoursSpecification',
			dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
			opens: '09:00',
			closes: '19:00',
		},
	],
	priceRange: '₹₹',
};

const websiteJsonLd = {
	'@context': 'https://schema.org',
	'@type': 'WebSite',
	name: 'Root & Loom',
	url: SEO_SITE_URL,
	potentialAction: {
		'@type': 'SearchAction',
		target: `${SEO_SITE_URL}/shop?search={search_term_string}`,
		'query-input': 'required name=search_term_string',
	},
};

const GTM_ID = 'GTM-PLLMF8J2';

// GA4 is configured inside this GTM container, so do not add a separate gtag.js snippet.
const gtmScript = `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`;


// The Pixel is installed here, so do not add it again as a GTM tag.
const metaPixelScript = `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');`;

export default function RootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
				<script dangerouslySetInnerHTML={{ __html: gtmScript }} />
				<script dangerouslySetInnerHTML={{ __html: metaPixelScript }} />
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
				/>
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd) }}
				/>
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{ __html: serializeJsonLd(localBusinessJsonLd) }}
				/>
			</head>
			<body className="min-h-screen bg-background font-sans antialiased">
				<noscript>
					<iframe
						src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
						title="Google Tag Manager"
						height="0"
						width="0"
						style={{ display: 'none', visibility: 'hidden' }}
					/>
				</noscript>
				<noscript>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img
						src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
						alt=""
						height="1"
						width="1"
						style={{ display: 'none' }}
					/>
				</noscript>
				<ServiceWorkerCleanup />
				<SupabaseAuthProvider>
					<WishlistProvider>
						<CartProvider>
							<StoreShell>
								{children}
							</StoreShell>
							<Toaster position="top-center" />
						</CartProvider>
					</WishlistProvider>
				</SupabaseAuthProvider>
			</body>
		</html>
	);
}
