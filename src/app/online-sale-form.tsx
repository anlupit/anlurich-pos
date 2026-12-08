'use client';

import { useEffect, useRef, useState } from 'react';
import { currentBranch, adjustStockByItem } from '../lib/branchData';
import { loadProductsCloud } from '../lib/products';

const COURIERS = ['J & T Express', 'Shopee Express', 'Flash Express', 'YTO Express'];
const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const empty = () => ({ id: Date.now().toString(), barcode: '', partNumber: '', description: '', brand: '', amount: '', commission: '', qty: '1' });

export default function OnlineSale({ source }: { source: 'lazada' | 'shopee' }) {
  const [customerName, setCustomerName] = useState('');
  const [orderNo, setOrderNo] = useState('');
  const [lines, setLines] = useState([empty()]);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const savingRef = useRef(false);
  const stopRef = useRef<any>(null);
  const [scanning, setScanning] = useState(false);
  const [scanTarget, setScanTarget] = useState<'order' | string>('order');
  const [fees, setFees] = useState('');
  const [courier, setCourier] = useState('');
  const [catalog, setCatalog] = useState<any[]>([]);
  const [lineSuggest, setLineSuggest] = useState<{ id: string; matches: any[] } | null>(null);
  const title = source === 'lazada' ? 'Lazada Sale' : 'Shopee Sales';
  const color = source === 'lazada' ? '#0f146d' : '#ee4d2d';
  const isShopee = source === 'shopee';
  const lineTotal = (l: { amount: string; qty: string }) => (Number(l.amount) || 0) * (Number(l.qty) || 0);
  const subtotal = lines.reduce((n, l) => n + lineTotal(l), 0);
  const feesNum = Number(fees) || 0;
  const estimated = Math.max(0, subtotal - feesNum);
  const commission = lines.reduce((n, l) => n + (Number(l.commission) || 0), 0);

  useEffect(() => {
    const branch = currentBranch() || '';
    fetch(`/api/records?table=${source}_sales&branch=${branch}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((list) => setRows(Array.isArray(list) ? list : []))
      .catch(() => setRows([]));
    if (isShopee) loadProductsCloud().then((list) => setCatalog(Array.isArray(list) ? list : [])).catch(() => setCatalog([]));
  }, [source, isShopee]);

  const stopCamera = async () => {
    try { await stopRef.current?.stop(); } catch {}
    stopRef.current = null;
    setScanning(false);
  };

  const startCamera = async (onCode: (code: string) => void) => {
    if (scanning) return stopCamera();
    setScanning(true);
    if (!(window as any).Html5Qrcode) {
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
        s.onload = () => resolve();
        s.onerror = () => reject();
        document.body.appendChild(s);
      }).catch(() => null);
    }
    const Html5Qrcode = (window as any).Html5Qrcode;
    if (!Html5Qrcode) { setScanning(false); return alert('Camera scanner did not load.'); }
    const scanner = new Html5Qrcode('sale-scanner');
    stopRef.current = scanner;
    try {
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 140 } }, (text: string) => { onCode(text); stopCamera(); }, () => {});
    } catch {
      setScanning(false);
      alert('Allow the camera, then tap Scan again.');
    }
  };

  const fillFromProduct = (id: string, product: any, code?: string) => {
    setLines((prev) => prev.map((l) => l.id === id ? {
      ...l,
      barcode: product.barcode || code || l.barcode,
      partNumber: product.partNumber || l.partNumber,
      description: product.description || product.name || '',
      brand: product.brand || '',
      amount: product.sellingPrice ? String(product.sellingPrice) : l.amount,
    } : l));
    setLineSuggest(null);
  };

  const lookupBarcode = async (id: string, code: string) => {
    const trimmed = code.trim();
    setLines((prev) => prev.map((l) => l.id === id ? { ...l, barcode: trimmed } : l));
    if (!trimmed) return;
    const list = catalog.length ? catalog : await loadProductsCloud().catch(() => []);
    const found = (Array.isArray(list) ? list : []).find((p) => String(p.barcode || '').trim().toLowerCase() === trimmed.toLowerCase());
    if (found) fillFromProduct(id, found, trimmed);
  };

  const suggestForLine = async (id: string, text: string) => {
    const q = text.trim().toLowerCase();
    if (q.length < 2) { setLineSuggest(null); return; }
    const list = catalog.length ? catalog : await loadProductsCloud().catch(() => []);
    const matches = (Array.isArray(list) ? list : []).filter((p) => String(p.partNumber || '').toLowerCase().includes(q)).slice(0, 8);
    setLineSuggest(matches.length ? { id, matches } : null);
  };

  const pickSuggestion = (id: string, product: any) => {
    fillFromProduct(id, product);
  };

  const save = async () => {
    if (savingRef.current) return;
    if (!customerName.trim() || !orderNo.trim()) return alert('Enter customer name and order number.');
    const valid = lines.filter((l) => l.partNumber.trim() && Number(l.qty) > 0);
    if (!valid.length) return alert('Add at least one part.');
    savingRef.current = true;
    setSaving(true);
    const branch = currentBranch() || 'unknown';
    const row = {
      id: `${branch}-${source}-${orderNo.trim()}`,
      branch,
      source,
      customerName: customerName.trim(),
      orderNo: orderNo.trim(),
      lines: valid,
      total: isShopee ? estimated : subtotal,
      subtotal: isShopee ? subtotal : undefined,
      fees: isShopee ? feesNum : undefined,
      estimatedIncome: isShopee ? estimated : undefined,
      courier: isShopee ? courier : undefined,
      commission: isShopee ? 0 : commission,
      createdAt: new Date().toISOString(),
    };
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: `${source}_sales`, row }) });
    for (const l of valid) {
      await adjustStockByItem({ partNumber: l.partNumber, barcode: l.barcode, qty: Number(l.qty) }, -Number(l.qty || 0), branch, `${source} sale`);
    }
    setCustomerName('');
    setOrderNo('');
    setFees('');
    setCourier('');
    setLines([empty()]);
    setRows((prev) => [row, ...prev]);
    savingRef.current = false;
    setSaving(false);
    alert(`${title} saved.`);
  };

  return (
    <div className="p-3 md:p-4">
      <div className="text-white rounded-xl px-4 py-3 mb-3 flex items-center justify-between" style={{ background: color }}>
        <div>
          <div className="text-xs opacity-80">{currentBranch()?.toUpperCase()}</div>
          <h1 className="text-2xl font-black">{title}</h1>
        </div>
        <div className="text-right font-black text-xl">{isShopee ? 'EST. INCOME' : 'TOTAL'} {money(isShopee ? estimated : subtotal)}</div>
      </div>

      <div className="bg-white rounded-xl shadow p-4 mb-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium mb-1">Customer Name</label>
          <input className="border rounded-lg px-3 py-2 w-full" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Order Number</label>
          <div className="flex gap-2">
            <input className="border rounded-lg px-3 py-2 flex-1" value={orderNo} onChange={(e) => setOrderNo(e.target.value)} />
            <button type="button" onClick={() => { setScanTarget('order'); startCamera(setOrderNo); }} className="bg-black text-white rounded-lg px-3 font-bold">Scan</button>
          </div>
          {scanning && (
            <div className="fixed inset-0 z-[200] bg-black/80 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl p-3 w-full max-w-sm">
                <div className="font-black text-center mb-2">{scanTarget === 'order' ? 'Scan Order Number' : 'Scan Barcode'}</div>
                <div id="sale-scanner" className="w-full min-h-[260px] bg-black rounded-xl overflow-hidden" />
                <button onClick={stopCamera} className="w-full bg-red-600 text-white rounded-xl py-3 mt-3 font-bold">Cancel</button>
              </div>
            </div>
          )}
        </div>
        {isShopee && (
          <div>
            <label className="block text-sm font-medium mb-1">Courier</label>
            <select className="border rounded-lg px-3 py-2 w-full" value={courier} onChange={(e) => setCourier(e.target.value)}>
              <option value="">Select courier</option>
              {COURIERS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow overflow-x-auto mb-3">
        <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
          {isShopee ? (
            <colgroup>
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '20%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '8%' }} />
            </colgroup>
          ) : (
            <colgroup>
              <col style={{ width: '18%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '8%' }} />
            </colgroup>
          )}
          <thead className="text-white" style={{ background: color }}>
            <tr>
              <th className="p-2 text-left">Barcode</th>
              <th className="p-2 text-left">Part Number</th>
              {isShopee && <th className="p-2 text-left">Description</th>}
              {isShopee && <th className="p-2 text-left">Brand</th>}
              {isShopee ? null : <th className="p-2 text-right">Amount</th>}
              {isShopee ? null : <th className="p-2 text-right">Commission</th>}
              <th className="p-2 text-center">Qty</th>
              {isShopee && <th className="p-2 text-right">Price</th>}
              <th className="p-2 text-right">Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="p-1">
                  <div className="flex gap-1">
                    <input className="border rounded px-2 py-2 w-full" value={l.barcode} onChange={(e) => lookupBarcode(l.id, e.target.value)} />
                    {isShopee && <button type="button" onClick={() => { setScanTarget(l.id); startCamera((code) => lookupBarcode(l.id, code)); }} className="bg-black text-white rounded px-2 text-xs">Scan</button>}
                  </div>
                </td>
                <td className="p-1 relative">
                  <input
                    className="border rounded px-2 py-2 w-full"
                    value={l.partNumber}
                    onChange={(e) => {
                      const v = e.target.value;
                      setLines(lines.map((x) => x.id === l.id ? { ...x, partNumber: v } : x));
                      if (isShopee) suggestForLine(l.id, v);
                    }}
                    onBlur={() => setTimeout(() => setLineSuggest((s) => (s?.id === l.id ? null : s)), 150)}
                  />
                  {isShopee && lineSuggest?.id === l.id && (
                    <div className="absolute z-50 bg-white border rounded shadow mt-1 w-full max-h-40 overflow-y-auto">
                      {lineSuggest.matches.map((p) => (
                        <div key={p.id || p.partNumber} className="px-2 py-1 hover:bg-blue-50 cursor-pointer text-sm" onMouseDown={() => pickSuggestion(l.id, p)}>
                          {p.partNumber}
                        </div>
                      ))}
                    </div>
                  )}
                </td>
                {isShopee && <td className="p-1"><input className="border rounded px-2 py-2 w-full" value={l.description} onChange={(e) => setLines(lines.map((x) => x.id === l.id ? { ...x, description: e.target.value } : x))} /></td>}
                {isShopee && <td className="p-1"><input className="border rounded px-2 py-2 w-full" value={l.brand} onChange={(e) => setLines(lines.map((x) => x.id === l.id ? { ...x, brand: e.target.value } : x))} /></td>}
                {!isShopee && <td className="p-1"><input className="border rounded px-2 py-2 w-full text-right" value={l.amount} onChange={(e) => setLines(lines.map((x) => x.id === l.id ? { ...x, amount: e.target.value } : x))} /></td>}
                {!isShopee && <td className="p-1"><input className="border rounded px-2 py-2 w-full text-right" value={l.commission} onChange={(e) => setLines(lines.map((x) => x.id === l.id ? { ...x, commission: e.target.value } : x))} /></td>}
                <td className="p-1"><input className="border rounded px-2 py-2 w-full text-center" value={l.qty} onChange={(e) => setLines(lines.map((x) => x.id === l.id ? { ...x, qty: e.target.value } : x))} /></td>
                {isShopee && <td className="p-1"><input className="border rounded px-2 py-2 w-full text-right" value={l.amount} onChange={(e) => setLines(lines.map((x) => x.id === l.id ? { ...x, amount: e.target.value } : x))} /></td>}
                <td className="p-2 text-right font-bold">{money(lineTotal(l))}</td>
                <td className="p-1 text-center"><button onClick={() => setLines(lines.filter((x) => x.id !== l.id))} className="bg-red-600 text-white rounded px-2 py-1">X</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        <button onClick={() => setLines([...lines, empty()])} className="bg-blue-700 text-white rounded-lg px-4 py-2 font-bold">+ Add Line</button>
        <button onClick={save} disabled={saving} className="text-white rounded-lg px-6 py-2 font-bold disabled:opacity-50" style={{ background: color }}>{saving ? 'Saving...' : 'Save Sale'}</button>
        <div className="ml-auto text-right">
          {isShopee ? (
            <>
              <div>Subtotal {money(subtotal)}</div>
              <div className="flex items-center justify-end gap-2 mt-1">
                <span>Fees and Charges</span>
                <input className="border rounded px-2 py-1 w-28 text-right" value={fees} onChange={(e) => setFees(e.target.value)} />
              </div>
              <div className="text-xl font-black mt-1">Estimated Order Income {money(estimated)}</div>
            </>
          ) : (
            <>
              <div>Commission {money(commission)}</div>
              <div className="text-xl font-black">TOTAL {money(subtotal)}</div>
            </>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow p-4">
        <div className="font-bold mb-2">Saved {title}</div>
        {rows.length === 0 && <div className="text-gray-500">No {title} yet.</div>}
        {rows.map((r) => (
          <div key={r.id} className="border-b py-2 flex justify-between">
            <div><div className="font-bold">{r.orderNo}</div><div>{r.customerName}</div></div>
            <div className="text-right">{money(r.estimatedIncome ?? (r.returned ? r.originalTotal || r.total : r.total))}{r.returned ? ` · Returned ${money(r.returnedAmount || 0)}` : ''}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
