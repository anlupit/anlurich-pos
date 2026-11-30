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
};

const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const priceOf = (p: Product) => {
  if (p.sellingPrice) return Number(p.sellingPrice);
  const cost = Number(p.costPrice || 0);
  const mark = Number(p.markupPercent || 50);
  return Math.ceil((cost * (1 + mark / 100)) / 100) * 100;
};

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);

  useEffect(() => {
    fetch('/api/records?table=products', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => setProducts(Array.isArray(rows) ? rows : []))
      .catch(() => setProducts([]));
  }, []);

  const list = products.filter((p) => {
    const text = `${p.partNumber || ''} ${p.barcode || ''} ${p.name || ''} ${p.brand || ''} ${p.description || ''}`.toLowerCase();
    return !query.trim() || text.includes(query.trim().toLowerCase());
  }).slice(0, 60);

  return (
    <div className="min-h-screen" style={{ background: '#f4f6fb' }}>
      <header className="bg-white px-4 py-3 shadow-sm text-center">
        <img src="/anlurich-logo.png" alt="Anlurich" className="h-16 mx-auto object-contain" />
        <div className="text-xs text-gray-500">Bosch bldg Sitio Muzon Puting Kahoy Silang Cavite 4118 (Near SM NUVALI)</div>
      </header>
      <div className="bg-orange-500 p-3">
        <input className="w-full rounded-full px-4 py-3" placeholder="Search part number, brand, or name" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="max-w-6xl mx-auto p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        {list.map((p) => (
          <button key={p.id} onClick={() => setSelected(p)} className="bg-white rounded-xl shadow p-3 text-left">
            <div className="h-28 bg-gray-100 rounded mb-2 flex items-center justify-center overflow-hidden">
              {p.photo ? <img src={p.photo} alt="" className="h-full object-contain" /> : <span className="text-3xl">🔧</span>}
            </div>
            <div className="text-sm font-bold line-clamp-2">{p.name || p.description || p.partNumber}</div>
            <div className="text-xs text-gray-500">{p.brand} · {p.partNumber}</div>
            <div className="text-orange-600 font-black mt-1">{money(priceOf(p))}</div>
          </button>
        ))}
        {list.length === 0 && <div className="col-span-full text-center text-gray-400 py-10">No parts found.</div>}
      </div>
      {selected && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-end md:items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-xl p-5 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="font-black text-lg">{selected.name || selected.partNumber}</div>
            <div className="text-sm text-gray-500">{selected.brand} · {selected.partNumber}</div>
            <div className="text-orange-600 text-2xl font-black my-2">{money(priceOf(selected))}</div>
            <p className="text-sm">{selected.description}</p>
            <a href="/booking" className="block text-center bg-orange-500 text-white py-3 rounded-xl font-bold mt-4">Inquire / Book</a>
            <button onClick={() => setSelected(null)} className="w-full mt-2 text-gray-500">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
