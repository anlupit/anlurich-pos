'use client';

import { useEffect, useState } from 'react';

type Product = {
  id: string;
  partNumber?: string;
  barcode?: string;
  name?: string;
  brand?: string;
  description?: string;
  costPrice?: number;
  markupPercent?: number;
  sellingPrice?: number;
  photo?: string;
  featured?: boolean;
  onSale?: boolean;
  salePrice?: number;
};

const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const priceOf = (p: Product) => {
  if (p.sellingPrice) return Number(p.sellingPrice);
  const cost = Number(p.costPrice || 0);
  const mark = Number(p.markupPercent || 50);
  return Math.ceil((cost * (1 + mark / 100)) / 100) * 100;
};

function Card({ p, views }: { p: Product; views?: number }) {
  return (
    <a href={`/shop/${p.id}`} className="bg-white rounded-xl shadow p-3 text-left block relative">
      {views ? <span className="absolute top-2 right-2 bg-black/70 text-white text-xs px-1.5 py-0.5 rounded">{views} viewed</span> : null}
      <div className="aspect-square bg-gray-100 rounded mb-2 flex items-center justify-center overflow-hidden">{p.photo ? <img src={p.photo} alt="" className="w-full h-full object-contain" /> : '🔧'}</div>
      <div className="text-sm font-bold line-clamp-2">{p.name || p.description || p.partNumber}</div>
      <div className="text-xs text-gray-500">{p.brand} · {p.partNumber}</div>
      <div className="text-orange-600 font-black mt-1">{p.onSale && p.salePrice ? money(p.salePrice) : money(priceOf(p))}</div>
    </a>
  );
}

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [viewCounts, setViewCounts] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetch('/api/records?table=products', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => setProducts(Array.isArray(rows) ? rows : []))
      .catch(() => setProducts([]));
    fetch('/api/records?table=product_images', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => {
        const map: Record<string, string> = {};
        (Array.isArray(rows) ? rows : []).forEach((row: any) => {
          const key = String(row.partNumber || row.id || '').toLowerCase();
          if (key && (row.thumb || row.zoom)) map[key] = row.thumb || row.zoom;
        });
        setPhotos(map);
      })
      .catch(() => setPhotos({}));
    fetch('/api/records?table=product_views', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => {
        const counts: Record<string, number> = {};
        (Array.isArray(rows) ? rows : []).forEach((row: any) => { if (row.productId) counts[row.productId] = (counts[row.productId] || 0) + 1; });
        setViewCounts(counts);
      })
      .catch(() => {});
  }, []);

  const withPhoto = (list: Product[]) => list.map((p) => ({ ...p, photo: p.photo || photos[String(p.partNumber || '').toLowerCase()] || photos[String(p.id || '').toLowerCase()] }));
  const featured = withPhoto(products.filter((p) => p.featured).slice(0, 6));
  const onSale = withPhoto(products.filter((p) => p.onSale).slice(0, 6));
  const newest = withPhoto([...products].slice(-6).reverse());
  const words = query.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const results = words.length
    ? withPhoto(products.filter((p) => {
        const text = `${p.brand || ''} ${p.name || ''} ${p.description || ''} ${p.partNumber || ''} ${p.barcode || ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
        return words.every((w) => text.includes(w));
      }).slice(0, 24))
    : [];

  return (
    <div className="min-h-screen" style={{ background: '#f4f6fb' }}>
      <header className="px-4 py-4 text-center" style={{ background: 'linear-gradient(90deg,#2563eb,#7c3aed)' }}>
        <div className="flex items-center justify-center gap-4">
          <img src="/a-logo.png" alt="A" className="h-28 object-contain" />
          <div className="text-left text-white">
            <img src="/anlurich-text.png" alt="Anlurich" className="h-14 object-contain" />
            <div className="text-lg mt-1">Bosch Bldg Sitio Muzon Brgy Puting Kahoy</div>
            <div className="text-lg">Silang Cavite 4118 Near SM NUVALI</div>
          </div>
        </div>
      </header>
      <div className="relative z-10 px-4 py-3" style={{ background: 'linear-gradient(90deg,#2563eb,#7c3aed)' }}>
        <div className="relative max-w-4xl mx-auto">
          <input className="w-full rounded-full px-5 py-3 pr-36 text-lg" placeholder="Search brand, product name, or description" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="absolute right-1 top-1 bottom-1 px-5 rounded-full text-white font-bold" style={{ background: 'linear-gradient(90deg,#2563eb,#7c3aed)' }}>🔍 Search</button>
        </div>
      </div>
      <div className="max-w-6xl mx-auto p-4 relative">
        <div className="relative z-10">
          {results.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
              {results.map((p) => <Card key={p.id} p={p} views={viewCounts[p.id]} />)}
            </div>
          )}
          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <section className="bg-white rounded-2xl p-4 shadow">
              <h2 className="font-black text-blue-900 mb-3">FEATURED PRODUCTS</h2>
              <div className="grid grid-cols-2 gap-2">{featured.map((p) => <Card key={p.id} p={p} views={viewCounts[p.id]} />)}</div>
              {featured.length === 0 && <p className="text-gray-400 text-sm">Tick Featured in Product Catalog.</p>}
            </section>
            <section className="bg-white rounded-2xl p-4 shadow">
              <h2 className="font-black text-blue-900 mb-3">PRODUCTS ON SALE</h2>
              <div className="grid grid-cols-2 gap-2">{onSale.map((p) => <Card key={p.id} p={p} views={viewCounts[p.id]} />)}</div>
              {onSale.length === 0 && <p className="text-gray-400 text-sm">Tick On Sale in Product Catalog.</p>}
            </section>
          </div>
          <section className="bg-gradient-to-r from-blue-900 to-purple-600 rounded-2xl p-4 text-white">
            <h2 className="font-black mb-3">NEW ARRIVED PRODUCTS</h2>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">{newest.map((p) => <Card key={p.id} p={p} views={viewCounts[p.id]} />)}</div>
          </section>
        </div>
      </div>
    </div>
  );
}
