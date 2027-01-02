'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { loadProducts, loadProductsCloud, Product } from '../../../lib/products';
import { loadInvoices, loadInvoicesCloud, updateInvoices, loadSales, loadSalesCloud, loadNoInvoicesCloud, loadStock, loadStockCloud, formatDate, syncOnline, deleteInvoiceRecord, currentBranch, adjustStockByItem, searchInvoicesCloud, migrateBranchToSupabase } from '../../../lib/branchData';

const BRANCH_NAMES: Record<string, string> = {
  anlurich: 'ANLURICH OPC',
  dasma: 'DASMA AUTO PARTS',
  sezan: 'SEZAN BALIWAG AUTO PARTS',
  timitsu: 'TIMITSU BALIWAG AUTO PARTS',
  alstarosa: 'A & L STA. ROSA AUTO PARTS',
  avenders: 'AVENDERS',
  lipa: 'LIPA AUTO PARTS',
};

export default function BranchDashboard() {
  const params = useParams();
  const branchId = (params?.branch as string) || '';
  const branchName = BRANCH_NAMES[branchId] || branchId.toUpperCase();

  const [sales, setSales] = useState<any[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [searchMonth, setSearchMonth] = useState('');
  const [searchSupplier, setSearchSupplier] = useState('');
  const [searchInvoiceNo, setSearchInvoiceNo] = useState('');
  const [searchBarcode, setSearchBarcode] = useState('');
  const [searchPart, setSearchPart] = useState('');
  const [searchBrand, setSearchBrand] = useState('');
  const [logo, setLogo] = useState('');
  const [invoiceResults, setInvoiceResults] = useState<any[]>([]);
  const [showLowStock, setShowLowStock] = useState(false);
  const [mode, setMode] = useState<'invoice' | 'product'>('invoice');
  const [searched, setSearched] = useState(false);
  const [viewing, setViewing] = useState<any | null>(null);

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const month = today.slice(0, 7);
  const year = new Date().getFullYear().toString();

  useEffect(() => {
    if (branchId) localStorage.setItem('anlurich-branch', branchId);
    setLogo(localStorage.getItem('anlurich-index-logo') || '/logo.png');
    const load = async () => {
      try {
        await syncOnline(branchId);
        await migrateBranchToSupabase(branchId).catch(() => {});
        const [posSales, noInvSales, boschSalesRes] = await Promise.all([
          loadSalesCloud(branchId).catch(() => []),
          loadNoInvoicesCloud(branchId).catch(() => []),
          fetch(`/api/records?table=bosch_sales&branch=${branchId}&limit=20000`, { cache: 'no-store' }).then(r => r.json()).catch(() => []),
        ]);
        const boschSales = Array.isArray(boschSalesRes) ? boschSalesRes : [];
        let cloudSales = [...posSales, ...noInvSales, ...boschSales];
        // If branch table is empty, also check the shared sales table
        if (!cloudSales.length) {
          const shared = await fetch(`/api/records?table=sales&limit=20000`, { cache: 'no-store' }).then(r => r.json()).catch(() => []);
          const sharedNo = await fetch(`/api/records?table=no_invoices&limit=20000`, { cache: 'no-store' }).then(r => r.json()).catch(() => []);
          const all = [...(Array.isArray(shared) ? shared : []), ...(Array.isArray(sharedNo) ? sharedNo : [])];
          cloudSales = all.filter((s: any) => !s.branch || String(s.branch).toLowerCase() === branchId.toLowerCase());
        }
        setSales(cloudSales.length ? cloudSales : loadSales(branchId));
        const prods = await loadProductsCloud().catch(() => loadProducts());
        const stockRowsRes = await fetch(`/api/records?table=inventory&branch=${branchId}`, { cache: 'no-store' }).catch(() => null);
        const stockRows = stockRowsRes && stockRowsRes.ok ? await stockRowsRes.json() : [];
        const byId = new Map<string, number>();
        const byPart = new Map<string, number>();
        (Array.isArray(stockRows) ? stockRows : []).forEach((s: any) => {
          if (s.productId) byId.set(String(s.productId), Number(s.qty || 0));
          if (s.partNumber) byPart.set(String(s.partNumber).toLowerCase(), Number(s.qty || 0));
        });
        let invoicesForStock = await loadInvoicesCloud(branchId).catch(() => []);
        if (!Array.isArray(invoicesForStock) || !invoicesForStock.length) {
          const sharedInv = await fetch(`/api/records?table=supplier_invoices&limit=20000`, { cache: 'no-store' }).then(r => r.json()).catch(() => []);
          invoicesForStock = (Array.isArray(sharedInv) ? sharedInv : []).filter((i: any) => !i.branch || String(i.branch).toLowerCase() === branchId.toLowerCase());
        }
        const received = new Map<string, number>();
        (Array.isArray(invoicesForStock) ? invoicesForStock : []).forEach((inv: any) => {
          (inv.lines || []).forEach((line: any) => {
            const part = String(line.partNumber || '').trim().toLowerCase();
            if (!part) return;
            received.set(part, (received.get(part) || 0) + Number(line.qty || line.quantity || 0));
          });
        });
        const withQty = (Array.isArray(prods) ? prods : []).map((p) => {
          const part = String(p.partNumber || '').toLowerCase();
          const inventoryQty = byId.get(String(p.id)) ?? byPart.get(part);
          const invoiceQty = received.get(part) || 0;
          return { ...p, quantity: inventoryQty && inventoryQty > 0 ? inventoryQty : invoiceQty };
        });
        setProducts(withQty);
        for (const p of withQty) {
          const part = String(p.partNumber || '').toLowerCase();
          const inventoryQty = byId.get(String(p.id)) ?? byPart.get(part) ?? 0;
          if (inventoryQty <= 0 && (p.quantity || 0) > 0) {
            fetch('/api/records', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'inventory', row: { id: `${branchId}-${p.id}`, branch: branchId, productId: p.id, partNumber: p.partNumber, qty: p.quantity } }),
            }).catch(() => {});
          }
        }
        const cloudInvoices = invoicesForStock;
        setInvoices(cloudInvoices.length ? cloudInvoices : loadInvoices(branchId));
      } catch {}
    };
    load();
  }, [branchId]);

  const saleDay = (s: any) => {
    const raw = String(s.date || s.dateTime || s.sale_date || s.createdAt || '');
    if (!raw) return '';
    const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
    if (isNaN(d.getTime())) return raw.slice(0, 10);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const saleAmount = (s: any) => {
    const t = Number(s.total || s.grandTotal || s.amount || 0);
    if (t > 0) return t;
    const items = s.items || s.lines || [];
    return items.reduce((sum: number, l: any) => sum + Number(l.total || (Number(l.qty || 0) * Number(l.price || 0)) || 0), 0);
  };
  const invoiceAmount = (i: any) => Number(i.grandTotal || i.total || i.amount || 0);
  const branchSales = sales.filter((s) => !s.branch || String(s.branch).toLowerCase() === String(branchId || '').toLowerCase());
  const dailyTotal = branchSales.filter((s) => saleDay(s) === today).reduce((sum, s) => sum + saleAmount(s), 0);
  const monthlyTotal = branchSales.filter((s) => saleDay(s).startsWith(month)).reduce((sum, s) => sum + saleAmount(s), 0);
  const monthInvoices = invoices.filter((i) => String(i.invoiceDate || i.date || i.createdAt || '').slice(0, 7) === month);
  const totalDrPurchases = monthInvoices.filter((i) => {
    const t = String(i.invoiceType || i.type || '').toLowerCase();
    return t.includes('dr') || t.includes('delivery');
  }).reduce((sum, i) => sum + invoiceAmount(i), 0);
  const totalSiPurchases = monthInvoices.filter((i) => {
    const t = String(i.invoiceType || i.type || '').toLowerCase();
    return t.includes('sales') || t.includes('si') || t === 'sales invoice';
  }).reduce((sum, i) => sum + invoiceAmount(i), 0);

  const searchInvoices = async () => {
    try {
      const qSupplier = searchSupplier.trim();
      const qInv = searchInvoiceNo.trim();
      const cloud = await searchInvoicesCloud({ month: searchMonth, supplier: qSupplier, invoiceNo: qInv }, branchId).catch(() => []);
      const source = Array.isArray(cloud) && cloud.length ? cloud : invoices;
      const rows = source.filter((inv) => {
        const invDate = String(inv.invoiceDate || inv.createdAt || '');
        if (searchMonth && !invDate.startsWith(searchMonth)) return false;
        if (qSupplier && !String(inv.supplierName || '').toLowerCase().includes(qSupplier.toLowerCase())) return false;
        if (qInv && !`${inv.invoiceNumber || ''} ${inv.invoiceNo || ''}`.toLowerCase().includes(qInv.toLowerCase())) return false;
        return true;
      }).sort((a, b) => String(b.invoiceDate || '').localeCompare(String(a.invoiceDate || '')));
      setInvoices(source);
      setInvoiceResults(rows);
      setMode('invoice');
      setSearched(true);
      setSearchMonth('');
      setSearchSupplier('');
      setSearchInvoiceNo('');
    } catch (err: any) {
      alert(err?.message || 'Search failed.');
    }
  };

  const searchProducts = async () => {
    try {
      const qBarcode = searchBarcode.trim().toLowerCase();
      const qPart = searchPart.trim().toLowerCase();
      const qBrand = searchBrand.trim().toLowerCase();
      if (!qBarcode && !qPart && !qBrand) return alert('Enter a barcode, part number, or brand');
      const cloud = await searchInvoicesCloud({ part: qBarcode || qPart, brand: qBrand }, branchId).catch(() => []);
      const catalogRes = await fetch('/api/records?table=products', { cache: 'no-store' }).catch(() => null);
      const catalog = catalogRes && catalogRes.ok ? await catalogRes.json().catch(() => []) : [];
      const source = Array.isArray(cloud) ? cloud : [];
      const rows: any[] = [];
      source.forEach((inv) => {
        if (inv.branch && inv.branch !== branchId) return;
        (Array.isArray(inv?.lines) ? inv.lines : []).forEach((line: any) => {
          const bc = String(line.barcode || '').toLowerCase();
          const pn = String(line.partNumber || line.partNo || '').toLowerCase();
          const br = String(line.brand || '').toLowerCase();
          const name = String(line.productName || line.description || '').toLowerCase();
          if ((!qBarcode || bc.includes(qBarcode)) && (!qPart || pn.includes(qPart) || name.includes(qPart)) && (!qBrand || br.includes(qBrand) || name.includes(qBrand))) {
            rows.push({
              ...line,
              supplierName: inv.supplierName,
              invoiceNumber: inv.invoiceNumber || inv.invoiceNo,
              invoiceDate: inv.invoiceDate,
              invoiceId: inv.id,
              netAmount: line.netPrice || line.price || line.costPrice,
            });
          }
        });
      });
      (Array.isArray(catalog) ? catalog : []).forEach((p: any) => {
        const bc = String(p.barcode || '').toLowerCase();
        const pn = String(p.partNumber || '').toLowerCase();
        const br = String(p.brand || '').toLowerCase();
        const name = String(p.name || p.description || '').toLowerCase();
        if ((!qBarcode || bc.includes(qBarcode)) && (!qPart || pn.includes(qPart) || name.includes(qPart)) && (!qBrand || br.includes(qBrand) || name.includes(qBrand))) {
          rows.push({
            partNumber: p.partNumber,
            barcode: p.barcode,
            brand: p.brand,
            productName: p.name,
            description: p.description,
            supplierName: 'Product Catalog',
            invoiceNumber: 'Catalog',
            invoiceDate: '',
            netAmount: p.costPrice || 0,
          });
        }
      });
      setInvoiceResults(rows.sort((a, b) => String(b.invoiceDate || '').localeCompare(String(a.invoiceDate || ''))));
      setMode('product');
      setSearched(true);
      setSearchBarcode('');
      setSearchPart('');
      setSearchBrand('');
    } catch (err: any) {
      alert(err?.message || 'Search failed.');
    }
  };

  const updateViewLine = (index: number, field: string, value: number) => {
    if (!viewing) return;
    const newLines = [...(viewing.lines || [])];
    newLines[index] = { ...newLines[index], [field]: value };
    const subtotal = newLines.reduce((sum: number, l: any) => sum + (l.qty || l.quantity || 0) * (l.price || l.costPrice || 0), 0);
    const grandTotal = subtotal * (1 - (viewing.discount1 || 0) / 100) * (1 - (viewing.discount2 || 0) / 100);
    setViewing({ ...viewing, lines: newLines, subtotal, grandTotal });
  };

  const deleteViewingInvoice = async () => {
    if (!viewing) return;
    const pin = prompt('Enter delete password');
    if (pin !== '12345') return alert('Wrong delete password. Invoice was not deleted.');
    if (!confirm(`Delete invoice ${viewing.invoiceNumber}?`)) return;
    const target = viewing;
    setViewing(null);
    setInvoices((prev) => prev.filter((inv) => inv.id !== target.id));
    setInvoiceResults((prev) => prev.filter((inv) => inv.id !== target.id && inv.invoiceId !== target.id));
    (target.lines || []).forEach((line: any) => {
      adjustStockByItem(
        { partNumber: line.partNumber, barcode: line.barcode },
        -Number(line.qty || line.quantity || 0),
        target.branch || branchId,
        `Purchase cancelled (${target.invoiceNumber})`
      );
    });
    try {
      await deleteInvoiceRecord(target, branchId);
      setTimeout(() => alert('Invoice deleted'), 50);
    } catch (err: any) {
      alert(err?.message || 'Delete failed');
    }
  };

  const saveEditedInvoice = () => {
    if (!viewing) return;
    const current = viewing;
    setViewing(null);
    const updated = invoices.map((inv) => (inv.id === current.id ? current : inv));
    setInvoices(updated);
    updateInvoices(branchId, updated);
    setInvoiceResults((prev) => prev.map((inv) => (inv.id === current.id ? current : inv)));
    alert('Invoice updated');
  };

  return (
    <div className="min-h-screen p-4 overflow-x-auto">
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-3">
          {logo ? <img src={logo} alt="Logo" className="w-14 h-14 object-contain" /> : null}
          <h1 className="text-xl md:text-2xl font-black tracking-wide text-[#1e3a8a]">AUTO PARTS INVENTORY SYSTEM</h1>
        </div>
        <div className="text-2xl md:text-4xl font-black text-gray-800">{formatDate(today)}</div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
        <div className="bg-green-50 rounded-lg px-4 py-2 text-right">
          <div className="text-lg font-bold">₱{dailyTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div className="text-xs text-gray-500">Daily Sales</div>
        </div>
        <div className="bg-gray-100 rounded-lg px-4 py-2 text-right">
          <div className="text-lg font-bold">₱{monthlyTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div className="text-xs text-gray-500">Monthly Sales</div>
        </div>
        <div className="bg-blue-50 rounded-lg px-4 py-2 text-right">
          <div className="text-lg font-bold">₱{totalDrPurchases.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div className="text-xs text-gray-500">Total DR Purchases</div>
        </div>
        <div className="bg-orange-50 rounded-lg px-4 py-2 text-right">
          <div className="text-lg font-bold">₱{totalSiPurchases.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div className="text-xs text-gray-500">Total Sales Invoice Purchases</div>
        </div>
      </div>
      <div className="border-b-2 border-black mb-2 shrink-0" />
      {['anlurich', 'avenders'].includes(branchId) && (
        <button onClick={() => (window.location.href = '/bookings')} className="bg-blue-900 text-white px-5 py-2 rounded-lg font-bold mb-2">Check Booking Service Schedules</button>
      )}

      <div className="bg-white rounded-xl shadow p-4 mb-2 shrink-0">
        <div className="flex flex-wrap items-end gap-2 mb-3" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchInvoices(); } }}>
          <div>
            <div className="text-xs font-medium text-center mb-1">Month / Year</div>
            <input type="month" className="border rounded px-2 py-1" value={searchMonth} onChange={(e) => setSearchMonth(e.target.value)} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Supplier Name</div>
            <input className="border rounded px-2 py-1" style={{ width: '40ch' }} value={searchSupplier} onChange={(e) => setSearchSupplier(e.target.value)} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Invoice No.</div>
            <input className="border rounded px-2 py-1" style={{ width: '20ch' }} value={searchInvoiceNo} onChange={(e) => setSearchInvoiceNo(e.target.value)} />
          </div>
          <button onClick={searchInvoices} className="bg-blue-700 text-white px-5 py-1.5 rounded-lg">Search Invoice</button>
        </div>
        <div className="flex flex-wrap items-end gap-2" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchProducts(); } }}>
          <div>
            <div className="text-xs font-medium text-center mb-1">Barcode</div>
            <input className="border rounded px-2 py-1" style={{ width: '20ch' }} value={searchBarcode} onChange={(e) => setSearchBarcode(e.target.value)} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Part Number</div>
            <input className="border rounded px-2 py-1" style={{ width: '20ch' }} value={searchPart} onChange={(e) => setSearchPart(e.target.value)} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Brand</div>
            <input className="border rounded px-2 py-1" style={{ width: '20ch' }} value={searchBrand} onChange={(e) => setSearchBrand(e.target.value)} />
          </div>
          <button onClick={searchProducts} className="bg-teal-600 text-white px-5 py-1.5 rounded-lg">Search Product</button>
        </div>
      </div>

      {searched && mode === 'invoice' && (
        <div className="bg-white rounded-xl shadow overflow-auto max-h-40 mb-2 shrink-0">
          <table className="w-full" style={{ fontSize: '20px' }}>
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="text-left p-2">Invoice Date</th>
                <th className="text-left p-2">Invoice No.</th>
                <th className="text-left p-2">Supplier Name</th>
                <th className="text-right p-2">Total Amount</th>
                <th className="text-center p-2">Status</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {invoiceResults.map((inv, i) => (
                <tr key={inv.id || i} className="border-t">
                  <td className="p-2">{formatDate(inv.invoiceDate)}</td>
                  <td className="p-2 font-medium">{inv.invoiceNumber || inv.invoiceNo}</td>
                  <td className="p-2">{inv.supplierName}</td>
                  <td className="p-2 text-right">₱{Number(inv.grandTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="p-2 text-center">{String(inv.status || 'unpaid').toLowerCase() === 'paid' ? 'Paid' : 'UnPaid'}</td>
                  <td className="p-2 text-center"><button onClick={() => setViewing(inv)} className="text-blue-600 font-medium">View / Edit</button></td>
                </tr>
              ))}
              {invoiceResults.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-gray-400">No purchase invoices found</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {searched && mode === 'product' && (
        <div className="bg-white rounded-xl shadow overflow-auto max-h-40 mb-2 shrink-0">
          <table className="w-full" style={{ fontSize: '20px' }}>
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="text-left p-2">Invoice Date</th>
                <th className="text-left p-2">Invoice No.</th>
                <th className="text-left p-2">Supplier Name</th>
                <th className="text-left p-2">Part Number</th>
                <th className="text-left p-2">Brand</th>
                <th className="text-left p-2" style={{ minWidth: '280px' }}>Description</th>
                <th className="text-center p-2">Qty</th>
                <th className="text-right p-2">Net Price</th>
                <th className="text-right p-2">Total Amount</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {invoiceResults.map((h, i) => {
                const net = Number(h.netPrice || h.price || 0);
                const qty = Number(h.qty || h.quantity || 0);
                const total = Number(h.total || net * qty || 0);
                return (
                <tr key={i} className="border-t">
                  <td className="p-2 whitespace-nowrap">{formatDate(h.invoiceDate)}</td>
                  <td className="p-2">{h.invoiceNumber || '—'}</td>
                  <td className="p-2">{h.supplierName || '—'}</td>
                  <td className="p-2">{h.partNumber || '—'}</td>
                  <td className="p-2">{h.brand || '—'}</td>
                  <td className="p-2" style={{ minWidth: '280px' }}>{h.description || h.productName || '—'}</td>
                  <td className="p-2 text-center">{qty || '—'}</td>
                  <td className="p-2 text-right">{net ? `₱${net.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}</td>
                  <td className="p-2 text-right">{total ? `₱${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}</td>
                  <td className="p-2 text-center"><button onClick={() => setViewing(invoices.find((inv) => inv.id === h.invoiceId) || { ...h, id: h.invoiceId, lines: [h] })} className="text-blue-600 font-medium">View</button></td>
                </tr>
                );
              })}
              {invoiceResults.length === 0 && <tr><td colSpan={10} className="p-4 text-center text-gray-400">No supplier invoice items found</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {branchId === 'anlurich' && (
        <>
          <div className="flex items-center gap-3 mb-2">
            <div className="font-semibold">LOW STOCK Items</div>
            <button onClick={() => setShowLowStock(true)} className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-1.5 rounded-lg font-bold text-sm">Show List</button>
          </div>
          {showLowStock && (
            <div className="bg-white rounded-lg shadow overflow-x-auto">
              <table className="w-full text-[18px]">
                <thead className="bg-teal-500 text-white">
                  <tr>
                    <th className="text-left p-2">Part Number</th>
                    <th className="text-center p-2">Qty</th>
                    <th className="text-left p-2">Brand</th>
                    <th className="text-left p-2">Product Description</th>
                  </tr>
                </thead>
                <tbody>
                  {products.filter((p) => (p.quantity ?? 0) <= (p.reorderPointQty ?? p.bufferOrderQty ?? 0)).map((p) => (
                    <tr key={p.id} className="border-t">
                      <td className="p-2">{p.partNumber}</td>
                      <td className="p-2 text-center">{p.quantity ?? 0}</td>
                      <td className="p-2">{p.brand || '—'}</td>
                      <td className="p-2">{p.description || p.name}</td>
                    </tr>
                  ))}
                  {products.filter((p) => (p.quantity ?? 0) <= (p.reorderPointQty ?? p.bufferOrderQty ?? 0)).length === 0 && (
                    <tr><td colSpan={4} className="p-4 text-center text-gray-400">No low stock items</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {viewing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold mb-2">Invoice {viewing.invoiceNumber} — {viewing.supplierName}</h3>
            <table className="w-full text-sm mb-3">
              <thead className="bg-gray-100">
                <tr>
                  <th className="text-left p-2">Part No.</th>
                  <th className="text-left p-2">Brand</th>
                  <th className="text-left p-2">Description</th>
                  <th className="text-center p-2">Qty</th>
                  <th className="text-right p-2">Price</th>
                </tr>
              </thead>
              <tbody>
                {(viewing.lines || []).map((line: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="p-1">{line.partNumber}</td>
                    <td className="p-1">{line.brand}</td>
                    <td className="p-1">{line.description}</td>
                    <td className="p-1 text-center">
                      <input type="number" className="border rounded w-16 text-center" value={line.qty || line.quantity || 0} onChange={(e) => updateViewLine(i, 'qty', parseInt(e.target.value) || 0)} />
                    </td>
                    <td className="p-1 text-right">
                      <input className="border rounded w-28 text-right" value={Number(line.price || line.costPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} onChange={(e) => updateViewLine(i, 'price', Math.round((parseFloat(e.target.value.replace(/,/g, '')) || 0) * 100) / 100)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-right font-bold mb-3">Grand Total: ₱{viewing.grandTotal?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="flex gap-3">
              <button onClick={() => setViewing(null)} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">Close</button>
              <button onClick={deleteViewingInvoice} className="flex-1 bg-red-600 text-white py-2 rounded-lg">Delete Invoice</button>
              <button onClick={saveEditedInvoice} className="flex-1 bg-green-600 text-white py-2 rounded-lg">Save Changes</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
