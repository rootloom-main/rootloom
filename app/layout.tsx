import { serializeJsonLd } from '@/lib/utils/json-ld';
import type { Metadata } from 'next';
import './globals.css';
import { StoreShell } from '@/components/layout/store-shell';
import { SupabaseAuthProvider } from '@/components/auth/supabase-auth-provider';
import { CartProvider } from '@/components/providers/cart-provider';
import { WishlistProvider } from '@/components/providers/wishlist-provider';
import { Toaster } from '@/components/ui/sonner';
import { ServiceWorkerCleanup } from '@/components/utils/service-worker-cleanup';

export const metadata: Metadata = {
	metadataBase: new URL('https://rootloom.in'),
	title: 'Root & Loom | Rooted in Vibes. Loomed for the Journey.',
	description: 'Sustainable streetwear with main character energy. Weaving Gen Z heritage into modern drip. Ethical, viral, and crafted for your aesthetic journey.',
	keywords: ['Aesthetic Streetwear', 'Sustainable Fashion Gen Z', 'Main Character Energy Clothes', 'Ethical Drip', 'Root & Loom Heritage', 'Viral Fashion 2026', 'Y2K Revival', 'Eco-conscious Luxury'],
	openGraph: {
		title: 'Root & Loom | Rooted in Vibes. Loomed for the Journey.',
		description: 'Sustainable streetwear with main character energy. Ethical drip for the contemporary journey.',
		url: 'https://rootloom.in',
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
		canonical: 'https://rootloom.in',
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
	url: 'https://rootloom.in',
	logo: 'https://rootloom.in/logo.png',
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
	url: 'https://rootloom.in',
	logo: 'https://rootloom.in/logo.png',
	image: 'https://rootloom.in/hero.png',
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
	url: 'https://rootloom.in',
	potentialAction: {
		'@type': 'SearchAction',
		target: 'https://rootloom.in/shop?search={search_term_string}',
		'query-input': 'required name=search_term_string',
	},
};

export default function RootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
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
