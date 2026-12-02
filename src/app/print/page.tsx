'use client';

import { useEffect, useState } from 'react';
import { loadSales, loadSalesCloud, loadInvoices, loadInvoicesCloud, formatDate, currentBranch } from '../../lib/branchData';

type SaleType = 'DR' | 'Sales Invoice' | 'No Invoice' | 'Bosch Sales';

export default function PrintReportsPage() {
  const [report, setReport] = useState<'sales' | 'purchases' | 'supplier' | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [grand, setGrand] = useState(0);
  const [pick, setPick] = useState<'sales' | 'purchases' | 'supplier' | 'monthly-sales' | null>(null);
  const [salesDate, setSalesDate] = useState(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(new Date().toISOString().slice(5, 7));
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [logo, setLogo] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');

  useEffect(() => {
    setLogo(localStorage.getItem('anlurich-index-logo') || '/logo.png');
    const b = (currentBranch() || sessionStorage.getItem('anlurich-auth') || '').toLowerCase();
    if (b && b !== 'admin') setBranchFilter(b);
  }, []);

  const classify = (s: any): SaleType => {
    if (s.source === 'bosch' || s.bosch) return 'Bosch Sales';
    if (s.noInvoice) return 'No Invoice';
    const no = String(s.invoiceNo || '').toUpperCase();
    if (no.startsWith('DR') || s.type === 'dr') return 'DR';
    return 'Sales Invoice';
  };

  const runSales = async (mode: 'daily' | 'monthly') => {
    setPeriod(mode);
    const cloud = await loadSalesCloud().catch(() => []);
    let sales = cloud.length ? cloud : loadSales();
    const noInv = await fetch('/api/records?table=no_invoices', { cache: 'no-store' }).then(r => r.json()).catch(() => []);
    const bosch = await fetch('/api/records?table=bosch_sales', { cache: 'no-store' }).then(r => r.json()).catch(() => []);
    sales = [...sales, ...(Array.isArray(noInv) ? noInv : []), ...(Array.isArray(bosch) ? bosch : [])];

    if (branchFilter) {
      sales = sales.filter((s) => String(s.branch || '').toLowerCase() === branchFilter.toLowerCase());
    }

    if (mode === 'daily') {
      sales = sales.filter((s) => (s.date || s.dateTime || '').slice(0, 10) === salesDate);
    } else {
      const ym = `${year}-${month}`;
      sales = sales.filter((s) => (s.date || s.dateTime || '').slice(0, 7) === ym);
    }

    const list: any[] = [];
    let total = 0;
    sales.forEach((s) => {
      const type = classify(s);
      const grand = Number(s.total || s.grandTotal || 0);
      const net = Math.round((grand / 1.12) * 100) / 100;
      const vat = Math.round((grand - net) * 100) / 100;
      const ewt = Number(s.ewt || 0);
      const amountDue = Math.round((grand - ewt) * 100) / 100;
      total += amountDue;
      list.push({
        invoiceNo: s.invoiceNo || s.invoiceNumber || '',
        type,
        customerName: s.customerName || '',
        netOfVat: net,
        vat12: vat,
        totalAmount: grand,
        ewt1: ewt,
        amountDue,
      });
    });
    // Sort: Invoice Type, then Invoice Number latest to oldest
    list.sort((a, b) => {
      if (a.type !== b.type) return String(a.type).localeCompare(String(b.type));
      return String(b.invoiceNo).localeCompare(String(a.invoiceNo));
    });
    // Move No Invoice to the bottom
    const noInvRows = list.filter(r => r.type === 'No Invoice');
    const otherRows = list.filter(r => r.type !== 'No Invoice');
    const finalList = [...otherRows, ...noInvRows];
    setRows(finalList);
    setGrand(total);
    const label = mode === 'daily' ? formatDate(salesDate) : `${new Date(`${year}-${month}-01`).toLocaleString('en-US', { month: 'long' })} ${year}`;
    setTitle(`${mode === 'daily' ? 'Daily' : 'Monthly'} Sales — ${label}${branchFilter ? ` (${branchFilter})` : ''}`);
    setReport('sales');
    setPick(null);
  };

  const runMonthlyPurchases = async () => {
    const ym = `${year}-${month}`;
    const cloud = await loadInvoicesCloud().catch(() => []);
    const invoices = (cloud.length ? cloud : loadInvoices()).filter((i) => (i.invoiceDate || i.createdAt || '').slice(0, 7) === ym);
    const list = invoices.map((i) => {
      const due = i.dueDate ? new Date(i.dueDate) : null;
      let status = i.paid ? 'Paid' : 'Unpaid';
      if (!i.paid && due && due < new Date()) status = 'Overdue';
      return { date: formatDate(i.invoiceDate), supplier: i.supplierName, invoiceNo: i.invoiceNumber, total: i.grandTotal, status };
    });
    setRows(list);
    setGrand(list.reduce((sum, r) => sum + (r.total || 0), 0));
    setTitle(`Monthly Purchases — ${new Date(`${year}-${month}-01`).toLocaleString('en-US', { month: 'long' })} ${year}`);
    setReport('purchases');
    setPick(null);
  };

  const downloadCsv = () => {
    const headers = report === 'sales' ? ['Invoice Number', 'Invoice Type', 'Customer Name', 'Net of VAT', '12% VAT', 'Total Amount', 'EWT 1%', 'Amount Due'] : ['Date', 'Supplier', 'Invoice No', 'Total', 'Status'];
    const lines = [headers.join(',')];
    rows.forEach((r) => {
      if (report === 'sales') {
        lines.push([r.invoiceNo, r.type, `"${r.customerName || ''}"`, r.netOfVat, r.vat12, r.totalAmount, r.ewt1, r.amountDue].join(','));
      } else {
        lines.push([r.date, `"${r.supplier || ''}"`, r.invoiceNo, r.total, r.status].join(','));
      }
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^a-z0-9]/gi, '_')}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen p-4" style={{ background: '#f4f6fb' }}>
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center gap-3 mb-4">
          {logo && <img src={logo} alt="Logo" className="h-12" />}
          <h1 className="text-2xl font-bold">Print Reports</h1>
        </div>

        <div className="flex flex-wrap gap-3 mb-6">
          <button onClick={() => setPick('sales')} className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium">Daily Sales</button>
          <button onClick={() => setPick('monthly-sales')} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium">Monthly Sales</button>
          <button onClick={() => setPick('purchases')} className="bg-teal-600 text-white px-4 py-2 rounded-lg font-medium">Monthly Purchases</button>
        </div>

        {pick === 'sales' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
            <div className="bg-white rounded-xl p-5 w-full max-w-sm">
              <div className="font-bold mb-3">Daily Sales</div>
              <input type="date" className="w-full border rounded px-3 py-2 mb-3" value={salesDate} onChange={(e) => setSalesDate(e.target.value)} />
              {branchFilter === 'sezan' || branchFilter === 'timitsu' ? (
                <select className="w-full border rounded px-3 py-2 mb-4" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
                  <option value="sezan">Sezan Baliwag</option>
                  <option value="timitsu">Timitsu</option>
                </select>
              ) : (
                <div className="w-full border rounded px-3 py-2 mb-4 bg-gray-100 capitalize">{branchFilter || 'Branch'}</div>
              )}
              <div className="flex gap-3">
                <button onClick={() => setPick(null)} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">Cancel</button>
                <button onClick={() => runSales('daily')} className="flex-1 bg-blue-600 text-white py-2 rounded-lg">Preview</button>
              </div>
            </div>
          </div>
        )}

        {pick === 'monthly-sales' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
            <div className="bg-white rounded-xl p-5 w-full max-w-sm">
              <div className="font-bold mb-3">Monthly Sales</div>
              <div className="flex gap-2 mb-3">
                <select className="flex-1 border rounded px-3 py-2" value={month} onChange={(e) => setMonth(e.target.value)}>
                  {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => (
                    <option key={m} value={m}>{new Date(`2026-${m}-01`).toLocaleString('en-US', { month: 'short' })}</option>
                  ))}
                </select>
                <select className="flex-1 border rounded px-3 py-2" value={year} onChange={(e) => setYear(e.target.value)}>
                  {Array.from({ length: 6 }, (_, i) => (new Date().getFullYear() - i).toString()).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              {branchFilter === 'sezan' || branchFilter === 'timitsu' ? (
                <select className="w-full border rounded px-3 py-2 mb-4" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
                  <option value="sezan">Sezan Baliwag</option>
                  <option value="timitsu">Timitsu</option>
                </select>
              ) : (
                <div className="w-full border rounded px-3 py-2 mb-4 bg-gray-100 capitalize">{branchFilter || 'Branch'}</div>
              )}
              <div className="flex gap-3">
                <button onClick={() => setPick(null)} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">Cancel</button>
                <button onClick={() => runSales('monthly')} className="flex-1 bg-indigo-600 text-white py-2 rounded-lg">Preview</button>
              </div>
            </div>
          </div>
        )}

        {pick === 'purchases' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
            <div className="bg-white rounded-xl p-5 w-full max-w-sm">
              <div className="font-bold mb-3">Choose month and year</div>
              <div className="flex gap-2 mb-4">
                <select className="flex-1 border rounded px-3 py-2" value={month} onChange={(e) => setMonth(e.target.value)}>
                  {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => (
                    <option key={m} value={m}>{new Date(`2026-${m}-01`).toLocaleString('en-US', { month: 'short' })}</option>
                  ))}
                </select>
                <select className="flex-1 border rounded px-3 py-2" value={year} onChange={(e) => setYear(e.target.value)}>
                  {Array.from({ length: 6 }, (_, i) => (new Date().getFullYear() - i).toString()).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setPick(null)} className="flex-1 bg-gray-500 text-white py-2 rounded-lg">Cancel</button>
                <button onClick={runMonthlyPurchases} className="flex-1 bg-teal-600 text-white py-2 rounded-lg">Preview</button>
              </div>
            </div>
          </div>
        )}

        {report && (
          <div className="bg-white rounded-xl p-4 shadow">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">{title}</h2>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="bg-green-600 text-white px-4 py-2 rounded-lg">Print</button>
                <button onClick={downloadCsv} className="bg-orange-600 text-white px-4 py-2 rounded-lg">Download CSV</button>
              </div>
            </div>
            {report === 'sales' && (
              <table className="w-full text-sm">
                <thead className="bg-blue-600 text-white">
                  <tr>
                    <th className="text-left p-2">Invoice Number</th>
                    <th className="text-left p-2">Invoice Type</th>
                    <th className="text-left p-2">Customer Name</th>
                    <th className="text-right p-2">Net of VAT</th>
                    <th className="text-right p-2">12% VAT</th>
                    <th className="text-right p-2">Total Amount</th>
                    <th className="text-right p-2">EWT 1%</th>
                    <th className="text-right p-2">Amount Due</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t">
                      <td className="p-2">{r.invoiceNo}</td>
                      <td className="p-2">{r.type}</td>
                      <td className="p-2">{r.customerName}</td>
                      <td className="p-2 text-right">₱{r.netOfVat?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-2 text-right">₱{r.vat12?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-2 text-right">₱{r.totalAmount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-2 text-right">₱{r.ewt1?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-2 text-right">₱{r.amountDue?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                  {rows.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-gray-400">No sales found</td></tr>}
                </tbody>
              </table>
            )}
            {report === 'sales' && <div className="text-right font-bold text-lg mt-3">Grand Total: ₱{grand.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
