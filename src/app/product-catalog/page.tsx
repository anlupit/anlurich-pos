'use client';

import { useState, useEffect, useRef } from 'react';
import { loadProducts, saveProducts, saveProductCloud, deleteProduct, loadProductsCloud, Product } from '../../lib/products';
import { searchInvoicesCloud } from '../../lib/branchData';

function code128(value: string) {
  const patterns = '11011001100,11001101100,11001100110,10010011000,10010001100,10001001100,10011001000,10011000100,10001100100,11001001000'.split(',');
  const digits = value.replace(/[^0-9A-Za-z]/g, '').slice(0, 18) || '0';
  let bits = '11010010000';
  digits.split('').forEach((ch, i) => { bits += patterns[(ch.charCodeAt(0) + i) % patterns.length]; });
  bits += '1100011101011';
  return bits.split('').map((b, i) => b === '1' ? `<rect x="${i}" y="0" width="1" height="20"/>` : '').join('');
}

export default function ProductCatalogPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState({
    barcode: '', partNumber: '', oemPartNumber: '', brand: '', name: '',
    description: '', category: '', position: '', carMake: '', carModel: '',
    yearModel: '', costPrice: '', grossPrice: '', discount1: '', discount2: '', discount3: '', netPrice: '', markupPercent: '50', sellingPrice: '', reorderPointQty: '0',
    lengthCm: '', widthCm: '', heightCm: '', weightKg: '',
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [uploadStatus, setUploadStatus] = useState('');
  const [findPart, setFindPart] = useState('');
  const [findBrand, setFindBrand] = useState('');
  const [findName, setFindName] = useState('');
  const [findDesc, setFindDesc] = useState('');
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [nameOpen, setNameOpen] = useState(false);
  const [makeOpen, setMakeOpen] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/records?table=product_images', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => {
        const map: Record<string, string> = {};
        (Array.isArray(rows) ? rows : []).forEach((row: any) => {
          if (row.partNumber && row.thumb) {
            map[String(row.partNumber).toLowerCase()] = row.thumb;
            if (row.zoom) map[`${String(row.partNumber).toLowerCase()}-zoom`] = row.zoom;
          }
        });
        setPhotos(map);
      })
      .catch(() => {});
  }, []);

  const compress = (file: File, max: number, targetKb: number) => new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      let quality = 0.82;
      let out = canvas.toDataURL('image/jpeg', quality);
      while (out.length > targetKb * 1024 * 1.37 && quality > 0.42) {
        quality = Math.round((quality - 0.06) * 100) / 100;
        out = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(out);
    };
    img.onerror = () => reject(new Error('Cannot read this image. Use JPG, PNG, or WEBP.'));
    img.src = URL.createObjectURL(file);
  });

  const savePhoto = async (partNumber: string, file: File, slot = 1) => {
    if (!file.type.startsWith('image/')) return alert('Please choose an image file.');
    try {
      const [thumb, zoomImg] = await Promise.all([compress(file, 120, 12), compress(file, 480, 60)]);
      const part = partNumber.trim();
      const key = `${part.toLowerCase()}-${slot}`;
      await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'product_images', row: { id: key, partNumber: part, slot, thumb, zoom: zoomImg, format: 'jpeg' } }),
      });
      setPhotos((prev) => ({ ...prev, [key]: thumb, [`${key}-zoom`]: zoomImg, [part.toLowerCase()]: prev[part.toLowerCase()] || thumb }));
    } catch (err: any) {
      alert(err?.message || 'Image could not be converted.');
    }
  };

  const reload = async () => {
    const rows = await loadProductsCloud().catch(() => []);
    if (Array.isArray(rows) && rows.length) setProducts(rows);
  };

  const sellingFromMarkup = (cost: string, markup: string) => {
    const c = parseFloat(cost);
    const m = parseFloat(markup);
    if (!c || isNaN(c) || isNaN(m)) return '';
    const raw = c * (1 + m / 100);
    return String(Math.ceil(raw / 10) * 10);
  };

  const costFromGross = (gross: string, d1: string, d2: string, d3: string) => {
    const g = parseFloat(gross);
    if (!g || isNaN(g)) return '';
    let cost = g;
    for (const d of [d1, d2, d3]) {
      const pct = parseFloat(d);
      if (pct && !isNaN(pct)) cost = cost * (1 - pct / 100);
    }
    return cost.toFixed(2);
  };

  const saveProduct = async () => {
    if (!form.partNumber.trim() || !form.name.trim()) return alert('Part Number and Name are required');
    const data: Product = {
      id: editingId || Date.now().toString(),
      barcode: form.barcode.trim() || undefined,
      partNumber: form.partNumber.trim(),
      oemPartNumber: form.oemPartNumber.trim() || undefined,
      brand: form.brand.trim() || undefined,
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      category: form.category || undefined,
      position: form.position || undefined,
      carMake: form.carMake || undefined,
      carModel: form.carModel || undefined,
      yearModel: form.yearModel || undefined,
      costPrice: form.costPrice ? parseFloat(form.costPrice) : undefined,
      grossPrice: form.grossPrice ? parseFloat(form.grossPrice) : undefined,
      discount1: form.discount1 ? parseFloat(form.discount1) : undefined,
      discount2: form.discount2 ? parseFloat(form.discount2) : undefined,
      discount3: form.discount3 ? parseFloat(form.discount3) : undefined,
      netPrice: form.netPrice ? parseFloat(form.netPrice) : undefined,
      markupPercent: form.markupPercent ? parseFloat(form.markupPercent) : undefined,
      sellingPrice: sellingFromMarkup(form.costPrice, form.markupPercent) ? parseFloat(sellingFromMarkup(form.costPrice, form.markupPercent)) : undefined,
      bufferOrderQty: form.bufferOrderQty ? parseFloat(form.bufferOrderQty) : 0,
      featured: !!form.featured,
      onSale: !!form.onSale,
      salePrice: form.onSale && form.salePrice ? parseFloat(form.salePrice) : undefined,
      lengthCm: form.lengthCm ? parseFloat(form.lengthCm) : undefined,
      widthCm: form.widthCm ? parseFloat(form.widthCm) : undefined,
      heightCm: form.heightCm ? parseFloat(form.heightCm) : undefined,
      weightKg: form.weightKg ? parseFloat(form.weightKg) : undefined,
    };
    const updated = products.map((p) => (p.id === data.id || String(p.partNumber || '').trim().toLowerCase() === data.partNumber.toLowerCase() ? data : p));
    const next = updated.some((p) => p.id === data.id) ? updated : [...updated, data];
    const emptyForm = { barcode: '', partNumber: '', oemPartNumber: '', brand: '', name: '', description: '', category: '', position: '', carMake: '', carModel: '', yearModel: '', costPrice: '', grossPrice: '', discount1: '', discount2: '', discount3: '', netPrice: '', markupPercent: '50', sellingPrice: '', bufferOrderQty: '0' };
    setProducts(next);
    setForm(emptyForm);
    setEditingId(null);
    try {
      await saveProductCloud(data);
      alert('Product saved. List was not reloaded. Click Search to refresh.');
    } catch (err: any) {
      alert(`Supabase did not save.\n\n${err?.message || 'Check DATABASE_URL in Vercel.'}`);
    }
  };

  const startEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      barcode: p.barcode || '',
      partNumber: p.partNumber,
      oemPartNumber: p.oemPartNumber || '',
      brand: p.brand || '',
      name: p.name,
      description: p.description || '',
      category: p.category || '',
      position: p.position || '',
      carMake: p.carMake || '',
      carModel: p.carModel || '',
      yearModel: p.yearModel || '',
      costPrice: costFromGross(
        p.grossPrice != null ? String(p.grossPrice) : '',
        p.discount1 != null ? String(p.discount1) : '',
        p.discount2 != null ? String(p.discount2) : '',
        p.discount3 != null ? String(p.discount3) : ''
      ) || (p.costPrice != null ? Number(p.costPrice).toFixed(2) : ''),
      grossPrice: p.grossPrice != null ? Number(p.grossPrice).toFixed(2) : '',
      discount1: p.discount1 != null ? String(p.discount1) : '',
      discount2: p.discount2 != null ? String(p.discount2) : '',
      discount3: p.discount3 != null ? String(p.discount3) : '',
      netPrice: p.netPrice != null ? Number(p.netPrice).toFixed(2) : '',
      markupPercent: p.markupPercent != null ? String(p.markupPercent) : '50',
      sellingPrice: p.sellingPrice != null ? Number(p.sellingPrice).toFixed(2) : '',
      bufferOrderQty: p.bufferOrderQty != null ? String(p.bufferOrderQty) : '0',
      featured: !!(p as any).featured,
      onSale: !!(p as any).onSale,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeOne = async (id: string) => {
    if (!confirm('Delete this product from the catalog?')) return;
    const updated = products.filter((p) => p.id !== id);
    setProducts(updated);
    setSelected(selected.filter((x) => x !== id));
    try {
      await deleteProduct(id);
      localStorage.setItem('anlurich-products', JSON.stringify(updated));
    } catch { alert('Deleted here, but Supabase did not save.'); }
    if (editingId === id) setEditingId(null);
  };

  const deleteSelected = async () => {
    if (!selected.length) return alert('Select products first');
    if (!confirm(`Delete ${selected.length} selected products?`)) return;
    const updated = products.filter((p) => !selected.includes(p.id));
    setProducts(updated);
    setSelected([]);
    try {
      await Promise.all(selected.map((id) => deleteProduct(id)));
      localStorage.setItem('anlurich-products', JSON.stringify(updated));
    } catch { alert('Deleted here, but Supabase did not save.'); }
  };

  const cleanBarcodes = async () => {
    const cleaned = products.map((p) => {
      const part = String(p.partNumber || '').trim().toLowerCase();
      const barcode = String(p.barcode || '').trim();
      if (barcode && barcode.toLowerCase() === part) return { ...p, barcode: '' };
      return p;
    });
    const changed = cleaned.filter((p, i) => String(p.barcode || '') !== String(products[i]?.barcode || '')).length;
    if (!changed) return alert('No barcodes match a part number.');
    if (!confirm(`Clear ${changed} barcodes that are the same as the part number?`)) return;
    setProducts(cleaned);
    try { await saveProducts(cleaned); alert(`Cleared ${changed} barcodes.`); }
    catch { alert('Cleared here, but Supabase did not save.'); }
  };

  const deleteAll = async () => {
    const pin = prompt('Enter passcode to delete ALL product records');
    if (pin !== 'Guitat88!') { alert('Wrong passcode. Nothing was deleted.'); return; }
    if (!confirm('Delete ALL product records from the Neon database? This cannot be undone.')) return;
    try {
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'products', action: 'deleteAllProducts' }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.ok === false) throw new Error(body.error || 'Delete failed');
      setProducts([]);
      setSelected([]);
      localStorage.setItem('anlurich-products', JSON.stringify([]));
      alert(`Deleted ${body.deleted || 0} product records from the Neon database.`);
    } catch (e: any) {
      alert('Could not delete from the server. ' + (e?.message || 'Check the connection.'));
    }
  };

  const handleExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const XLSX = await import('xlsx');
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows: any[] = XLSX.utils.sheet_to_json(sheet);
    const num = (row: any, names: string[]) => {
      const keys = Object.keys(row);
      const want = names.map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, ''));
      const key = keys.find((k) => want.includes(k.toLowerCase().replace(/[^a-z0-9]/g, '')));
      if (!key || row[key] == null || row[key] === '') return undefined;
      const n = parseFloat(String(row[key]).replace(/[^0-9.]/g, ''));
      return isNaN(n) ? undefined : Number(n.toFixed(2));
    };
    const text = (row: any, names: string[]) => {
      const keys = Object.keys(row);
      const want = names.map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, ''));
      const key = keys.find((k) => want.includes(k.toLowerCase().replace(/[^a-z0-9]/g, '')));
      return key ? String(row[key] ?? '').trim() : '';
    };
    const newProducts: Product[] = rows.map((r, i) => {
      const costPrice = num(r, ['Cost Price', 'Cost', 'costPrice', 'CostPrice']);
      const markupPercent = num(r, ['Mark Up %', 'Markup', 'Mark Up', 'markupPercent']) ?? 50;
      const sellingPrice = costPrice ? Math.ceil((costPrice * (1 + markupPercent / 100)) / 10) * 10 : undefined;
      return {
      id: Date.now().toString() + i,
      partNumber: text(r, ['Part Number', 'partNumber', 'Part No']),
      name: text(r, ['Name', 'Product Name', 'name']),
      barcode: text(r, ['Barcode']) || undefined,
      oemPartNumber: text(r, ['OEM Part Number', 'oemPartNumber']) || undefined,
      brand: text(r, ['Brand']) || undefined,
      description: text(r, ['Description']) || undefined,
      category: text(r, ['Category']) || undefined,
      position: text(r, ['Position']) || undefined,
      carMake: text(r, ['Car Make', 'carMake']) || undefined,
      carModel: text(r, ['Car Model', 'carModel']) || undefined,
      yearModel: text(r, ['Year Model', 'yearModel']) || undefined,
      costPrice,
      grossPrice: num(r, ['Gross Price', 'grossPrice', 'Gross']),
      discount1: num(r, ['Discount 1', 'Discount1', 'discount1', 'Disc 1']),
      discount2: num(r, ['Discount 2', 'Discount2', 'discount2', 'Disc 2']),
      discount3: num(r, ['Discount 3', 'Discount3', 'discount3', 'Disc 3']),
      netPrice: num(r, ['Net Price', 'netPrice', 'Net']),
      markupPercent,
      sellingPrice,
    }; }).filter((p) => p.partNumber && p.name);
    if (newProducts.length === 0) return alert('No valid rows. Need Part Number and Name columns.');
    setUploadStatus(`Saving ${newProducts.length} rows to Supabase...`);
    try {
      const uploadRows = newProducts.map((p) => ({ ...p, id: `${p.partNumber}-${p.brand || ''}`.slice(0, 120) }));
      const res = await fetch('/api/products-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: uploadRows }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.ok === false) throw new Error(body.error || 'Supabase did not save the upload.');
      const existing = products;
      const byKey = new Map(existing.map((p) => [`${String(p.partNumber || '').toLowerCase()}|${String(p.brand || '').toLowerCase()}`, p]));
      uploadRows.forEach((row) => byKey.set(`${row.partNumber.toLowerCase()}|${String(row.brand || '').toLowerCase()}`, row));
      const merged = Array.from(byKey.values());
      setProducts(merged);
      localStorage.setItem('anlurich-products', JSON.stringify(merged));
      setUploadStatus(`Done. Saved ${body.saved || uploadRows.length} products.`);
      alert(`Done. Saved ${body.saved || uploadRows.length} products to Supabase.`);
    } catch (err: any) {
      setUploadStatus('Upload failed.');
      alert(`Upload failed.\n\n${err?.message || 'Check DATABASE_URL in Vercel.'}`);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const makeBarcode = (part: string) => {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `${day}${part.replace(/[^A-Za-z0-9]/g, '').slice(0, 12)}`;
  };

  const printLabels = (labels: { part: string; code: string }[]) => {
    const html = `<!doctype html><html><head><title>Barcode Labels</title>
      <style>
        @page { size: 4in 6in; margin: 2mm; }
        body { margin: 0; font-family: Arial, sans-serif; }
        .sheet { width: 4in; }
        .row { display: flex; gap: 5.8mm; margin-bottom: 2mm; }
        .label { width: 30mm; height: 15mm; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; }
        .part { font-size: 7px; font-weight: 700; line-height: 1; }
        .bars { height: 8mm; width: 28mm; }
        .code { font-size: 6px; line-height: 1; }
      </style></head><body><div class="sheet">${
        Array.from({ length: Math.ceil(labels.length / 3) }, (_, i) => {
          const chunk = labels.slice(i * 3, i * 3 + 3);
          return `<div class="row">${chunk.map((l) => `<div class="label"><div class="part">${l.part}</div><svg class="bars" viewBox="0 0 100 20" preserveAspectRatio="none">${code128(l.code)}</svg><div class="code">${l.code}</div></div>`).join('')}</div>`;
        }).join('')
      }</div><script>window.print()<\/script></body></html>`;
    const w = window.open('', '_blank');
    if (!w) return alert('Allow pop-ups to print labels.');
    w.document.write(html);
    w.document.close();
  };

  const generateBarcodes = async () => {
    const rows = selected.length ? products.filter((p) => selected.includes(p.id)) : [];
    if (!rows.length) return alert('Select the products to generate a barcode.');
    const next = products.map((p) => selected.includes(p.id) ? { ...p, barcode: makeBarcode(String(p.partNumber || '')) } : p);
    setProducts(next);
    try { await saveProducts(next); } catch {}
    const labels = rows.map((p) => ({ part: String(p.partNumber || ''), code: makeBarcode(String(p.partNumber || '')) }));
    if (confirm('Barcode generated. Print now on 4x6 thermal waybill sticker paper?')) printLabels(labels);
  };

  const downloadAll = async () => {
    const res = await fetch('/api/records?table=products', { cache: 'no-store' });
    const rows = await res.json().catch(() => []);
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) return alert('No products found.');
    const XLSX = await import('xlsx');
    const data = list.map((p: any) => ({
      'Part Number': p.partNumber || p.part_number || '',
      Name: p.name || '',
      Barcode: p.barcode || '',
      'OEM Part Number': p.oemPartNumber || '',
      Brand: p.brand || '',
      Description: p.description || '',
      Category: p.category || '',
      Position: p.position || '',
      'Car Make': p.carMake || '',
      'Car Model': p.carModel || '',
      'Year Model': p.yearModel || '',
      'Cost Price': p.costPrice || p.cost_price || '',
      'Gross Price': p.grossPrice || '',
      'Discount 1': p.discount1 || '',
      'Discount 2': p.discount2 || '',
      'Discount 3': p.discount3 || '',
      'Net Price': p.netPrice || '',
      'Mark Up %': p.markupPercent || p.markup_percent || 50,
      'Selling Price': p.sellingPrice || p.selling_price || '',
    }));
    const sheet = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'All Products');
    XLSX.writeFile(wb, 'all-products.xlsx');
  };

  const downloadSelected = async () => {
    const rows = products.filter((p) => selected.includes(p.id));
    if (!rows.length) return alert('Tick the products to download.');
    const XLSX = await import('xlsx');
    const data = rows.map((p) => ({
      'Part Number': p.partNumber || '',
      Name: p.name || '',
      Barcode: p.barcode || '',
      'OEM Part Number': p.oemPartNumber || '',
      Brand: p.brand || '',
      Description: p.description || '',
      Category: p.category || '',
      Position: p.position || '',
      'Car Make': p.carMake || '',
      'Car Model': p.carModel || '',
      'Year Model': p.yearModel || '',
      'Cost Price': p.costPrice ?? '',
      'Gross Price': p.grossPrice ?? '',
      'Discount 1': p.discount1 ?? '',
      'Discount 2': p.discount2 ?? '',
      'Discount 3': p.discount3 ?? '',
      'Net Price': p.netPrice ?? '',
      'Mark Up %': p.markupPercent ?? 50,
    }));
    const sheet = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Selected Products');
    XLSX.writeFile(wb, 'selected-products.xlsx');
  };

  const unique = (values: (string | undefined)[]) => Array.from(new Set(values.map((v) => String(v || '').trim()).filter(Boolean))).sort();
  const nameSuggestions = unique(products.map((p) => p.name));
  const makeSuggestions = unique([...products.map((p) => p.carMake), 'Toyota', 'Honda', 'Mitsubishi', 'Nissan', 'Hyundai', 'Ford', 'Isuzu', 'Suzuki', 'Mazda', 'Kia']);
  const modelSuggestions = unique(products.map((p) => p.carModel));
  const categorySuggestions = unique([...products.map((p) => p.category), 'Brake System', 'Engine', 'Suspension', 'Electrical', 'Filters', 'Fluids', 'Body Parts', 'Cooling System', 'Transmission', 'Accessories']);
  const searchCatalog = async () => {
    const params = new URLSearchParams({ table: 'products' });
    if (findPart.trim()) params.set('part', findPart.trim());
    if (findBrand.trim()) params.set('brand', findBrand.trim());
    if (findName.trim()) params.set('name', findName.trim());
    if (findDesc.trim()) params.set('q', findDesc.trim());
    if ([...params.keys()].length === 1) return alert('Type a part number, brand, or name first.');
    const res = await fetch(`/api/records?${params.toString()}`, { cache: 'no-store' });
    const rows = await res.json().catch(() => []);
    setProducts(Array.isArray(rows) ? rows : []);
  };
  const filtered = [...products].sort((a, b) => {
    const n = String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
    if (n) return n;
    const pn = String(a.partNumber || '').localeCompare(String(b.partNumber || ''), undefined, { sensitivity: 'base' });
    if (pn) return pn;
    return String(a.brand || '').localeCompare(String(b.brand || ''), undefined, { sensitivity: 'base' });
  });

  return (
    <div className="min-h-screen p-4 overflow-x-auto">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-bold text-yellow-600">Product Catalog</h1>
        <div className="bg-blue-700 text-white px-4 py-1 rounded-full font-bold text-sm">{products.length.toLocaleString()} Records</div>
      </div>
      <div className="text-xs text-gray-500 mb-4">Shared by all branches</div>

      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <div className="flex gap-3 mb-3">
          <button onClick={downloadSelected} className="bg-gray-600 text-white px-4 py-2 rounded-lg text-sm">Download Selected</button>
          <button onClick={downloadAll} className="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm">Download All Records</button>
          <label className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm cursor-pointer">
            Mass Upload (Excel/CSV)
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleExcel} />
          </label>
          {uploadStatus && <span className="text-sm font-bold text-blue-800">{uploadStatus}</span>}
          <button onClick={deleteSelected} className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm">Delete Selected</button>
          <button onClick={deleteAll} className="bg-red-800 text-white px-4 py-2 rounded-lg text-sm font-bold">Delete All Record</button>
          <button onClick={generateBarcodes} className="bg-blue-800 text-white px-4 py-2 rounded-lg text-sm">Generate Barcode</button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); } }} onDoubleClick={(e) => e.stopPropagation()}>
          <input className="border rounded px-2 py-1" placeholder="Part Number *" value={form.partNumber} onChange={(e) => setForm({ ...form, partNumber: e.target.value })} required />
          <div className="relative">
            <input className="w-full border rounded px-2 py-1" placeholder="Product Name *" value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameOpen(true); }} onFocus={() => setNameOpen(true)} onBlur={() => setTimeout(() => setNameOpen(false), 150)} required />
            {nameOpen && (
              <div className="absolute z-20 left-0 right-0 w-full bg-white border rounded shadow mt-1 max-h-40 overflow-auto">
                {nameSuggestions.filter((v) => !form.name.trim() || v.toLowerCase().includes(form.name.trim().toLowerCase())).map((v) => (
                  <button type="button" key={v} className="block w-full text-left px-2 py-1 hover:bg-blue-50" onMouseDown={() => { setForm({ ...form, name: v }); setNameOpen(false); }}>{v}</button>
                ))}
              </div>
            )}
          </div>
          <input className="border rounded px-2 py-1" placeholder="Barcode" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); } }} />
          <input className="border rounded px-2 py-1" placeholder="OEM Part Number" value={form.oemPartNumber} onChange={(e) => setForm({ ...form, oemPartNumber: e.target.value })} />
          <input className="border rounded px-2 py-1" placeholder="Brand" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
          <input className="border rounded px-2 py-1" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <input className="border rounded px-2 py-1" placeholder="Category" list="category-suggestions" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          <input className="border rounded px-2 py-1" placeholder="Position" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
          <div className="relative">
            <input className="w-full border rounded px-2 py-1" placeholder="Car Make" value={form.carMake} onChange={(e) => { setForm({ ...form, carMake: e.target.value }); setMakeOpen(true); }} onFocus={() => setMakeOpen(true)} onBlur={() => setTimeout(() => setMakeOpen(false), 150)} />
            {makeOpen && (
              <div className="absolute z-20 left-0 right-0 w-full bg-white border rounded shadow mt-1 max-h-40 overflow-auto">
                {makeSuggestions.filter((v) => !form.carMake.trim() || v.toLowerCase().includes(form.carMake.trim().toLowerCase())).map((v) => (
                  <button type="button" key={v} className="block w-full text-left px-2 py-1 hover:bg-blue-50" onMouseDown={() => { setForm({ ...form, carMake: v }); setMakeOpen(false); }}>{v}</button>
                ))}
              </div>
            )}
          </div>
          <input className="border rounded px-2 py-1" placeholder="Car Model" list="model-suggestions" value={form.carModel} onChange={(e) => setForm({ ...form, carModel: e.target.value })} />
          <input className="border rounded px-2 py-1" placeholder="Year Model" value={form.yearModel} onChange={(e) => setForm({ ...form, yearModel: e.target.value })} />
          <div className="border rounded px-3 py-1 bg-gray-100 text-right">
            <div className="text-[10px] text-gray-500">Cost Price (calculated)</div>
            <div className="text-lg font-black leading-none">{form.costPrice ? `₱${Number(form.costPrice).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}</div>
          </div>
          <input type="number" step="0.01" className="border rounded px-2 py-1 text-right" placeholder="Gross Price" value={form.grossPrice || ''} onChange={(e) => { const g = e.target.value; const c = costFromGross(g, form.discount1, form.discount2, form.discount3); setForm({ ...form, grossPrice: g, costPrice: c, sellingPrice: sellingFromMarkup(c, form.markupPercent) }); }} onBlur={() => setForm((f) => ({ ...f, grossPrice: f.grossPrice ? Number(f.grossPrice).toFixed(2) : '' }))} />
          <input type="number" step="0.01" className="border rounded px-2 py-1 text-right" placeholder="Discount 1 %" value={form.discount1 || ''} onChange={(e) => { const d1 = e.target.value; const c = costFromGross(form.grossPrice, d1, form.discount2, form.discount3); setForm({ ...form, discount1: d1, costPrice: c, sellingPrice: sellingFromMarkup(c, form.markupPercent) }); }} />
          <input type="number" step="0.01" className="border rounded px-2 py-1 text-right" placeholder="Discount 2 %" value={form.discount2 || ''} onChange={(e) => { const d2 = e.target.value; const c = costFromGross(form.grossPrice, form.discount1, d2, form.discount3); setForm({ ...form, discount2: d2, costPrice: c, sellingPrice: sellingFromMarkup(c, form.markupPercent) }); }} />
          <input type="number" step="0.01" className="border rounded px-2 py-1 text-right" placeholder="Discount 3 %" value={form.discount3 || ''} onChange={(e) => { const d3 = e.target.value; const c = costFromGross(form.grossPrice, form.discount1, form.discount2, d3); setForm({ ...form, discount3: d3, costPrice: c, sellingPrice: sellingFromMarkup(c, form.markupPercent) }); }} />
          <input type="number" step="0.01" className="border rounded px-2 py-1 text-right" placeholder="Net Price" value={form.netPrice || ''} onChange={(e) => setForm({ ...form, netPrice: e.target.value })} onBlur={() => setForm((f) => ({ ...f, netPrice: f.netPrice ? Number(f.netPrice).toFixed(2) : '' }))} />
          <input type="number" className="border rounded px-2 py-1 text-right" placeholder="Mark Up %" value={form.markupPercent} onChange={(e) => setForm({ ...form, markupPercent: e.target.value })} />
          <div className="border rounded px-3 py-1 bg-gray-100 text-right">
            <div className="text-[10px] text-gray-500">Selling Price</div>
            <div className="text-2xl font-black leading-none">{sellingFromMarkup(form.costPrice, form.markupPercent) ? `₱${Number(sellingFromMarkup(form.costPrice, form.markupPercent)).toLocaleString()}` : '—'}</div>
          </div>
          <input type="number" className="border rounded px-2 py-1" placeholder="Reorder Point Qty" value={form.bufferOrderQty} onChange={(e) => setForm({ ...form, bufferOrderQty: e.target.value })} />
          <button type="button" tabIndex={-1} onClick={saveProduct} className="bg-blue-700 text-white px-4 py-1 rounded-lg">{editingId ? 'Update' : 'Add Product'}</button>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} /> Featured</label>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!form.onSale} onChange={(e) => setForm({ ...form, onSale: e.target.checked })} /> On Sale</label>
          <input type="number" step="0.01" className="border rounded px-2 py-1" placeholder="Length cm" value={form.lengthCm || ''} onChange={(e) => setForm({ ...form, lengthCm: e.target.value })} />
          <input type="number" step="0.01" className="border rounded px-2 py-1" placeholder="Width cm" value={form.widthCm || ''} onChange={(e) => setForm({ ...form, widthCm: e.target.value })} />
          <input type="number" step="0.01" className="border rounded px-2 py-1" placeholder="Height cm" value={form.heightCm || ''} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} />
          <input type="number" step="0.01" className="border rounded px-2 py-1" placeholder="Weight kg" value={form.weightKg || ''} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} />
          <div className="flex gap-2 items-center text-sm">
            <span>Photos:</span>
            {[1, 2, 3].map((slot) => <label key={slot} className="px-2 py-1 border rounded cursor-pointer">{photos[`${form.partNumber.toLowerCase()}-${slot}`] ? `✓${slot}` : `+${slot}`}<input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f && form.partNumber) savePhoto(form.partNumber, f, slot); }} /></label>)}
          </div>
          <datalist id="name-suggestions">{nameSuggestions.map((v) => <option key={v} value={v} />)}</datalist>
          <datalist id="make-suggestions">{makeSuggestions.map((v) => <option key={v} value={v} />)}</datalist>
          <datalist id="model-suggestions">{modelSuggestions.map((v) => <option key={v} value={v} />)}</datalist>
          <datalist id="category-suggestions">{categorySuggestions.map((v) => <option key={v} value={v} />)}</datalist>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <div className="p-3 flex flex-wrap gap-2">
          <input className="border rounded px-3 py-2" placeholder="Search part number, ex. GCT" value={findPart} onChange={(e) => setFindPart(e.target.value)} />
          <input className="border rounded px-3 py-2" placeholder="Search brand" value={findBrand} onChange={(e) => setFindBrand(e.target.value)} />
          <input className="border rounded px-3 py-2" placeholder="Search product name" value={findName} onChange={(e) => setFindName(e.target.value)} />
          <input className="border rounded px-3 py-2" placeholder="Search description" value={findDesc} onChange={(e) => setFindDesc(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') searchCatalog(); }} />
          <button onClick={searchCatalog} className="bg-blue-700 text-white px-4 py-2 rounded-lg">Search</button>
          <div className="text-sm text-gray-500 self-center">{filtered.length > 200 ? `200 of ${filtered.length.toLocaleString()}` : filtered.length.toLocaleString()} shown</div>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-teal-500 text-white">
            <tr>
              <th className="p-2"><input type="checkbox" checked={filtered.length > 0 && filtered.every((p) => selected.includes(p.id))} onChange={(e) => setSelected(e.target.checked ? Array.from(new Set([...selected, ...filtered.map((p) => p.id)])) : selected.filter((id) => !filtered.some((p) => p.id === id)))} /></th>
              <th className="text-left p-2" style={{ width: '25ch' }}>Part Number</th>
              <th className="p-2">Photo</th>
              <th className="text-left p-2" style={{ width: '25ch' }}>Product Name</th>
              <th className="text-left p-2">Brand</th>
              <th className="text-left p-2">Description</th>
              <th className="text-right p-2">Cost</th>
              <th className="text-right p-2">Selling</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 200).map((p) => (
              <tr key={p.id} className="border-t">
                <td className="p-2"><input type="checkbox" checked={selected.includes(p.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, p.id] : selected.filter((id) => id !== p.id))} /></td>
                <td className="p-2 font-medium" style={{ width: '25ch' }} title={p.partNumber}>{p.partNumber}</td>
                <td className="p-2">
                  {photos[String(p.partNumber || '').toLowerCase()] ? (
                    <img src={photos[String(p.partNumber || '').toLowerCase()]} alt={p.partNumber} className="h-10 w-10 object-cover rounded cursor-zoom-in" onClick={() => setZoom(photos[`${String(p.partNumber || '').toLowerCase()}-zoom`] || photos[String(p.partNumber || '').toLowerCase()])} />
                  ) : (
                    <label className="text-xs text-blue-700 cursor-pointer">
                      Upload
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) savePhoto(p.partNumber, f); }} />
                    </label>
                  )}
                </td>
                <td className="p-2" style={{ width: '25ch', maxWidth: '25ch', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.name}>{p.name}</td>
                <td className="p-2">{p.brand || '—'}</td>
                <td className="p-2">{p.description || '—'}</td>
                <td className="p-2 text-right">{p.costPrice != null ? `₱${p.costPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}</td>
                <td className="p-2 text-right font-black">{p.costPrice != null ? `₱${Number(sellingFromMarkup(String(p.costPrice), String(p.markupPercent ?? 50))).toLocaleString()}` : '—'}</td>
                <td className="p-2 text-right whitespace-nowrap">
                  <button onClick={() => startEdit(p)} className="text-blue-600 text-xs font-medium mr-3">View / Edit</button>
                  <button onClick={() => removeOne(p.id)} className="text-red-600 text-xs font-medium">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {zoom && (
        <div className="fixed inset-0 z-[200] bg-black/70 flex items-center justify-center p-4" onClick={() => setZoom(null)}>
          <img src={zoom} alt="Product" className="max-w-full max-h-full rounded shadow-2xl" />
        </div>
      )}
    </div>
  );
}
