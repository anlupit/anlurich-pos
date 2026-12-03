'use client';

import { useState, useEffect } from 'react';
import { loadSales, loadSalesCloud, loadNoInvoicesCloud, updateSales, deleteSaleRecord, currentBranch, formatDate, adjustStockByItem, logActivity, saveSale } from '../../lib/branchData';

function pointsFor(sale: any) {
  if (!sale || sale.noInvoice || sale.noPoints || /^\d{6}-\d{2}$/.test(String(sale.invoiceNo || ''))) return 0;
  return Math.floor((Number(sale.total) || 0) / 200);
}

export default function SearchInvoicePage() {
  const [sales, setSales] = useState<any[]>([]);
  const yearNow = new Date().getFullYear();
  const [monthFrom, setMonthFrom] = useState(`${yearNow}-01`);
  const [monthTo, setMonthTo] = useState(`${yearNow}-12`);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [contact, setContact] = useState('');
  const [customer, setCustomer] = useState('');
  const [plate, setPlate] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searched, setSearched] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [logo, setLogo] = useState('');

  useEffect(() => {
    setLogo(localStorage.getItem('anlurich-index-logo') || '/logo.png');
    handleSearch();
  }, []);

  const monthOf = (value: string) => {
    const raw = String(value || '');
    if (/^\d{4}-\d{2}/.test(raw)) return raw.slice(0, 7);
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return '';
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  };

  const handleSearch = async () => {
    const [pos, noInv] = await Promise.all([loadSalesCloud().catch(() => []), loadNoInvoicesCloud().catch(() => [])]);
    const fresh = [...pos, ...noInv];
    setSales(fresh);
    const filtered = fresh.filter((s) => {
      const saleMonth = monthOf(s.date || s.dateTime || s.createdAt || '');
      if (monthFrom && saleMonth && saleMonth < monthFrom) return false;
      if (monthTo && saleMonth && saleMonth > monthTo) return false;
      if (invoiceNo && !String(s.invoiceNo || '').toLowerCase().includes(invoiceNo.toLowerCase())) return false;
      if (contact && !String(s.customerPhone || '').toLowerCase().includes(contact.toLowerCase())) return false;
      if (customer && !String(s.customerName || '').toLowerCase().includes(customer.toLowerCase())) return false;
      if (plate && !String(s.plateNo || '').toLowerCase().includes(plate.toLowerCase())) return false;
      return true;
    });
    setResults(filtered.sort((a, b) => {
      const date = String(b.date || b.dateTime || '').localeCompare(String(a.date || a.dateTime || ''));
      if (date) return date;
      return String(b.invoiceNo || '').localeCompare(String(a.invoiceNo || ''), undefined, { numeric: true });
    }));
    setSearched(true);
  };

  const goDashboard = () => {
    const b = currentBranch();
    if (b && b !== 'admin') window.location.href = `/branch/${b}`;
    else if (b === 'admin') window.location.href = '/admin';
    else window.location.href = '/';
  };

  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  const updateItem = (index: number, field: string, value: string | number) => {
    if (!editing) return;
    const items = [...(editing.items || [])];
    const item = { ...items[index], [field]: value };
    const branch = String(editing.branch || currentBranch() || '').toLowerCase();
    const withLabor = branch === 'anlurich' || branch === 'avenders';
    item.total = (Number(item.qty) || 0) * (Number(item.price) || 0) + (withLabor ? Number(item.labor || 0) : 0);
    items[index] = item;
    const subtotal = items.reduce((sum: number, it: any) => sum + (Number(it.total) || 0), 0);
    const total = Math.max(0, subtotal - (editing.discount || 0));
    setEditing({ ...editing, items, subtotal, total });
  };

  const deleteInvoice = async () => {
    if (!editing) return;
    const pin = prompt('Enter delete password');
    if (pin !== '12345') return alert('Wrong delete password. Invoice was not deleted.');
    if (!confirm(`Delete invoice ${editing.invoiceNo}?`)) return;
    const target = editing;
    const branch = currentBranch() || 'unknown';
    setEditing(null);
    setResults((prev) => prev.filter((s) => s.id !== target.id));
    setSales((prev) => prev.filter((s) => s.id !== target.id));
    (target.items || []).forEach((item: any) => {
      adjustStockByItem(
        { partNumber: item.partNumber, barcode: item.barcode },
        Number(item.qty || 0),
        target.branch || branch,
        `Sale cancelled (${target.invoiceNo})`
      );
    });
    deleteSaleRecord(target, branch)
      .then(() => { logActivity({ action: 'Deleted sale', invoiceNo: target.invoiceNo, detail: target.customerName || '', branch }); handleSearch(); })
      .catch(() => alert('Delete failed. Please try again.'));
  };

  const doReprint = () => {
    const style = document.createElement('style');
    style.id = 'a5-reprint';
    style.innerHTML = `@media print { 
  @page { size: A4 portrait; margin: 15mm 10mm 10mm 10mm; }
  html, body { margin: 0 !important; padding: 0 !important; height: auto !important; overflow: hidden !important; }
  body * { visibility: hidden !important; }
  .a5-print, .a5-print * { visibility: visible !important; }
  .a5-print { position: absolute !important; left: 0 !important; top: 0 !important; width: 194mm !important; max-height: 195mm !important; overflow: hidden !important; page-break-after: avoid !important; page-break-inside: avoid !important; }
  .no-print, .print\\:hidden { display: none !important; }
}`;
document.title = ' ';
    document.head.appendChild(style);
    setTimeout(() => {
      window.print();
      setTimeout(() => style.remove(), 500);
    }, 100);
  };

  const saveEdit = async () => {
    if (!editing) return;
    const target = editing;
    const branch = target.branch || currentBranch() || 'unknown';
    setEditing(null);
    setResults((prev) => prev.map((s) => (s.id === target.id ? target : s)));
    setSales((prev) => prev.map((s) => (s.id === target.id ? target : s)));
    try {
      await saveSale({ ...target, branch });
      logActivity({ action: 'Edited sale', invoiceNo: target.invoiceNo, detail: target.customerName || '', branch });
    } catch (err: any) {
      alert(err?.message || 'Save failed. Please try again.');
    }
  };

  return (
    <div className="min-h-screen p-4 overflow-x-auto">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {logo ? <img src={logo} alt="Logo" className="w-10 h-10 object-contain" /> : null}
          <h1 className="text-lg font-black tracking-wide text-[#1e3a8a] truncate">AUTO PARTS INVENTORY SYSTEM</h1>
        </div>
        <div className="text-xl font-black text-gray-800 shrink-0">{formatDate(new Date().toISOString().slice(0, 10))}</div>
      </div>
      <div className="border-b-2 border-black my-1" />
      <div className="flex justify-between items-center mb-1">
        <h2 className="text-lg font-black text-yellow-600">Search SALES INVOICE</h2>
        <button onClick={goDashboard} className="text-xs text-blue-600 hover:underline">← Back to Dashboard</button>
      </div>

      <div className="bg-white rounded-xl shadow p-2 mb-2">
        <div className="flex items-end gap-1" onKeyDown={onEnter}>
          <div className="shrink-0">
            <div className="text-[10px] font-medium text-center mb-0.5">From</div>
            <input type="month" className="border rounded px-1 py-1 w-[9.5rem] text-center" value={monthFrom} onChange={(e) => setMonthFrom(e.target.value)} onKeyDown={onEnter} />
          </div>
          <div className="shrink-0">
            <div className="text-[10px] font-medium text-center mb-0.5">To</div>
            <input type="month" className="border rounded px-1 py-1 w-[9.5rem] text-center" value={monthTo} onChange={(e) => setMonthTo(e.target.value)} onKeyDown={onEnter} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-medium text-center mb-0.5">Invoice No.</div>
            <input className="border rounded px-1 py-1 w-full text-center" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} onKeyDown={onEnter} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-medium text-center mb-0.5">Contact No.</div>
            <input className="border rounded px-1 py-1 w-full text-center" value={contact} onChange={(e) => setContact(e.target.value)} onKeyDown={onEnter} />
          </div>
          <div className="min-w-0 flex-[1.4]">
            <div className="text-[10px] font-medium text-center mb-0.5">Customer Name</div>
            <input className="border rounded px-1 py-1 w-full text-center" value={customer} onChange={(e) => setCustomer(e.target.value)} onKeyDown={onEnter} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-medium text-center mb-0.5">Plate No.</div>
            <input className="border rounded px-1 py-1 w-full text-center" value={plate} onChange={(e) => setPlate(e.target.value)} onKeyDown={onEnter} />
          </div>
          <button onClick={handleSearch} className="bg-blue-700 text-white px-3 py-1.5 rounded-lg shrink-0">Search</button>
        </div>
      </div>

      {searched && plate && results.length > 0 && (
        <div className="bg-white rounded-xl shadow overflow-auto max-h-48 mb-2 shrink-0">
          <table className="w-full text-sm">
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="text-center p-2">Date</th>
                <th className="text-center p-2">Plate No.</th>
                <th className="text-center p-2">Vehicle</th>
                <th className="text-center p-2">Description</th>
                <th className="text-center p-2">Labor</th>
              </tr>
            </thead>
            <tbody>
              {results.flatMap((s) => (s.items || []).map((item: any, i: number) => (
                <tr key={`${s.id}-${i}`} className="border-t">
                  <td className="p-2 text-center">{formatDate(s.date)}</td>
                  <td className="p-2 text-center">{s.plateNo || '—'}</td>
                  <td className="p-2">{s.vehicleType || '—'}</td>
                  <td className="p-2">{item.description || item.partNumber || '—'}</td>
                  <td className="p-2 text-center">₱{Number(item.labor || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      )}
      {searched && results.length === 0 && (
        <div className="bg-white rounded-xl shadow p-4 text-center text-gray-500">
          No invoices found for this branch. Make sure the sale was saved on this same branch.
        </div>
      )}
      {searched && results.length > 0 && (
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="text-center p-2">Date</th>
                <th className="text-center p-2">Invoice No.</th>
                <th className="text-center p-2">Customer</th>
                <th className="text-center p-2">Contact</th>
                <th className="text-center p-2">Total</th>
                <th className="text-center p-2">Points</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {results.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-2 text-center">{formatDate(s.date)}</td>
                  <td className="p-2 text-center font-medium">{s.invoiceNo}</td>
                  <td className="p-2 text-center">{s.customerName || '—'}</td>
                  <td className="p-2 text-center">{s.customerPhone || '—'}</td>
                  <td className="p-2 text-center">₱{s.total?.toLocaleString()}</td>
                  <td className="p-2 text-center font-bold text-green-700">{pointsFor(s)}</td>
                  <td className="p-2 text-center">
                    <button onClick={() => setEditing(s)} className="text-blue-600 text-xs font-medium">View / Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (() => {
        const branch = String(editing.branch || currentBranch() || '').toLowerCase();
        const showLabor = branch === 'anlurich' || branch === 'avenders';
        return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-5xl max-h-[90vh] overflow-y-auto reprint-area">
            <h3 className="font-bold text-lg mb-3">Invoice {editing.invoiceNo}</h3>
            <div className="grid grid-cols-2 gap-2 mb-3">
              <input className="border rounded px-3 py-2" placeholder="Customer Name" value={editing.customerName || ''} onChange={(e) => setEditing({ ...editing, customerName: e.target.value })} />
              <input className="border rounded px-3 py-2" placeholder="Contact" value={editing.customerPhone || ''} onChange={(e) => setEditing({ ...editing, customerPhone: e.target.value })} />
              <label className="text-sm">Payment Type
                <select className="border rounded px-3 py-2 w-full" value={editing.paymentMethod || 'Cash'} onChange={(e) => setEditing({ ...editing, paymentMethod: e.target.value })}>
                  <option>Cash</option>
                  <option>GCash</option>
                  <option>Maya</option>
                  <option>Credit / Debit Card</option>
                  <option>Bank Transfer</option>
                  <option>Check</option>
                  <option>Credit</option>
                </select>
              </label>
              <input className="border rounded px-3 py-2 self-end" placeholder="Reference No." value={editing.referenceNo || ''} onChange={(e) => setEditing({ ...editing, referenceNo: e.target.value })} />
            </div>
            {editing.paymentMethod === 'Credit' && (
              <div className="border rounded p-3 mb-3 text-sm">
                <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={editing.paid !== false} onChange={(e) => setEditing({ ...editing, paid: e.target.checked })} /> {editing.paid === false ? 'UNPAID' : 'PAID'}</label>
                {editing.paid !== false && (
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <label>Paid by
                      <select className="border rounded px-2 py-1 w-full" value={editing.paidBy || 'Cash'} onChange={(e) => setEditing({ ...editing, paidBy: e.target.value })}>
                        <option>Cash</option>
                        <option>Check</option>
                      </select>
                    </label>
                    {(editing.paidBy || 'Cash') === 'Check' && (
                      <>
                        <input className="border rounded px-2 py-1 text-center" placeholder="Check No." value={editing.paymentRef || editing.referenceNo || ''} onChange={(e) => setEditing({ ...editing, paymentRef: e.target.value })} />
                        <input className="border rounded px-2 py-1 text-center" placeholder="Bank Name" value={editing.bankName || ''} onChange={(e) => setEditing({ ...editing, bankName: e.target.value })} />
                        <input type="date" className="border rounded px-2 py-1 text-center" value={editing.checkDate || ''} onChange={(e) => setEditing({ ...editing, checkDate: e.target.value })} />
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
            <table className="w-full text-sm mb-3">
              <thead className="bg-gray-100">
                <tr>
                  <th className="text-center p-1">Part Number</th>
                  <th className="text-center p-1">Brand</th>
                  <th className="text-center p-1">Description</th>
                  <th className="text-center p-1">Qty</th>
                  <th className="text-center p-1">Price</th>
                  {showLabor && <th className="text-center p-1">Labor</th>}
                  <th className="text-center p-1">Total</th>
                </tr>
              </thead>
              <tbody>
                {(editing.items || []).map((item: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="p-1">
                      <input className="w-full border rounded px-2 py-1" style={{ width: '18ch' }} value={item.partNumber || ''} onChange={(e) => updateItem(i, 'partNumber', e.target.value)} />
                    </td>
                    <td className="p-1">
                      <input className="w-full border rounded px-2 py-1" style={{ width: '14ch' }} value={item.brand || ''} onChange={(e) => updateItem(i, 'brand', e.target.value)} />
                    </td>
                    <td className="p-1">
                      <input className="w-full border rounded px-2 py-1" value={item.description || ''} onChange={(e) => updateItem(i, 'description', e.target.value)} />
                    </td>
                    <td className="p-1 text-center">
                      <input type="number" min={1} className="w-16 border rounded px-2 py-1 text-center" value={item.qty} onChange={(e) => updateItem(i, 'qty', parseInt(e.target.value) || 1)} />
                    </td>
                    <td className="p-1 text-center">
                      <input className="w-28 border rounded px-2 py-1 text-center" value={Number(item.price || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} onChange={(e) => updateItem(i, 'price', Math.round((parseFloat(e.target.value.replace(/,/g, '')) || 0) * 100) / 100)} />
                    </td>
                    {showLabor && (
                      <td className="p-1 text-center">
                        <input className="w-24 border rounded px-2 py-1 text-center" value={Number(item.labor || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} onChange={(e) => updateItem(i, 'labor', Math.round((parseFloat(e.target.value.replace(/,/g, '')) || 0) * 100) / 100)} />
                      </td>
                    )}
                    <td className="p-1 text-center">₱{Number(item.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-center font-bold mb-1">Total: ₱{Number(editing.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="text-center font-bold text-green-700 mb-3">Points earned: {pointsFor(editing)} (₱200 = 1 point)</div>
            <div className="a5-print hidden print:block font-bold" style={{ fontSize: '9px', lineHeight: 1.1, maxHeight: '250mm', overflow: 'hidden' }}>
              {(() => {
                const branchName = (editing.salesOutlet === 'timitsu' ? 'TIMMITSU AUTO PARTS' : editing.salesOutlet === 'sezan' ? 'SEZAN BALIWAG AUTO PARTS' : (editing.branch || currentBranch() || '').toUpperCase() + ' AUTO PARTS');
                const net = Math.round((Number(editing.total || 0) / 1.12) * 100) / 100;
                const ewtAmt = Number(editing.ewt || 0);
                const showLaborCol = ['anlurich', 'avenders'].includes(branch) && editing.items?.some((it: any) => Number(it.labor || 0) > 0);
                const money = (n: number) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                return (
                  <>
                    <div className="text-center mb-1">
                      <div style={{ fontSize: '14px' }}>{branchName}</div>
                      <div style={{ fontSize: '16px' }}>BILLING STATEMENT</div>
                    </div>
                    <div className="mb-2">
                      <div>DATE: {editing.dateTime || editing.date}</div>
                      <div>Bill To: {editing.customerName || '—'}</div>
                      {editing.address && <div>Address: {editing.address}</div>}
                      {editing.tin && <div>TIN: {editing.tin}</div>}
                      <div>Invoice No: {editing.invoiceNo}</div>
                    </div>
                    <table style={{ fontSize: '8px', width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                      <colgroup>
                        <col style={{ width: '4%' }} />
                        <col style={{ width: '14%' }} />
                        <col style={{ width: '28%' }} />
                        <col style={{ width: '6%' }} />
                        <col style={{ width: '6%' }} />
                        {showLaborCol && <col style={{ width: '8%' }} />}
                        <col style={{ width: '12%' }} />
                        <col style={{ width: '12%' }} />
                      </colgroup>
                      <thead>
                        <tr style={{ background: '#007FFF', color: 'white' }}>
                          <th style={{ textAlign: 'center', padding: '1px 2px' }}>#</th>
                          <th style={{ textAlign: 'left', padding: '1px 2px' }}>Part No.</th>
                          <th style={{ textAlign: 'left', padding: '1px 2px' }}>Description</th>
                          <th style={{ textAlign: 'center', padding: '1px 2px' }}>QTY</th>
                          <th style={{ textAlign: 'center', padding: '1px 2px' }}>Unit</th>
                          {showLaborCol && <th style={{ textAlign: 'center', padding: '1px 2px' }}>Labor</th>}
                          <th style={{ textAlign: 'right', padding: '1px 2px' }}>Price</th>
                          <th style={{ textAlign: 'right', padding: '1px 2px' }}>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(editing.items || []).map((item: any, idx: number) => (
                          <tr key={idx}>
                            <td style={{ textAlign: 'center', padding: '1px' }}>{idx + 1}</td>
                            <td style={{ textAlign: 'left', padding: '1px', fontSize: '7px' }}>{item.partNumber}</td>
                            <td style={{ textAlign: 'left', padding: '1px', fontSize: '7px', wordBreak: 'break-word' }}>{(item.description || '').slice(0, 30)}</td>
                            <td style={{ textAlign: 'center', padding: '1px' }}>{item.qty}</td>
                            <td style={{ textAlign: 'center', padding: '1px' }}>{item.unit || 'pcs'}</td>
                            {showLaborCol && <td style={{ textAlign: 'center', padding: '1px' }}>{money(item.labor || 0)}</td>}
                            <td style={{ textAlign: 'center', padding: '1px' }}>{money(item.price)}</td>
                            <td style={{ textAlign: 'center', padding: '1px' }}>{money(item.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="text-right mt-2">
                      <div>Net of VAT {money(net)}</div>
                      <div>Add 12% VAT {money(Number(editing.total || 0) - net)}</div>
                      <div className="border-t mt-1 pt-1" style={{ fontSize: '13px' }}>Grand Total {money(editing.total)}</div>
                      {ewtAmt > 0 && (
                        <>
                          <div className="text-red-700">EWT {editing.ewtPercent || 1}% -{money(ewtAmt)}</div>
                          <div className="border-t mt-1 pt-1 font-bold" style={{ fontSize: '13px' }}>Amount Due {money(Number(editing.total || 0) - ewtAmt)}</div>
                        </>
                      )}
                    </div>
                    <div className="text-center mt-2">Thank you for your business.</div>
                    {editing.paymentMethod === 'Credit' && <div className="text-center mt-1">TERMS: STRICTLY 30 DAYS ONLY</div>}
                  </>
                );
              })()}
            </div>
            <div className="flex gap-3 no-print">
              <button onClick={() => setEditing(null)} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">Close</button>
              <button onClick={doReprint} className="flex-1 bg-blue-600 text-white py-2 rounded-lg">Print A4</button>
              <button onClick={deleteInvoice} className="flex-1 bg-red-600 text-white py-2 rounded-lg">Delete Invoice</button>
              <button onClick={saveEdit} className="flex-1 bg-green-600 text-white py-2 rounded-lg">Save Changes</button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
