'use client';

import { useState, useEffect } from 'react';
import { loadSalesCloud, loadNoInvoicesCloud, currentBranch, formatDate } from '../../lib/branchData';

function pointsFor(sale: any) {
  if (!sale || sale.noInvoice || sale.noPoints) return 0;
  return Math.floor((Number(sale.total) || 0) / 200);
}

export default function SearchInvoicePage() {
  const [results, setResults] = useState<any[]>([]);
  const [searched, setSearched] = useState(false);
  const yearNow = new Date().getFullYear();
  const [monthFrom, setMonthFrom] = useState(`${yearNow}-01`);
  const [monthTo, setMonthTo] = useState(`${yearNow}-12`);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [customer, setCustomer] = useState('');

  const handleSearch = async () => {
    const [pos, noInv] = await Promise.all([
      loadSalesCloud().catch(() => []),
      loadNoInvoicesCloud().catch(() => []),
    ]);
    const fresh = [...pos, ...noInv];
    const filtered = fresh.filter((s: any) => {
      const saleMonth = String(s.date || s.dateTime || '').slice(0, 7);
      if (monthFrom && saleMonth && saleMonth < monthFrom) return false;
      if (monthTo && saleMonth && saleMonth > monthTo) return false;
      if (invoiceNo && !String(s.invoiceNo || '').toLowerCase().includes(invoiceNo.toLowerCase())) return false;
      if (customer && !String(s.customerName || '').toLowerCase().includes(customer.toLowerCase())) return false;
      return true;
    });
    setResults(filtered);
    setSearched(true);
  };

  const downloadAll = async () => {
    const branch = currentBranch() || '';
    const [salesRes, noInvRes] = await Promise.all([
      fetch(`/api/records?table=sales&branch=${branch}`, { cache: 'no-store' }),
      fetch(`/api/records?table=no_invoices&branch=${branch}`, { cache: 'no-store' }),
    ]);
    const sales = await salesRes.json().catch(() => []);
    const noInvoices = await noInvRes.json().catch(() => []);
    const list = [...(Array.isArray(sales) ? sales : []), ...(Array.isArray(noInvoices) ? noInvoices : [])];
    if (!list.length) return alert('No invoices found.');
    const XLSX = await import('xlsx');
    const data: any[] = [];
    list.forEach((s: any) => {
      const lines = s.lines || s.items || [];
      const base = {
        Date: s.date || s.dateTime || '',
        'Invoice No': s.invoiceNo || '',
        Customer: s.customerName || '',
        Contact: s.customerPhone || '',
        'Plate No': s.plateNo || '',
        Type: s.noInvoice ? 'No Invoice' : 'POS',
        Branch: s.branch || branch,
        'Invoice Total': Number(s.total || 0),
      };
      if (!lines.length) {
        data.push({ ...base, 'Part Number': '', Description: '', Brand: '', Qty: '', Price: '', 'Line Total': '' });
      } else {
        lines.forEach((line: any) => {
          data.push({
            ...base,
            'Part Number': line.partNumber || '',
            Description: line.description || '',
            Brand: line.brand || '',
            Qty: Number(line.qty || 0),
            Price: Number(line.price || 0),
            'Line Total': Number(line.total || (Number(line.qty || 0) * Number(line.price || 0))),
          });
        });
      }
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'All Sales with Parts');
    XLSX.writeFile(wb, `all-sales-parts-${branch}.xlsx`);
  };

  const handleMassUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const XLSX = await import('xlsx');
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    const branch = currentBranch() || 'unknown';
    let saved = 0;
    for (const row of rows as any[]) {
      const sale = {
        id: `${branch}-${row['Invoice No'] || row.invoiceNo || Date.now()}`,
        branch,
        date: row.Date || row.date || '',
        invoiceNo: row['Invoice No'] || row.invoiceNo || '',
        customerName: row.Customer || row.customerName || '',
        customerPhone: row.Contact || '',
        plateNo: row['Plate No'] || '',
        total: Number(row.Total || 0),
        noInvoice: String(row.Type || '').toLowerCase().includes('no'),
      };
      try {
        await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table: 'sales', row: sale }),
        });
        saved++;
      } catch {}
    }
    alert(`Uploaded ${saved} of ${rows.length} invoices.`);
    e.target.value = '';
  };

  const downloadResults = async () => {
    if (!results.length) return alert('Search first, then download.');
    const XLSX = await import('xlsx');
    const rows = results.map((s: any) => ({
      Date: formatDate(s.date || s.dateTime || s.createdAt),
      'Invoice No': s.invoiceNo || '',
      Customer: s.customerName || '',
      Contact: s.customerPhone || '',
      'Plate No': s.plateNo || '',
      Total: Number(s.total || 0),
      Points: pointsFor(s),
      Type: s.noInvoice ? 'No Invoice' : 'POS',
      Branch: s.branch || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sales');
    XLSX.writeFile(wb, `sales-invoices-${currentBranch()}.xlsx`);
  };

  useEffect(() => { handleSearch(); }, []);

  return (
    <div className="min-h-screen p-4">
      <h1 className="text-xl font-bold mb-4">Search Invoices</h1>
      <div className="bg-white rounded-xl shadow p-4 mb-4 flex flex-wrap gap-2 items-end">
        <div>
          <div className="text-xs mb-1">Month From</div>
          <input type="month" value={monthFrom} onChange={(e) => setMonthFrom(e.target.value)} className="border rounded px-2 py-1" />
        </div>
        <div>
          <div className="text-xs mb-1">Month To</div>
          <input type="month" value={monthTo} onChange={(e) => setMonthTo(e.target.value)} className="border rounded px-2 py-1" />
        </div>
        <div>
          <div className="text-xs mb-1">Invoice No</div>
          <input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="border rounded px-2 py-1" />
        </div>
        <div>
          <div className="text-xs mb-1">Customer</div>
          <input value={customer} onChange={(e) => setCustomer(e.target.value)} className="border rounded px-2 py-1" />
        </div>
        <button onClick={handleSearch} className="bg-blue-700 text-white px-4 py-2 rounded-lg">Search</button>
        <button onClick={downloadResults} className="bg-green-700 text-white px-4 py-2 rounded-lg">Download</button>
        <button onClick={downloadAll} className="bg-purple-600 text-white px-4 py-2 rounded-lg">Download All Records</button>
        <label className="bg-green-600 text-white px-4 py-2 rounded-lg cursor-pointer">
          Mass Upload
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleMassUpload} />
        </label>
      </div>
      {searched && results.length === 0 && <div className="text-center text-gray-500 py-8">No invoices found.</div>}
      {results.length > 0 && (
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="p-2">Date</th>
                <th className="p-2">Invoice No</th>
                <th className="p-2">Customer</th>
                <th className="p-2">Total</th>
                <th className="p-2">Type</th>
              </tr>
            </thead>
            <tbody>
              {results.map((s: any) => (
                <tr key={s.id} className="border-t">
                  <td className="p-2 text-center">{formatDate(s.date)}</td>
                  <td className="p-2 text-center">{s.invoiceNo}</td>
                  <td className="p-2 text-center">{s.customerName || '—'}</td>
                  <td className="p-2 text-center">₱{Number(s.total || 0).toLocaleString()}</td>
                  <td className="p-2 text-center">{s.noInvoice ? 'No Invoice' : 'POS'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
