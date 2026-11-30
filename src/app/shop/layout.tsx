import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Anlurich Auto Parts | Search Parts Near SM NUVALI',
  description: 'Search automotive parts by part number, brand, or name. Anlurich Auto Parts, Bosch bldg Sitio Muzon Puting Kahoy Silang Cavite 4118, near SM NUVALI.',
  openGraph: {
    title: 'Anlurich Auto Parts',
    description: 'Quality auto parts near SM NUVALI. Search by part number, brand, or name.',
  },
};

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return children;
}
