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
  const today = new Date().toISOString().slice(0, 10);
  const [dateFrom, setDateFrom] = useState(`${yearNow}-01-01`);
  const [dateTo, setDateTo] = useState(today);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [customer, setCustomer] = useState('');
  const [viewing, setViewing] = useState<any>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [showDownload, setShowDownload] = useState(false);
  const [downloadAllRecords, setDownloadAllRecords] = useState(false);
  const [dlDateFrom, setDlDateFrom] = useState(`${yearNow}-01-01`);
  const [dlDateTo, setDlDateTo] = useState(today);

  const getType = (s: any) => {
    if (s.noInvoice) return 'No Invoice';
    const isDR = String(s.invoiceType || '').toLowerCase().includes('dr');
    if (s.source === 'bosch' || s.bosch) {
      return isDR ? 'Bosch DR Invoice' : 'Bosch Sales Invoice';
    }
    return isDR ? 'DR Invoice' : 'Sales Invoice';
  };

  const remove = async (sale: any) => {
    if (!confirm(`Delete invoice ${sale.invoiceNo}?`)) return;
    const table = sale.noInvoice ? 'no_invoices' : (sale.source === 'bosch' || sale.bosch ? 'bosch_sales' : 'sales');
    const branch = sale.branch || currentBranch() || '';
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table, deleteId: sale.id, branch }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.ok === false) { alert('Delete failed on the Neon database. ' + (body.error || '')); return; }
    setResults((prev) => prev.filter((s) => s.id !== sale.id));
    alert('Deleted from Neon database.');
  };

  const deleteSelected = async () => {
    const picks = results.filter((s) => selected.includes(s.id));
    if (!picks.length) return alert('Select at least one invoice.');
    if (!confirm('Delete ' + picks.length + ' selected invoice(s)?')) return;
    for (const sale of picks) {
      const table = sale.noInvoice ? 'no_invoices' : (sale.source === 'bosch' || sale.bosch ? 'bosch_sales' : 'sales');
      const branch = sale.branch || currentBranch() || '';
      await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table, deleteId: sale.id, branch }) }).catch(() => {});
    }
    setResults((prev) => prev.filter((s) => !selected.includes(s.id)));
    setSelected([]);
    alert('Deleted ' + picks.length + ' invoice(s).');
  };

  const reprint = (sale: any) => {
    const lines = sale.lines || sale.items || [];
    const rows = lines.map((l: any) => `<tr><td>${l.partNumber || ''}</td><td>${l.description || ''}</td><td>${l.brand || ''}</td><td style="text-align:center">${l.qty || 0}</td><td style="text-align:right">${Number(l.price || 0).toFixed(2)}</td><td style="text-align:right">${Number(l.total || (Number(l.qty||0)*Number(l.price||0))).toFixed(2)}</td></tr>`).join('');
    const html = `<!doctype html><html><head><title>Reprint ${sale.invoiceNo || ''}</title>
      <style>
        @page { size: A5; margin: 12mm; }
        body { font-family: Arial, sans-serif; font-size: 12px; }
        h1 { text-align: right; margin: 0 0 8px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border-bottom: 1px solid #ccc; padding: 4px; }
        th { background: #e0f2fe; }
        .tot { text-align: right; font-weight: bold; margin-top: 10px; }
      </style></head><body>
      <h1>BILLING STATEMENT</h1>
      <div><b>Invoice No:</b> ${sale.invoiceNo || ''}</div>
      <div><b>Date:</b> ${sale.dateTime || sale.date || ''}</div>
      <div><b>Customer:</b> ${sale.customerName || ''}</div>
      <div><b>Contact:</b> ${sale.customerPhone || ''}</div>
      <div><b>Plate:</b> ${sale.plateNo || ''}</div>
      <table><thead><tr><th>Part No.</th><th>Description</th><th>Brand</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div class="tot">Grand Total: ₱${Number(sale.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
      <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 400); };</script>
      </body></html>`;
    const w = window.open('', '_blank', 'width=800,height=700');
    if (!w) return alert('Allow pop-ups to print.');
    w.document.write(html);
    w.document.close();
  };

  const handleSearch = async () => {
    const branch = currentBranch() || '';
    const [pos, noInv, bosch] = await Promise.all([
      loadSalesCloud().catch(() => []),
      loadNoInvoicesCloud().catch(() => []),
      fetch(`/api/records?table=bosch_sales&branch=${branch}`, { cache: 'no-store' }).then(r => r.json()).catch(() => []),
    ]);
    const fresh = [...pos, ...noInv, ...(Array.isArray(bosch) ? bosch : [])];
    const filtered = fresh.filter((s: any) => {
      if (branch && String(s.branch || '').toLowerCase() !== branch.toLowerCase()) return false;
      const saleDate = String(s.date || s.dateTime || '').slice(0, 10);
      if (dateFrom && saleDate && saleDate < dateFrom) return false;
      if (dateTo && saleDate && saleDate > dateTo) return false;
      if (invoiceNo && !String(s.invoiceNo || '').toLowerCase().includes(invoiceNo.toLowerCase())) return false;
      if (customer && !String(s.customerName || '').toLowerCase().includes(customer.toLowerCase())) return false;
      return true;
    });
    filtered.sort((a: any, b: any) => {
      const da = String(a.date || a.dateTime || '').slice(0, 10);
      const db = String(b.date || b.dateTime || '').slice(0, 10);
      if (db !== da) return db.localeCompare(da); // latest date first
      const ta = String(a.invoiceType || '').toLowerCase();
      const tb = String(b.invoiceType || '').toLowerCase();
      if (ta !== tb) return ta.localeCompare(tb);
      const na = String(a.invoiceNo || a.invoiceNumber || '');
      const nb = String(b.invoiceNo || b.invoiceNumber || '');
      return nb.localeCompare(na, undefined, { numeric: true }); // highest invoice no first
    });
    setResults(filtered);
    setSelected([]);
    setSearched(true);
  };

  const downloadAll = async () => {
    const branch = currentBranch() || '';
    const [salesRes, noInvRes, boschRes] = await Promise.all([
      fetch(`/api/records?table=sales&branch=${branch}&limit=20000`, { cache: 'no-store' }),
      fetch(`/api/records?table=no_invoices&branch=${branch}&limit=20000`, { cache: 'no-store' }),
      fetch(`/api/records?table=bosch_sales&branch=${branch}&limit=20000`, { cache: 'no-store' }),
    ]);
    const sales = await salesRes.json().catch(() => []);
    const noInvoices = await noInvRes.json().catch(() => []);
    const bosch = await boschRes.json().catch(() => []);
    const list = [...(Array.isArray(sales) ? sales : []), ...(Array.isArray(noInvoices) ? noInvoices : []), ...(Array.isArray(bosch) ? bosch : [])]
      .filter((s: any) => String(s.branch || '').toLowerCase() === branch.toLowerCase());
    if (!list.length) return alert('No invoices found.');
    const XLSX = await import('xlsx');
    const data: any[] = [];
    list.forEach((s: any) => {
      const lines = s.lines || s.items || [];
      const grand = Number(s.total || s.grandTotal || 0);
      const netVat = Number(s.netOfVAT || (grand / 1.12));
      const vat12 = Number(s.vat || (grand - netVat));
      const ewt = Number(s.ewt || 0);
      const base = {
        'Date & Time': s.dateTime || s.date || '',
        Date: String(s.date || '').slice(0, 10),
        'Invoice No': s.invoiceNo || s.invoiceNumber || '',
        'Invoice Type': getType(s),
        'Customer Name': s.customerName || '',
        'Payment Type': s.paymentMethod || '',
        Address: s.address || '',
        'TIN No': s.tin || '',
        'Contact No': s.customerPhone || '',
        'Plate No': s.plateNo || '',
        'Vehicle Type': s.vehicleType || '',
        Points: Number(s.pointsRedeemed || 0),
        Subtotal: Number(s.subtotal || grand),
        Discount: Number(s.discount || 0),
        'Grand Total': grand,
        'Cash Tender': Number(s.cashTender || 0),
        Change: Number(s.change || 0),
        'Net of VAT': Math.round(netVat * 100) / 100,
        '12% VAT': Math.round(vat12 * 100) / 100,
        'Less EWT': ewt,
        Branch: s.branch || branch,
      };
      if (!lines.length) {
        data.push({ ...base, 'Part Number': '', Description: '', Brand: '', Qty: '', Unit: '', Price: '', 'Line Total': '' });
      } else {
        lines.forEach((line: any) => {
          data.push({
            ...base,
            'Part Number': line.partNumber || '',
            Description: line.description || '',
            Brand: line.brand || '',
            Qty: Number(line.qty || 0),
            Unit: line.unit || '',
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
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]) as any[];
    if (!rows.length) return alert('Empty file');
    const branch = currentBranch() || 'unknown';
    const groups: Record<string, any> = {};
    rows.forEach((r) => {
      const invNo = String(r['Invoice No'] || r.invoiceNo || '').trim();
      if (!invNo) return;
      const key = `${branch}-${invNo}`;
      if (!groups[key]) {
        const type = String(r['Invoice Type'] || r.Type || '').toLowerCase();
        groups[key] = {
          id: key,
          branch,
          date: String(r.Date || r.date || '').trim(),
          dateTime: String(r['Date & Time'] || r.dateTime || '').trim(),
          invoiceNo: invNo,
          invoiceType: String(r['Invoice Type'] || r.Type || '').trim(),
          customerName: String(r['Customer Name'] || r.Customer || r.customerName || '').trim(),
          paymentMethod: String(r['Payment Type'] || r.paymentMethod || '').trim(),
          address: String(r.Address || r.address || '').trim(),
          tin: String(r['TIN No'] || r.tin || '').trim(),
          customerPhone: String(r['Contact No'] || r.Contact || r.customerPhone || '').trim(),
          plateNo: String(r['Plate No'] || r.plateNo || '').trim(),
          vehicleType: String(r['Vehicle Type'] || r.vehicleType || '').trim(),
          pointsRedeemed: Number(r.Points || 0),
          subtotal: Number(r.Subtotal || 0),
          discount: Number(r.Discount || 0),
          total: Number(r['Grand Total'] || r.Total || r['Invoice Total'] || r.total || 0),
          cashTender: Number(r['Cash Tender'] || 0),
          change: Number(r.Change || 0),
          netOfVAT: Number(r['Net of VAT'] || 0),
          vat: Number(r['12% VAT'] || 0),
          ewt: Number(r['Less EWT'] || 0),
          noInvoice: type.includes('no'),
          items: [],
        };
      }
      const partNumber = String(r['Part Number'] || r.partNumber || '').trim();
      if (partNumber) {
        const qty = Number(r.Qty || r.qty || 0);
        const price = Number(r.Price || r.price || 0);
        groups[key].items.push({
          partNumber,
          description: String(r.Description || r.description || '').trim(),
          brand: String(r.Brand || r.brand || '').trim(),
          qty,
          unit: String(r.Unit || r.unit || '').trim(),
          price,
          total: Number(r['Line Total'] || (qty * price)),
        });
      }
    });
    const invoices = Object.values(groups);
    let saved = 0;
    for (const sale of invoices) {
      const table = sale.noInvoice ? 'no_invoices' : 'sales';
      try {
        await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table, row: sale }),
        });
        saved++;
      } catch {}
    }
    alert(`Uploaded ${saved} of ${invoices.length} invoices with line items.`);
    e.target.value = '';
  };

  const downloadResults = async () => {
    if (!results.length) return alert('Search first, then download.');
    const XLSX = await import('xlsx');
    const data: any[] = [];
    results.forEach((s: any) => {
      const lines = s.lines || s.items || [];
      const grand = Number(s.total || s.grandTotal || 0);
      const netVat = Number(s.netOfVAT || (grand / 1.12));
      const vat12 = Number(s.vat || (grand - netVat));
      const base = {
        'Date & Time': s.dateTime || s.date || '',
        Date: String(s.date || '').slice(0, 10),
        'Invoice No': s.invoiceNo || s.invoiceNumber || '',
        'Invoice Type': getType(s),
        'Customer Name': s.customerName || '',
        'Payment Type': s.paymentMethod || '',
        Address: s.address || '',
        'TIN No': s.tin || '',
        'Contact No': s.customerPhone || '',
        'Plate No': s.plateNo || '',
        'Vehicle Type': s.vehicleType || '',
        Points: Number(s.pointsRedeemed || 0),
        Subtotal: Number(s.subtotal || grand),
        Discount: Number(s.discount || 0),
        'Grand Total': grand,
        'Cash Tender': Number(s.cashTender || 0),
        Change: Number(s.change || 0),
        'Net of VAT': Math.round(netVat * 100) / 100,
        '12% VAT': Math.round(vat12 * 100) / 100,
        'Less EWT': Number(s.ewt || 0),
        Branch: s.branch || '',
      };
      if (!lines.length) {
        data.push({ ...base, 'Part Number': '', Description: '', Brand: '', Qty: '', Unit: '', Price: '', 'Line Total': '' });
      } else {
        lines.forEach((line: any) => {
          data.push({
            ...base,
            'Part Number': line.partNumber || '',
            Description: line.description || '',
            Brand: line.brand || '',
            Qty: Number(line.qty || 0),
            Unit: line.unit || '',
            Price: Number(line.price || 0),
            'Line Total': Number(line.total || (Number(line.qty || 0) * Number(line.price || 0))),
          });
        });
      }
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sales');
    XLSX.writeFile(wb, `sales-invoices-${currentBranch()}.xlsx`);
  };

  // Do not load records on page open — only when Search is clicked
  // useEffect(() => { handleSearch(); }, []);

  return (
    <div className="min-h-screen p-4">
      <h1 className="text-xl font-bold mb-4">Search Invoices</h1>
      <div className="bg-white rounded-xl shadow p-4 mb-4 flex flex-wrap gap-2 items-end">
        <div>
          <div className="text-xs mb-1">Date From</div>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border rounded px-2 py-1" />
        </div>
        <div>
          <div className="text-xs mb-1">Date To</div>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border rounded px-2 py-1" />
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
        <button onClick={() => setShowDownload(true)} className="bg-green-700 text-white px-4 py-2 rounded-lg">Download</button>
        <label className="bg-green-600 text-white px-4 py-2 rounded-lg cursor-pointer">
          Mass Upload
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleMassUpload} />
        </label>
      </div>
      {searched && results.length === 0 && <div className="text-center text-gray-500 py-8">No invoices found.</div>}
      {results.length > 0 && (
        <div>
          <div className="flex justify-end mb-2">
            <button onClick={deleteSelected} disabled={!selected.length} className="bg-red-600 text-white px-4 py-2 rounded-lg font-bold disabled:opacity-50">
              Delete Selected ({selected.length})
            </button>
          </div>
          <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="p-2 w-8"><input type="checkbox" checked={results.length > 0 && selected.length === results.length} onChange={(e) => setSelected(e.target.checked ? results.map((s) => s.id) : [])} /></th>
                <th className="p-2">Date</th>
                <th className="p-2">Invoice No</th>
                <th className="p-2">Customer</th>
                <th className="p-2">Total</th>
                <th className="p-2">Payment Type</th>
                <th className="p-2">Invoice Type</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {results.map((s: any) => (
                <tr key={s.id} className="border-t">
                  <td className="p-2 text-center"><input type="checkbox" checked={selected.includes(s.id)} onChange={(e) => setSelected((prev) => e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id))} /></td>
                  <td className="p-2 text-center">{formatDate(s.date)}</td>
                  <td className="p-2 text-center">{s.invoiceNo}</td>
                  <td className="p-2 text-center">{s.customerName || '—'}</td>
                  <td className="p-2 text-center">₱{Number(s.total || 0).toLocaleString()}</td>
                  <td className="p-2 text-center">{s.paymentMethod || s.paymentType || '—'}</td>
                  <td className="p-2 text-center">{getType(s)}</td>
                  <td className="p-2 text-center whitespace-nowrap">
                    <button onClick={() => setViewing(JSON.parse(JSON.stringify(s)))} className="text-blue-700 font-bold mr-3">View / Edit</button>
                    <button onClick={() => remove(s)} className="text-red-600 font-black">X</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}
      {viewing && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-4 w-full max-w-3xl max-h-[90vh] overflow-auto">
            <div className="flex justify-between mb-3 items-center">
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg">Invoice</span>
                <input className="border rounded px-2 py-1 font-bold text-lg w-40" value={viewing.invoiceNo || ''} onChange={(e) => setViewing({ ...viewing, invoiceNo: e.target.value })} />
              </div>
              <button onClick={() => setViewing(null)} className="bg-gray-700 text-white px-3 py-1 rounded">Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-3 text-sm">
              <label className="flex flex-col">Customer
                <input className="border rounded px-2 py-1" value={viewing.customerName || ''} onChange={(e) => setViewing({ ...viewing, customerName: e.target.value })} />
              </label>
              <label className="flex flex-col">Contact
                <input className="border rounded px-2 py-1" value={viewing.customerPhone || ''} onChange={(e) => setViewing({ ...viewing, customerPhone: e.target.value })} />
              </label>
              <label className="flex flex-col">Plate
                <input className="border rounded px-2 py-1" value={viewing.plateNo || ''} onChange={(e) => setViewing({ ...viewing, plateNo: e.target.value })} />
              </label>
              <label className="flex flex-col">Total
                <input type="number" step="0.01" className="border rounded px-2 py-1" value={viewing.total || 0} onChange={(e) => setViewing({ ...viewing, total: Number(e.target.value) || 0 })} />
              </label>
            </div>
            <table className="w-full text-sm mb-3">
              <thead className="bg-gray-100">
                <tr><th className="p-1">Part Number</th><th className="p-1">Description</th><th className="p-1">Brand</th><th className="p-1">Qty</th><th className="p-1">Price</th><th className="p-1">Total</th></tr>
              </thead>
              <tbody>
                {(viewing.lines || viewing.items || []).map((l: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="p-1"><input className="border rounded px-1 py-0.5 w-full" value={l.partNumber || ''} onChange={(e) => {
                      const lines = [...(viewing.lines || viewing.items || [])];
                      lines[i] = { ...lines[i], partNumber: e.target.value };
                      setViewing({ ...viewing, lines, items: lines });
                    }} /></td>
                    <td className="p-1"><input className="border rounded px-1 py-0.5 w-full" value={l.description || ''} onChange={(e) => {
                      const lines = [...(viewing.lines || viewing.items || [])];
                      lines[i] = { ...lines[i], description: e.target.value };
                      setViewing({ ...viewing, lines, items: lines });
                    }} /></td>
                    <td className="p-1"><input className="border rounded px-1 py-0.5 w-full" value={l.brand || ''} onChange={(e) => {
                      const lines = [...(viewing.lines || viewing.items || [])];
                      lines[i] = { ...lines[i], brand: e.target.value };
                      setViewing({ ...viewing, lines, items: lines });
                    }} /></td>
                    <td className="p-1"><input type="number" className="border rounded px-1 py-0.5 w-16 text-center" value={l.qty || 0} onChange={(e) => {
                      const lines = [...(viewing.lines || viewing.items || [])];
                      const qty = Number(e.target.value) || 0;
                      lines[i] = { ...lines[i], qty, total: qty * Number(lines[i].price || 0) };
                      setViewing({ ...viewing, lines, items: lines });
                    }} /></td>
                    <td className="p-1"><input type="number" step="0.01" className="border rounded px-1 py-0.5 w-24 text-right" value={l.price || 0} onChange={(e) => {
                      const lines = [...(viewing.lines || viewing.items || [])];
                      const price = Number(e.target.value) || 0;
                      lines[i] = { ...lines[i], price, total: Number(lines[i].qty || 0) * price };
                      setViewing({ ...viewing, lines, items: lines });
                    }} /></td>
                    <td className="p-1 text-right">₱{Number(l.total || (Number(l.qty || 0) * Number(l.price || 0)) || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex gap-2 justify-end">
              <button onClick={() => reprint(viewing)} className="bg-green-700 text-white px-4 py-2 rounded font-bold">Re-Print</button>
              <button onClick={async () => {
                const table = viewing.noInvoice ? 'no_invoices' : 'sales';
                const branch = viewing.branch || currentBranch() || '';
                const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table, row: viewing, branch }) });
                const result = await res.json().catch(() => ({}));
                if (res.ok && result.ok !== false) {
                  alert('Changes saved.');
                  setResults((prev) => prev.map((s) => s.id === viewing.id ? viewing : s));
                  setViewing(null);
                } else {
                  alert('Save failed. Try again.');
                }
              }} className="bg-blue-700 text-white px-4 py-2 rounded">Save Changes</button>
              <button onClick={() => setViewing(null)} className="border px-4 py-2 rounded">Cancel</button>
            </div>
          </div>
        </div>
      )}
      {showDownload && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-sm">
            <h2 className="font-bold text-lg mb-4">Download Invoices</h2>
            <label className="flex items-center gap-2 mb-3">
              <input type="checkbox" checked={downloadAllRecords} onChange={(e) => setDownloadAllRecords(e.target.checked)} />
              All Records
            </label>
            {!downloadAllRecords && (
              <div className="mb-4 space-y-2">
                <div>
                  <div className="text-sm mb-1">Date From</div>
                  <input type="date" value={dlDateFrom} onChange={(e) => setDlDateFrom(e.target.value)} className="border rounded px-2 py-1 w-full" />
                </div>
                <div>
                  <div className="text-sm mb-1">Date To</div>
                  <input type="date" value={dlDateTo} onChange={(e) => setDlDateTo(e.target.value)} className="border rounded px-2 py-1 w-full" />
                </div>
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowDownload(false)} className="border px-4 py-2 rounded">Cancel</button>
              <button onClick={async () => {
                setShowDownload(false);
                if (downloadAllRecords) {
                  await downloadAll();
                } else {
                  const branch = currentBranch() || '';
                  const [salesRes, noInvRes, boschRes] = await Promise.all([
                    fetch(`/api/records?table=sales&branch=${branch}`, { cache: 'no-store' }),
                    fetch(`/api/records?table=no_invoices&branch=${branch}`, { cache: 'no-store' }),
                    fetch(`/api/records?table=bosch_sales&branch=${branch}`, { cache: 'no-store' }),
                  ]);
                  const sales = await salesRes.json().catch(() => []);
                  const noInvoices = await noInvRes.json().catch(() => []);
                  const bosch = await boschRes.json().catch(() => []);
                  const all = [...(Array.isArray(sales) ? sales : []), ...(Array.isArray(noInvoices) ? noInvoices : []), ...(Array.isArray(bosch) ? bosch : [])];
                  const filtered = all.filter((s: any) => {
                    const d = String(s.date || s.dateTime || '').slice(0, 10);
                    if (dlDateFrom && d && d < dlDateFrom) return false;
                    if (dlDateTo && d && d > dlDateTo) return false;
                    return true;
                  });
                  if (!filtered.length) return alert('No records for the selected date range.');
                  const XLSX = await import('xlsx');
                  const data: any[] = [];
                  filtered.forEach((s: any) => {
                    const lines = s.lines || s.items || [];
                    const base = {
                      Date: s.date || s.dateTime || '',
                      'Invoice No': s.invoiceNo || '',
                      Customer: s.customerName || '',
                      Contact: s.customerPhone || '',
                      'Plate No': s.plateNo || '',
                      'Invoice Type': getType(s),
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
                  XLSX.utils.book_append_sheet(wb, ws, 'Sales with Parts');
                  XLSX.writeFile(wb, `sales-${dlDateFrom}-to-${dlDateTo}.xlsx`);
                }
              }} className="bg-green-700 text-white px-4 py-2 rounded">Download</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
