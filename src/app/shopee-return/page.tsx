'use client';

import { useRef, useState } from 'react';
import { currentBranch, loadStockCloud, setStockQty } from '../../lib/branchData';
import { loadProductsCloud } from '../../lib/products';

const COURIERS = ['J & T Express', 'Shopee Express', 'Flash Express', 'YTO Express'];
const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ShopeeReturn() {
  const [code, setCode] = useState('');
  const [sale, setSale] = useState<any | null>(null);
  const [returnedDate, setReturnedDate] = useState(new Date().toISOString().slice(0, 10));
  const [courier, setCourier] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const stopRef = useRef<any>(null);
  const [scanning, setScanning] = useState(false);

  const stopCamera = async () => {
    try { await stopRef.current?.stop(); } catch {}
    stopRef.current = null;
    setScanning(false);
  };

  const startCamera = async () => {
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
    const scanner = new Html5Qrcode('return-scanner');
    stopRef.current = scanner;
    try {
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 140 } }, (text: string) => { setCode(text); stopCamera(); lookup(text); }, () => {});
    } catch {
      setScanning(false);
      alert('Allow the camera, then tap Scan again.');
    }
  };

  const lookup = async (raw?: string) => {
    const key = (raw ?? code).trim().toLowerCase();
    if (!key) return alert('Scan the waybill or type the order number.');
    const branch = currentBranch() || '';
    const rows = await fetch(`/api/records?table=shopee_sales&branch=${branch}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []);
    const found = (Array.isArray(rows) ? rows : []).find((r: any) =>
      String(r.orderNo || '').toLowerCase() === key ||
      (r.lines || []).some((l: any) => String(l.barcode || '').toLowerCase() === key || String(l.partNumber || '').toLowerCase() === key)
    );
    if (!found) { setSale(null); return alert('Order not found.'); }
    if (found.returned) { setSale(found); return alert('This order was already returned.'); }
    setSale(found);
  };

  const confirmReturn = async () => {
    if (savingRef.current || !sale) return;
    if (!returnedDate) return alert('Enter the returned date.');
    if (!courier) return alert('Select the courier who returned the item.');
    savingRef.current = true;
    setSaving(true);
    const branch = currentBranch() || '';
    const [products, stock] = await Promise.all([
      loadProductsCloud().catch(() => []),
      loadStockCloud(branch).catch(() => ({})),
    ]);
    for (const l of sale.lines || []) {
      const found = (Array.isArray(products) ? products : []).find((p: any) => String(p.partNumber || '').toLowerCase() === String(l.partNumber || '').toLowerCase());
      if (found) {
        const nextQty = Number(stock[found.id]?.qty || 0) + Number(l.qty || 0);
        setStockQty(found.id, nextQty, stock[found.id]?.location || '', branch);
        await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'inventory', row: { id: `${branch}-${found.id}`, branch, productId: found.id, partNumber: found.partNumber, qty: nextQty } }) });
      }
    }
    const amount = Number(sale.estimatedIncome ?? sale.total ?? 0);
    await fetch('/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'shopee_sales',
        row: {
          ...sale,
          returned: true,
          originalTotal: Number(sale.originalTotal || amount),
          returnedAmount: amount,
          netTotal: 0,
          returnedDate,
          returnCourier: courier,
          returnedAt: new Date().toISOString(),
        },
      }),
    });
    setCode('');
    setSale(null);
    setCourier('');
    savingRef.current = false;
    setSaving(false);
    alert(`Return saved. Stock added back. ${money(amount)} deducted from the order month.`);
  };

  const amount = sale ? Number(sale.estimatedIncome ?? sale.total ?? 0) : 0;
  const orderMonth = sale ? String(sale.createdAt || sale.date || '').slice(0, 7) : '';

  return (
    <div className="p-4 max-w-2xl">
      <h1 className="text-2xl font-black mb-1">Shopee Return</h1>
      <p className="text-xs text-gray-500 mb-3">Scan the waybill. Stock returns to inventory. Amount is deducted from the month the order was made.</p>

      <div className="bg-white rounded-xl shadow p-4 mb-3">
        <label className="block text-sm font-medium mb-1">Waybill / Order Number</label>
        <div className="flex gap-2">
          <input className="border rounded-lg px-3 py-2 flex-1" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookup(); } }} placeholder="Scan or type" />
          <button type="button" onClick={startCamera} className="bg-black text-white rounded-lg px-4 font-bold">Scan</button>
          <button type="button" onClick={() => lookup()} className="bg-orange-600 text-white rounded-lg px-4 font-bold">Find</button>
        </div>
        {scanning && (
          <div className="fixed inset-0 z-[200] bg-black/80 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-3 w-full max-w-sm">
              <div className="font-black text-center mb-2">Scan Waybill</div>
              <div id="return-scanner" className="w-full min-h-[260px] bg-black rounded-xl overflow-hidden" />
              <button onClick={stopCamera} className="w-full bg-red-600 text-white rounded-xl py-3 mt-3 font-bold">Cancel</button>
            </div>
          </div>
        )}
      </div>

      {sale && (
        <div className="bg-white rounded-xl shadow p-4">
          <div className="font-bold mb-2">Order found</div>
          <div className="text-sm mb-2">
            <div>Order No.: <b>{sale.orderNo}</b></div>
            <div>Customer: {sale.customerName}</div>
            <div>Order month: {orderMonth}</div>
            <div>Amount to deduct: <b>{money(amount)}</b></div>
            <div>Delivery courier: {sale.courier || '—'}</div>
          </div>
          <table className="w-full text-sm mb-3">
            <thead className="bg-gray-100"><tr><th className="p-1 text-left">Part No.</th><th className="p-1 text-left">Description</th><th className="p-1 text-right">Qty</th></tr></thead>
            <tbody>
              {(sale.lines || []).map((l: any, i: number) => (
                <tr key={i} className="border-t"><td className="p-1">{l.partNumber}</td><td className="p-1">{l.description || '—'}</td><td className="p-1 text-right">{l.qty}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
            <div>
              <label className="text-xs text-gray-500 block">Returned Date</label>
              <input type="date" className="border rounded px-3 py-2 w-full" value={returnedDate} onChange={(e) => setReturnedDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block">Courier who returned</label>
              <select className="border rounded px-3 py-2 w-full" value={courier} onChange={(e) => setCourier(e.target.value)}>
                <option value="">Select courier</option>
                {COURIERS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          {sale.returned ? (
            <div className="text-red-600 font-bold">Already returned on {sale.returnedDate || String(sale.returnedAt || '').slice(0, 10)}.</div>
          ) : (
            <button onClick={confirmReturn} disabled={saving} className="bg-red-600 text-white rounded-lg px-6 py-3 font-bold disabled:opacity-50">{saving ? 'Saving...' : 'Confirm Return'}</button>
          )}
        </div>
      )}
    </div>
  );
}
