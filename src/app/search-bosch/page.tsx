'use client';

import { useState } from 'react';
import { currentBranch } from '../../lib/branchData';

const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDate = (value?: string) => {
  if (!value) return '—';
  const raw = String(value);
  const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
  if (isNaN(d.getTime())) return raw;
  return `${d.toLocaleDateString('en-US', { month: 'short' })}. ${d.getDate()}, ${d.getFullYear()}`;
};

export default function SearchBoschPage() {
  const [invoiceNo, setInvoiceNo] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [productResults, setProductResults] = useState<any[]>([]);
  const [searched, setSearched] = useState(false);
  const [searchMode, setSearchMode] = useState<'invoice' | 'product'>('invoice');
  const [viewing, setViewing] = useState<any>(null);

  const loadInvoices = async () => {
    const branch = currentBranch() || '';
    const res = await fetch(`/api/records?table=bosch_sales&branch=${branch}`, { cache: 'no-store' });
    const rows = await res.json().catch(() => []);
    return Array.isArray(rows) ? rows : [];
  };

  const searchInvoices = async () => {
    const list = await loadInvoices();
    const qInv = invoiceNo.trim().toLowerCase();
    const found = list.filter((inv: any) => {
      const date = String(inv.date || inv.dateTime || '').slice(0, 10);
      if (dateFrom && date && date < dateFrom) return false;
      if (dateTo && date && date > dateTo) return false;
      if (qInv && !String(inv.invoiceNo || '').toLowerCase().includes(qInv)) return false;
      return true;
    }).sort((a: any, b: any) => String(b.date || b.dateTime || '').localeCompare(String(a.date || a.dateTime || '')));
    setResults(found);
    setProductResults([]);
    setSearchMode('invoice');
    setSearched(true);
  };

  const searchProducts = async () => {
    const list = await loadInvoices();
    const qPart = partNumber.trim().toLowerCase();
    const qName = productName.trim().toLowerCase();
    const qDesc = description.trim().toLowerCase();
    const matches: any[] = [];
    list.forEach((inv: any) => {
      const lines = inv.lines || inv.items || [];
      lines.forEach((line: any) => {
        const pn = String(line.partNumber || '').toLowerCase();
        const name = String(line.productName || line.name || '').toLowerCase();
        const desc = String(line.description || '').toLowerCase();
        if (qPart && !pn.includes(qPart)) return;
        if (qName && !name.includes(qName)) return;
        if (qDesc && !desc.includes(qDesc)) return;
        if (!qPart && !qName && !qDesc) return;
        matches.push({
          ...line,
          invoiceNo: inv.invoiceNo,
          date: inv.date || inv.dateTime,
          customer: inv.customerName,
          invoiceId: inv.id,
        });
      });
    });
    setProductResults(matches);
    setResults([]);
    setSearchMode('product');
    setSearched(true);
  };

  const remove = async (row: any) => {
    if (!confirm(`Delete Bosch sales invoice ${row.invoiceNo}?`)) return;
    const branch = currentBranch() || '';
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'bosch_sales', deleteId: row.id, branch }) });
    setResults((prev) => prev.filter((r) => r.id !== row.id));
  };

  return (
    <div className="p-4">
      <h1 className="text-2xl font-black mb-1" style={{ color: '#002366' }}>Search Bosch Sales</h1>
      <p className="text-sm text-gray-500 mb-4">Search by invoice or by product from recorded Bosch sales</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        {/* Panel 1: Invoice Search */}
        <div className="bg-white rounded-xl shadow p-4">
          <div className="font-bold mb-3" style={{ color: '#002366' }}>Invoice Search</div>
          <div className="space-y-2">
            <div>
              <div className="text-xs mb-1">Invoice No.</div>
              <input className="border rounded px-3 py-2 w-full" placeholder="Invoice number" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-xs mb-1">Date From</div>
                <input type="date" className="border rounded px-3 py-2 w-full" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div>
                <div className="text-xs mb-1">Date To</div>
                <input type="date" className="border rounded px-3 py-2 w-full" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
            </div>
            <button onClick={searchInvoices} className="bg-[#002366] text-white px-4 py-2 rounded-lg font-bold w-full mt-2">Search Invoices</button>
          </div>
        </div>

        {/* Panel 2: Product Search */}
        <div className="bg-white rounded-xl shadow p-4">
          <div className="font-bold mb-3" style={{ color: '#002366' }}>Product Search</div>
          <div className="space-y-2">
            <div>
              <div className="text-xs mb-1">Part Number</div>
              <input className="border rounded px-3 py-2 w-full" placeholder="Part number" value={partNumber} onChange={(e) => setPartNumber(e.target.value)} />
            </div>
            <div>
              <div className="text-xs mb-1">Product Name</div>
              <input className="border rounded px-3 py-2 w-full" placeholder="Product name" value={productName} onChange={(e) => setProductName(e.target.value)} />
            </div>
            <div>
              <div className="text-xs mb-1">Description</div>
              <input className="border rounded px-3 py-2 w-full" placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <button onClick={searchProducts} className="bg-green-700 text-white px-4 py-2 rounded-lg font-bold w-full mt-2">Search Products</button>
          </div>
        </div>
      </div>

      {searched && searchMode === 'invoice' && (
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <div className="p-3 font-bold border-b">Invoice Results ({results.length})</div>
          {results.length === 0 ? (
            <div className="p-8 text-center text-gray-500">No invoices found.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-white" style={{ background: '#002366' }}>
                <tr>
                  <th className="p-2 text-center">Date</th>
                  <th className="p-2 text-center">Invoice No.</th>
                  <th className="p-2 text-center">Customer</th>
                  <th className="p-2 text-center">Total</th>
                  <th className="p-2 text-center"></th>
                </tr>
              </thead>
              <tbody>
                {results.map((r: any) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2 text-center">{formatDate(r.date || r.dateTime)}</td>
                    <td className="p-2 text-center">{r.invoiceNo}</td>
                    <td className="p-2 text-center">{r.customerName || '—'}</td>
                    <td className="p-2 text-center">{money(r.total)}</td>
                    <td className="p-2 text-center">
                      <button onClick={() => setViewing(r)} className="text-blue-700 font-bold mr-2">View</button>
                      <button onClick={() => remove(r)} className="text-red-600 font-black">X</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {searched && searchMode === 'product' && (
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <div className="p-3 font-bold border-b">Product Results ({productResults.length})</div>
          {productResults.length === 0 ? (
            <div className="p-8 text-center text-gray-500">No products found.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-white" style={{ background: '#002366' }}>
                <tr>
                  <th className="p-2 text-center">Date</th>
                  <th className="p-2 text-center">Invoice No.</th>
                  <th className="p-2 text-center">Part Number</th>
                  <th className="p-2 text-center">Product Name</th>
                  <th className="p-2 text-center">Description</th>
                  <th className="p-2 text-center">Qty</th>
                  <th className="p-2 text-center">Price</th>
                  <th className="p-2 text-center">Total</th>
                </tr>
              </thead>
              <tbody>
                {productResults.map((p: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="p-2 text-center">{formatDate(p.date)}</td>
                    <td className="p-2 text-center">{p.invoiceNo}</td>
                    <td className="p-2 text-center">{p.partNumber}</td>
                    <td className="p-2 text-center">{p.productName || p.name || '—'}</td>
                    <td className="p-2 text-center">{p.description || '—'}</td>
                    <td className="p-2 text-center">{p.qty}</td>
                    <td className="p-2 text-center">{money(p.price)}</td>
                    <td className="p-2 text-center">{money(Number(p.qty || 0) * Number(p.price || 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-4 w-full max-w-2xl max-h-[90vh] overflow-auto">
            <div className="flex justify-between mb-3">
              <div className="font-bold text-lg">Invoice {viewing.invoiceNo}</div>
              <button onClick={() => setViewing(null)} className="bg-gray-700 text-white px-3 py-1 rounded">Close</button>
            </div>
            <div className="text-sm mb-3">
              <div>Date: {formatDate(viewing.date || viewing.dateTime)}</div>
              <div>Customer: {viewing.customerName || '—'}</div>
              <div>Total: {money(viewing.total)}</div>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-2 text-left">Part Number</th>
                  <th className="p-2 text-left">Description</th>
                  <th className="p-2 text-center">Qty</th>
                  <th className="p-2 text-right">Price</th>
                  <th className="p-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {(viewing.lines || viewing.items || []).map((l: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="p-2">{l.partNumber}</td>
                    <td className="p-2">{l.description || l.productName || l.name}</td>
                    <td className="p-2 text-center">{l.qty}</td>
                    <td className="p-2 text-right">{money(l.price)}</td>
                    <td className="p-2 text-right">{money(Number(l.qty || 0) * Number(l.price || 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
