'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AddEmployee() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: '',
    position: '',
    contact: '',
    birthday: '',
    dateStarted: '',
    address: '',
    salaryType: 'Daily',
    rate: '',
    payoutType: 'Cash',
    accountNo: '',
    sssNo: '',
    philhealthNo: '',
    pagibigNo: '',
    sssMonthly: '',
    philhealthMonthly: '',
    pagibigMonthly: '',
    branch: (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || '').toLowerCase(),
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!form.name.trim()) return alert('Name is required');
    setSaving(true);
    const id = Date.now().toString();
    const row = {
      ...form,
      id,
      rate: Number(form.rate) || 0,
      sssMonthly: Number(form.sssMonthly) || 0,
      philhealthMonthly: Number(form.philhealthMonthly) || 0,
      pagibigMonthly: Number(form.pagibigMonthly) || 0,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    try {
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'employee_profiles', row }),
      });
      if (res.ok) {
        alert('Employee saved');
        router.push('/new-salary');
      } else {
        alert('Save failed');
      }
    } catch {
      alert('Error saving');
    }
    setSaving(false);
  };

  const f = (k: string, v: string) => setForm({ ...form, [k]: v });

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-3xl mx-auto bg-white rounded-xl shadow p-6">
        <h1 className="text-2xl font-bold text-center mb-6 text-blue-800">Add New Employee</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium">Full Name *</label>
            <input className="w-full border rounded px-3 py-2" value={form.name} onChange={(e) => f('name', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Position</label>
            <input className="w-full border rounded px-3 py-2" value={form.position} onChange={(e) => f('position', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Contact No.</label>
            <input className="w-full border rounded px-3 py-2" value={form.contact} onChange={(e) => f('contact', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Birthday</label>
            <input type="date" className="w-full border rounded px-3 py-2" value={form.birthday} onChange={(e) => f('birthday', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Date Started</label>
            <input type="date" className="w-full border rounded px-3 py-2" value={form.dateStarted} onChange={(e) => f('dateStarted', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Address</label>
            <input className="w-full border rounded px-3 py-2" value={form.address} onChange={(e) => f('address', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Salary Type</label>
            <select className="w-full border rounded px-3 py-2" value={form.salaryType} onChange={(e) => f('salaryType', e.target.value)}>
              <option>Daily</option>
              <option>Monthly</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium">Rate (Daily or Monthly)</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={form.rate} onChange={(e) => f('rate', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Payout Type</label>
            <select className="w-full border rounded px-3 py-2" value={form.payoutType} onChange={(e) => f('payoutType', e.target.value)}>
              <option>Cash</option>
              <option>GCash</option>
              <option>Gotyme</option>
              <option>Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium">Account No.</label>
            <input className="w-full border rounded px-3 py-2" value={form.accountNo} onChange={(e) => f('accountNo', e.target.value)} />
          </div>
          <div className="md:col-span-2 border-t pt-4 mt-2">
            <h3 className="font-bold text-blue-800 mb-3">Philippine Government Numbers & Monthly Contributions</h3>
          </div>
          <div>
            <label className="block text-sm font-medium">SSS No.</label>
            <input className="w-full border rounded px-3 py-2" value={form.sssNo} onChange={(e) => f('sssNo', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">SSS Monthly Amount</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={form.sssMonthly} onChange={(e) => f('sssMonthly', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">PhilHealth No.</label>
            <input className="w-full border rounded px-3 py-2" value={form.philhealthNo} onChange={(e) => f('philhealthNo', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">PhilHealth Monthly Amount</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={form.philhealthMonthly} onChange={(e) => f('philhealthMonthly', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">PAG-IBIG No.</label>
            <input className="w-full border rounded px-3 py-2" value={form.pagibigNo} onChange={(e) => f('pagibigNo', e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">PAG-IBIG Monthly Amount</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={form.pagibigMonthly} onChange={(e) => f('pagibigMonthly', e.target.value)} />
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={save} disabled={saving} className="flex-1 bg-blue-700 text-white py-3 rounded-lg font-bold">{saving ? 'Saving...' : 'Save Employee'}</button>
          <button onClick={() => router.push('/new-salary')} className="flex-1 bg-gray-500 text-white py-3 rounded-lg font-bold">Cancel</button>
        </div>
      </div>
    </div>
  );
}
