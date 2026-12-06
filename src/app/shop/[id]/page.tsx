import { Metadata } from 'next';
import Link from 'next/link';

type Product = {
  id: string;
  partNumber?: string;
  name?: string;
  brand?: string;
  description?: string;
  sellingPrice?: number;
  costPrice?: number;
  markupPercent?: number;
  photo?: string;
};

async function loadProducts(): Promise<Product[]> {
  try {
    const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://new.anlurichopc.com';
    const res = await fetch(`${base}/api/records?table=products`, { cache: 'no-store' });
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function loadPhotos(partNumber?: string): Promise<string[]> {
  if (!partNumber) return [];
  try {
    const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://new.anlurichopc.com';
    const res = await fetch(`${base}/api/records?table=product_images`, { cache: 'no-store' });
    const rows = await res.json();
    const key = partNumber.toLowerCase();
    return (Array.isArray(rows) ? rows : [])
      .filter((r: any) => String(r.partNumber || '').toLowerCase() === key)
      .sort((a: any, b: any) => Number(a.slot || 1) - Number(b.slot || 1))
      .map((r: any) => r.zoom || r.thumb)
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const products = await loadProducts();
  const product = products.find((p) => p.id === id);
  const title = product ? `${product.partNumber || ''} ${product.brand || ''} ${product.name || ''}`.trim() : 'Auto Part';
  return {
    title: `${title} | Anlurich Auto Parts`,
    description: product?.description || `${title} available at Anlurich Auto Parts near SM NUVALI, Silang Cavite.`,
  };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const products = await loadProducts();
  const product = products.find((p) => p.id === id);
  if (!product) return <div className="p-6">Part not found. <Link href="/shop">Back to shop</Link></div>;
  const price = product.sellingPrice || Math.ceil((Number(product.costPrice || 0) * (1 + Number(product.markupPercent || 50) / 100)) / 100) * 100;
  const photos = await loadPhotos(product.partNumber);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `${product.partNumber || ''} ${product.name || product.description || ''}`.trim(),
    brand: product.brand,
    description: product.description,
    sku: product.partNumber,
    offers: { '@type': 'Offer', priceCurrency: 'PHP', price, availability: 'https://schema.org/InStock' },
  };
  return (
    <div className="min-h-screen p-4 max-w-xl mx-auto">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Link href="/shop" className="text-blue-700">← Back to shop</Link>
      {photos.length > 0 && <div className="grid grid-cols-3 gap-2 mt-3">{photos.map((src, i) => <img key={i} src={src} alt="" className="w-full h-32 object-contain bg-gray-50 rounded" />)}</div>}
      <h1 className="text-2xl font-black mt-3">{product.name || product.partNumber}</h1>
      <div className="text-gray-500">{product.brand} · {product.partNumber}</div>
      <div className="text-orange-600 text-3xl font-black my-3">₱{price.toLocaleString()}</div>
      {views > 0 && <div className="text-sm text-gray-500 mb-2">{views} viewed</div>}
      <p>{product.description}</p>
      {(product.lengthCm || product.widthCm || product.heightCm || product.weightKg) && (
        <div className="mt-3 text-sm text-gray-700">
          {product.lengthCm ? `Length: ${product.lengthCm} cm` : ''} {product.widthCm ? `· Width: ${product.widthCm} cm` : ''} {product.heightCm ? `· Height: ${product.heightCm} cm` : ''} {product.weightKg ? `· Weight: ${product.weightKg} kg` : ''}
        </div>
      )}
      <div className="mt-4 text-sm text-gray-600">Anlurich Auto Parts · Bosch bldg Sitio Muzon Puting Kahoy Silang Cavite 4118 (Near SM NUVALI)</div>
    </div>
  );
}
