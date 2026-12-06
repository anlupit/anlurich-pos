'use client';

import { useState } from 'react';
import { currentBranch } from '../../lib/branchData';

const BRANCHES = ['anlurich', 'avenders', 'dasma', 'lipa', 'sezan', 'timitsu'];

export default function ExportPage() {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState(currentBranch() || 'anlurich');

  const downloadExcel = async (rows: any[], filename: string, sheetName: string) => {
    if (!rows.length) {
      alert(`No records found for ${filename}`);
      return;
    }
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, filename);
  };

  const exportProducts = async () => {
    setBusy(true);
    setStatus('Downloading products...');
    try {
      const res = await fetch('/api/records?table=products', { cache: 'no-store' });
      const rows = await res.json().catch(() => []);
      const list = Array.isArray(rows) ? rows : [];
      const clean = list.map((p: any) => ({
        PartNumber: p.partNumber || p.part_number || '',
        Barcode: p.barcode || '',
        Brand: p.brand || '',
        Name: p.name || '',
        Description: p.description || '',
        CostPrice: p.costPrice || p.cost_price || 0,
        MarkupPercent: p.markupPercent || p.markup_percent || 50,
        SellingPrice: p.sellingPrice || p.selling_price || 0,
        Category: p.category || '',
        CarMake: p.carMake || '',
        CarModel: p.carModel || '',
        YearModel: p.yearModel || '',
      }));
      await downloadExcel(clean, `products.xlsx`, 'Products');
      setStatus(`Downloaded ${clean.length} products.`);
    } catch (e: any) {
      setStatus(e?.message || 'Failed');
    }
    setBusy(false);
  };

  const exportSales = async () => {
    setBusy(true);
    setStatus(`Downloading sales for ${selectedBranch}...`);
    try {
      const [posRes, noRes] = await Promise.all([
        fetch(`/api/records?table=sales&branch=${selectedBranch}`, { cache: 'no-store' }),
        fetch(`/api/records?table=no_invoices&branch=${selectedBranch}`, { cache: 'no-store' }),
      ]);
      const pos = await posRes.json().catch(() => []);
      const noInv = await noRes.json().catch(() => []);
      const all = [...(Array.isArray(pos) ? pos : []), ...(Array.isArray(noInv) ? noInv : [])];
      const clean = all.map((s: any) => ({
        Date: s.date || s.sale_date || s.dateTime || '',
        InvoiceNo: s.invoiceNo || s.invoice_number || '',
        Customer: s.customerName || s.customer_name || '',
        Contact: s.customerPhone || '',
        PlateNo: s.plateNo || '',
        Total: Number(s.total || 0),
        Type: s.noInvoice ? 'No Invoice' : 'POS',
        Branch: selectedBranch,
      }));
      await downloadExcel(clean, `sales-${selectedBranch}.xlsx`, 'Sales');
      setStatus(`Downloaded ${clean.length} sales for ${selectedBranch}.`);
    } catch (e: any) {
      setStatus(e?.message || 'Failed');
    }
    setBusy(false);
  };

  const exportSupplierInvoices = async () => {
    setBusy(true);
    setStatus(`Downloading supplier invoices for ${selectedBranch}...`);
    try {
      const res = await fetch(`/api/records?table=supplier_invoices&branch=${selectedBranch}`, { cache: 'no-store' });
      const rows = await res.json().catch(() => []);
      const list = Array.isArray(rows) ? rows : [];
      const clean = list.map((inv: any) => ({
        Date: inv.invoiceDate || inv.invoice_date || '',
        InvoiceNo: inv.invoiceNumber || inv.invoice_number || '',
        Supplier: inv.supplierName || inv.supplier_name || '',
        NetAmount: Number(inv.netAmount || inv.net_amount || 0),
        Total: Number(inv.total || inv.grandTotal || 0),
        Branch: selectedBranch,
      }));
      await downloadExcel(clean, `supplier-invoices-${selectedBranch}.xlsx`, 'SupplierInvoices');
      setStatus(`Downloaded ${clean.length} supplier invoices for ${selectedBranch}.`);
    } catch (e: any) {
      setStatus(e?.message || 'Failed');
    }
    setBusy(false);
  };

  const exportSalaries = async () => {
    setBusy(true);
    setStatus(`Downloading salaries for ${selectedBranch}...`);
    try {
      const res = await fetch(`/api/records?table=employee_salaries&branch=${selectedBranch}`, { cache: 'no-store' });
      const rows = await res.json().catch(() => []);
      const list = Array.isArray(rows) ? rows : [];
      const clean = list.map((s: any) => ({
        Employee: s.employeeName || s.employee_name || '',
        Period: s.periodDate || s.period_date || '',
        BasicPay: Number(s.basicPay || s.basic_pay || 0),
        TotalPayout: Number(s.totalPayout || s.total_payout || 0),
        PayoutType: s.payoutType || s.payout_type || '',
        Branch: selectedBranch,
      }));
      await downloadExcel(clean, `salaries-${selectedBranch}.xlsx`, 'Salaries');
      setStatus(`Downloaded ${clean.length} salary records for ${selectedBranch}.`);
    } catch (e: any) {
      setStatus(e?.message || 'Failed');
    }
    setBusy(false);
  };

  const exportExpenses = async () => {
    setBusy(true);
    setStatus(`Downloading expenses for ${selectedBranch}...`);
    try {
      const res = await fetch(`/api/records?table=expenses&branch=${selectedBranch}`, { cache: 'no-store' });
      const rows = await res.json().catch(() => []);
      const list = Array.isArray(rows) ? rows : [];
      const clean = list.map((e: any) => ({
        Date: e.date || e.expense_date || '',
        Category: e.category || '',
        Payee: e.payee || '',
        Amount: Number(e.amount || 0),
        Detail: e.detail || '',
        Branch: selectedBranch,
      }));
      await downloadExcel(clean, `expenses-${selectedBranch}.xlsx`, 'Expenses');
      setStatus(`Downloaded ${clean.length} expenses for ${selectedBranch}.`);
    } catch (e: any) {
      setStatus(e?.message || 'Failed');
    }
    setBusy(false);
  };

  const goBack = () => {
    const b = currentBranch();
    window.location.href = b && b !== 'admin' ? `/branch/${b}` : '/';
  };

  return (
    <div className="min-h-screen p-4 bg-gray-50">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-xl font-bold text-blue-700">Export Data by Branch</h1>
        <button onClick={goBack} className="text-blue-600 text-sm">← Back</button>
      </div>
      <p className="text-sm text-gray-600 mb-4">Download Excel files for each branch. Put them in your branch folders.</p>

      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <label className="block text-sm font-medium mb-1">Select Branch</label>
        <select value={selectedBranch} onChange={(e) => setSelectedBranch(e.target.value)} className="border rounded px-3 py-2 w-full max-w-xs">
          {BRANCHES.map((b) => <option key={b} value={b}>{b.toUpperCase()}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <button onClick={exportProducts} disabled={busy} className="bg-purple-600 text-white px-4 py-3 rounded-lg font-medium disabled:opacity-50">
          Download Products (All Branches)
        </button>
        <button onClick={exportSales} disabled={busy} className="bg-green-600 text-white px-4 py-3 rounded-lg font-medium disabled:opacity-50">
          Download Sales ({selectedBranch})
        </button>
        <button onClick={exportSupplierInvoices} disabled={busy} className="bg-blue-600 text-white px-4 py-3 rounded-lg font-medium disabled:opacity-50">
          Download Supplier Invoices ({selectedBranch})
        </button>
        <button onClick={exportSalaries} disabled={busy} className="bg-orange-600 text-white px-4 py-3 rounded-lg font-medium disabled:opacity-50">
          Download Salaries ({selectedBranch})
        </button>
        <button onClick={exportExpenses} disabled={busy} className="bg-red-600 text-white px-4 py-3 rounded-lg font-medium disabled:opacity-50">
          Download Expenses ({selectedBranch})
        </button>
      </div>

      {status && <div className="mt-4 text-sm text-gray-700 bg-white p-3 rounded-lg">{status}</div>}
    </div>
  );
}
