export type Product = {
  id: string;
  barcode?: string;
  partNumber: string;
  oemPartNumber?: string;
  brand?: string;
  name: string;
  description?: string;
  category?: string;
  position?: string;
  carMake?: string;
  carModel?: string;
  yearModel?: string;
  quantity?: number;
  location?: string;
  costPrice?: number;
  grossPrice?: number;
  discount1?: number;
  discount2?: number;
  discount3?: number;
  netPrice?: number;
  sellingPrice?: number;
  markupPercent?: number;
  bufferOrderQty?: number;
  reorderPointQty?: number;
  photoUrl?: string;
  featured?: boolean;
  onSale?: boolean;
  salePrice?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  weightKg?: number;
};

const defaultProducts: Product[] = [
  { id: '1', barcode: '123456789', partNumber: 'BRK-001', brand: 'GTX', name: 'Brake Pad Set', description: 'Front brake pads for Toyota Vios', category: 'Brake System', position: 'Front', yearModel: '2014-2020', costPrice: 1200, sellingPrice: 1850 },
  { id: '2', barcode: '223456789', partNumber: 'BRK-002', brand: 'GTX', name: 'Brake Disc', description: 'Front brake disc rotor', category: 'Brake System', position: 'Front', yearModel: '2014-2020', costPrice: 1600, sellingPrice: 2450 },
  { id: '3', barcode: '323456789', partNumber: 'OIL-5W30', brand: 'Castrol', name: 'Engine Oil 5W-30', description: 'Fully synthetic engine oil 4L', category: 'Oils & Fluids', costPrice: 650, sellingPrice: 980 },
  { id: '4', barcode: '423456789', partNumber: 'FLT-AIR-001', brand: 'GTX', name: 'Air Filter', description: 'Engine air filter element', category: 'Filters', position: 'Engine', yearModel: '2010-2018', costPrice: 250, sellingPrice: 420 },
  { id: '5', barcode: '523456789', partNumber: 'SUS-001', brand: 'KYB', name: 'Shock Absorber', description: 'Front left shock absorber', category: 'Suspension', position: 'Front Left', yearModel: '2015-2022', costPrice: 2100, sellingPrice: 3200 },
  { id: '6', barcode: '623456789', partNumber: 'BRK-003', brand: 'GTX', name: 'Brake Shoe', description: 'Rear brake shoe set', category: 'Brake System', position: 'Rear', yearModel: '2008-2015', costPrice: 620, sellingPrice: 980 },
];

let productCache: Product[] | null = null;
let productCacheTime = 0;
const CACHE_MS = 10 * 60 * 1000; // 10 minutes

export function loadProducts(): Product[] {
  if (typeof window === 'undefined') return defaultProducts;
  try {
    const raw = localStorage.getItem('anlurich-products');
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function loadProductsCached(): Promise<Product[]> {
  const now = Date.now();
  if (productCache && now - productCacheTime < CACHE_MS) return productCache;
  const local = loadProducts();
  if (local.length) {
    productCache = local;
    productCacheTime = now;
    return local;
  }
  // Fallback: fetch from cloud only if local is empty
  try {
    const res = await fetch('/api/data?key=anlurich-products', { cache: 'no-store' });
    if (res.ok) {
      const rows = await res.json();
      const value = rows?.[0]?.value;
      const list = typeof value === 'string' ? JSON.parse(value) : (Array.isArray(value) ? value : []);
      if (list.length) {
        localStorage.setItem('anlurich-products', JSON.stringify(list));
        productCache = list;
        productCacheTime = now;
        return list;
      }
    }
  } catch {}
  return local;
}

export async function saveProductCloud(product: Product) {
  const part = String(product.partNumber || '').trim();
  const name = String(product.name || '').trim();
  if (!part || !name) {
    console.warn('Blocked blank product save', product);
    return null;
  }
  const { quantity, photoUrl, ...rest } = product as any;
  const clean = { ...rest, partNumber: part, name, id: String(rest.id || part || Date.now()) };
  const res = await fetch('/api/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ table: 'products', row: clean }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) throw new Error(body.error || `Supabase save failed (${res.status})`);
  try {
    const local = loadProducts();
    const next = local.some((p) => p.id === clean.id) ? local.map((p) => p.id === clean.id ? clean : p) : [...local, clean];
    localStorage.setItem('anlurich-products', JSON.stringify(next));
  } catch {}
  return clean;
}

export async function saveProducts(products: Product[]) {
  const clean = products.map(({ quantity, ...p }) => p);
  localStorage.setItem('anlurich-products', JSON.stringify(clean));
  for (const p of clean) {
    const res = await fetch('/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table: 'products', row: p }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.ok === false) throw new Error(body.error || 'Supabase did not save the product');
  }
  return true;
}

export async function deleteProduct(id: string) {
  const res = await fetch('/api/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ table: 'products', deleteId: id }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) throw new Error(data?.error || 'Product delete failed');
  return true;
}

export async function loadProductsCloud(): Promise<Product[]> {
  try {
    const res = await fetch('/api/records?table=products', { cache: 'no-store' });
    if (!res.ok) return loadProducts();
    const rows = await res.json();
    if (Array.isArray(rows)) return rows;
  } catch {}
  return loadProducts();
}

export async function upsertCatalogFromSale(lines: any[]) {
  const products = await loadProductsCloud();
  let added = 0;
  let updated = 0;
  const changed: Product[] = [];
  for (const l of lines) {
    const part = String(l.partNumber || '').trim();
    if (!part) continue;
    const rawBarcode = String(l.barcode || '').trim();
    const barcode = rawBarcode && rawBarcode.toLowerCase() !== part.toLowerCase() ? rawBarcode : '';
    const existing = products.find((p) =>
      String(p.partNumber || '').toLowerCase() === part.toLowerCase() ||
      (barcode && String(p.barcode || '').toLowerCase() === barcode.toLowerCase())
    );
    if (existing) {
      let changedThis = false;
      if (barcode && !existing.barcode) {
        existing.barcode = barcode;
        changedThis = true;
      }
      if (l.brand && !existing.brand) { existing.brand = l.brand; changedThis = true; }
      if (l.description && !existing.description) { existing.description = l.description; changedThis = true; }
      if (changedThis) {
        changed.push(existing);
        updated += 1;
      }
      continue;
    }
    const selling = Number(l.price) > 0 ? Math.round(Number(l.price) * 100) / 100 : undefined;
    const item: Product = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      partNumber: part,
      barcode: barcode || undefined,
      brand: l.brand || undefined,
      name: l.description || part,
      description: l.description || undefined,
      sellingPrice: selling,
    };
    products.push(item);
    changed.push(item);
    added += 1;
  }
  for (const p of changed) {
    await saveProductCloud(p);
  }
  return { added, updated };
}

export async function upsertCatalogFromInvoice(lines: any[]) {
  const products = await loadProductsCloud();
  let added = 0;
  let updated = 0;
  const changed: Product[] = [];
  for (const l of lines) {
    const part = String(l.partNumber || '').trim();
    if (!part) continue;
    const rawBarcode = String(l.barcode || '').trim();
    const barcode = rawBarcode && rawBarcode.toLowerCase() !== part.toLowerCase() ? rawBarcode : '';
    const existing = products.find((p) =>
      String(p.partNumber || '').toLowerCase() === part.toLowerCase() ||
      (barcode && String(p.barcode || '').toLowerCase() === barcode.toLowerCase())
    );
    const cost = Number(l.netPrice || l.price || 0);
    const selling = cost > 0 ? Math.ceil((cost * 1.5) / 100) * 100 : undefined;
    if (existing) {
      if (l.brand) existing.brand = l.brand;
      if (l.description) existing.description = l.description;
      if (l.productName) existing.name = l.productName;
      else if (!existing.name) existing.name = part;
      if (barcode) existing.barcode = barcode;
      if (cost > 0) existing.costPrice = Math.round(cost * 100) / 100;
      if (l.grossPrice) existing.grossPrice = Math.round(Number(l.grossPrice) * 100) / 100;
      if (l.discount1 != null) existing.discount1 = Number(l.discount1) || 0;
      if (l.discount2 != null) existing.discount2 = Number(l.discount2) || 0;
      if (l.discount3 != null) existing.discount3 = Number(l.discount3) || 0;
      if (l.netPrice) existing.netPrice = Math.round(Number(l.netPrice) * 100) / 100;
      if (selling) existing.sellingPrice = selling;
      changed.push(existing);
      updated += 1;
    } else {
      const item: Product = {
        id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
        partNumber: part,
        barcode: barcode || undefined,
        brand: l.brand || undefined,
        name: l.productName || part,
        description: l.description || undefined,
        costPrice: cost > 0 ? Math.round(cost * 100) / 100 : undefined,
        grossPrice: l.grossPrice ? Math.round(Number(l.grossPrice) * 100) / 100 : undefined,
        discount1: l.discount1 != null ? Number(l.discount1) || 0 : undefined,
        discount2: l.discount2 != null ? Number(l.discount2) || 0 : undefined,
        discount3: l.discount3 != null ? Number(l.discount3) || 0 : undefined,
        netPrice: l.netPrice ? Math.round(Number(l.netPrice) * 100) / 100 : undefined,
        sellingPrice: selling,
      };
      products.push(item);
      changed.push(item);
      added += 1;
    }
  }
  for (const p of changed) {
    await saveProductCloud(p);
  }
  return { added, updated };
}
