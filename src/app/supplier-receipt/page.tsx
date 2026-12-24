'use client';

import { useState, useEffect, useRef } from 'react';
import { saveInvoice, currentBranch, loadBranchSuppliers, saveBranchSuppliers, loadSharedSuppliers, adjustStockByItem, syncOnline, loadInvoicesCloud, updateInvoices, stripInvoicePhotos, searchInvoicesCloud, loadInvoices } from '../../lib/branchData';
import { upsertCatalogFromInvoice, loadProductsCloud } from '../../lib/products';

function PriceField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text !== null ? text : (value ? Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
  return (
    <input
      inputMode="decimal"
      className="border rounded px-1 py-1 w-full text-center"
      style={{ fontSize: '15px' }}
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

type Supplier = { id: string; name: string; address?: string; tin?: string; contact?: string; phone?: string; email?: string };

type Line = {
  id: string;
  barcode: string;
  brand: string;
  partNumber: string;
  description: string;
  productName: string;
  qty: number;
  unit: string;
  grossPrice: number;
};

export default function SupplierReceiptPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierName, setSupplierName] = useState('');
  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [terms, setTerms] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceType, setInvoiceType] = useState('');
  const [discount1, setDiscount1] = useState('');
  const [discount2, setDiscount2] = useState('');
  const [discount3, setDiscount3] = useState('');
  const [saving, setSaving] = useState(false);
  const [batch, setBatch] = useState<any[]>([]);
  useEffect(() => {
    const b = currentBranch() || 'unknown';
    try {
      const saved = JSON.parse(sessionStorage.getItem('supplier-batch-' + b) || '[]');
      setBatch(Array.isArray(saved) ? saved : []);
    } catch { setBatch([]); }
  }, []);
  useEffect(() => {
    const b = currentBranch() || 'unknown';
    try {
      sessionStorage.setItem('supplier-batch-' + b, JSON.stringify(batch));
      window.dispatchEvent(new Event('supplier-batch-changed'));
    } catch {}
  }, [batch]);
  const savingRef = useRef(false);
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ name: '', address: '', tin: '', contact: '', phone: '', email: '' });
  const [lines, setLines] = useState<Line[]>([
    { id: '1', barcode: '', brand: '', partNumber: '', productName: '', description: '', qty: 1, unit: 'pcs', grossPrice: 0 },
  ]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [lineSuggest, setLineSuggest] = useState<{ id: string; field: 'barcode' | 'partNumber'; matches: any[] } | null>(null);

  useEffect(() => {
    const refreshSuppliers = async () => {
      const saved = loadBranchSuppliers();
      setSuppliers([...saved].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' })));
    };
    refreshSuppliers();
    loadSharedSuppliers().then((rows) => setSuppliers([...rows].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' })))).catch(() => {});
    loadProductsCloud().then(setCatalog).catch(() => {});
    stripInvoicePhotos().catch(() => {});
  }, []);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { id: Date.now().toString(), barcode: '', brand: '', partNumber: '', productName: '', description: '', qty: 1, unit: 'pcs', grossPrice: 0 },
    ]);
  };

  const removeLine = (id: string) => {
    setLines((prev) => {
      const next = prev.filter((l) => l.id !== id);
      return next.length ? next : [{ id: Date.now().toString(), barcode: '', brand: '', partNumber: '', description: '', qty: 1, unit: 'pcs', grossPrice: 0 }];
    });
  };

  const lookupBarcode = async (id: string, value: string) => {
    const code = String(value || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    if (!code) return;
    const latest = await loadProductsCloud().catch(() => catalog);
    if (latest.length) setCatalog(latest);
    const source = latest.length ? latest : catalog;
    const product = source.find((p) => String(p.barcode || '').replace(/[^a-z0-9]/gi, '').toLowerCase() === code);
    if (!product) return;
    setLines((prev) => prev.map((l) => l.id === id ? {
      ...l,
      barcode: product.barcode || l.barcode,
      brand: product.brand || l.brand,
      partNumber: product.partNumber || l.partNumber,
      productName: product.name || product.productName || l.productName,
      description: product.description || product.name || l.description,
      grossPrice: Number(product.costPrice || l.grossPrice || 0),
    } : l));
  };

  const updateLine = (id: string, field: keyof Line, value: string | number) => {
    setLines((prev) => prev.map((l) => {
      if (l.id !== id) return l;
      const next = { ...l, [field]: value };
      if (field === 'barcode') {
        const code = String(value || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
        const product = catalog.find((p) => String(p.barcode || '').replace(/[^a-z0-9]/gi, '').toLowerCase() === code);
        if (product) {
          next.brand = product.brand || '';
          next.partNumber = product.partNumber || '';
          next.productName = product.name || product.productName || '';
          next.description = product.description || product.name || product.productName || '';
        }
      }
      return next;
    }));
  };

  const suggestForLine = async (id: string, field: 'barcode' | 'partNumber', text: string) => {
    const q = text.trim();
    if (q.length < 2) { setLineSuggest(null); return; }
    const res = await fetch(`/api/records?table=products&q=${encodeURIComponent(q)}`, { cache: 'no-store' }).catch(() => null);
    const rows = res ? await res.json().catch(() => []) : [];
    const matches = (Array.isArray(rows) ? rows : []).filter((p) => field === 'barcode'
      ? String(p.barcode || '').toLowerCase().includes(q.toLowerCase())
      : String(p.partNumber || '').toLowerCase().includes(q.toLowerCase())
    ).slice(0, 8);
    if (!matches.length) { setLineSuggest(null); return; }
    setLineSuggest({ id, field, matches });
  };

  const pickSuggestion = (id: string, p: any) => {
    setLines((prev) => prev.map((l) => l.id === id ? {
      ...l,
      barcode: p.barcode || '',
      brand: p.brand || '',
      partNumber: p.partNumber || '',
      productName: p.name || p.productName || '',
      description: p.description || p.name || '',
      grossPrice: Number(p.costPrice || p.sellingPrice || 0),
    } : l));
    setLineSuggest(null);
  };
  const supplierChoices = [...(Array.isArray(suppliers) ? suppliers : [])]
    .filter((s) => s && s.name && (!supplierName.trim() || String(s.name).toLowerCase().includes(supplierName.trim().toLowerCase())))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
  const d1 = parseFloat(discount1) || 0;
  const d2 = parseFloat(discount2) || 0;
  const d3 = parseFloat(discount3) || 0;
  const netPrice = (l: Line) => round2(l.grossPrice * (1 - d1 / 100) * (1 - d2 / 100) * (1 - d3 / 100));
  const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const round2 = (n: number) => Math.round((n || 0) * 100) / 100;
  const lineTotal = (l: Line) => round2(l.qty * netPrice(l));
  const grandTotal = round2(lines.reduce((sum, l) => sum + lineTotal(l), 0));
  const netOfVAT = round2(grandTotal / 1.12);
  const vat = round2(grandTotal - netOfVAT);
  const isSales = String(invoiceType || '').toLowerCase().includes('sales');
  const ewt = isSales ? round2(netOfVAT * 0.01) : 0;
  const amountDue = round2(grandTotal - ewt);

  const handleAddSupplier = () => {
    if (!newSupplier.name.trim()) return alert('Supplier name is required');
    const supplier: Supplier = {
      id: Date.now().toString(),
      name: newSupplier.name.trim(),
      address: newSupplier.address.trim(),
      tin: newSupplier.tin.trim() || undefined,
      contact: newSupplier.contact.trim() || undefined,
      phone: newSupplier.phone.trim() || undefined,
      email: newSupplier.email.trim() || undefined,
    };
    const updated = [...suppliers, supplier];
    setSuppliers(updated);
    saveBranchSuppliers(updated);
    setSupplierName(supplier.name);
    setNewSupplier({ name: '', address: '', tin: '', contact: '', phone: '', email: '' });
    setShowAddSupplier(false);
  };

  const warnDuplicate = async () => {
    const no = invoiceNumber.trim();
    const supplier = supplierName.trim();
    if (!no || !supplier) return;
    const existing = await searchInvoicesCloud({ supplier, invoiceNo: no }).catch(() => []);
    const oldCloud = await loadInvoicesCloud().catch(() => []);
    const hit = [...loadInvoices(), ...(existing || []), ...(oldCloud || [])].find((inv) =>
      String(inv.invoiceNumber || inv.invoiceNo || '').trim().toLowerCase() === no.toLowerCase() &&
      String(inv.supplierName || '').trim().toLowerCase() === supplier.toLowerCase()
    );
    if (hit) alert(`Duplicate invoice. ${supplier} invoice ${no} is already recorded. Do not encode the parts.`);
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!supplierName.trim()) return alert('Enter supplier name');
    if (!invoiceNumber.trim()) return alert('Enter invoice number');
    savingRef.current = true;
    setSaving(true);
    const existing = await searchInvoicesCloud({ supplier: supplierName.trim(), invoiceNo: invoiceNumber.trim() }).catch(() => loadInvoices());
    const oldCloud = await loadInvoicesCloud().catch(() => []);
    const duplicate = [...loadInvoices(), ...(existing || []), ...(oldCloud || [])].some((inv) =>
      String(inv.supplierName || '').trim().toLowerCase() === supplierName.trim().toLowerCase() &&
      String(inv.invoiceNumber || inv.invoiceNo || '').trim().toLowerCase() === invoiceNumber.trim().toLowerCase()
    );
    if (duplicate) {
      savingRef.current = false;
      setSaving(false);
      return alert(`Duplicate invoice. ${supplierName} invoice ${invoiceNumber} is already recorded. Do not encode it again.`);
    }
    const valid = lines.filter((l) => l.partNumber.trim() && l.qty > 0);
    if (valid.length === 0) {
      savingRef.current = false;
      setSaving(false);
      return alert('Add at least one item');
    }

    const branch = currentBranch() || 'unknown';
    const invoice = {
      id: Date.now().toString(),
      branch,
      supplierName,
      invoiceNumber,
      invoiceType,
      invoiceDate,
      terms,
      lines: valid.map((l) => ({ ...l, netPrice: netPrice(l), price: netPrice(l), total: lineTotal(l) })),
      subtotal: grandTotal,
      discount1: d1,
      discount2: d2,
      discount3: d3,
      grandTotal,
      netOfVAT,
      vat,
      ewt,
      amountDue,
      status: 'unpaid',
      createdAt: new Date().toISOString(),
    };
    try {
      await saveInvoice(invoice);
    } catch {
      savingRef.current = false;
      setSaving(false);
      return alert('Invoice was NOT saved. Supabase is not connected. Check the cloud connection and try again.');
    }
    // Clear the form right away for the next invoice
    setSupplierName('');
    setTerms('');
    setInvoiceNumber('');
    setInvoiceType('');
    setDiscount1('');
    setDiscount2('');
    setDiscount3('');
    setInvoiceDate(new Date().toISOString().split('T')[0]);
    setLines([{ id: Date.now().toString(), barcode: '', brand: '', partNumber: '', productName: '', description: '', qty: 1, unit: 'pcs', grossPrice: 0 }]);
    savingRef.current = false;
    setSaving(false);
    const result = await upsertCatalogFromInvoice(invoice.lines).catch((err) => ({ error: err?.message || 'Catalog save failed' }));
    if (result && !('error' in result)) alert(`Catalog details saved. Added ${result.added}, updated ${result.updated}.`);
    else alert(`Invoice saved. Inventory updated. Catalog details were not saved.\n\n${(result as any)?.error || ''}`);
    for (const l of valid) {
      await adjustStockByItem({ partNumber: l.partNumber, barcode: l.barcode, qty: l.qty }, Number(l.qty || 0), branch);
    }
  };

  const addToBatch = async () => {
    if (!supplierName.trim()) return alert('Enter supplier name');
    if (!invoiceNumber.trim()) return alert('Enter invoice number');
    const valid = lines.filter((l) => l.partNumber.trim() && l.qty > 0);
    if (valid.length === 0) return alert('Add at least one item');
    const branch = currentBranch() || 'unknown';
    const invoice = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      branch,
      supplierName,
      invoiceNumber,
      invoiceType,
      invoiceDate,
      terms,
      lines: valid.map((l) => ({ ...l, netPrice: netPrice(l), price: netPrice(l), total: lineTotal(l) })),
      subtotal: grandTotal,
      discount1: d1,
      discount2: d2,
      discount3: d3,
      grandTotal,
      netOfVAT,
      vat,
      ewt,
      amountDue,
      status: 'unpaid',
      createdAt: new Date().toISOString(),
    };
    setBatch((prev) => [...prev, invoice]);
    // Update product catalog immediately (barcode, description, prices)
    upsertCatalogFromInvoice(invoice.lines).catch(() => {});
    setSupplierName('');
    setTerms('');
    setInvoiceNumber('');
    setInvoiceType('');
    setDiscount1('');
    setDiscount2('');
    setDiscount3('');
    setInvoiceDate(new Date().toISOString().split('T')[0]);
    setLines([{ id: Date.now().toString(), barcode: '', brand: '', partNumber: '', productName: '', description: '', qty: 1, unit: 'pcs', grossPrice: 0 }]);
  };

  const saveBatch = async () => {
    if (!batch.length) return alert('Add at least one invoice to the batch first.');
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'supplier_invoices', rows: batch }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || 'Batch save failed');
      }
      for (const inv of batch) {
        for (const l of (inv.lines || [])) {
          await adjustStockByItem({ partNumber: l.partNumber, barcode: l.barcode, qty: l.qty }, Number(l.qty || 0), inv.branch).catch(() => {});
        }
      }
      alert('Batch saved. ' + batch.length + ' supplier invoices recorded in one request.');
      setBatch([]);
      try { sessionStorage.removeItem('supplier-batch-' + (currentBranch() || 'unknown')); } catch {}
    } catch (e: any) {
      alert('Batch was NOT saved. ' + (e?.message || 'Database error.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="p-2 md:p-4 max-w-full" style={{ fontSize: '17px' }}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h1 className="text-xl font-bold text-yellow-600">RECORD SUPPLIER INVOICE</h1>
          <div className="text-xs text-gray-500">AUTO PARTS INVENTORY SYSTEM (APIS)</div>
        </div>
        <div className="flex gap-2">
          <div>
            <label className="block text-xs font-medium mb-1 text-center">Discount 1 (%)</label>
            <input type="number" className="border rounded px-2 py-1 text-center w-[10ch]" value={discount1} onChange={(e) => setDiscount1(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 text-center">Discount 2 (%)</label>
            <input type="number" className="border rounded px-2 py-1 text-center w-[10ch]" value={discount2} onChange={(e) => setDiscount2(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 text-center">Discount 3 (%)</label>
            <input type="number" className="border rounded px-2 py-1 text-center w-[10ch]" value={discount3} onChange={(e) => setDiscount3(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Header fields */}
      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[20ch] flex-1 relative">
            <label className="block text-xs font-medium mb-1 text-center">Supplier Name</label>
            <input className="w-full border rounded px-2 py-1" placeholder="Type to narrow supplier" value={supplierName} onChange={(e) => { setSupplierName(e.target.value); setSupplierOpen(true); }} onFocus={() => { loadSharedSuppliers().then((rows) => setSuppliers([...rows].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' })))).catch(() => setSuppliers([...loadBranchSuppliers()].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' })))); setSupplierOpen(true); }} onBlur={() => setTimeout(() => setSupplierOpen(false), 150)} />
            {supplierOpen && supplierChoices.length > 0 && (
              <div className="absolute z-20 left-0 right-0 w-full bg-white border rounded shadow mt-1 max-h-40 overflow-auto">
                {supplierChoices.map((s) => (
                  <button type="button" key={s.id} className="block w-full text-center px-2 py-1 hover:bg-blue-50" onMouseDown={() => { setSupplierName(s.name); setSupplierOpen(false); }}>{s.name}</button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 text-center">Terms</label>
            <select className="border rounded px-2 py-1 text-center" style={{ width: '12ch' }} value={terms} onChange={(e) => setTerms(e.target.value)}>
              <option value="">—</option>
              <option>COD</option>
              <option>30 days</option>
              <option>60 days</option>
              <option>90 days</option>
              <option>120 days</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 text-center">Invoice Date</label>
            <input type="date" className="border rounded px-2 py-1 text-center" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 text-center">Invoice Number</label>
            <input className="border rounded px-2 py-1 text-center" style={{ width: '20ch' }} maxLength={20} value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} onBlur={warnDuplicate} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 text-center">Invoice Type</label>
            <select className="border rounded px-2 py-1 text-center" style={{ width: '16ch' }} value={invoiceType} onChange={(e) => setInvoiceType(e.target.value)}>
              <option value="">—</option>
              <option>DR Invoice</option>
              <option>Sales Invoice</option>
            </select>
          </div>
        </div>
      </div>

      {/* Lines */}
      <div className="bg-white rounded-xl shadow p-2 mb-4">
        <table className="w-full table-fixed" style={{ fontSize: '15px' }}>
          <thead className="bg-teal-500 text-white">
            <tr>
              <th className="p-1 text-center" style={{ width: '11%' }}>Barcode</th>
              <th className="p-1 text-center" style={{ width: '11%' }}>Part Number</th>
              <th className="p-1 text-center" style={{ width: '14%' }}>Product Name</th>
              <th className="p-1 text-center" style={{ width: '9%' }}>Brand</th>
              <th className="p-1 text-center" style={{ width: '20%' }}>Description</th>
              <th className="p-1 text-center" style={{ width: '7%' }}>Qty</th>
              <th className="p-1 text-center" style={{ width: '6%' }}>Unit</th>
              <th className="p-1 text-center" style={{ width: '8%' }}>Gross Price</th>
              <th className="p-1 text-center" style={{ width: '8%' }}>Net Price</th>
              <th className="p-1 text-center" style={{ width: '8%' }}>Total Price</th>
              <th className="p-1 sticky right-0 bg-teal-500" style={{ width: '3%' }}></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} className="border-t">
                <td className="p-1">
                  <input className="border rounded px-1 py-1 w-full text-center" style={{ fontSize: '15px' }} value={line.barcode} onChange={(e) => updateLine(line.id, 'barcode', e.target.value)} onBlur={(e) => lookupBarcode(line.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookupBarcode(line.id, (e.target as HTMLInputElement).value); } }} />
                </td>
                <td className="p-1 relative">
                  <input className="border rounded px-1 py-1 w-full text-center" style={{ fontSize: '15px' }} value={line.partNumber} onChange={(e) => { updateLine(line.id, 'partNumber', e.target.value); suggestForLine(line.id, 'partNumber', e.target.value); }} onBlur={() => setTimeout(() => setLineSuggest(null), 150)} />
                  {lineSuggest?.id === line.id && lineSuggest.field === 'partNumber' && (
                    <div className="absolute z-30 left-0 right-0 top-full bg-white border rounded shadow max-h-40 overflow-auto">
                      {lineSuggest.matches.map((p) => (
                        <button type="button" key={p.id} className="block w-full text-center px-2 py-1 text-xs hover:bg-blue-50" onMouseDown={() => pickSuggestion(line.id, p)}>
                          {p.partNumber}
                        </button>
                      ))}
                    </div>
                  )}
                </td>
                <td className="p-1"><input className="border rounded px-1 py-1 w-full text-center" style={{ fontSize: '15px' }} value={line.productName} onFocus={() => setLineSuggest(null)} onChange={(e) => updateLine(line.id, 'productName', e.target.value)} /></td>
                <td className="p-1"><input className="border rounded px-1 py-1 w-full text-center" style={{ fontSize: '15px' }} value={line.brand} onFocus={() => setLineSuggest(null)} onChange={(e) => updateLine(line.id, 'brand', e.target.value)} /></td>
                <td className="p-1"><input className="border rounded px-1 py-1 w-full text-center" style={{ fontSize: '15px' }} value={line.description} onFocus={() => setLineSuggest(null)} onChange={(e) => updateLine(line.id, 'description', e.target.value)} /></td>
                <td className="p-1"><input inputMode="numeric" className="border rounded px-1 py-1 w-full text-center font-semibold" style={{ fontSize: '15px' }} value={line.qty} onChange={(e) => updateLine(line.id, 'qty', parseInt(e.target.value.replace(/[^0-9]/g, '')) || 1)} /></td>
                <td className="p-1"><input className="border rounded px-1 py-1 w-full text-center" style={{ fontSize: '15px' }} value={line.unit} onChange={(e) => updateLine(line.id, 'unit', e.target.value)} /></td>
                <td className="p-1"><PriceField value={Number(line.grossPrice || 0)} onChange={(n) => updateLine(line.id, 'grossPrice', n)} /></td>
                <td className="p-1 text-center font-medium">{money(netPrice(line))}</td>
                <td className="p-1 text-center font-medium">{money(lineTotal(line))}</td>
                <td className="p-1 text-center sticky right-0 bg-white">
                  <button type="button" onClick={() => removeLine(line.id)} className="bg-red-600 text-white rounded px-2 py-1 text-sm font-bold">X</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={addLine} className="mt-3 bg-blue-700 text-white px-4 py-2 rounded-lg text-sm">+ Add Line</button>
      </div>

      {/* Totals + Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl shadow p-4">
          <div className="flex justify-between py-2 font-bold text-lg"><span>Grand Total</span><span>{money(grandTotal)}</span></div>
          <div className="flex justify-between py-1 text-sm text-gray-600"><span>Net of VAT</span><span>{money(netOfVAT)}</span></div>
          <div className="flex justify-between py-1 text-sm text-gray-600"><span>12% VAT</span><span>{money(vat)}</span></div>
          {isSales && <div className="flex justify-between py-1 text-red-700 font-bold"><span>Less 1% EWT</span><span>{money(ewt)}</span></div>}
          {isSales && <div className="flex justify-between py-2 border-t-2 border-black font-black text-lg"><span>Amount Due (Check)</span><span>{money(amountDue)}</span></div>}
          <button onClick={handleSave} disabled={saving} className="w-full mt-3 bg-blue-700 text-white py-3 rounded-lg font-bold disabled:opacity-60">{saving ? 'SAVING TO SUPABASE...' : 'SAVE INVOICE'}</button>
          <button onClick={addToBatch} className="w-full mt-2 bg-teal-700 text-white py-2 rounded-lg font-bold">Add to Batch</button>
          {batch.length > 0 && (
            <div className="mt-4 border rounded-lg p-3 bg-teal-50">
              <div className="font-bold text-sm mb-2">Batch ({batch.length} invoice{batch.length === 1 ? '' : 's'})</div>
              <div className="max-h-40 overflow-auto text-xs space-y-1">
                {batch.map((inv, i) => (
                  <div key={inv.id || i} className="flex justify-between items-center bg-white rounded px-2 py-1 border">
                    <span>{inv.invoiceNumber} — {inv.supplierName} — ₱{Number(inv.grandTotal || 0).toLocaleString()}</span>
                    <button type="button" onClick={() => setBatch((prev) => prev.filter((_, idx) => idx !== i))} className="text-red-600 font-bold ml-2">X</button>
                  </div>
                ))}
              </div>
              <button onClick={saveBatch} disabled={saving} className="w-full mt-3 bg-green-700 text-white py-2 rounded-lg font-bold disabled:opacity-60">{saving ? 'Saving...' : 'Save Batch'}</button>
            </div>
          )}
        </div>
      </div>

      {/* Add Supplier Modal */}
      {showAddSupplier && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-lg">
            <h3 className="font-bold text-lg mb-3">Add Supplier</h3>
            <div className="space-y-2">
              <input className="w-full border rounded px-3 py-2" placeholder="Supplier Name *" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} />
              <input className="w-full border rounded px-3 py-2" placeholder="Address" value={newSupplier.address} onChange={(e) => setNewSupplier({ ...newSupplier, address: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <input className="border rounded px-3 py-2" maxLength={20} placeholder="TIN No." value={newSupplier.tin} onChange={(e) => setNewSupplier({ ...newSupplier, tin: e.target.value })} />
                <input className="border rounded px-3 py-2" maxLength={20} placeholder="Contact Person" value={newSupplier.contact} onChange={(e) => setNewSupplier({ ...newSupplier, contact: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input className="border rounded px-3 py-2" maxLength={20} placeholder="Contact Number" value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} />
                <input className="border rounded px-3 py-2" placeholder="Email" value={newSupplier.email} onChange={(e) => setNewSupplier({ ...newSupplier, email: e.target.value })} />
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={() => setShowAddSupplier(false)} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">Cancel</button>
              <button onClick={handleAddSupplier} className="flex-1 bg-green-600 text-white py-2 rounded-lg">Save Supplier</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
