'use client';

import { useEffect, useState, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { loadProducts, Product as ManagedProduct, upsertCatalogFromSale } from '../../lib/products';
import { loadInvoices, loadInvoicesCloud, loadStock, saveSale, loadSales, loadSalesCloud, loadNoInvoicesCloud, loadPointsCloud, savePoints, updateSales, currentBranch, customerPoints, formatDate, adjustStockByItem, syncOnline, clearOldSalesRecords, loadCustomersCloud, saveCustomer, logActivity } from '../../lib/branchData';

type Line = {
  id: string;
  barcode: string;
  partNumber: string;
  description: string;
  brand: string;
  qty: number;
  unit: string;
  price: number;
  labor?: number;
};

function PriceField({ value, onChange, className }: { value: number; onChange: (n: number) => void; className?: string }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text !== null ? text : (value ? Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
  return (
    <input
      inputMode="decimal"
      className={className || 'border rounded px-1 py-1 w-full text-center'}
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

export default function POSPage() {
  const pathname = usePathname();
  const noInvoice = pathname === '/no-invoice';
  const bosch = pathname === '/bosch-pos';
  const [boschCatalog, setBoschCatalog] = useState<any[]>([]);
  const [products, setProducts] = useState<ManagedProduct[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [sSupplier, setSSupplier] = useState('');
  const [sInvoiceNo, setSInvoiceNo] = useState('');
  const [sPart, setSPart] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sBrand, setSBrand] = useState('');
  const [sBarcode, setSBarcode] = useState('');
  const [invoiceResults, setInvoiceResults] = useState<any[]>([]);
  const [productHistory, setProductHistory] = useState<any[]>([]);
  const [barcodeResults, setBarcodeResults] = useState<ManagedProduct[]>([]);
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerMatches, setCustomerMatches] = useState<any[]>([]);

  const searchCustomers = async (name: string) => {
    setCustomerName(name);
    if (name.trim().length < 2) { setCustomerMatches([]); return; }
    const rows = await loadCustomersCloud().catch(() => []);
    const q = name.trim().toLowerCase();
    setCustomerMatches((Array.isArray(rows) ? rows : []).filter((c) => String(c.name || '').toLowerCase().includes(q)).slice(0, 6));
  };

  const pickCustomer = (c: any) => {
    setCustomerName(c.name || '');
    setCustomerPhone(c.phone || '');
    setPlateNo(c.plateNo || '');
    setTin(c.tin || '');
    setVehicleType(c.vehicleType || '');
    setCustomerMatches([]);
  };
  const [customerPhone, setCustomerPhone] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [plateNo, setPlateNo] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [saleDateTime, setSaleDateTime] = useState('');
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [showPrintAsk, setShowPrintAsk] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [showCashCount, setShowCashCount] = useState(false);
  const [cashBegin, setCashBegin] = useState('');
  const [cashActual, setCashActual] = useState('');
  const [showMonthly, setShowMonthly] = useState(false);
  const [datePick, setDatePick] = useState<'daily-print' | 'daily-download' | 'monthly-print' | 'monthly-download' | null>(null);
  const [reportDay, setReportDay] = useState(new Date().toISOString().slice(0, 10));
  const [reportMonth, setReportMonth] = useState(new Date().toISOString().slice(0, 7));
  const [showUnpaid, setShowUnpaid] = useState(false);
  const [payCheck, setPayCheck] = useState({ no: '', bank: '', date: '' });
  const [selectedUnpaid, setSelectedUnpaid] = useState<string[]>([]);
  const [unpaidSearch, setUnpaidSearch] = useState('');
  const [letterhead, setLetterhead] = useState('');
  const [showLetterhead, setShowLetterhead] = useState(false);
  const [savedSale, setSavedSale] = useState<any>(null);
  const [lines, setLines] = useState<Line[]>([
    { id: '1', barcode: '', partNumber: '', description: '', brand: '', qty: 0, unit: 'pcs', price: 0 },
  ]);
  const [discount, setDiscount] = useState('');
  const [lessEwt, setLessEwt] = useState(false);
  const [ewtPercent, setEwtPercent] = useState('1');
  const [cashTender, setCashTender] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [tin, setTin] = useState('');
  const [address, setAddress] = useState('');
  const [paid, setPaid] = useState(true);
  const [priceMatches, setPriceMatches] = useState<any[]>([]);
  const [priceCheck, setPriceCheck] = useState({ barcode: '', partNumber: '', description: '', brand: '', costPrice: 0, sellingPrice: 0 });
  const [pointsInfo, setPointsInfo] = useState<{ earned: number; redeemed: number; balance: number } | null>(null);
  const [redeemPts, setRedeemPts] = useState(0);
  const [salesOutlet, setSalesOutlet] = useState('sezan');
  const [invoiceType, setInvoiceType] = useState('Sales Invoice');
  const [saving, setSaving] = useState(false);
  const [batch, setBatch] = useState<any[]>(() => {
    if (typeof window === 'undefined') return [];
    try { return JSON.parse(sessionStorage.getItem('pos-batch') || '[]'); } catch { return []; }
  });
  const savingRef = useRef(false);

  // Keep the batch when switching between POS and No Invoice
  useEffect(() => {
    try { sessionStorage.setItem('pos-batch', JSON.stringify(batch)); window.dispatchEvent(new Event('pos-batch-changed')); } catch {}
  }, [batch]);

  const addToBatch = () => {
    if (!invoiceNo.trim()) return alert('Enter Invoice No.');
    const valid = lines.filter((l) => l.partNumber.trim() && l.qty > 0);
    if (valid.length === 0) return alert('Add at least one item');
    const branch = (currentBranch() || sessionStorage.getItem('anlurich-auth') || '').toLowerCase();
    if (!branch || branch === 'unknown') return alert('Branch is missing.');
    const sale = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      invoiceNo: invoiceNo.trim(),
      customerName,
      customerPhone,
      vehicleType,
      plateNo,
      date: saleDate || new Date().toISOString().slice(0, 10),
      dateTime: saleDate ? saleDate + ' ' + new Date().toLocaleTimeString() : saleDateTime,
      branch,
      items: valid.map((l, i) => ({
        itemNo: i + 1,
        partNumber: l.partNumber,
        barcode: l.barcode || '',
        brand: l.brand || '',
        description: l.description || l.partNumber,
        qty: l.qty,
        unit: l.unit,
        price: l.price,
        labor: hasLabor ? Number(l.labor || 0) : 0,
        total: l.qty * l.price + (hasLabor ? Number(l.labor || 0) : 0),
      })),
      subtotal,
      discount: discountAmt,
      ewt,
      ewtPercent: lessEwt ? Number(ewtPercent) || 0 : 0,
      pointsRedeemed: noInvoice ? 0 : redeemPts,
      noPoints: noInvoice,
      noInvoice,
      total: grandTotal,
      paymentMethod,
      invoiceType,
      referenceNo: referenceNo.trim(),
      cashTender: parseFloat(cashTender) || 0,
      change: Math.max(0, (parseFloat(cashTender) || 0) - grandTotal),
      tin,
      address,
      paid: paymentMethod === 'Credit' ? paid : true,
    };
    setBatch((prev) => [...prev, sale]);
    clearEntry();
  };

  const saveBatch = async () => {
    if (!batch.length) return alert('Add at least one sale to the batch first.');
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      // Split so POS and No Invoice sales go to the correct table
      const sales = batch.filter((s) => !s.noInvoice);
      const noInvs = batch.filter((s) => s.noInvoice);
      const post = async (table: string, rows: any[]) => {
        if (!rows.length) return;
        const res = await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table, rows }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body?.error || table + ' batch save failed');
        }
      };
      await post('sales', sales);
      await post('no_invoices', noInvs);
      alert('Batch saved. ' + batch.length + ' sales recorded.');
      setBatch([]);
      try { sessionStorage.removeItem('pos-batch'); } catch {}
    } catch (e: any) {
      alert('Batch was NOT saved. ' + (e?.message || 'Database error.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  useEffect(() => {
    const d = new Date();
    setSaleDateTime(formatDate(d.toISOString()) + ' ' + d.toLocaleTimeString());
    if (noInvoice) {
      const prefix = `${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getFullYear()).slice(-2)}`;
      const localUsed = loadSales().filter((s) => String(s.invoiceNo || '').startsWith(`${prefix}-`));
      const localNext = localUsed.reduce((max, s) => Math.max(max, parseInt(String(s.invoiceNo || '').split('-')[1] || '0', 10) || 0), 0) + 1;
      setInvoiceNo(`${prefix}-${String(localNext).padStart(2, '0')}`);
    }
    const load = async () => {
      try {
        syncOnline().catch(() => {});
        clearOldSalesRecords().catch(() => {});
        if (bosch) {
          const branch = (currentBranch() || sessionStorage.getItem('anlurich-auth') || '').toLowerCase();
          if (!['anlurich', 'sezan', 'admin'].includes(branch)) {
            alert('Bosch sales are only for Anlurich and Baliwag Auto Parts.');
            window.location.href = '/';
            return;
          }
          const res = await fetch('/api/records?table=bosch_products', { cache: 'no-store' });
          const rows = res.ok ? await res.json() : [];
          setBoschCatalog(Array.isArray(rows) ? rows : []);
          setProducts((Array.isArray(rows) ? rows : []).map((p: any) => ({ ...p, name: p.name, brand: p.brand || 'Bosch', sellingPrice: p.sellingPrice || 0, costPrice: p.costPrice || 0 })));
        } else {
          const prods = loadProducts();
          const stock = loadStock();
          setProducts(prods.map((p) => ({ ...p, quantity: stock[p.id]?.qty ?? 0, location: stock[p.id]?.location })));
          setInvoices(loadInvoices());
        }
      } catch {}
      if (noInvoice) {
        const d2 = new Date();
        const prefix = `${String(d2.getMonth() + 1).padStart(2, '0')}${String(d2.getDate()).padStart(2, '0')}${String(d2.getFullYear()).slice(-2)}`;
        const used = (await (noInvoice ? loadNoInvoicesCloud() : loadSalesCloud()).catch(() => [])).filter((s) => String(s.invoiceNo || '').startsWith(`${prefix}-`));
        const next = used.reduce((max, s) => Math.max(max, parseInt(String(s.invoiceNo || '').split('-')[1] || '0', 10) || 0), 0) + 1;
        setInvoiceNo(`${prefix}-${String(next).padStart(2, '0')}`);
      }
    };
    load();
  }, [noInvoice]);

  const twoYearsAgo = new Date();
  twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
  const cutoff = twoYearsAgo.toISOString().split('T')[0];

  const searchInvoices = () => {
    const results = invoices
      .filter((i) => (i.invoiceDate || '') >= cutoff)
      .filter((i) =>
        (!sSupplier || i.supplierName?.toLowerCase().includes(sSupplier.toLowerCase())) &&
        (!sInvoiceNo || i.invoiceNumber?.toLowerCase().includes(sInvoiceNo.toLowerCase()))
      )
      .sort((a, b) => (b.invoiceDate || '').localeCompare(a.invoiceDate || ''));
    setInvoiceResults(results);
    setProductHistory([]);
    setBarcodeResults([]);
  };

  const searchProducts = () => {
    const history: any[] = [];
    invoices
      .filter((i) => (i.invoiceDate || '') >= cutoff)
      .forEach((inv) => {
        (inv.lines || []).forEach((line: any) => {
          const ok =
            (!sPart || line.partNumber?.toLowerCase().includes(sPart.toLowerCase())) &&
            (!sDesc || line.description?.toLowerCase().includes(sDesc.toLowerCase())) &&
            (!sBrand || line.brand?.toLowerCase().includes(sBrand.toLowerCase()));
          if (ok && (sPart || sDesc || sBrand)) {
            history.push({
              supplierName: inv.supplierName,
              invoiceNumber: inv.invoiceNumber,
              invoiceDate: inv.invoiceDate,
              partNumber: line.partNumber,
              brand: line.brand,
              description: line.description,
              price: line.price || line.costPrice,
              qty: line.qty || line.quantity,
              total: (line.qty || line.quantity || 0) * (line.price || line.costPrice || 0),
            });
          }
        });
      });
    history.sort((a, b) => (b.invoiceDate || '').localeCompare(a.invoiceDate || ''));
    setProductHistory(history);
    setInvoiceResults([]);
    setBarcodeResults([]);
  };

  const searchBarcode = () => {
    if (!sBarcode.trim()) return;
    const found = products.filter((p) => p.barcode?.toLowerCase().includes(sBarcode.toLowerCase()));
    setBarcodeResults(found);
    setInvoiceResults([]);
    setProductHistory([]);
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { id: Date.now().toString(), barcode: '', partNumber: '', description: '', brand: '', qty: 0, unit: 'pcs', price: 0 },
    ]);
  };

  const removeLine = (id: string) => {
    setLines((prev) => {
      const next = prev.filter((l) => l.id !== id);
      return next.length ? next : [{ id: Date.now().toString(), barcode: '', partNumber: '', description: '', brand: '', qty: 0, unit: 'pcs', price: 0 }];
    });
  };

  const updateLine = (id: string, field: keyof Line, value: string | number) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, [field]: value } : l)));
  };

  const [lineSuggest, setLineSuggest] = useState<{ id: string; matches: ManagedProduct[] } | null>(null);

  const catalogList = () => bosch ? boschCatalog.map((p) => ({ ...p, name: p.name, brand: p.brand || 'Bosch' })) : loadProducts();

  const suggestForLine = async (id: string, text: string) => {
    const q = text.trim();
    if (q.length < 2) { setLineSuggest(null); return; }
    if (bosch) {
      const matches = boschCatalog.filter((p) => `${p.partNumber} ${p.name}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
      setLineSuggest(matches.length ? { id, matches } : null);
      return;
    }
    const res = await fetch(`/api/records?table=products&q=${encodeURIComponent(q)}`, { cache: 'no-store' }).catch(() => null);
    const rows = res ? await res.json().catch(() => []) : [];
    setLineSuggest(Array.isArray(rows) && rows.length ? { id, matches: rows.slice(0, 8) } : null);
  };

  const pickSuggestion = (id: string, found: ManagedProduct) => {
    setLines((prev) => prev.map((l) => l.id === id ? {
      ...l,
      barcode: found.barcode || '',
      partNumber: found.partNumber,
      description: found.description || found.name || '',
      brand: found.brand || '',
      price: found.sellingPrice || 0,
    } : l));
    setLineSuggest(null);
  };

  const lookupBarcode = async (id: string, barcode: string, fromScan = false) => {
    const code = barcode.trim();
    updateLine(id, 'barcode', code);
    if (!fromScan || !code) return;
    let found: any = null;
    try {
      const res = await fetch(`/api/records?table=products&q=${encodeURIComponent(code)}`, { cache: 'no-store' });
      const rows = await res.json().catch(() => []);
      const list = Array.isArray(rows) ? rows : [];
      found = list.find((p: any) => String(p.barcode || '').trim().toLowerCase() === code.toLowerCase());
    } catch {}
    if (!found) {
      const list = catalogList();
      found = list.find((p) => String(p.barcode || '').trim().toLowerCase() === code.toLowerCase());
    }
    if (!found) {
      alert('Barcode not found in Product Catalog');
      return;
    }
    setLines((prev) => {
      const match = prev.find((l) => l.id !== id && String(l.barcode || '').trim().toLowerCase() === String(found.barcode || code).toLowerCase());
      if (match) {
        return prev
          .map((l) => l.id === match.id ? { ...l, qty: Number(l.qty || 0) + 1 } : l)
          .map((l) => l.id === id ? { ...l, barcode: '', partNumber: '', description: '', brand: '', qty: 1, price: 0 } : l);
      }
      return [
        ...prev.map((l) => l.id === id ? {
          ...l,
          barcode: found.barcode || code,
          partNumber: found.partNumber,
          description: found.description || found.name || '',
          brand: found.brand || '',
          price: found.sellingPrice || 0,
          qty: 1,
        } : l),
        { id: Date.now().toString(), barcode: '', partNumber: '', description: '', brand: '', qty: 0, unit: 'pcs', price: 0 },
      ];
    });
  };
    const lookupProduct = (id: string, partNumber: string) => {
    updateLine(id, 'partNumber', partNumber);
    const found = catalogList().find((p) => String(p.partNumber || '').toLowerCase() === String(partNumber || '').toLowerCase());
    if (found) {
      setLines((prev) =>
        prev.map((l) =>
          l.id === id
            ? { ...l, partNumber, description: found.description || found.name, brand: found.brand || '', price: found.sellingPrice || 0, barcode: found.barcode || '' }
            : l
        )
      );
    }
  };

  const applyMatch = (item: any) => {
    const gross = Number(item.grossPrice) || 0;
    const netFromGross = gross * (1 - (item.discount1 || 0) / 100) * (1 - (item.discount2 || 0) / 100) * (1 - (item.discount3 || 0) / 100);
    const cost = netFromGross || Number(item.price) || Number(item.costPrice) || 0;
    const selling = cost > 0 ? Math.ceil((cost * 1.5) / 100) * 100 : 0;
    const part = String(item.partNumber || priceCheck.partNumber || '').trim();
    const rawBarcode = String(item.barcode || '').trim();
    const barcode = rawBarcode && rawBarcode.toLowerCase() !== part.toLowerCase() ? rawBarcode : '';
    setPriceCheck({
      barcode,
      partNumber: part,
      description: item.description || item.name || '',
      brand: item.brand || '',
      costPrice: cost,
      sellingPrice: selling,
    });
    setPriceMatches([]);
  };

  const fillPriceCheckFromBarcode = (barcode: string, force = false) => {
    const code = barcode.trim();
    if (!force) {
      setPriceCheck((prev) => ({ ...prev, barcode: code }));
      if (code.length < 6) return;
    }
    const list = catalogList();
    const found = list.find((p) => String(p.barcode || '').trim().toLowerCase() === code.toLowerCase());
    if (!found) {
      if (force) alert('Barcode not found in Product Catalog');
      return;
    }
    const cost = Number(found.costPrice) || 0;
    const selling = Number(found.sellingPrice) || (cost > 0 ? Math.ceil((cost * 1.5) / 100) * 100 : 0);
    setPriceCheck({
      barcode: found.barcode || code,
      partNumber: found.partNumber,
      description: found.description || found.name,
      brand: found.brand || '',
      costPrice: cost,
      sellingPrice: selling,
    });
    setPriceMatches([{ ...found, partNumber: found.partNumber, description: found.description || found.name }]);
  };

  const doPriceCheck = async () => {
    const pn = priceCheck.partNumber.trim().toLowerCase();
    const bc = priceCheck.barcode.trim().toLowerCase();
    if (!pn && !bc) return;
    const branch = currentBranch() || 'unknown';
    let freshInvoices = loadInvoices(branch);
    try {
      const res = await fetch('/api/data', { cache: 'no-store' });
      if (res.ok) {
        const rows: { key: string; value: string }[] = await res.json();
        const row = rows.find((r) => r.key === `anlurich-supplier-invoices-${branch}`);
        if (row?.value) {
          const cloud = JSON.parse(row.value);
          if (Array.isArray(cloud) && cloud.length) freshInvoices = cloud;
        }
      }
    } catch {}
    const freshProducts = catalogList();
    const found: any[] = [];
    const seen = new Set<string>();
    freshInvoices
      .slice()
      .sort((a, b) => String(b.invoiceDate || b.createdAt || b.id || '').localeCompare(String(a.invoiceDate || a.createdAt || a.id || '')))
      .forEach((inv) => {
        (inv.lines || []).forEach((line: any) => {
          const linePn = String(line.partNumber || '').toLowerCase();
          const lineBc = String(line.barcode || '').toLowerCase();
          const partOk = !pn || linePn.includes(pn);
          const barcodeOk = !bc || lineBc.includes(bc);
          const key = linePn;
          if (partOk && barcodeOk && linePn && !seen.has(key)) {
            seen.add(key);
            found.push({ ...line, invoiceDate: inv.invoiceDate, supplierName: inv.supplierName, discount1: inv.discount1 || 0, discount2: inv.discount2 || 0, discount3: inv.discount3 || 0 });
          }
        });
      });
    freshProducts.forEach((p) => {
      const cpn = String(p.partNumber || '').toLowerCase();
      const cbc = (p.barcode || '').toLowerCase();
      const partOk = !pn || cpn.includes(pn);
      const barcodeOk = !bc || cbc.includes(bc);
      if (partOk && barcodeOk && cpn && !seen.has(cpn)) {
        seen.add(cpn);
        found.push(p);
      }
    });
    if (!found.length) return alert('Product not found in supplier invoices or catalog');
    if (found.length === 1) return applyMatch(found[0]);
    setPriceMatches(found.slice(0, 8));
  };

  const clearPriceCheck = () => {
    setPriceCheck({ barcode: '', partNumber: '', description: '', brand: '', costPrice: 0, sellingPrice: 0 });
    setPriceMatches([]);
  };

  const addCheckedToCart = () => {
    if (!priceCheck.partNumber) return;
    const item = {
      barcode: priceCheck.barcode,
      partNumber: priceCheck.partNumber,
      description: priceCheck.description,
      brand: priceCheck.brand,
      qty: 1,
      unit: 'pcs',
      price: priceCheck.sellingPrice,
    };
    setLines((prev) => {
      const firstEmpty = prev.findIndex((l) => !l.partNumber.trim() && !l.barcode.trim());
      if (firstEmpty >= 0) {
        return prev.map((l, i) => (i === firstEmpty ? { ...l, ...item } : l));
      }
      return [...prev, { id: Date.now().toString(), ...item }];
    });
    setPriceCheck({ barcode: '', partNumber: '', description: '', brand: '', costPrice: 0, sellingPrice: 0 });
    setPriceMatches([]);
  };

  const hasLabor = !bosch && ['anlurich', 'avenders'].includes((currentBranch() || (typeof window !== 'undefined' ? sessionStorage.getItem('anlurich-auth') : '') || '').toLowerCase());
  const lineTotal = (l: Line) => l.qty * l.price + (hasLabor ? Number(l.labor || 0) : 0);
  const subtotal = lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const discountAmt = parseFloat(discount) || 0;
  const amountBeforeEwt = Math.max(0, subtotal - discountAmt);
  const netOfVAT = Math.round((amountBeforeEwt / 1.12) * 100) / 100;
  const vat = Math.round((amountBeforeEwt - netOfVAT) * 100) / 100;
  const ewt = lessEwt ? Math.round(netOfVAT * ((parseFloat(ewtPercent) || 0) / 100) * 100) / 100 : 0;
  const grandTotal = Math.max(0, Math.round((amountBeforeEwt - ewt) * 100) / 100);
  const change = (parseFloat(cashTender) || 0) - grandTotal;

  useEffect(() => {
    if (noInvoice) return;
    const key = customerName.trim().toLowerCase();
    const ph = customerPhone.trim();
    if (!key && !ph) {
      setPointsInfo(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const branch = currentBranch() || sessionStorage.getItem('anlurich-auth') || '';
        const rows = await loadPointsCloud(branch);
        const byName = rows.filter((r) => String(r.customerName || '').trim().toLowerCase() === key);
        const byPhone = rows.filter((r) => ph && String(r.customerPhone || '').trim() === ph);
        let match = null;
        if (key && ph) match = rows.find((r) => String(r.customerName || '').trim().toLowerCase() === key && String(r.customerPhone || '').trim() === ph) || byPhone[0] || null;
        else if (ph) match = byPhone[0] || null;
        else if (key && byName.length === 1) match = byName[0];
        else if (key && byName.length > 1) match = null;
        if (!match && key) {
          const sales = await loadSalesCloud(branch);
          const matchedSales = sales.filter((s) => {
            const n = String(s.customerName || '').trim().toLowerCase();
            const p = String(s.customerPhone || '').trim();
            if (key && ph) return n === key && p === ph;
            return n === key;
          }).filter((s) => !s.noPoints && !s.noInvoice);
          if (matchedSales.length) {
            const earned = matchedSales.reduce((sum, s) => sum + Math.floor((Number(s.total) || 0) / 200), 0);
            const redeemed = matchedSales.reduce((sum, s) => sum + (Number(s.pointsRedeemed) || 0), 0);
            setPointsInfo({ earned, redeemed, balance: Math.max(0, earned - redeemed) });
            return;
          }
        }
        setPointsInfo(match ? { earned: Number(match.earned || 0), redeemed: Number(match.redeemed || 0), balance: Number(match.balance || 0) } : { earned: 0, redeemed: 0, balance: 0 });
      } catch {
        setPointsInfo(null);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [customerName, customerPhone, noInvoice]);

  const redeem = () => {
    if (!pointsInfo || pointsInfo.balance <= 0) return alert('No points to redeem');
    const use = Math.min(pointsInfo.balance, Math.floor(subtotal) || pointsInfo.balance);
    setRedeemPts(use);
    setDiscount(String(use));
  };

  const downloadAllSales = async () => {
    const branch = currentBranch() || '';
    const table = noInvoice ? 'no_invoices' : 'sales';
    const res = await fetch(`/api/records?table=${table}&branch=${branch}`, { cache: 'no-store' });
    const rows = await res.json().catch(() => []);
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) return alert('No records found.');
    const XLSX = await import('xlsx');
    const data = list.map((s: any) => ({
      Date: s.date || s.dateTime || '',
      'Invoice No': s.invoiceNo || '',
      Customer: s.customerName || '',
      Contact: s.customerPhone || '',
      Total: Number(s.total || 0),
      Branch: s.branch || branch,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, noInvoice ? 'No Invoices' : 'Sales');
    XLSX.writeFile(wb, `${noInvoice ? 'no-invoices' : 'sales'}-${branch}.xlsx`);
  };

  const handleSalesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const XLSX = await import('xlsx');
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    const branch = currentBranch() || 'unknown';
    const table = noInvoice ? 'no_invoices' : 'sales';
    let saved = 0;
    for (const row of rows as any[]) {
      const sale = {
        id: `${branch}-${row['Invoice No'] || row.invoiceNo || Date.now()}`,
        branch,
        date: row.Date || '',
        invoiceNo: row['Invoice No'] || row.invoiceNo || '',
        customerName: row.Customer || '',
        customerPhone: row.Contact || '',
        total: Number(row.Total || 0),
        noInvoice: noInvoice || false,
      };
      try {
        await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table, row: sale }),
        });
        saved++;
      } catch {}
    }
    alert(`Uploaded ${saved} of ${rows.length} records.`);
    e.target.value = '';
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!invoiceNo.trim()) return alert('Enter Invoice No.');
    // Prevent duplicate invoice numbers
    const existing = loadSales().find((s) => String(s.invoiceNo || '').trim().toLowerCase() === invoiceNo.trim().toLowerCase());
    if (existing) return alert(`Invoice No. ${invoiceNo} already exists. Use a different number.`);
    const valid = lines.filter((l) => l.partNumber.trim() && l.qty > 0);
    if (valid.length === 0) return alert('Add at least one item');
    const branch = (currentBranch() || sessionStorage.getItem('anlurich-auth') || '').toLowerCase();
    const saleBranch = branch;
    if (!saleBranch || saleBranch === 'unknown') return alert('Branch is missing. Go back to the branch dashboard, then open POS again.');

    savingRef.current = true;
    setSaving(true);
    try {
      const sale = {
        id: Date.now().toString(),
        invoiceNo: invoiceNo.trim(),
        customerName,
        customerPhone,
        vehicleType,
        plateNo,
        date: saleDate || new Date().toISOString().slice(0, 10),
        dateTime: saleDate ? saleDate + ' ' + new Date().toLocaleTimeString() : saleDateTime,
        branch: saleBranch,
        items: valid.map((l, i) => {
          const catalog = catalogList().find((p) => String(p.partNumber || '').toLowerCase() === String(l.partNumber || '').toLowerCase() || (l.barcode && String(p.barcode || '').toLowerCase() === String(l.barcode || '').toLowerCase()));
          const cost = Number(catalog?.costPrice) || 0;
          return { itemNo: i + 1, partNumber: l.partNumber, barcode: l.barcode || '', brand: l.brand || '', description: l.description || l.partNumber, qty: l.qty, unit: l.unit, price: l.price, labor: hasLabor ? Number(l.labor || 0) : 0, costPrice: cost, total: l.qty * l.price + (hasLabor ? Number(l.labor || 0) : 0) };
        }),
        subtotal,
        discount: discountAmt,
        ewt,
        ewtPercent: lessEwt ? Number(ewtPercent) || 0 : 0,
        pointsRedeemed: noInvoice ? 0 : redeemPts,
        noPoints: noInvoice,
        noInvoice,
        total: grandTotal,
        paymentMethod,
        invoiceType,
        referenceNo: referenceNo.trim(),
        cashTender: parseFloat(cashTender) || 0,
        change: Math.max(0, (parseFloat(cashTender) || 0) - grandTotal),
        tin,
        address,
        paid: paymentMethod === 'Credit' ? paid : true,
      };
      // Save the sale first, then clear the form so the cashier is not waiting
      if (bosch) {
        await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'bosch_sales', row: { ...sale, source: 'bosch' } }) });
      } else {
        await saveSale(sale);
      }
      setSavedSale(sale);
      setShowPrintAsk(true);
      clearEntry();
      savingRef.current = false;
      setSaving(false);
      logActivity({ action: 'Saved sale', invoiceNo: sale.invoiceNo, detail: sale.customerName || sale.paymentMethod, branch: saleBranch });
      if (customerName.trim()) {
        saveCustomer({
          branch: saleBranch,
          name: customerName.trim(),
          phone: customerPhone.trim(),
          plateNo: plateNo.trim(),
          tin: tin.trim(),
          vehicleType: vehicleType.trim(),
        }).catch(() => {});
      }

      // Avenders POS and No Invoice do not add to the shared catalog. All other branches do.
      if (!bosch && String(branch || saleBranch).toLowerCase() !== 'avenders') {
        const result = await upsertCatalogFromSale(valid).catch((err) => {
          alert('Sale saved, but the new product was not added to the catalog. ' + (err?.message || ''));
          return null;
        });
        if (result?.added) alert(`${result.added} new part${result.added === 1 ? '' : 's'} added to the product catalog.`);
      }
      if (bosch) {
        const next = boschCatalog.map((p) => {
          const sold = valid.find((l) => String(l.partNumber || '').toLowerCase() === String(p.partNumber || '').toLowerCase());
          return sold ? { ...p, qty: Math.max(0, Number(p.qty || 0) - Number(sold.qty || 0)) } : p;
        });
        setBoschCatalog(next);
        await Promise.all(next.filter((p) => valid.some((l) => String(l.partNumber || '').toLowerCase() === String(p.partNumber || '').toLowerCase())).map((p) =>
          fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'bosch_products', row: p }) })
        )).catch(() => {});
      }
      if (!noInvoice && (customerName.trim() || customerPhone.trim())) {
        const earnedNow = Math.floor(grandTotal / 200);
        const redeemedNow = redeemPts || 0;
        const prev = pointsInfo || { earned: 0, redeemed: 0, balance: 0 };
        savePoints({
          id: `${saleBranch}-${customerName.trim().toLowerCase()}-${customerPhone.trim()}`,
          branch: saleBranch,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          earned: Number(prev.earned || 0) + earnedNow,
          redeemed: Number(prev.redeemed || 0) + redeemedNow,
          balance: Math.max(0, Number(prev.balance || 0) + earnedNow - redeemedNow),
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      if (!bosch) valid.forEach((l) => {
        adjustStockByItem({ partNumber: l.partNumber, barcode: l.barcode, qty: l.qty }, -Number(l.qty || 0), branch);
      });
    } catch (err: any) {
      alert(err?.message || 'Sale was NOT saved. Supabase is not connected.');
      savingRef.current = false;
      setSaving(false);
    }
  };
  const salesRows = (sales: any[]) => sales
    .slice()
    .sort((a, b) => String(a.dateTime || a.date || '').localeCompare(String(b.dateTime || b.date || '')))
    .map((s) => {
      const total = Number(s.total) || 0;
      const net = Math.round((total / 1.12) * 100) / 100;
      return {
        Time: s.dateTime || formatDate(s.date),
        Customer: s.customerName || '',
        'Invoice No': s.invoiceNo,
        Payment: s.paymentMethod || 'Cash',
        'Ref / Check': s.referenceNo || '',
        Total: Number(total.toFixed(2)),
        Tendered: Number((s.cashTender || 0).toFixed(2)),
        Change: Number((s.change || 0).toFixed(2)),
        'Net of VAT': Number(net.toFixed(2)),
        '12% VAT': Number((total - net).toFixed(2)),
      };
    });

  const downloadDaily = async () => {
    const XLSX = await import('xlsx');
    const today = reportDay;
    const branch = (currentBranch() || 'branch').toUpperCase();
    const groups = ['Cash', 'GCash', 'Maya', 'Credit / Debit Card', 'Bank Transfer', 'Check'];
    const sales = loadSales().filter((s) => String(s.date || s.dateTime || '').slice(0, 10) === today);
    const header = ['Invoice No.', 'Time', 'Customer Name', 'Ref No./Check No.', 'Net of VAT', '12% VAT', 'Total', 'Amount Tendered', 'Change'];
    const data: any[][] = [[branch], [formatDate(today)], [], header];
    groups.forEach((g) => {
      const list = sales
        .filter((s) => (s.paymentMethod || 'Cash') === g)
        .sort((a, b) => String(a.dateTime || a.date || '').localeCompare(String(b.dateTime || b.date || '')));
      if (!list.length) return;
      const groupTotal = list.reduce((n, s) => n + (Number(s.total) || 0), 0);
      data.push([g, Number(groupTotal.toFixed(2))]);
      list.forEach((s) => {
        const total = Number(s.total) || 0;
        const net = Math.round((total / 1.12) * 100) / 100;
        const time = s.dateTime ? String(s.dateTime).split(' ').slice(1).join(' ') : '';
        data.push([s.invoiceNo, time, s.customerName || '', s.referenceNo || '', Number(net.toFixed(2)), Number((total - net).toFixed(2)), Number(total.toFixed(2)), Number((s.cashTender || 0).toFixed(2)), Number((s.change || 0).toFixed(2))]);
      });
    });
    const sheet = XLSX.utils.aoa_to_sheet(data);
    sheet['!pageSetup'] = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1 };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Daily Sales');
    XLSX.writeFile(wb, `daily-sales-${today}.xlsx`);
  };

  const downloadMonthly = async () => {
    const XLSX = await import('xlsx');
    const ym = reportMonth;
    const branch = (currentBranch() || 'branch').toUpperCase();
    const monthLabel = new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const sales = loadSales()
      .filter((s) => String(s.date || s.dateTime || '').slice(0, 7) === ym)
      .sort((a, b) => String(a.dateTime || a.date || '').localeCompare(String(b.dateTime || b.date || '')));
    const header = ['Invoice Date', 'Invoice No.', 'Customer Name', 'Payment Type', 'Ref No./Check No.', 'Net of VAT', '12% VAT', 'Total Amount'];
    const data: any[][] = [[branch], [monthLabel], [], header];
    let netSum = 0;
    let vatSum = 0;
    let totalSum = 0;
    sales.forEach((s) => {
      const total = Number(s.total) || 0;
      const net = Math.round((total / 1.12) * 100) / 100;
      const vat = Math.round((total - net) * 100) / 100;
      netSum += net;
      vatSum += vat;
      totalSum += total;
      data.push([formatDate(s.date), s.invoiceNo, s.customerName || '', s.paymentMethod || 'Cash', s.referenceNo || '', Number(net.toFixed(2)), Number(vat.toFixed(2)), Number(total.toFixed(2))]);
    });
    data.push([]);
    data.push(['', '', '', '', 'GRAND TOTAL', Number(netSum.toFixed(2)), Number(vatSum.toFixed(2)), Number(totalSum.toFixed(2))]);
    const sheet = XLSX.utils.aoa_to_sheet(data);
    sheet['!pageSetup'] = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1 };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Monthly Sales');
    XLSX.writeFile(wb, `monthly-sales-${ym}.xlsx`);
  };

  const clearEntry = () => {
    setSaleDate(new Date().toISOString().slice(0, 10));
    setLines([{ id: Date.now().toString(), barcode: '', partNumber: '', description: '', brand: '', qty: 0, unit: 'pcs', price: 0 }]);
    setCustomerName('');
    setCustomerPhone('');
    setVehicleType('');
    setPlateNo('');
    setDiscount('');
    setCashTender('');
    setReferenceNo('');
    setTin('');
    setPaid(true);
    setPaymentMethod('Cash');
    setRedeemPts(0);
    setPointsInfo(null);
    setPriceCheck({ barcode: '', partNumber: '', description: '', brand: '', costPrice: 0, sellingPrice: 0 });
    setPriceMatches([]);
    setSalesOutlet('sezan');
    const d = new Date();
    setSaleDateTime(formatDate(d.toISOString()) + ' ' + d.toLocaleTimeString());
    if (noInvoice) {
      const prefix = `${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getFullYear()).slice(-2)}`;
      const current = parseInt(String(invoiceNo || '').split('-')[1] || '0', 10) || 0;
      setInvoiceNo(`${prefix}-${String(current + 1).padStart(2, '0')}`);
    } else {
      setInvoiceNo('');
    }
  };

  const resetForm = () => {
    clearEntry();
    setSavedSale(null);
    setShowPrintAsk(false);
    setShowLetterhead(false);
  };

  const doPrint = () => {
    setShowLetterhead(false);
    const style = document.createElement('style');
    style.id = 'a5-receipt';
    const branch = (currentBranch() || '').toLowerCase();
    const modern = true;
    style.innerHTML = `@media print { 
  @page { size: A4 portrait; margin: 15mm 10mm 10mm 10mm; }
  html, body { margin: 0 !important; padding: 0 !important; height: auto !important; }
  body * { visibility: hidden !important; }
  .a5-print, .a5-print * { visibility: visible !important; }
  .a5-print { position: absolute !important; left: 0 !important; top: 0 !important; width: 194mm !important; }
  .no-print, .print\\:hidden { display: none !important; }
}`;
document.title = ' ';
    document.head.appendChild(style);
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        style.remove();
        resetForm();
      }, 500);
    }, 200);
  };

  return (
    <div className="min-h-full p-2 print:static">
      <div className="print:hidden">
      <div className="flex items-baseline gap-3 mb-1 print:hidden">
        <h1 className="text-lg font-bold text-yellow-600">{bosch ? 'Bosch Power Tool Invoice Sales' : noInvoice ? 'No Invoice' : 'Point of Sale'}</h1>
        <span className="text-xl font-black tracking-wide">{noInvoice ? 'Walk-in without invoice' : 'WALK-IN Customer Invoicing'}</span>


      </div>
      <div className="text-xs text-gray-500 mb-1 print:hidden">AUTO PARTS INVENTORY SYSTEM (APIS)</div>
      <div className="flex gap-2 mb-2 print:hidden">
        <button onClick={downloadAllSales} className="bg-purple-600 text-white px-3 py-1 rounded text-sm">Download All {noInvoice ? 'No Invoice' : 'Sales'}</button>
        <label className="bg-green-600 text-white px-3 py-1 rounded text-sm cursor-pointer">
          Mass Upload
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleSalesUpload} />
        </label>
      </div>

      <div className="bg-white rounded-xl shadow p-2 mb-2 grid grid-cols-1 md:grid-cols-12 gap-2 print:hidden">
        <div className="md:col-span-2">
          <label className="block text-[18px] font-medium mb-1">Payment</label>
          <select className="w-full border rounded px-2 py-2" style={{ maxWidth: '20ch' }} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
            <option>Cash</option>
            <option>GCash</option>
            <option>Maya</option>
            <option>Credit / Debit Card</option>
            <option>Bank Transfer</option>
            <option>Check</option>
            {!noInvoice && <option>Credit</option>}
          </select>
          <input className="border rounded px-2 py-2 mt-2 block text-center" style={{ width: '20ch' }} placeholder={paymentMethod === 'Check' ? 'Check No.' : 'Reference No.'} value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
        </div>
        {!noInvoice && (
        <div className="md:col-span-4">
          <label className="block text-[18px] font-medium mb-1">{paymentMethod === 'Credit' ? 'Corporate Name' : 'Customer Name'}</label>
          <div className="relative">
            <input className="w-full border rounded px-3 py-2 text-[18px]" placeholder={paymentMethod === 'Credit' ? 'Corporate Name' : 'Type to find customer'} value={customerName} onChange={(e) => searchCustomers(e.target.value)} />
            {customerMatches.length > 0 && (
              <div className="absolute z-30 left-0 right-0 bg-white border rounded shadow max-h-40 overflow-auto">
                {customerMatches.map((c) => (
                  <button type="button" key={c.id} className="block w-full text-center px-2 py-1 text-sm hover:bg-blue-50" onMouseDown={() => pickCustomer(c)}>
                    {c.name} {c.phone ? `· ${c.phone}` : ''} {c.plateNo ? `· ${c.plateNo}` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input className="w-full border rounded px-3 py-2 mt-2" placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <input className="w-full border rounded px-3 py-2 mt-2" placeholder="TIN Number" value={tin} onChange={(e) => setTin(e.target.value)} />
          {paymentMethod === 'Credit' && (
            <label className="flex items-center gap-2 mt-2 text-sm font-medium"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> PAID</label>
          )}
        </div>
        )}
        {!noInvoice && (
        <div className="md:col-span-2">
          <label className="block text-[18px] font-medium mb-1">Contact Number</label>
          <input className="w-full border rounded px-3 py-2 text-[18px]" placeholder="09xx-xxx-xxxx" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
          {!bosch && <input className="w-full border rounded px-3 py-2 mt-2 text-[18px]" placeholder="Vehicle Type" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />}
          {!bosch && <input className="w-full border rounded px-3 py-2 mt-2 text-[18px]" placeholder="Plate No." value={plateNo} onChange={(e) => setPlateNo(e.target.value)} />}
        </div>
        )}
        <div className="md:col-span-2">
          <label className="block text-[18px] font-medium mb-1">Invoice No.</label>
          <input className="w-full border rounded px-3 py-2 text-[18px]" placeholder="Type invoice no." value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} readOnly={noInvoice} />
          {bosch && (
            <div className="mt-2">
              <label className="block text-[16px] font-medium mb-1">Invoice Type</label>
              <select className="w-full border rounded px-3 py-2 text-[16px]" value={invoiceType} onChange={(e) => setInvoiceType(e.target.value)}>
                <option value="Sales Invoice">Sales Invoice</option>
                <option value="DR">DR Invoice</option>
              </select>
            </div>
          )}
          {!noInvoice && !bosch && (
            <div className="mt-2">
              <label className="block text-sm font-medium mb-1">Invoice Type</label>
              <select className="w-full border rounded px-2 py-1" value={invoiceType} onChange={(e) => setInvoiceType(e.target.value)}>
                <option value="Sales Invoice">Sales Invoice</option>
                <option value="DR">DR Invoice</option>
              </select>
            </div>
          )}
        </div>
        <div className="md:col-span-2 text-center">
          <label className="block text-[18px] font-medium mb-1">Sale Date</label>
          <input type="date" className="w-full border rounded px-3 py-2 text-center" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
          <div className="text-xs text-gray-500 mt-1">Change the date to record a past sale</div>
          {!noInvoice && (
          <div className="mt-2">
            <div className="text-xs font-black tracking-wide">TOTAL POINTS</div>
            <div className="text-4xl font-black leading-none">{pointsInfo ? pointsInfo.balance : '—'}</div>
            {pointsInfo && pointsInfo.balance > 0 && (
              <button type="button" onClick={redeem} className="mt-1 bg-green-600 text-white px-3 py-1 rounded text-xs font-medium">
                Redeem {pointsInfo.balance} pts
              </button>
            )}
            {redeemPts > 0 && <div className="text-xs text-red-600 mt-1">₱{redeemPts} discount</div>}
          </div>
          )}
        </div>
      </div>

      {/* Lines */}
      <div className="bg-white rounded-xl shadow p-2 mb-2 overflow-x-auto">
        <table className="text-sm md:text-[16px]" style={{ minWidth: '980px', width: '100%' }}>
          <thead className="bg-teal-500 text-white">
            <tr>
              <th className="p-1 text-center w-[12%]">Barcode</th>
              <th className="p-1 text-center w-[12%]">Part Number</th>
              <th className="p-1 text-center w-[28%]">Description</th>
              <th className="p-1 text-center w-[12%]">Brand</th>
              <th className="p-1 text-center w-[6%]">Qty</th>
              <th className="p-1 text-center w-[6%]">Unit</th>
              <th className="p-1 text-center w-[10%]">Price</th>
              {hasLabor && <th className="p-1 text-center w-[8%]">Labor</th>}
              <th className="p-1 text-center w-[10%]">Total</th>
              <th className="p-1 w-[4%]"></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} className="border-t">
                <td className="p-1 relative">
                  <input className="border rounded px-1 py-1 w-full text-center" value={line.barcode} onChange={(e) => updateLine(line.id, 'barcode', e.target.value)} onBlur={(e) => lookupBarcode(line.id, e.target.value, true)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookupBarcode(line.id, (e.target as HTMLInputElement).value, true); } }} />
                </td>
                <td className="p-1 relative">
                  <input className="border rounded px-1 py-1 w-full text-center" value={line.partNumber} onChange={(e) => { lookupProduct(line.id, e.target.value); suggestForLine(line.id, e.target.value); }} />
                  {lineSuggest?.id === line.id && (
                    <div className="absolute z-30 left-0 right-0 top-full bg-white border rounded shadow max-h-40 overflow-auto">
                      {lineSuggest.matches.map((p) => (
                        <button type="button" key={p.id} className="block w-full text-center px-2 py-1 text-xs hover:bg-blue-50" onMouseDown={() => pickSuggestion(line.id, p)}>
                          {p.partNumber}
                        </button>
                      ))}
                    </div>
                  )}
                </td>
                <td className="p-1"><input className="border rounded px-1 py-1 w-full text-center" value={line.description} onChange={(e) => updateLine(line.id, 'description', e.target.value)} /></td>
                <td className="p-1"><input className="border rounded px-1 py-1 w-full text-center" value={line.brand} onChange={(e) => updateLine(line.id, 'brand', e.target.value)} /></td>
                <td className="p-1"><input inputMode="numeric" className="border rounded px-1 py-1 w-full text-center" value={line.qty || ''} onChange={(e) => updateLine(line.id, 'qty', parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0)} /></td>
                <td className="p-1"><input className="border rounded px-1 py-1 w-full text-center" value={line.unit} onChange={(e) => updateLine(line.id, 'unit', e.target.value)} /></td>
                <td className="p-1 text-center"><PriceField value={Number(line.price || 0)} onChange={(n) => updateLine(line.id, 'price', n)} /></td>
                {hasLabor && <td className="p-1 text-center"><PriceField value={Number(line.labor || 0)} onChange={(n) => updateLine(line.id, 'labor', n)} className="border rounded px-2 py-1 text-[18px] text-center" /></td>}
                <td className="p-1 text-center font-medium">₱{lineTotal(line).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                <td className="p-1 text-center">
                  <button type="button" onClick={() => removeLine(line.id)} className="text-red-600 text-xs font-medium">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={addLine} className="mt-3 bg-blue-700 text-white px-4 py-2 rounded-lg text-sm">+ Add Line</button>
        <button onClick={resetForm} className="mt-3 ml-2 bg-gray-500 text-white px-4 py-2 rounded-lg text-sm" title="Clear all products and customer details">Clear Form</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 items-stretch shrink-0 print:hidden">
        {/* Price Check */}
        <div className="bg-white rounded-xl shadow p-4 h-full print:hidden">
          <h2 className="font-semibold mb-3">Price Check</h2>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input className="flex-1 border rounded-lg px-3 py-2" placeholder="Scan barcode" value={priceCheck.barcode} onChange={(e) => fillPriceCheckFromBarcode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); fillPriceCheckFromBarcode((e.target as HTMLInputElement).value, true); } }} />
              <input className="flex-1 border rounded-lg px-3 py-2" placeholder="Part Number" value={priceCheck.partNumber} onChange={(e) => setPriceCheck({ ...priceCheck, partNumber: e.target.value })} />
            </div>
            {priceMatches.length > 0 && (
              <div className="border rounded bg-teal-50 p-2 text-sm">
                <div className="font-bold">{priceMatches[0].partNumber}</div>
                <div>{priceMatches[0].description || priceMatches[0].name}</div>
                <div>{priceMatches[0].brand || '—'}</div>
              </div>
            )}
            <input className="w-full border rounded-lg px-3 py-2 bg-gray-50" placeholder="Description" value={priceCheck.description} readOnly />
            <input className="w-full border rounded-lg px-3 py-2 bg-gray-50" placeholder="Brand" value={priceCheck.brand} readOnly />
            <div className="flex justify-between text-[20px] font-bold"><span>Cost Price</span><span>₱{Number(priceCheck.costPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
            <div className="flex justify-between text-sm"><span>Selling Price</span><span>₱{Number(priceCheck.sellingPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
            <div className="flex gap-2">
              <button onClick={doPriceCheck} className="flex-1 bg-teal-600 text-white py-2 rounded-lg text-sm">Price Check</button>
              <button onClick={addCheckedToCart} className="flex-1 bg-blue-700 text-white py-2 rounded-lg text-sm">Add to Cart</button>
              <button onClick={clearPriceCheck} className="bg-gray-500 text-white px-3 py-2 rounded-lg text-sm">Clear</button>
            </div>
          </div>
        </div>

        {/* Totals */}
        <div className="bg-white rounded-xl shadow p-4 h-full flex flex-col">
          <div className="flex-1 flex flex-col justify-between">
            <div className="flex justify-between"><span>Sub Total</span><span>₱{subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
            <div className="flex justify-between items-center">
              <span>Discount</span>
              <input type="number" min={0} className="border rounded px-2 py-1 w-28 text-center" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0.00" />
            </div>
            {redeemPts > 0 && <div className="flex justify-between text-green-700"><span>Points Redeemed</span><span>-₱{redeemPts.toLocaleString()}</span></div>}
            <div className="flex justify-between items-center">
              <label className="flex items-center gap-2"><input type="checkbox" checked={lessEwt} onChange={(e) => setLessEwt(e.target.checked)} /> Less EWT</label>
              {lessEwt && <input type="number" min={0} step="0.01" className="border rounded px-2 py-1 w-20 text-center" value={ewtPercent} onChange={(e) => setEwtPercent(e.target.value)} placeholder="%" />}
            </div>
            {lessEwt && <div className="flex justify-between text-red-700"><span>EWT {ewtPercent || 0}%</span><span>-₱{ewt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>}
            <div className="flex justify-between font-bold text-lg"><span>Grand Total</span><span>₱{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
            <div className="flex justify-between text-sm text-gray-600"><span>Net of VAT</span><span>₱{netOfVAT.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
            <div className="flex justify-between text-sm text-gray-600"><span>12% VAT</span><span>₱{vat.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
            <div className="flex justify-between items-center border-t pt-2">
              <span>CASH TENDER</span>
              <input type="number" min={0} className="border rounded px-2 py-1 w-28 text-center" value={cashTender} onChange={(e) => setCashTender(e.target.value)} placeholder="0.00" />
            </div>
            <div className="flex justify-between font-bold text-red-600 text-lg">
              <span>CHANGE</span>
              <span>₱{Math.max(0, change).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={resetForm} className="flex-1 bg-gray-500 text-white py-2 rounded-lg font-medium" title="Clear products and customer details">Clear Form</button>
            <button onClick={() => setShowCashCount(true)} className="bg-yellow-600 text-white px-3 py-2 rounded-lg text-sm">Cash Count</button>
            <button onClick={handleSave} disabled={saving} className="flex-1 bg-blue-700 text-white py-2 rounded-lg font-bold disabled:opacity-50">{saving ? 'Saving...' : 'Save Sale'}</button>
            <button onClick={addToBatch} className="bg-teal-700 text-white px-3 py-2 rounded-lg font-bold text-sm">Add to Batch</button>

          </div>
        </div>
      </div>

      {/* Print ask */}
      {showPrintAsk && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl p-6 text-center max-w-sm">
            <p className="font-semibold mb-4">Sale saved. Print receipt?</p>
            <div className="flex gap-3">
              <button onClick={resetForm} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">No</button>
              <button onClick={() => { setShowPrintAsk(false); doPrint(); }} className="flex-1 bg-blue-700 text-white py-2 rounded-lg">Yes</button>
            </div>
          </div>
        </div>
      )}

      {showCashCount && (() => {
        const today = new Date().toISOString().slice(0, 10);
        const branchId = currentBranch() || 'branch';
        const key = `cash-begin-${branchId}-${today}`;
        const begin = Number(cashBegin || localStorage.getItem(key) || 0);
        const cashSales = loadSales().filter((s) => String(s.date || s.dateTime || '').slice(0, 10) === today && (s.paymentMethod || 'Cash') === 'Cash').reduce((n, s) => n + Number(s.total || 0), 0);
        const expected = begin + cashSales;
        const actual = Number(cashActual || 0);
        const diff = actual - expected;
        return (
          <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
            <div className="bg-white rounded-xl p-5 w-full max-w-sm">
              <div className="font-bold text-lg mb-3">Cash Count · {today}</div>
              <label className="text-sm font-medium">Drawer Cash Beginning<input className="border rounded px-3 py-2 w-full mt-1 text-center" value={cashBegin || localStorage.getItem(key) || ''} onChange={(e) => { setCashBegin(e.target.value); localStorage.setItem(key, String(Number(e.target.value) || 0)); }} /></label>
              <div className="flex justify-between mt-3"><span>Cash Sales Today</span><span>₱{cashSales.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
              <div className="flex justify-between font-bold"><span>Expected Cash</span><span>₱{expected.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
              <label className="text-sm font-medium block mt-3">Actual Cash Counted<input className="border rounded px-3 py-2 w-full mt-1 text-center" value={cashActual} onChange={(e) => setCashActual(e.target.value)} /></label>
              <div className={`flex justify-between font-bold mt-3 ${diff === 0 ? 'text-green-700' : 'text-red-600'}`}><span>{diff >= 0 ? 'Over' : 'Short'}</span><span>₱{Math.abs(diff).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
              <button onClick={() => setShowCashCount(false)} className="w-full bg-blue-700 text-white py-2 rounded-lg mt-4">Close</button>
            </div>
          </div>
        );
      })()}

      {/* Letterhead is already printed on the paper */}

      </div>

      {datePick && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-sm">
            <div className="font-bold mb-3">{datePick.startsWith('daily') ? 'Choose the day' : 'Choose the month'}</div>
            {datePick.startsWith('daily') ? (
              <input type="date" className="w-full border rounded px-3 py-2 mb-4" value={reportDay} onChange={(e) => setReportDay(e.target.value)} />
            ) : (
              <input type="month" className="w-full border rounded px-3 py-2 mb-4" value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} />
            )}
            <div className="flex gap-3">
              <button onClick={() => setDatePick(null)} className="flex-1 bg-gray-500 text-white py-2 rounded">Cancel</button>
              <button onClick={() => {
                const action = datePick;
                setDatePick(null);
                if (action === 'daily-print') setShowDaily(true);
                if (action === 'daily-download') downloadDaily();
                if (action === 'monthly-print') setShowMonthly(true);
                if (action === 'monthly-download') downloadMonthly();
              }} className="flex-1 bg-blue-700 text-white py-2 rounded">Continue</button>
            </div>
          </div>
        </div>
      )}

      {/* Daily sales report */}
      {showDaily && (() => {
        const today = reportDay;
        const groups = [
          { key: 'Cash', label: 'CASH SALES' },
          { key: 'GCash', label: 'GCASH' },
          { key: 'Maya', label: 'MAYA' },
          { key: 'Credit / Debit Card', label: 'CREDIT CARD' },
          { key: 'Bank Transfer', label: 'BANK TRANSFER' },
          { key: 'Check', label: 'CHECK PAYMENT' },
        ];
        const sales = loadSales().filter((s) => String(s.date || s.dateTime || '').slice(0, 10) === today);
        const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const rows = groups.map((g) => {
          const list = sales.filter((s) => (s.paymentMethod || 'Cash') === g.key);
          const total = list.reduce((n, s) => n + (Number(s.total) || 0), 0);
          return { ...g, count: list.length, total, list };
        });
        const grand = rows.reduce((n, r) => n + r.total, 0);
        const net = Math.round((grand / 1.12) * 100) / 100;
        const vat = Math.round((grand - net) * 100) / 100;
        const printDaily = () => {
          const style = document.createElement('style');
          style.id = 'daily-print';
          style.innerHTML = `@media print { @page { size: A4 landscape; margin: 8mm; } body * { visibility: hidden; } #daily-report, #daily-report * { visibility: visible; } #daily-report { position: absolute; left: 0; top: 0; width: 100%; } }`;
          document.head.appendChild(style);
          setTimeout(() => { window.print(); setTimeout(() => style.remove(), 500); }, 100);
        };
        return (
          <div className="fixed inset-0 bg-black/50 z-[200] overflow-auto p-4">
            <div id="daily-report" className="bg-white max-w-md mx-auto p-4 rounded shadow">
              <div className="text-center font-bold text-lg">DAILY SALES REPORT</div>
              <div className="text-center text-sm mb-3">{formatDate(today)} · {currentBranch()?.toUpperCase()}</div>
              {rows.map((r) => (
                <div key={r.key} className="mb-3">
                  <div className="flex justify-between font-bold bg-gray-800 text-white px-2 py-1 text-sm"><span>{r.label}</span><span>{money(r.total)} · {r.count}</span></div>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-gray-100">
                        <th className="text-center p-1">Time</th>
                        <th className="text-center p-1">Customer</th>
                        <th className="text-center p-1">Invoice</th>
                        <th className="text-center p-1">Ref / Check</th>
                        <th className="text-center p-1">Total</th>
                        <th className="text-center p-1">Tendered</th>
                        <th className="text-center p-1">Change</th>
                        <th className="text-center p-1">Net VAT</th>
                        <th className="text-center p-1">12% VAT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.list
                        .slice()
                        .sort((a: any, b: any) => String(a.dateTime || a.date || '').localeCompare(String(b.dateTime || b.date || '')))
                        .map((s: any) => {
                          const t = Number(s.total) || 0;
                          const net = Math.round((t / 1.12) * 100) / 100;
                          const vat = Math.round((t - net) * 100) / 100;
                          const time = s.dateTime ? String(s.dateTime).split(' ').slice(1).join(' ') : '';
                          return (
                            <tr key={s.id || s.invoiceNo} className="border-b">
                              <td className="p-1">{time}</td>
                              <td className="p-1">{s.customerName || '—'}</td>
                              <td className="p-1">{s.invoiceNo}</td>
                              <td className="p-1">{s.referenceNo || '—'}</td>
                              <td className="p-1 text-center">{money(t)}</td>
                              <td className="p-1 text-center">{money(s.cashTender || 0)}</td>
                              <td className="p-1 text-center">{money(s.change || 0)}</td>
                              <td className="p-1 text-center">{money(net)}</td>
                              <td className="p-1 text-center">{money(vat)}</td>
                            </tr>
                          );
                        })}
                      {r.list.length === 0 && <tr><td colSpan={9} className="p-1 text-gray-400">No sales</td></tr>}
                    </tbody>
                  </table>
                </div>
              ))}
              <div className="mt-3 text-center space-y-1">
                <div>Net of VAT: {money(net)}</div>
                <div>12% VAT: {money(vat)}</div>
                <div className="font-bold text-lg">GRAND TOTAL: {money(grand)}</div>
              </div>
              <div className="flex gap-2 mt-4 print:hidden">
                <button onClick={() => setShowDaily(false)} className="flex-1 bg-gray-500 text-white py-2 rounded">Close</button>
                <button onClick={printDaily} className="flex-1 bg-blue-700 text-white py-2 rounded">Print</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Monthly sales report */}
      {showMonthly && (() => {
        const ym = reportMonth;
        const monthLabel = new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        const sales = loadSales()
          .filter((s) => String(s.date || s.dateTime || '').slice(0, 7) === ym)
          .sort((a, b) => String(a.dateTime || a.date || '').localeCompare(String(b.dateTime || b.date || '')));
        const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const rows = sales.map((s) => {
          const total = Number(s.total) || 0;
          const net = Math.round((total / 1.12) * 100) / 100;
          return { ...s, net, vat: Math.round((total - net) * 100) / 100, total };
        });
        const netSum = rows.reduce((n, r) => n + r.net, 0);
        const vatSum = rows.reduce((n, r) => n + r.vat, 0);
        const totalSum = rows.reduce((n, r) => n + r.total, 0);
        const printMonthly = () => {
          const style = document.createElement('style');
          style.innerHTML = `@media print { @page { size: A4 landscape; margin: 8mm; } body * { visibility: hidden; } #monthly-report, #monthly-report * { visibility: visible; } #monthly-report { position: absolute; left: 0; top: 0; width: 100%; } }`;
          document.head.appendChild(style);
          setTimeout(() => { window.print(); setTimeout(() => style.remove(), 500); }, 100);
        };
        return (
          <div className="fixed inset-0 bg-black/50 z-[200] overflow-auto p-4">
            <div id="monthly-report" className="bg-white max-w-5xl mx-auto p-4 rounded shadow">
              <div className="text-center font-bold text-xl">{currentBranch()?.toUpperCase()}</div>
              <div className="text-center font-semibold mb-3">{monthLabel}</div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-gray-100">
                    <th className="text-center p-1">Invoice Date</th>
                    <th className="text-center p-1">Invoice No.</th>
                    <th className="text-center p-1">Customer Name</th>
                    <th className="text-center p-1">Payment Type</th>
                    <th className="text-center p-1">Ref No./Check No.</th>
                    <th className="text-center p-1">Net of VAT</th>
                    <th className="text-center p-1">12% VAT</th>
                    <th className="text-center p-1">Total Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id || s.invoiceNo} className="border-b">
                      <td className="p-1">{formatDate(s.date)}</td>
                      <td className="p-1">{s.invoiceNo}</td>
                      <td className="p-1">{s.customerName || '—'}</td>
                      <td className="p-1">{s.paymentMethod || 'Cash'}</td>
                      <td className="p-1">{s.referenceNo || '—'}</td>
                      <td className="p-1 text-center">{money(s.net)}</td>
                      <td className="p-1 text-center">{money(s.vat)}</td>
                      <td className="p-1 text-center">{money(s.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-center font-bold mt-3 space-y-1">
                <div>Net of VAT: {money(netSum)}</div>
                <div>12% VAT: {money(vatSum)}</div>
                <div className="text-lg">GRAND TOTAL: {money(totalSum)}</div>
              </div>
              <div className="flex gap-2 mt-4 print:hidden">
                <button onClick={() => setShowMonthly(false)} className="flex-1 bg-gray-500 text-white py-2 rounded">Close</button>
                <button onClick={printMonthly} className="flex-1 bg-blue-700 text-white py-2 rounded">Print</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Unpaid credit summary */}
      {showUnpaid && (() => {
        const unpaid = loadSales().filter((s) => s.paymentMethod === 'Credit' && s.paid === false && (!unpaidSearch.trim() || String(s.customerName || '').toLowerCase().includes(unpaidSearch.trim().toLowerCase())));
        const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const tickAll = () => setSelectedUnpaid(unpaid.map((s) => s.id));
        const recordPayment = () => {
          if (!payCheck.no || !payCheck.bank || !payCheck.date) return alert('Enter check no., bank name, and check date');
          if (!selectedUnpaid.length) return alert('Select the invoices paid');
          const branch = currentBranch() || 'unknown';
          const all = loadSales(branch);
          const updated = all.map((s) => selectedUnpaid.includes(s.id) ? { ...s, paid: true, paymentRef: payCheck.no, bankName: payCheck.bank, checkDate: payCheck.date, paidOn: new Date().toISOString() } : s);
          updateSales(branch, updated);
          setSelectedUnpaid([]);
          setPayCheck({ no: '', bank: '', date: '' });
          alert('Payment recorded. Selected invoices are now PAID and removed from unpaid.');
          setShowUnpaid(false);
        };
        return (
          <div className="fixed inset-0 bg-black/50 z-[200] overflow-auto p-4">
            <div className="bg-white max-w-4xl mx-auto p-4 rounded">
              <div className="text-center font-bold text-lg">UNPAID CREDIT CLIENTS</div>
              <div className="flex gap-2 mt-3">
                <input className="flex-1 border rounded px-3 py-2" placeholder="Search client name" value={unpaidSearch} onChange={(e) => setUnpaidSearch(e.target.value)} />
                <button onClick={tickAll} className="bg-blue-700 text-white px-4 py-2 rounded">Tick All</button>
              </div>
              <table className="w-full text-sm mt-3">
                <thead className="bg-red-600 text-white">
                  <tr>
                    <th className="p-2"></th>
                    <th className="p-2 text-center">Date</th>
                    <th className="p-2 text-center">Invoice</th>
                    <th className="p-2 text-center">Name</th>
                    <th className="p-2 text-center">TIN</th>
                    <th className="p-2 text-center">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {unpaid.map((s) => (
                    <tr key={s.id} className="border-t">
                      <td className="p-2"><input type="checkbox" checked={selectedUnpaid.includes(s.id)} onChange={(e) => setSelectedUnpaid(e.target.checked ? [...selectedUnpaid, s.id] : selectedUnpaid.filter((id) => id !== s.id))} /></td>
                      <td className="p-2">{formatDate(s.date)}</td>
                      <td className="p-2">{s.invoiceNo}</td>
                      <td className="p-2">{s.customerName}</td>
                      <td className="p-2">{s.tin}</td>
                      <td className="p-2 text-center">{money(s.total)}</td>
                    </tr>
                  ))}
                  {unpaid.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-gray-400">No unpaid credit</td></tr>}
                </tbody>
              </table>
              <div className="text-center font-bold mt-3">Selected: {selectedUnpaid.length} · {money(unpaid.filter((s) => selectedUnpaid.includes(s.id)).reduce((n, s) => n + (Number(s.total) || 0), 0))}</div>
              <div className="text-center font-bold">Unpaid Total: {money(unpaid.reduce((n, s) => n + (Number(s.total) || 0), 0))}</div>
              <div className="grid grid-cols-3 gap-2 mt-4">
                <input className="border rounded px-2 py-2" placeholder="Check No." value={payCheck.no} onChange={(e) => setPayCheck({ ...payCheck, no: e.target.value })} />
                <input className="border rounded px-2 py-2" placeholder="Bank Name" value={payCheck.bank} onChange={(e) => setPayCheck({ ...payCheck, bank: e.target.value })} />
                <input type="date" className="border rounded px-2 py-2" value={payCheck.date} onChange={(e) => setPayCheck({ ...payCheck, date: e.target.value })} />
              </div>
              <div className="flex gap-2 mt-3">
                <button onClick={() => setShowUnpaid(false)} className="flex-1 bg-gray-600 text-white py-2 rounded">Close</button>
                <button onClick={recordPayment} className="flex-1 bg-green-700 text-white py-2 rounded font-bold">Record Check Payment</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Printable receipt */}
      {savedSale && (() => {
        const branch = (currentBranch() || '').toLowerCase();
        const modern = true;
        const showLabor = branch === 'anlurich' || branch === 'avenders';
        const rows = savedSale.items?.length || 0;
        const font = rows > 12 ? '8px' : rows > 6 ? '9px' : '11px';
        const money = (n: number) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const net = Math.round((savedSale.total / 1.12) * 100) / 100;
        if (!modern) return (
          <div className="hidden print:block text-[10px] leading-tight">
            <div className="flex justify-between items-end border-b pb-1 mb-1">
              <div className="font-bold text-xs">INVOICE</div>
              <div>No. {savedSale.invoiceNo}</div>
              <div>{savedSale.dateTime || formatDate(savedSale.date)}</div>
            </div>
            <div className="flex justify-between mb-1">
              <div><strong>Customer:</strong> {savedSale.customerName || '—'}</div>
              <div><strong>Contact:</strong> {savedSale.customerPhone || '—'}</div>
              <div><strong>Plate:</strong> {savedSale.plateNo || '—'}</div>
            </div>
            <table className="w-full"><thead><tr className="border-b"><th className="text-center">Part No. / Description</th><th>Qty</th><th className="text-center">Price</th><th className="text-center">Total</th></tr></thead>
              <tbody>{savedSale.items.map((item: any) => <tr key={item.itemNo} className="border-b"><td>{item.partNumber} {item.description}</td><td className="text-center">{item.qty}</td><td className="text-center">₱{money(item.price)}</td><td className="text-center">₱{money(item.total)}</td></tr>)}</tbody>
            </table>
            <div className="text-center mt-2 font-bold">GRAND TOTAL: ₱{money(savedSale.total)}</div>
          </div>
        );
        const branchName = savedSale.salesOutlet === 'timitsu' ? 'TIMMITSU AUTO PARTS' : savedSale.salesOutlet === 'sezan' ? 'SEZAN BALIWAG AUTO PARTS' : (currentBranch() || '').toUpperCase() + ' AUTO PARTS';
        const ewtAmt = savedSale.ewt || 0;
        const showLaborCol = ['anlurich', 'avenders'].includes(branch) && savedSale.items?.some((it: any) => Number(it.labor || 0) > 0);
        return (
          <div className="a5-print hidden print:block font-bold" style={{ fontSize: '9px', lineHeight: 1.1, maxHeight: '250mm', overflow: 'hidden' }}>
            <div className="text-center mb-1">
              <div style={{ fontSize: '14px' }}>{branchName}</div>
              <div style={{ fontSize: '16px' }}>BILLING STATEMENT</div>
            </div>
            <div className="mb-2">
              <div>DATE: {savedSale.dateTime || formatDate(savedSale.date)}</div>
              <div>Bill To: {savedSale.customerName || '—'}</div>
              {savedSale.address && <div>Address: {savedSale.address}</div>}
              {savedSale.tin && <div>TIN: {savedSale.tin}</div>}
              <div>Invoice No: {savedSale.invoiceNo}</div>
            </div>
            <table className="w-full border-collapse" style={{ fontSize: '10px' }}>
              <thead>
                <tr style={{ background: '#007FFF', color: 'white' }}>
                  <th className="text-center p-1" style={{ width: '5%' }}>#</th>
                  <th className="text-center p-1" style={{ width: '15%' }}>Part No.</th>
                  <th className="text-center p-1" style={{ width: '40%' }}>Description</th>
                  <th className="text-center p-1" style={{ width: '6%' }}>QTY</th>
                  <th className="text-center p-1" style={{ width: '7%' }}>Unit</th>
                  {showLaborCol && <th className="text-center p-1" style={{ width: '7%' }}>Labor</th>}
                  <th className="text-center p-1" style={{ width: '10%' }}>Price</th>
                  <th className="text-center p-1" style={{ width: '10%' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {savedSale.items.map((item: any, idx: number) => (
                  <tr key={item.itemNo || idx}>
                    <td className="py-0.5 text-center">{idx + 1}</td>
                    <td className="py-0.5">{item.partNumber}</td>
                    <td className="py-0.5" style={{ wordBreak: 'break-word', maxWidth: '100px' }}>{item.description}</td>
                    <td className="py-0.5 text-center">{item.qty}</td>
                    <td className="py-0.5 text-center">{item.unit || 'pcs'}</td>
                    {showLaborCol && <td className="py-0.5 text-center">{money(item.labor || 0)}</td>}
                    <td className="py-0.5 text-center">{money(item.price)}</td>
                    <td className="py-0.5 text-center">{money(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-right mt-2">
              <div>Net of VAT {money(net)}</div>
              <div>Add 12% VAT {money(savedSale.total - net)}</div>
              <div className="border-t mt-1 pt-1" style={{ fontSize: '13px' }}>Grand Total {money(savedSale.total)}</div>
              {ewtAmt > 0 && (
                <>
                  <div className="text-red-700">EWT {savedSale.ewtPercent || 1}% -{money(ewtAmt)}</div>
                  <div className="border-t mt-1 pt-1 font-bold" style={{ fontSize: '13px' }}>Amount Due {money(savedSale.total - ewtAmt)}</div>
                </>
              )}
            </div>
            <div className="text-center mt-2">Thank you for your business.</div>
            {savedSale.paymentMethod === 'Credit' && <div className="text-center mt-1">TERMS: STRICTLY 30 DAYS ONLY</div>}
          </div>
        );
      })()}
    </div>
  );
}
