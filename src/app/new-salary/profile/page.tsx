'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

function ProfileContent() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('id') || '';
  const [emp, setEmp] = useState<any>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [daysPresent, setDaysPresent] = useState(0);
  const [otHours, setOtHours] = useState(0);
  const [utHours, setUtHours] = useState(0);
  const [deductGov, setDeductGov] = useState(false);
  const [caRequest, setCaRequest] = useState(0);
  const [caDeduct, setCaDeduct] = useState(0);
  const [incentive, setIncentive] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/records?table=employee_profiles&id=${id}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(rows => setEmp(Array.isArray(rows) ? rows[0] : null))
      .catch(() => {});
  }, [id]);

  if (!emp) return <div className="p-8 text-center">Loading employee...</div>;

  const rate = Number(emp.rate || 0);
  const hourly = rate / 8;
  const basic = rate * daysPresent;
  const otPay = hourly * 1.3 * otHours;
  const utDeduct = hourly * utHours;
  const govDeduct = deductGov ? (Number(emp.sssMonthly || 0) + Number(emp.philhealthMonthly || 0) + Number(emp.pagibigMonthly || 0)) : 0;
  const total = basic + otPay + incentive + caRequest - utDeduct - caDeduct - govDeduct;

  const saveSalary = async () => {
    if (!dateFrom || !dateTo) return alert('Enter date range');
    setSaving(true);
    const record = {
      id: Date.now().toString(),
      employeeId: emp.id,
      employeeName: emp.name,
      branch: emp.branch,
      dateFrom,
      dateTo,
      daysPresent,
      otHours,
      utHours,
      basic,
      otPay,
      utDeduct,
      incentive,
      caRequest,
      caDeduct,
      govDeduct,
      sss: deductGov ? emp.sssMonthly : 0,
      philhealth: deductGov ? emp.philhealthMonthly : 0,
      pagibig: deductGov ? emp.pagibigMonthly : 0,
      total,
      payoutType: emp.payoutType,
      accountNo: emp.accountNo,
      notes,
      createdAt: new Date().toISOString(),
    };
    try {
      await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'employee_salaries', row: record }),
      });
      alert('Salary saved. You can print this record.');
      window.print();
    } catch {
      alert('Save failed');
    }
    setSaving(false);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 print:p-0">
      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow p-6 print:shadow-none">
        <div className="text-center mb-6 border-b pb-4">
          <h1 className="text-2xl font-bold">SALARY COMPUTATION</h1>
          <p className="text-lg font-semibold">{emp.name}</p>
          <p className="text-sm">{emp.position} • {emp.branch?.toUpperCase()}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
          <div><strong>SSS No:</strong> {emp.sssNo || '-'}</div>
          <div><strong>PhilHealth No:</strong> {emp.philhealthNo || '-'}</div>
          <div><strong>PAG-IBIG No:</strong> {emp.pagibigNo || '-'}</div>
          <div><strong>Rate:</strong> ₱{rate.toLocaleString()} ({emp.salaryType})</div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium">Date From</label>
            <input type="date" className="w-full border rounded px-3 py-2" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Date To</label>
            <input type="date" className="w-full border rounded px-3 py-2" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Days Present</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={daysPresent || ''} onChange={(e) => setDaysPresent(Number(e.target.value) || 0)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Overtime Hours</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={otHours || ''} onChange={(e) => setOtHours(Number(e.target.value) || 0)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Undertime Hours</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={utHours || ''} onChange={(e) => setUtHours(Number(e.target.value) || 0)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Incentive Bonus</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={incentive || ''} onChange={(e) => setIncentive(Number(e.target.value) || 0)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Cash Advance Request</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={caRequest || ''} onChange={(e) => setCaRequest(Number(e.target.value) || 0)} />
          </div>
          <div>
            <label className="block text-sm font-medium">Less: Cash Advance</label>
            <input type="number" className="w-full border rounded px-3 py-2" value={caDeduct || ''} onChange={(e) => setCaDeduct(Number(e.target.value) || 0)} />
          </div>
          <div className="flex items-center gap-2 mt-6">
            <input type="checkbox" checked={deductGov} onChange={(e) => setDeductGov(e.target.checked)} />
            <label className="font-medium">Deduct SSS / PhilHealth / PAG-IBIG this period</label>
          </div>
        </div>

        <div className="bg-blue-50 rounded-lg p-4 mb-6 text-sm">
          <div className="flex justify-between"><span>Basic (Rate × Days)</span><span>₱{basic.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
          <div className="flex justify-between"><span>Overtime (30% premium)</span><span>₱{otPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
          <div className="flex justify-between"><span>Incentive</span><span>₱{incentive.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
          <div className="flex justify-between"><span>Cash Advance Request</span><span>₱{caRequest.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
          <div className="flex justify-between text-red-600"><span>Less: Undertime</span><span>-₱{utDeduct.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
          <div className="flex justify-between text-red-600"><span>Less: Cash Advance</span><span>-₱{caDeduct.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>
          {deductGov && (
            <>
              <div className="flex justify-between text-red-600"><span>Less: SSS</span><span>-₱{Number(emp.sssMonthly || 0).toLocaleString()}</span></div>
              <div className="flex justify-between text-red-600"><span>Less: PhilHealth</span><span>-₱{Number(emp.philhealthMonthly || 0).toLocaleString()}</span></div>
              <div className="flex justify-between text-red-600"><span>Less: PAG-IBIG</span><span>-₱{Number(emp.pagibigMonthly || 0).toLocaleString()}</span></div>
            </>
          )}
          <div className="flex justify-between font-bold text-xl border-t pt-2 mt-2">
            <span>NET PAYOUT</span>
            <span>₱{total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
        </div>

        <textarea className="w-full border rounded px-3 py-2 mb-4" rows={2} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />

        <div className="flex gap-3 print:hidden">
          <button onClick={saveSalary} disabled={saving} className="flex-1 bg-green-600 text-white py-3 rounded-lg font-bold">{saving ? 'Saving...' : 'Save & Print'}</button>
          <button onClick={() => window.print()} className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-bold">Print Only</button>
          <button onClick={() => router.push('/new-salary')} className="flex-1 bg-gray-500 text-white py-3 rounded-lg font-bold">Back</button>
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <ProfileContent />
    </Suspense>
  );
}
