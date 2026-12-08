'use client';

import { useEffect, useRef, useState } from 'react';
import { compressImage } from '../../lib/compressImage';
import { currentBranch } from '../../lib/branchData';

type Expense = {
  id: string;
  date: string;
  category: string;
  payee: string;
  reference: string;
  amount: number;
  vat: number;
  netOfVat?: number;
  vatable?: boolean;
  notes: string;
  image?: string;
  branch: string;
};

const CATEGORIES = [
  'Utilities - Meralco',
  'Utilities - PLDT',
  'Utilities - Prime Water',
  'Utilities - Internet / Other',
  'Auto Sweep / EasyTrip RFID',
  'Rentals',
  'Office Supplies',
  'Fuel and Oil',
  'Repairs and Maintenance',
  'Transportation and Delivery',
  'Communication',
  'Insurance',
  'Professional Fees',
  'Taxes and Licenses',
  'Representation',
  'Salaries and Wages',
  'SSS, PhilHealth and PAGIBIG',
  'Miscellaneous',
];

const BRANCHES = [
  { id: 'anlurich', name: 'ANLURICH OPC' },
  { id: 'avenders', name: 'Avenders' },
  { id: 'dasma', name: 'Dasma Auto Parts' },
  { id: 'lipa', name: 'Lipa Auto Parts' },
  { id: 'sezan', name: 'Sezan' },
  { id: 'timitsu', name: 'Timitsu' },
];

const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const round2 = (n: number) => Math.round(Number(n || 0) * 100) / 100;

async function loadExpenses(branch: string): Promise<Expense[]> {
  try {
    const res = await fetch(`/api/records?table=expenses&branch=${branch}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function saveExpense(item: Expense) {
  const res = await fetch('/api/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ table: 'expenses', row: item }),
  });
  if (!res.ok) {
    let msg = 'Database save failed';
    try {
      const body = await res.json();
      msg = body?.error || msg;
    } catch {}
    throw new Error(msg);
  }
}

async function deleteExpense(id: string, branch?: string) {
  await fetch('/api/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ table: 'expenses', deleteId: id, branch }),
  });
}

export default function ExpensesPage() {
  const [branch, setBranch] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    category: CATEGORIES[0],
    payee: '',
    reference: '',
    amount: '',
    vatable: false,
    notes: '',
    image: '',
  });
  const yearNow = new Date().getFullYear();
  const [monthFrom, setMonthFrom] = useState(`${yearNow}-01`);
  const [monthTo, setMonthTo] = useState(`${yearNow}-12`);
  const [editing, setEditing] = useState<string | null>(null);
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [personal, setPersonal] = useState<Expense[]>([]);
  const [rows, setRows] = useState<Expense[]>([]);
  const [batch, setBatch] = useState<Expense[]>([]);
  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [pYear, setPYear] = useState('');
  const [pMonth, setPMonth] = useState('');
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [dlFrom, setDlFrom] = useState(`${yearNow}-01-01`);
  const [dlTo, setDlTo] = useState(`${yearNow}-12-31`);
  const [dlAll, setDlAll] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const b = currentBranch() || 'unknown';
    setBranch(b);
    setSelectedBranch(b === 'admin' ? 'anlurich' : b);
    // Do not auto-load the expense list. Load only when the user clicks Load List.
  }, []);

  const loadList = () => {
    const target = branch === 'admin' ? selectedBranch : branch;
    if (!target || target === 'unknown') return alert('Select a branch first.');
    loadExpenses(target).then(setRows);
    if (branch === 'admin') loadExpenses('admin-personal').then(setPersonal);
  };

  const addToBatch = () => {
    if (!form.payee.trim() || !form.amount) return alert('Payee and amount are required');
    const target = branch === 'admin' ? selectedBranch : branch;
    const item: Expense = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      date: form.date,
      category: form.category,
      payee: form.payee.trim(),
      reference: form.reference.trim(),
      amount: round2(amountNum),
      vat: computedVat,
      netOfVat: computedNet,
      vatable: form.vatable,
      notes: form.notes.trim(),
      image: form.image,
      branch: target,
    };
    setBatch((prev) => [...prev, item]);
    setForm({ date: form.date, category: form.category, payee: '', reference: '', amount: '', vatable: false, notes: '', image: '' });
  };

  const saveBatch = async () => {
    if (!batch.length) return alert('Add at least one expense to the batch first.');
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'expenses', rows: batch }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || 'Batch save failed');
      }
      setRows((prev) => [...batch, ...prev]);
      setBatch([]);
      alert('Batch saved. ' + batch.length + ' expenses recorded in one request.');
    } catch (e: any) {
      alert('Batch was NOT saved. ' + (e?.message || 'Database error.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const amountNum = Number(form.amount || 0);
  const computedNet = form.vatable ? round2(amountNum / 1.12) : amountNum;
  const computedVat = form.vatable ? round2(amountNum - computedNet) : 0;

  const save = async () => {
    if (savingRef.current) return;
    if (!form.payee.trim() || !form.amount) return alert('Payee and amount are required');
    savingRef.current = true;
    setSaving(true);
    const target = branch === 'admin' ? selectedBranch : branch;
    const item: Expense = {
      id: editing || Date.now().toString(),
      date: form.date,
      category: form.category,
      payee: form.payee.trim(),
      reference: form.reference.trim(),
      amount: round2(amountNum),
      vat: computedVat,
      netOfVat: computedNet,
      vatable: form.vatable,
      notes: form.notes.trim(),
      image: form.image,
      branch: target,
    };
    const next = editing ? rows.map((r) => (r.id === editing ? item : r)) : [item, ...rows];
    setRows(next);
    try { await saveExpense(item); } catch (e: any) { savingRef.current = false; setSaving(false); return alert('Expense was NOT saved. ' + (e?.message || 'Database is not connected.')); }
    setEditing(null);
    setForm({ date: new Date().toISOString().slice(0, 10), category: CATEGORIES[0], payee: '', reference: '', amount: '', vatable: false, notes: '', image: '' });
    savingRef.current = false;
    setSaving(false);
  };

  const remove = async (id: string) => {
    if (!confirm('Delete this expense?')) return;
    const next = rows.filter((r) => r.id !== id);
    setRows(next);
    await deleteExpense(id, branch);
  };

  const filtered = rows.filter((r) => {
    const d = String(r.date || '').slice(0, 7);
    if (monthFrom && d && d < monthFrom) return false;
    if (monthTo && d && d > monthTo) return false;
    return true;
  });
  const total = filtered.reduce((s, r) => s + (r.amount || 0), 0);
  const vatTotal = filtered.reduce((s, r) => s + (r.vat || 0), 0);
  const netTotal = filtered.reduce((s, r) => s + (r.vatable ? (r.netOfVat ?? round2((r.amount || 0) / 1.12)) : (r.amount || 0)), 0);

  const onImage = async (file?: File) => {
    if (!file) return;
    setForm((f) => ({ ...f, image: '' }));
    const image = await compressImage(file);
    setForm((f) => ({ ...f, image }));
  };

  const printSummary = () => window.print();

  const downloadBranch = async () => {
    const target = branch === 'admin' ? selectedBranch : branch;
    if (!target || target === 'admin' || target === 'admin-personal') {
      return alert('Download is private to a branch. Select a branch first.');
    }
    const all = await loadExpenses(target);
    const list = (dlAll ? all : all.filter((r) => {
      const d = String(r.date || '').slice(0, 10);
      if (dlFrom && d && d < dlFrom) return false;
      if (dlTo && d && d > dlTo) return false;
      return true;
    })).filter((r) => String(r.branch || '').toLowerCase() === target.toLowerCase());
    if (!list.length) return alert('No expenses found for this branch in the selected range.');
    const XLSX = await import('xlsx');
    const rowsOut = list.map((r) => {
      const amt = Number(r.amount || 0);
      const isVat = !!r.vatable;
      const net = isVat ? (r.netOfVat ?? round2(amt / 1.12)) : amt;
      const vat = isVat ? (r.vat || round2(amt - net)) : 0;
      return {
        Date: r.date,
        Category: r.category,
        Payee: r.payee,
        'OR / Invoice No.': r.reference,
        Amount: round2(amt),
        Vatable: isVat ? 'Yes' : 'No',
        'Net of VAT': round2(net),
        '12% VAT': round2(vat),
        Notes: r.notes || '',
        Branch: r.branch || target,
      };
    });
    const sumAmt = rowsOut.reduce((s, r) => s + r.Amount, 0);
    const sumNet = rowsOut.reduce((s, r) => s + r['Net of VAT'], 0);
    const sumVat = rowsOut.reduce((s, r) => s + r['12% VAT'], 0);
    rowsOut.push({ Date: '', Category: '', Payee: '', 'OR / Invoice No.': 'TOTAL', Amount: round2(sumAmt), Vatable: '', 'Net of VAT': round2(sumNet), '12% VAT': round2(sumVat), Notes: '', Branch: target });
    const ws = XLSX.utils.json_to_sheet(rowsOut);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Expenses');
    XLSX.writeFile(wb, `expenses-${target}-${dlAll ? 'all' : `${dlFrom}-to-${dlTo}`}.xlsx`);
    setDownloadOpen(false);
  };

  const downloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const sample = [{
      Date: new Date().toISOString().slice(0, 10),
      Category: CATEGORIES[0],
      Payee: 'Sample Payee',
      'OR / Invoice No.': '12345',
      Amount: 1120,
      Vatable: 'Yes',
      Notes: 'Optional notes',
    }];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Expenses');
    XLSX.writeFile(wb, 'expense-upload-template.xlsx');
  };

  const handleMassUpload = async (file?: File) => {
    if (!file) return;
    const target = branch === 'admin' ? selectedBranch : branch;
    if (!target || target === 'admin' || target === 'admin-personal') return alert('Select a branch first.');
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json<any>(sheet);
    if (!data.length) return alert('No rows found in the file.');
    let saved = 0;
    for (const r of data) {
      const amt = Number(r.Amount || r.amount || 0);
      if (!amt) continue;
      const vatable = String(r.Vatable || r.vatable || '').toLowerCase() === 'yes' || r.Vatable === true;
      const net = vatable ? round2(amt / 1.12) : amt;
      const vat = vatable ? round2(amt - net) : 0;
      const item: Expense = {
        id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
        date: String(r.Date || r.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        category: String(r.Category || r.category || CATEGORIES[0]),
        payee: String(r.Payee || r.payee || ''),
        reference: String(r['OR / Invoice No.'] || r.Reference || r.reference || ''),
        amount: round2(amt),
        vat,
        netOfVat: net,
        vatable,
        notes: String(r.Notes || r.notes || ''),
        branch: target,
      };
      try {
        await saveExpense(item);
        saved += 1;
      } catch { /* continue */ }
    }
    alert(`${saved} expense${saved === 1 ? '' : 's'} uploaded to ${target}.`);
    loadExpenses(target).then(setRows);
    if (fileRef.current) fileRef.current.value = '';
  };

  const savePersonal = async () => {
    if (!form.payee.trim() || !form.amount) return alert('Payee and amount are required');
    const item: Expense = {
      id: Date.now().toString(),
      date: form.date,
      category: form.category,
      payee: form.payee.trim(),
      reference: form.reference.trim(),
      amount: round2(amountNum),
      vat: computedVat,
      netOfVat: computedNet,
      vatable: form.vatable,
      notes: form.notes.trim(),
      image: form.image,
      branch: 'admin-personal',
    };
    const next = [item, ...personal];
    setPersonal(next);
    await saveExpense(item);
    setForm({ date: new Date().toISOString().slice(0, 10), category: CATEGORIES[0], payee: '', reference: '', amount: '', vatable: false, notes: '', image: '' });
  };
  const personalFiltered = personal.filter((r) => {
    const d = String(r.date || '');
    if (pYear && !d.startsWith(pYear)) return false;
    if (pMonth && d.slice(5, 7) !== pMonth) return false;
    return true;
  });
  const personalTotal = personalFiltered.reduce((s, r) => s + (r.amount || 0), 0);

  return (
    <div className="p-4">
      <h1 className="text-xl font-bold mb-1">Company Expense</h1>
      <p className="text-xs text-gray-500 mb-4">Private per branch · for BIR expense reports</p>

      <div className="bg-white rounded-xl shadow p-4 mb-4 grid grid-cols-1 md:grid-cols-4 gap-2">
        <input type="date" className="border rounded px-3 py-2" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        <select className="border rounded px-3 py-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input className="border rounded px-3 py-2" placeholder="Payee / Supplier" value={form.payee} onChange={(e) => setForm({ ...form, payee: e.target.value })} />
        <input className="border rounded px-3 py-2" placeholder="OR / Invoice No." value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
        <input type="number" step="0.01" className="border rounded px-3 py-2" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <label className="border rounded px-3 py-2 flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={form.vatable} onChange={(e) => setForm({ ...form, vatable: e.target.checked })} />
          Vatable expense
        </label>
        {form.vatable && (
          <>
            <div className="border rounded px-3 py-2 bg-blue-50">
              <div className="text-xs text-gray-500">Net of VAT</div>
              <div className="font-bold">{money(computedNet)}</div>
            </div>
            <div className="border rounded px-3 py-2 bg-blue-50">
              <div className="text-xs text-gray-500">12% VAT</div>
              <div className="font-bold">{money(computedVat)}</div>
            </div>
          </>
        )}
        <input className="border rounded px-3 py-2 md:col-span-2" placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <label className="border rounded px-3 py-2 text-center cursor-pointer">
          Upload Invoice
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onImage(e.target.files?.[0])} />
        </label>
        <label className="border rounded px-3 py-2 text-center cursor-pointer">
          Back Camera
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onImage(e.target.files?.[0])} />
        </label>
        <button onClick={save} disabled={saving} className="bg-blue-700 text-white rounded px-4 py-2 disabled:opacity-50">{saving ? 'Saving...' : editing ? 'Update Expense' : 'Save Expense'}</button>
        <button onClick={addToBatch} className="bg-teal-700 text-white rounded px-4 py-2">Add to Batch</button>
        {batch.length > 0 && (
          <button onClick={saveBatch} disabled={saving} className="bg-green-700 text-white rounded px-4 py-2 disabled:opacity-50">
            Save All ({batch.length})
          </button>
        )}
      </div>

      {branch === 'admin' && (
        <div className="bg-white rounded-xl shadow p-4 mb-4">
          <div className="font-semibold mb-2">Search branch expense</div>
          <div className="flex flex-wrap gap-2">
            <select className="border rounded px-3 py-2" value={selectedBranch} onChange={(e) => { setSelectedBranch(e.target.value); loadExpenses(e.target.value).then(setRows); }}>
              {BRANCHES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <button onClick={printSummary} className="bg-blue-700 text-white rounded px-4 py-2 text-sm">Print Summary</button>
          </div>
        </div>
      )}
      {batch.length > 0 && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-3 mb-4">
          <div className="font-semibold mb-2">Batch to save ({batch.length}) — one click saves all</div>
          {batch.map((b) => (
            <div key={b.id} className="flex justify-between text-sm py-1 border-b border-teal-100">
              <span>{b.date} · {b.payee} · {b.reference}</span>
              <span className="font-medium">{money(b.amount)}</span>
              <button className="text-red-600 text-xs" onClick={() => setBatch((prev) => prev.filter((x) => x.id !== b.id))}>Remove</button>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2 mb-3 items-center flex-wrap">
        <div>
          <div className="text-xs text-center mb-1">From Month / Year</div>
          <input type="month" className="border rounded px-3 py-2" value={monthFrom} onChange={(e) => setMonthFrom(e.target.value)} />
        </div>
        <div>
          <div className="text-xs text-center mb-1">To Month / Year</div>
          <input type="month" className="border rounded px-3 py-2" value={monthTo} onChange={(e) => setMonthTo(e.target.value)} />
        </div>
        <button onClick={loadList} className="bg-blue-700 text-white rounded px-4 py-2 text-sm">Load List</button>
        <button onClick={() => setDownloadOpen(true)} className="bg-gray-700 text-white rounded px-4 py-2 text-sm">Download Excel</button>
        <button onClick={downloadTemplate} className="bg-teal-700 text-white rounded px-4 py-2 text-sm">Download Template</button>
        <label className="bg-purple-700 text-white rounded px-4 py-2 text-sm cursor-pointer">
          Mass Upload
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => handleMassUpload(e.target.files?.[0])} />
        </label>
        <div className="ml-auto text-sm">Total: <b>{money(total)}</b> · Net: <b>{money(netTotal)}</b> · VAT: <b>{money(vatTotal)}</b></div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-teal-600 text-white">
            <tr>
              <th className="p-2 text-left">Date</th>
              <th className="p-2 text-left">Category</th>
              <th className="p-2 text-left">Payee</th>
              <th className="p-2 text-left">Reference</th>
              <th className="p-2 text-right">Amount</th>
              <th className="p-2 text-center">Vatable</th>
              <th className="p-2 text-right">Net of VAT</th>
              <th className="p-2 text-right">12% VAT</th>
              <th className="p-2 text-center">Photo</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const isVat = !!r.vatable;
              const net = isVat ? (r.netOfVat ?? round2((r.amount || 0) / 1.12)) : (r.amount || 0);
              return (
                <tr key={r.id} className="border-t">
                  <td className="p-2">{r.date}</td>
                  <td className="p-2">{r.category}</td>
                  <td className="p-2">{r.payee}</td>
                  <td className="p-2">{r.reference}</td>
                  <td className="p-2 text-right">{money(r.amount)}</td>
                  <td className="p-2 text-center">{isVat ? 'Yes' : 'No'}</td>
                  <td className="p-2 text-right">{money(net)}</td>
                  <td className="p-2 text-right">{money(r.vat || 0)}</td>
                  <td className="p-2 text-center">{r.image ? <img src={r.image} alt="invoice" className="w-12 h-12 object-cover mx-auto cursor-pointer" onClick={() => setEnlarged(r.image || null)} /> : '—'}</td>
                  <td className="p-2 text-right">
                    <button onClick={() => { setEditing(r.id); setForm({ date: r.date, category: r.category, payee: r.payee, reference: r.reference, amount: String(r.amount), vatable: !!r.vatable, notes: r.notes, image: r.image || '' }); }} className="text-blue-600 mr-2">Edit</button>
                    <button onClick={() => remove(r.id)} className="text-red-600">Delete</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {enlarged && (
        <div className="fixed inset-0 bg-black/70 z-[200] flex items-center justify-center p-4" onClick={() => setEnlarged(null)}>
          <img src={enlarged} alt="Invoice" className="max-h-[90vh] max-w-full" />
        </div>
      )}
      {downloadOpen && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4" onClick={() => setDownloadOpen(false)}>
          <div className="bg-white rounded-xl p-4 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="font-bold mb-3">Download Expenses</div>
            <div className="text-xs text-gray-500 mb-2">Only this branch's expenses will be downloaded.</div>
            <label className="flex items-center gap-2 mb-3">
              <input type="checkbox" checked={dlAll} onChange={(e) => setDlAll(e.target.checked)} />
              Download all records of this branch
            </label>
            {!dlAll && (
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div>
                  <div className="text-xs mb-1">From</div>
                  <input type="date" className="border rounded px-2 py-1 w-full" value={dlFrom} onChange={(e) => setDlFrom(e.target.value)} />
                </div>
                <div>
                  <div className="text-xs mb-1">To</div>
                  <input type="date" className="border rounded px-2 py-1 w-full" value={dlTo} onChange={(e) => setDlTo(e.target.value)} />
                </div>
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <button onClick={() => setDownloadOpen(false)} className="border rounded px-3 py-2">Cancel</button>
              <button onClick={downloadBranch} className="bg-gray-700 text-white rounded px-4 py-2">Download</button>
            </div>
          </div>
        </div>
      )}
      {branch === 'admin' && (
        <div className="bg-white rounded-xl shadow p-4 mt-4">
          <h2 className="font-bold mb-2">Admin Personal Expense</h2>
          {!unlocked ? (
            <div className="flex gap-2">
              <input className="border rounded px-3 py-2" type="password" placeholder="Passcode" value={pin} onChange={(e) => setPin(e.target.value)} />
              <button onClick={() => setUnlocked(pin === '1781' || (alert('Wrong passcode'), false))} className="bg-black text-white px-4 py-2 rounded">View</button>
            </div>
          ) : (
            <>
              <button onClick={savePersonal} className="bg-black text-white px-4 py-2 rounded mb-3">Save Personal Expense</button>
              <div className="flex gap-2 mb-3">
                <input className="border rounded px-3 py-2 w-24" placeholder="Year" value={pYear} onChange={(e) => setPYear(e.target.value)} />
                <select className="border rounded px-3 py-2" value={pMonth} onChange={(e) => setPMonth(e.target.value)}>
                  <option value="">All months</option>
                  {['01','02','03','04','05','06','07','08','09','10','11','12'].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="font-bold mb-2">Summary: {money(personalTotal)}</div>
              <table className="w-full text-sm">
                <tbody>
                  {personalFiltered.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="p-2">{r.date}</td>
                      <td className="p-2">{r.payee}</td>
                      <td className="p-2 text-right">{money(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  );
}
