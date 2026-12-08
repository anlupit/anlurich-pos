'use client';

import { useState, useEffect } from 'react';
import { loadInvoices, loadInvoicesCloud, updateInvoices, currentBranch, formatDate, stripInvoicePhotos, searchInvoicesCloud, saveInvoice, deleteInvoiceRecord, clearOldInvoiceRecords, adjustStockByItem } from '../../lib/branchData';

function PriceField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text !== null ? text : (value ? Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
  return (
    <input
      inputMode="decimal"
      className="w-28 border rounded px-2 py-1 text-center"
      value={shown}
      onFocus={() => setText(value ? String(value) : '')}
      onChange={(e) => setText(e.target.value.replace(/[^0-9.]/g, ''))}
      onBlur={() => {
        const raw = String(text || '').replace(/[^0-9.]/g, '');
        onChange(raw ? Math.round((parseFloat(raw) || 0) * 100) / 100 : 0);
        setText(null);
      }}
    />
  );
}

export default function SearchPurchasePage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const year = new Date().getFullYear();
  const [monthFrom, setMonthFrom] = useState(`${year}-01`);
  const [monthTo, setMonthTo] = useState(`${year}-12`);
  const [supplier, setSupplier] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [part, setPart] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [mode, setMode] = useState<'invoice' | 'product'>('invoice');
  const [searched, setSearched] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [logo, setLogo] = useState('');

  useEffect(() => {
    setLogo(localStorage.getItem('anlurich-index-logo') || '/logo.png');
    clearOldInvoiceRecords().catch(() => {});
    // Do not load invoices until Search is clicked
  }, []);

  const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const monthOf = (value: string) => {
    const raw = String(value || '');
    if (/^\d{4}-\d{2}/.test(raw)) return raw.slice(0, 7);
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return '';
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  };

  const searchInvoices = (list: any[], filters = { monthFrom, monthTo, supplier, invoiceNo }) => {
    const qSupplier = filters.supplier.trim().toLowerCase();
    const qInv = filters.invoiceNo.trim().toLowerCase();
    const rows = list.filter((inv) => {
      const invDate = monthOf(inv.invoiceDate || inv.createdAt || '');
      if (filters.monthFrom && invDate && invDate < filters.monthFrom) return false;
      if (filters.monthTo && invDate && invDate > filters.monthTo) return false;
      if (qSupplier && !String(inv.supplierName || '').toLowerCase().includes(qSupplier)) return false;
      if (qInv && !`${inv.invoiceNumber || ''} ${inv.invoiceNo || ''}`.toLowerCase().includes(qInv)) return false;
      return true;
    }).sort((a, b) => {
      const dateA = String(a.invoiceDate || a.createdAt || '');
      const dateB = String(b.invoiceDate || b.createdAt || '');
      if (dateB !== dateA) return dateB.localeCompare(dateA);
      const supplierSort = String(a.supplierName || a.supplier || '').localeCompare(String(b.supplierName || b.supplier || ''));
      if (supplierSort) return supplierSort;
      const numA = parseInt(String(a.invoiceNumber || a.invoiceNo || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(String(b.invoiceNumber || b.invoiceNo || '').replace(/\D/g, ''), 10) || 0;
      return numB - numA;
    });
    setResults(rows);
    setMode('invoice');
    setSearched(true);
  };

  const searchProducts = (list: any[], filters = { barcode, part, brand }) => {
    const qBarcode = String(filters.barcode || '').trim().toLowerCase();
    const qPart = String(filters.part || '').trim().toLowerCase();
    const qBrand = String(filters.brand || '').trim().toLowerCase();
    const rows: any[] = [];
    (Array.isArray(list) ? list : []).forEach((inv) => {
      (Array.isArray(inv?.lines) ? inv.lines : []).forEach((line: any) => {
        const bc = String(line.barcode || '').toLowerCase();
        const pn = String(line.partNumber || line.partNo || line.oemPartNumber || '').toLowerCase();
        const br = String(line.brand || '').toLowerCase();
        const barcodeOk = !qBarcode || bc.includes(qBarcode);
        const partOk = !qPart || pn.includes(qPart);
        const brandOk = !qBrand || br.includes(qBrand);
        if (barcodeOk && partOk && brandOk) {
          rows.push({
            invoiceId: inv.id,
            invoiceDate: inv.invoiceDate,
            invoiceNumber: inv.invoiceNumber,
            supplierName: inv.supplierName,
            barcode: line.barcode,
            partNumber: line.partNumber || line.partNo,
            brand: line.brand,
            qty: line.qty || line.quantity,
            netAmount: line.netPrice || line.price || line.costPrice,
            totalAmount: Number(line.total || 0) || Number(line.qty || line.quantity || 0) * Number(line.netPrice || line.price || line.costPrice || 0),
          });
        }
      });
    });
    setResults(rows.sort((a, b) => {
      const date = String(b.invoiceDate || '').localeCompare(String(a.invoiceDate || ''));
      if (date) return date;
      const supplierSort = String(a.supplierName || '').localeCompare(String(b.supplierName || ''));
      if (supplierSort) return supplierSort;
      return String(b.invoiceNumber || '').localeCompare(String(a.invoiceNumber || ''), undefined, { numeric: true });
    }));
    setMode('product');
    setSearched(true);
    setBarcode('');
    setPart('');
    setBrand('');
  };

  const downloadAll = async () => {
    const branch = currentBranch() || '';
    const res = await fetch(`/api/records?table=supplier_invoices&branch=${branch}`, { cache: 'no-store' });
    const rows = await res.json().catch(() => []);
    const list = (Array.isArray(rows) ? rows : []).filter((inv: any) => String(inv.branch || '').toLowerCase() === branch.toLowerCase());
    if (!list.length) return alert('No supplier invoices found.');
    const XLSX = await import('xlsx');
    const data: any[] = [];
    list.forEach((inv: any) => {
      const lines = inv.lines || [];
      const d1 = Number(inv.discount1 || inv.d1 || 0);
      const d2 = Number(inv.discount2 || inv.d2 || 0);
      const d3 = Number(inv.discount3 || inv.d3 || 0);
      const grand = Number(inv.grandTotal || inv.total || 0);
      const netVat = Number(inv.netOfVAT || inv.netAmount || (grand / 1.12));
      const vat12 = Number(inv.vat || (grand - netVat));
      const isSales = String(inv.invoiceType || '').toLowerCase().includes('sales');
      const ewt = isSales ? Math.round(netVat * 0.01 * 100) / 100 : 0;
      const amountDue = Math.round((grand - ewt) * 100) / 100;
      const base = {
        Date: inv.invoiceDate || '',
        'Invoice No': inv.invoiceNumber || inv.invoiceNo || '',
        Supplier: inv.supplierName || inv.supplier || '',
        'Invoice Type': inv.invoiceType || '',
        Terms: inv.terms || '',
        Status: inv.status || 'unpaid',
        'Discount 1 %': d1,
        'Discount 2 %': d2,
        'Discount 3 %': d3,
        'Net of VAT': Math.round(netVat * 100) / 100,
        '12% VAT': Math.round(vat12 * 100) / 100,
        'Grand Total': grand,
        '1% EWT': ewt,
        'Amount Due': amountDue,
      };
      if (!lines.length) {
        data.push({ ...base, Barcode: '', 'Part Number': '', 'Product Name': '', Description: '', Brand: '', Qty: '', Unit: '', 'Gross Price': '', 'Net Price': '', 'Line Total': '' });
      } else {
        lines.forEach((line: any) => {
          data.push({
            ...base,
            Barcode: line.barcode || '',
            'Part Number': line.partNumber || '',
            'Product Name': line.productName || '',
            Description: line.description || '',
            Brand: line.brand || '',
            Qty: Number(line.qty || 0),
            Unit: line.unit || '',
            'Gross Price': Number(line.grossPrice || line.price || 0),
            'Net Price': Number(line.netPrice || line.price || 0),
            'Line Total': Number(line.total || 0),
          });
        });
      }
    });
    const sheet = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Invoices with Parts');
    XLSX.writeFile(wb, `supplier-invoices-parts-${branch}.xlsx`);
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
      const invNo = String(r['Invoice No'] || r.invoiceNumber || r.invoice_no || '').trim();
      if (!invNo) return;
      const key = `${branch}-${invNo}`;
      if (!groups[key]) {
        const grand = Number(r['Grand Total'] || r['Invoice Total'] || r.Total || r.grandTotal || 0);
        const netVat = Number(r['Net of VAT'] || r.netOfVAT || (grand / 1.12));
        const vat12 = Number(r['12% VAT'] || r.vat || (grand - netVat));
        const isSales = String(r['Invoice Type'] || r.invoiceType || '').toLowerCase().includes('sales');
        const ewt = Number(r['1% EWT'] || (isSales ? netVat * 0.01 : 0));
        groups[key] = {
          id: key,
          branch,
          invoiceDate: String(r.Date || r.invoiceDate || r.date || '').trim(),
          invoiceNumber: invNo,
          supplierName: String(r.Supplier || r.supplierName || r.supplier || '').trim(),
          invoiceType: String(r['Invoice Type'] || r.invoiceType || '').trim(),
          terms: String(r.Terms || r.terms || '').trim(),
          status: String(r.Status || r.status || 'unpaid').trim(),
          discount1: Number(r['Discount 1 %'] || r.discount1 || 0),
          discount2: Number(r['Discount 2 %'] || r.discount2 || 0),
          discount3: Number(r['Discount 3 %'] || r.discount3 || 0),
          lines: [],
          grandTotal: grand,
          netOfVAT: Math.round(netVat * 100) / 100,
          vat: Math.round(vat12 * 100) / 100,
          ewt: Math.round(ewt * 100) / 100,
          amountDue: Number(r['Amount Due'] || (grand - ewt)),
        };
      }
      const partNumber = String(r['Part Number'] || r.partNumber || r.part_number || '').trim();
      if (partNumber) {
        const qty = Number(r.Qty || r.qty || 0);
        const gross = Number(r['Gross Price'] || r.grossPrice || r.price || 0);
        const net = Number(r['Net Price'] || r['Price After Discount'] || r.netPrice || gross);
        const lineTotal = Number(r['Line Total'] || r.lineTotal || r.total || (qty * net));
        groups[key].lines.push({
          id: Date.now().toString() + Math.random(),
          barcode: String(r.Barcode || r.barcode || '').trim(),
          partNumber,
          productName: String(r['Product Name'] || r.productName || '').trim(),
          description: String(r.Description || r.description || '').trim(),
          brand: String(r.Brand || r.brand || '').trim(),
          qty,
          unit: String(r.Unit || r.unit || 'pcs').trim(),
          grossPrice: gross,
          netPrice: net,
          price: net,
          total: lineTotal,
        });
      }
    });
    const invoices = Object.values(groups);
    let saved = 0;
    for (const inv of invoices) {
      if (!inv.grandTotal && inv.lines.length) {
        inv.grandTotal = Math.round(inv.lines.reduce((sum: number, l: any) => sum + Number(l.total || 0), 0) * 100) / 100;
      }
      inv.netAmount = inv.grandTotal;
      try {
        await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table: 'supplier_invoices', row: inv }),
        });
        saved++;
      } catch {}
    }
    alert(`Uploaded ${saved} of ${invoices.length} supplier invoices with line items.`);
    e.target.value = '';
  };

  const downloadResults = async () => {
    if (!results.length) return alert('Search first.');
    const XLSX = await import('xlsx');
    const data: any[] = [];
    if (mode === 'product') {
      results.forEach((r) => {
        data.push({
          Date: r.invoiceDate || '',
          'Invoice No': r.invoiceNumber || '',
          Supplier: r.supplierName || '',
          'Invoice Type': r.invoiceType || '',
          Status: 'unpaid',
          'Part Number': r.partNumber || '',
          Description: r.description || '',
          Brand: r.brand || '',
          Qty: Number(r.qty || 0),
          'Gross Price': Number(r.grossPrice || r.netAmount || 0),
          'Discount 1 %': 0,
          'Discount 2 %': 0,
          'Discount 3 %': 0,
          'Price After Discount': Number(r.netAmount || 0),
          'Line Total': Number(r.totalAmount || r.netAmount || 0),
          'Invoice Total': Number(r.totalAmount || 0),
        });
      });
    } else {
      results.forEach((inv) => {
        const lines = inv.lines || [];
        const d1 = Number(inv.discount1 || 0);
        const d2 = Number(inv.discount2 || 0);
        const d3 = Number(inv.discount3 || 0);
        if (!lines.length) {
          data.push({ Date: inv.invoiceDate || '', 'Invoice No': inv.invoiceNumber || '', Supplier: inv.supplierName || '', 'Invoice Type': inv.invoiceType || '', Status: inv.status || 'unpaid', 'Part Number': '', Description: '', Brand: '', Qty: '', 'Gross Price': '', 'Discount 1 %': d1, 'Discount 2 %': d2, 'Discount 3 %': d3, 'Price After Discount': '', 'Line Total': '', 'Invoice Total': Number(inv.grandTotal || 0) });
        } else {
          lines.forEach((line: any) => {
            data.push({
              Date: inv.invoiceDate || '',
              'Invoice No': inv.invoiceNumber || '',
              Supplier: inv.supplierName || '',
              'Invoice Type': inv.invoiceType || '',
              Status: inv.status || 'unpaid',
              'Part Number': line.partNumber || '',
              Description: line.description || '',
              Brand: line.brand || '',
              Qty: Number(line.qty || 0),
              'Gross Price': Number(line.grossPrice || line.price || 0),
              'Discount 1 %': d1,
              'Discount 2 %': d2,
              'Discount 3 %': d3,
              'Price After Discount': Number(line.netPrice || line.price || 0),
              'Line Total': Number(line.total || 0),
              'Invoice Total': Number(inv.grandTotal || 0),
            });
          });
        }
      });
    }
    const sheet = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Search');
    XLSX.writeFile(wb, 'search-purchase.xlsx');
  };

  const handleInvoiceSearch = async () => {
    try {
      const filters = { monthFrom, monthTo, supplier, invoiceNo };
      const fresh = await searchInvoicesCloud({}).catch(() => []);
      searchInvoices(Array.isArray(fresh) ? fresh : [], filters);
      setSupplier('');
      setInvoiceNo('');
    } catch (err: any) {
      alert(err?.message || 'Search failed.');
    }
  };

  const handleProductSearch = async () => {
    try {
      const filters = { barcode, part, brand };
      const fresh = await searchInvoicesCloud({ part: barcode || part, brand }).catch(() => []);
      searchProducts(Array.isArray(fresh) ? fresh : [], filters);
      setBarcode('');
      setPart('');
      setBrand('');
    } catch (err: any) {
      alert(err?.message || 'Search failed.');
    }
  };

  const openInvoice = (invoiceId: string) => {
    const inv = results.find((i) => i.id === invoiceId) || invoices.find((i) => i.id === invoiceId);
    if (inv) setViewing(JSON.parse(JSON.stringify(inv)));
    else alert('Invoice record was not found. Search again and try View / Edit.');
  };

  const recalc = (lines: any[], d1: number, d2: number, d3: number) => {
    const next = lines.map((l) => {
      const gross = Math.round(Number(l.grossPrice || l.price || 0) * 100) / 100;
      const net = Math.round(gross * (1 - d1 / 100) * (1 - d2 / 100) * (1 - d3 / 100) * 100) / 100;
      return { ...l, grossPrice: gross, netPrice: net, price: net, total: Math.round((Number(l.qty) || 0) * net * 100) / 100 };
    });
    const subtotal = next.reduce((sum, l) => sum + Number(l.total || 0), 0);
    return { lines: next, subtotal, grandTotal: Math.round(subtotal * 100) / 100, discount1: d1, discount2: d2, discount3: d3 };
  };

  const addLine = () => {
    if (!viewing) return;
    const lines = [...(viewing.lines || []), { id: Date.now().toString(), barcode: '', partNumber: '', description: '', brand: '', qty: 1, grossPrice: 0, price: 0, total: 0 }];
    setViewing({ ...viewing, ...recalc(lines, Number(viewing.discount1 || 0), Number(viewing.discount2 || 0), Number(viewing.discount3 || 0)) });
  };

  const updateLine = (index: number, field: string, value: string | number) => {
    if (!viewing) return;
    const lines = [...(viewing.lines || [])];
    lines[index] = { ...lines[index], [field]: value };
    setViewing({ ...viewing, ...recalc(lines, Number(viewing.discount1 || 0), Number(viewing.discount2 || 0), Number(viewing.discount3 || 0)) });
  };

  const updateDiscount = (field: 'discount1' | 'discount2' | 'discount3', value: number) => {
    if (!viewing) return;
    const next = { ...viewing, [field]: value };
    setViewing({ ...next, ...recalc(next.lines || [], Number(next.discount1 || 0), Number(next.discount2 || 0), Number(next.discount3 || 0)) });
  };

  const saveEdit = async () => {
    if (!viewing) return;
    const current = viewing;
    setViewing(null);
    const branch = currentBranch() || 'unknown';
    try {
      await saveInvoice({ ...current, branch, updatedAt: new Date().toISOString() });
    } catch {
      return alert('Changes were NOT saved. Supabase is not connected.');
    }
    alert('Invoice saved to Supabase');
    handleInvoiceSearch();
  };

  const deleteInvoice = async () => {
    if (!viewing) return;
    const pin = prompt('Enter delete password');
    if (pin !== '12345') return alert('Wrong delete password. Invoice was not deleted.');
    if (!confirm(`Delete invoice ${viewing.invoiceNumber}?`)) return;
    const target = viewing;
    const branch = currentBranch();
    setViewing(null);
    setInvoices((prev) => prev.filter((inv) => inv.id !== target.id));
    setResults((prev) => prev.filter((inv) => inv.id !== target.id));
    (target.lines || []).forEach((line: any) => {
      adjustStockByItem(
        { partNumber: line.partNumber, barcode: line.barcode },
        -Number(line.qty || line.quantity || 0),
        target.branch || branch,
        `Purchase cancelled (${target.invoiceNumber})`
      );
    });
    deleteInvoiceRecord(target, branch)
      .then(() => handleInvoiceSearch())
      .catch((err: any) => alert(err?.message || 'Delete failed'));
  };

  const goDashboard = () => {
    const b = currentBranch();
    if (b && b !== 'admin') window.location.href = `/branch/${b}`;
    else if (b === 'admin') window.location.href = '/admin';
    else window.location.href = '/';
  };

  return (
    <div className="min-h-screen p-4 overflow-x-auto">
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-3">
          {logo ? <img src={logo} alt="Logo" className="w-14 h-14 object-contain" /> : null}
          <h1 className="text-xl md:text-2xl font-black tracking-wide text-[#1e3a8a]">AUTO PARTS INVENTORY SYSTEM</h1>
        </div>
        <div className="text-2xl md:text-4xl font-black text-gray-800">{formatDate(new Date().toISOString().split('T')[0])}</div>
      </div>
      <div className="flex justify-end items-center mb-1">
        <button onClick={goDashboard} className="text-sm text-blue-600 hover:underline">← Back to Dashboard</button>
      </div>
      <div className="text-xs text-gray-500 mb-4">This branch only</div>

      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <div className="flex flex-wrap items-end gap-2 mb-3" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleInvoiceSearch(); } }}>
          <div>
            <div className="text-xs font-medium text-center mb-1">From Month / Year</div>
            <input type="month" className="border rounded px-2 py-1 text-center" value={monthFrom} onChange={(e) => setMonthFrom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleInvoiceSearch(); } }} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">To Month / Year</div>
            <input type="month" className="border rounded px-2 py-1 text-center" value={monthTo} onChange={(e) => setMonthTo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleInvoiceSearch(); } }} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Supplier Name</div>
            <input className="border rounded px-2 py-1 text-center" style={{ width: '40ch' }} value={supplier} onChange={(e) => setSupplier(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleInvoiceSearch(); } }} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Invoice No.</div>
            <input className="border rounded px-2 py-1 text-center" style={{ width: '20ch' }} value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleInvoiceSearch(); } }} />
          </div>
          <button onClick={handleInvoiceSearch} className="bg-blue-700 text-white px-5 py-1.5 rounded-lg">Search Invoice</button>
        </div>
        <div className="flex flex-wrap items-end gap-2" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleProductSearch(); } }}>
          <div>
            <div className="text-xs font-medium text-center mb-1">Barcode</div>
            <input className="border rounded px-2 py-1 text-center" style={{ width: '20ch' }} value={barcode} onChange={(e) => setBarcode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleProductSearch(); } }} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Part Number</div>
            <input className="border rounded px-2 py-1 text-center" style={{ width: '20ch' }} value={part} onChange={(e) => setPart(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleProductSearch(); } }} />
          </div>
          <div>
            <div className="text-xs font-medium text-center mb-1">Brand</div>
            <input className="border rounded px-2 py-1 text-center" style={{ width: '20ch' }} value={brand} onChange={(e) => setBrand(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleProductSearch(); } }} />
          </div>
          <button onClick={handleProductSearch} className="bg-teal-600 text-white px-5 py-1.5 rounded-lg">Search Product</button>
        </div>
      </div>

      <div className="overflow-x-auto">
      <div className="flex gap-2 mb-2">
        <button onClick={downloadAll} className="bg-purple-600 text-white px-4 py-2 rounded-lg font-bold">Download All Records</button>
        <label className="bg-green-600 text-white px-4 py-2 rounded-lg font-bold cursor-pointer">
          Mass Upload
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleMassUpload} />
        </label>
      </div>
      {searched && results.length > 0 && (
        <div className="flex justify-end mb-2">
          <button onClick={downloadResults} className="bg-green-700 text-white px-4 py-2 rounded-lg font-bold">Download</button>
        </div>
      )}
      {searched && mode === 'invoice' && (
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full" style={{ fontSize: '20px' }}>
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="text-center p-2">Invoice Date</th>
                <th className="text-center p-2">Invoice No.</th>
                <th className="text-center p-2">Supplier Name</th>
                <th className="text-center p-2">Invoice Type</th>
                <th className="text-center p-2">Total Amount</th>
                <th className="text-center p-2">Status</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="p-2">{formatDate(r.invoiceDate)}</td>
                  <td className="p-2 font-medium">{r.invoiceNumber || r.invoiceNo}</td>
                  <td className="p-2">{r.supplierName}</td>
                  <td className="p-2 text-center">{r.invoiceType || '—'}</td>
                  <td className="p-2 text-center">{money(r.grandTotal)}</td>
                  <td className="p-2 text-center">{String(r.status || 'unpaid').toLowerCase() === 'paid' ? 'Paid' : 'UnPaid'}</td>
                  <td className="p-2 text-center"><button onClick={() => openInvoice(r.id)} className="text-blue-600 font-medium">View / Edit</button></td>
                </tr>
              ))}
              {results.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-gray-400">No purchase invoices found</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {searched && mode === 'product' && (
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full" style={{ fontSize: '20px' }}>
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="text-center p-2">Invoice Date</th>
                <th className="text-center p-2">Invoice Number</th>
                <th className="text-center p-2">Supplier Name</th>
                <th className="text-center p-2">Part Number</th>
                <th className="text-center p-2">Brand</th>
                <th className="text-center p-2">Delivered Qty</th>
                <th className="text-center p-2">Net Amount</th>
                <th className="text-center p-2">Total Amount</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="p-2">{formatDate(r.invoiceDate)}</td>
                  <td className="p-2 font-medium">{r.invoiceNumber}</td>
                  <td className="p-2">{r.supplierName}</td>
                  <td className="p-2">{r.partNumber || '—'}</td>
                  <td className="p-2">{r.brand || '—'}</td>
                  <td className="p-2 text-center">{r.qty ?? '—'}</td>
                  <td className="p-2 text-center">{r.netAmount != null ? money(r.netAmount) : '—'}</td>
                  <td className="p-2 text-center">{r.totalAmount != null ? money(r.totalAmount) : '—'}</td>
                  <td className="p-2 text-center"><button onClick={() => openInvoice(r.invoiceId)} className="text-blue-600 font-medium">View / Edit</button></td>
                </tr>
              ))}
              {results.length === 0 && <tr><td colSpan={9} className="p-4 text-center text-gray-400">No purchase items found</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      </div>

      {viewing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-7xl max-h-[90vh] overflow-auto">
            <h3 className="font-bold text-lg mb-3">Invoice {viewing.invoiceNumber}</h3>
            <div className="flex justify-end gap-2 mb-3">
              <div>
                <div className="text-xs text-center mb-1">Discount 1 (%)</div>
                <input className="border rounded px-2 py-1 w-20 text-center" value={viewing.discount1 || 0} onChange={(e) => updateDiscount('discount1', parseFloat(e.target.value) || 0)} />
              </div>
              <div>
                <div className="text-xs text-center mb-1">Discount 2 (%)</div>
                <input className="border rounded px-2 py-1 w-20 text-center" value={viewing.discount2 || 0} onChange={(e) => updateDiscount('discount2', parseFloat(e.target.value) || 0)} />
              </div>
              <div>
                <div className="text-xs text-center mb-1">Discount 3 (%)</div>
                <input className="border rounded px-2 py-1 w-20 text-center" value={viewing.discount3 || 0} onChange={(e) => updateDiscount('discount3', parseFloat(e.target.value) || 0)} />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 mb-3">
              <input className="border rounded px-3 py-2" placeholder="Supplier" value={viewing.supplierName || ''} onChange={(e) => setViewing({ ...viewing, supplierName: e.target.value })} />
              <input className="border rounded px-3 py-2" placeholder="Invoice No." value={viewing.invoiceNumber || ''} onChange={(e) => setViewing({ ...viewing, invoiceNumber: e.target.value })} />
              <input type="date" className="border rounded px-3 py-2" value={String(viewing.invoiceDate || '').slice(0, 10)} onChange={(e) => setViewing({ ...viewing, invoiceDate: e.target.value })} />
              <select className="border rounded px-3 py-2" value={viewing.invoiceType || ''} onChange={(e) => setViewing({ ...viewing, invoiceType: e.target.value })}>
                <option value="">Invoice Type</option>
                <option>Sales Invoice</option>
                <option>DR Invoice</option>
              </select>
            </div>
            <table className="w-full text-sm mb-3">
              <thead className="bg-gray-100"><tr><th className="text-center p-1">Part Number</th><th className="text-center p-1">Description</th><th className="text-center p-1">Brand</th><th className="text-center p-1">Qty</th><th className="text-center p-1">Gross Price</th><th className="text-center p-1">Price</th><th className="text-center p-1">Total</th></tr></thead>
              <tbody>
                {(viewing.lines || []).map((line: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="p-1"><input className="border rounded px-2 py-1 text-center" style={{ width: '20ch' }} value={line.partNumber || ''} onChange={(e) => updateLine(i, 'partNumber', e.target.value)} /></td>
                    <td className="p-1"><input className="border rounded px-2 py-1 text-center" style={{ width: '60ch' }} value={line.description || ''} onChange={(e) => updateLine(i, 'description', e.target.value)} /></td>
                    <td className="p-1"><input className="border rounded px-2 py-1 text-center" style={{ width: '30ch' }} value={line.brand || ''} onChange={(e) => updateLine(i, 'brand', e.target.value)} /></td>
                    <td className="p-1 text-center"><input inputMode="numeric" className="w-16 border rounded px-2 py-1 text-center" value={line.qty} onChange={(e) => updateLine(i, 'qty', parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0)} /></td>
                    <td className="p-1 text-center"><PriceField value={Number(line.grossPrice || line.price || 0)} onChange={(n) => updateLine(i, 'grossPrice', n)} /></td>
                    <td className="p-1 text-center"><input className="w-28 border rounded px-2 py-1 text-center" value={Number(line.price || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} onChange={(e) => updateLine(i, 'price', Math.round((parseFloat(e.target.value.replace(/,/g, '')) || 0) * 100) / 100)} /></td>
                    <td className="p-1 text-center font-medium">₱{Number(line.total || (Number(line.qty || 0) * Number(line.price || line.netPrice || 0))).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" onClick={addLine} className="mb-3 bg-blue-700 text-white px-3 py-1 rounded">+ Add Line</button>
            <div className="text-center font-bold mb-3">Total: ₱{Number(viewing.grandTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="flex gap-3">
              <button onClick={() => setViewing(null)} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">Close</button>
              <button onClick={deleteInvoice} className="flex-1 bg-red-600 text-white py-2 rounded-lg">Delete Invoice</button>
              <button onClick={saveEdit} className="flex-1 bg-green-600 text-white py-2 rounded-lg">Save Changes</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
