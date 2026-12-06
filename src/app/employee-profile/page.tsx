'use client';

import { useEffect, useRef, useState } from 'react';

const LETTERHEAD: Record<string, string> = {
  anlurich: 'Anlurich OPC',
  dasma: 'Dasma Auto Parts',
  lipa: 'Lipa Auto Parts',
  sezan: 'Baliwag Auto Parts',
  avenders: 'Avenders Auto Parts',
};

function periodLabel(dates: string[]) {
  if (!dates.length) return '';
  const start = new Date(`${dates[0]}T00:00:00`);
  const end = new Date(`${dates[dates.length - 1]}T00:00:00`);
  const month = start.toLocaleString('en-US', { month: 'short' });
  const endMonth = end.toLocaleString('en-US', { month: 'short' });
  const range = month === endMonth ? `${month} ${start.getDate()}-${end.getDate()}` : `${month} ${start.getDate()} - ${endMonth} ${end.getDate()}`;
  return `${range} ${start.getFullYear()}`;
}

function historyDate(h: any) {
  if (h.fromDate && h.toDate) {
    const start = new Date(`${h.fromDate}T00:00:00`);
    const end = new Date(`${h.toDate}T00:00:00`);
    const month = start.toLocaleString('en-US', { month: 'short' });
    const endMonth = end.toLocaleString('en-US', { month: 'short' });
    const range = month === endMonth ? `${month} ${start.getDate()}-${end.getDate()}` : `${month} ${start.getDate()} - ${endMonth} ${end.getDate()}`;
    return `${range} ${start.getFullYear()}`;
  }
  return String(h.period || h.date || '').replace(/\s*Week\s*\d+/i, '');
}

function sortHistory(rows: any[]) {
  return [...(Array.isArray(rows) ? rows : [])].sort((a, b) => String(b?.toDate || b?.fromDate || b?.date || b?.period || '').localeCompare(String(a?.toDate || a?.fromDate || a?.date || a?.period || '')));
}

const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function EmployeeProfilePage() {
  const [employee, setEmployee] = useState<any>(null);
  const [days, setDays] = useState(6);
  const [halfDays, setHalfDays] = useState(0);
  const [overtime, setOvertime] = useState(0);
  const [undertime, setUndertime] = useState(0);
  const [absentDates, setAbsentDates] = useState('');
  const [presentDates, setPresentDates] = useState<string[]>([]);
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const saturday = new Date(monday);
  saturday.setDate(monday.getDate() + 5);
  const [fromDate, setFromDate] = useState(monday.toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(saturday.toISOString().slice(0, 10));
  const [halfDate, setHalfDate] = useState('');
  const [cashAdvance, setCashAdvance] = useState(0);
  const [advanceRequest, setAdvanceRequest] = useState(0);
  const [incentive, setIncentive] = useState(0);
  const [incentiveDetails, setIncentiveDetails] = useState('');
  const [undertimeAmount, setUndertimeAmount] = useState(0);
  const [personalCharge, setPersonalCharge] = useState(0);
  const [personalDetails, setPersonalDetails] = useState('');
  const [showAdvance, setShowAdvance] = useState(false);
  const [showIncentive, setShowIncentive] = useState(false);
  const [showCommission, setShowCommission] = useState(false);
  const [commission, setCommission] = useState(0);
  const [commissionDetails, setCommissionDetails] = useState('');
  const [showHoliday, setShowHoliday] = useState(false);
  const [holidayPay, setHolidayPay] = useState(0);
  const [holidayDetails, setHolidayDetails] = useState('');
  const [showOvertime, setShowOvertime] = useState(false);
  const [showCADeduct, setShowCADeduct] = useState(false);
  const [showUndertime, setShowUndertime] = useState(false);
  const [showPersonal, setShowPersonal] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [notes, setNotes] = useState('');
  const [history, setHistory] = useState<any[]>([]);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const savingRef = useRef(false);
  const [referenceNo, setReferenceNo] = useState('');
  const [transactionNo, setTransactionNo] = useState('');
  const [editRow, setEditRow] = useState<any>(null);
  const [deductGov, setDeductGov] = useState(false);
  const [deductMonth, setDeductMonth] = useState(new Date().toISOString().slice(0, 7));
  const [alreadyDeducted, setAlreadyDeducted] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [manualTotal, setManualTotal] = useState<number | null>(null);

  useEffect(() => {
    const branch = (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || '').toLowerCase();
    const ok = sessionStorage.getItem(`salary-ok-${branch}`) === '1'
      || Object.keys(sessionStorage).some((k) => k.startsWith('salary-ok-') && sessionStorage.getItem(k) === '1');
    if (!ok) {
      window.location.href = '/employee-salary';
      return;
    }
    sessionStorage.setItem(`salary-ok-${branch}`, '1');
    const id = new URLSearchParams(window.location.search).get('id') || '';
    const cached = sessionStorage.getItem(`employee-${id}`);
    if (cached) { try { setEmployee(JSON.parse(cached)); } catch {} }
    fetch(`/api/records?table=employee_profiles&branch=${branch}&id=${id}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => {
        const row = (Array.isArray(rows) ? rows : [])[0];
        if (row) setEmployee(row);
        else if (!cached) setLoadError('Employee profile was not found. Open it from the Employee Salary list.');
        fetch(`/api/records?table=employee_salaries&branch=${branch}`, { cache: 'no-store' })
          .then((r) => r.json())
          .then((rows) => setHistory(sortHistory((Array.isArray(rows) ? rows : []).filter((r) => String(r.employeeName || '').toLowerCase() === String((row?.name || '')).toLowerCase() && String(r.branch || '').toLowerCase() === branch))));
      })
      .catch(() => { if (!cached) setLoadError('Could not load the profile. Go back and open it from the list.'); });
  }, []);

  const onPhoto = (file?: File) => {
    if (!file || !employee) return;
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 400 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, canvas.width, canvas.height); }
      const photo = canvas.toDataURL('image/jpeg', 0.92);
      const row = { ...employee, photo };
      setEmployee(row);
      await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row }) });
    };
    img.src = URL.createObjectURL(file);
  };

  if (!employee) return <div className="p-4">{loadError || 'Loading employee profile...'} <div><button onClick={() => (window.location.href = '/employee-salary')} className="text-blue-600 mt-2">← Back</button></div></div>;

  const absentCount = absentDates.split(',').map((d) => d.trim()).filter(Boolean).length;
  const rawRate = Number(String(employee.dailyRate ?? employee.rate ?? 0).replace(/[^0-9.]/g, '')) || 0;
  const dayRate = employee.rateType === 'monthly' ? rawRate / 26 : rawRate;
  const hourly = dayRate / 8;
  const fullDays = presentDates.filter((d) => d !== halfDate).length;
  const worked = fullDays + (halfDate ? 0.5 : 0);
  const allowanceDays = fullDays;
  const base = dayRate * worked;
  const allowance = Number(employee.dailyAllowance || 0) * allowanceDays;
  const overtimePay = (dayRate / 8) * 1.3 * overtime;
  const undertimePay = hourly * undertime;
  const sss = deductGov && !alreadyDeducted ? Number(employee.sssAmount || 0) : 0;
  const phil = deductGov && !alreadyDeducted ? Number(employee.philhealthAmount || 0) : 0;
  const pagibig = deductGov && !alreadyDeducted ? Number(employee.pagibigAmount || 0) : 0;
  const gross = base + allowance + overtimePay;
  const salaryNet = gross - sss - phil - pagibig;
  const undertimeDeduct = showUndertime ? (dayRate / 8) * undertimeAmount : 0;
  const totalPayout = salaryNet - (showCADeduct ? cashAdvance : 0) + (showAdvance ? advanceRequest : 0);
  const historyBalance = history.reduce((n, h) => n + Number(h.advanceRequest || 0) - Number(h.cashAdvance || 0), 0);
  const cashAdvanceBalance = Math.max(0, historyBalance + (showAdvance ? advanceRequest : 0) - (showCADeduct ? cashAdvance : 0));

  const payoutAmount = totalPayout + (showIncentive ? incentive : 0) + (showCommission ? commission : 0) + (showHoliday ? holidayPay : 0) - undertimeDeduct - (showPersonal ? personalCharge : 0);
  const now = new Date();
  const dayCode = `${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(now.getFullYear()).slice(2)}`;
  const nextTxn = `${dayCode}-${String(history.filter((h) => String(h.transactionNo || '').startsWith(dayCode)).length + 1).padStart(2, '0')}`;
  const shownTxn = transactionNo || nextTxn;

  const downloadHistory = async () => {
    if (!history.length) return alert('No salary history to download.');
    const XLSX = await import('xlsx');
    const data = sortHistory(history).map((h: any) => ({
      'Transaction No': h.transactionNo || '',
      Dates: historyDate(h),
      'From Date': h.fromDate || '',
      'To Date': h.toDate || '',
      'Payout Type': h.payoutType || '',
      'Account No': h.accountNumber || '',
      'Total Payout': Number(h.net || 0),
      'Ref No': h.referenceNo || '',
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Salary History');
    XLSX.writeFile(wb, `${employee.name}-salary-history.xlsx`);
  };

  const handleSalaryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const XLSX = await import('xlsx');
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    const branch = (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || employee.branch || '').toLowerCase();
    let saved = 0;
    for (const row of rows as any[]) {
      const salary = {
        id: `${branch}-${employee.id}-${row['Transaction No'] || Date.now()}`,
        branch,
        employeeName: employee.name,
        employeeId: employee.id,
        transactionNo: row['Transaction No'] || '',
        period: row.Dates || row.Period || '',
        fromDate: row['From Date'] || '',
        toDate: row['To Date'] || '',
        payoutType: row['Payout Type'] || '',
        accountNumber: row['Account No'] || '',
        net: Number(row['Total Payout'] || 0),
        referenceNo: row['Ref No'] || '',
        released: true,
      };
      try {
        await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_salaries', row: salary }) });
        saved++;
      } catch {}
    }
    alert(`Uploaded ${saved} of ${rows.length} salary records.`);
    e.target.value = '';
    window.location.reload();
  };

  const confirmRelease = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setReleasing(true);
    const dates = presentDates.slice().sort();
    const period = periodLabel(dates) || new Date().toISOString().slice(0, 10);
    const now = new Date();
    const dayCode = `${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(now.getFullYear()).slice(2)}`;
    const used = history.filter((h) => String(h.transactionNo || '').startsWith(dayCode)).length + 1;
    const txn = editingId ? (transactionNo || `${dayCode}-${String(used).padStart(2, '0')}`) : `${dayCode}-${String(used).padStart(2, '0')}`;
    const branch = (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || employee.branch || '').toLowerCase();
    const finalTotal = manualTotal !== null ? manualTotal : payoutAmount;
    const row = { id: editingId || `${branch}-${employee.id}-${txn}`, transactionNo: txn, branch, employeeName: employee.name, period, fromDate, toDate, presentDates, halfDate, payoutType: employee.payoutType || '', accountNumber: employee.accountNumber || '', basic: base, daysPresent: worked, dailyRate: dayRate, net: finalTotal, deductGov, advanceRequest: showAdvance ? advanceRequest : 0, cashAdvance: showCADeduct ? cashAdvance : 0, incentive: showIncentive ? incentive : 0, incentiveDetails, commission: showCommission ? commission : 0, commissionDetails, holidayPay: showHoliday ? holidayPay : 0, holidayDetails, overtime: showOvertime ? overtime : 0, undertime: showUndertime ? undertimeAmount : 0, personalCharge: showPersonal ? personalCharge : 0, personalDetails, notes: showNotes ? notes : '', referenceNo, released: true, date: new Date().toISOString().slice(0, 10) };
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_salaries', row }) });
    const profile = { ...employee, branch, cashAdvanceTotal: cashAdvanceBalance };
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row: profile }) });
    setEmployee(profile);
    setHistory((prev) => editingId ? prev.map((h) => h.id === editingId ? row : h) : [row, ...prev]);
    setReleaseOpen(false);
    setReferenceNo('');
    setTransactionNo('');
    setPresentDates([]);
    setHalfDate('');
    setOvertime(0);
    setIncentive(0);
    setIncentiveDetails('');
    setUndertimeAmount(0);
    setPersonalCharge(0);
    setPersonalDetails('');
    setCashAdvance(0);
    setAdvanceRequest(0);
    setDeductGov(false);
    setShowAdvance(false);
    setShowIncentive(false);
    setShowCommission(false);
    setShowHoliday(false);
    setHolidayPay(0);
    setHolidayDetails('');
    setCommission(0);
    setCommissionDetails('');
    setShowOvertime(false);
    setShowCADeduct(false);
    setShowUndertime(false);
    setShowPersonal(false);
    setEditingId('');
    setManualTotal(null);
    setReleasing(false);
    savingRef.current = false;
    alert('Salary saved and released. Form cleared for a new record.');
  };

  const saveSalary = async () => {
    const row = { id: `${employee.branch}-${employee.id}-${new Date().toISOString().slice(0, 10)}`, branch: employee.branch, employeeName: employee.name, days, halfDays, absentDates, overtime, undertime, cashAdvance, advanceRequest, gross, net: totalPayout, date: new Date().toISOString().slice(0, 10) };
    const profile = { ...employee, cashAdvanceTotal: cashAdvanceBalance };
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_salaries', row }) });
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row: profile }) });
    setEmployee(profile);
    alert('Salary saved.');
  };

  const saveProfile = async () => {
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row: employee }) });
    setEditing(false);
    alert('Employee information saved to Supabase.');
  };

  const deleteHistory = async (row: any) => {
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_salaries', deleteId: row.id, branch: row.branch || employee.branch }) });
    const result = await res.json().catch(() => ({}));
    if (!res.ok || result.ok === false) { alert('Not deleted in Supabase. It will come back. Try again.'); return; }
    const next = history.filter((h) => h.id !== row.id);
    const balance = Math.max(0, next.reduce((n, h) => n + Number(h.advanceRequest || 0) - Number(h.cashAdvance || 0), 0));
    const profile = { ...employee, cashAdvanceTotal: balance };
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row: profile }) });
    setHistory(next);
    setEmployee(profile);
  };

  const loadHistory = (h: any) => {
    setEditingId(h.id || '');
    const from = h.fromDate || '';
    const to = h.toDate || '';
    if (from) setFromDate(from);
    if (to) setToDate(to);
    const savedDays = Array.isArray(h.presentDates) ? h.presentDates : [];
    if (savedDays.length) {
      setPresentDates(savedDays);
    } else if (from && to) {
      const start = new Date(`${from}T00:00:00`);
      const end = new Date(`${to}T00:00:00`);
      const days: string[] = [];
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        if (d.getDay() === 0) continue;
        days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
      }
      setPresentDates(days);
    } else {
      setPresentDates([]);
    }
    setHalfDate(h.halfDate || '');
    setEmployee((prev: any) => ({ ...prev, payoutType: h.payoutType || prev?.payoutType || '', accountNumber: h.accountNumber || prev?.accountNumber || '' }));
    setAdvanceRequest(Number(h.advanceRequest || 0));
    setShowAdvance(Number(h.advanceRequest || 0) > 0);
    setCashAdvance(Number(h.cashAdvance || 0));
    setShowCADeduct(Number(h.cashAdvance || 0) > 0);
    setIncentive(Number(h.incentive || 0));
    setIncentiveDetails(h.incentiveDetails || '');
    setShowIncentive(Number(h.incentive || 0) > 0);
    setCommission(Number(h.commission || 0));
    setCommissionDetails(h.commissionDetails || '');
    setShowCommission(Number(h.commission || 0) > 0);
    setHolidayPay(Number(h.holidayPay || 0));
    setHolidayDetails(h.holidayDetails || '');
    setShowHoliday(Number(h.holidayPay || 0) > 0);
    setOvertime(Number(h.overtime || 0));
    setShowOvertime(Number(h.overtime || 0) > 0);
    setUndertimeAmount(Number(h.undertime || 0));
    setShowUndertime(Number(h.undertime || 0) > 0);
    setPersonalCharge(Number(h.personalCharge || 0));
    setPersonalDetails(h.personalDetails || '');
    setShowPersonal(Number(h.personalCharge || 0) > 0);
    setDeductGov(Boolean(h.deductGov) || Number(h.sss || 0) > 0 || Number(h.philhealth || 0) > 0 || Number(h.pagibig || 0) > 0);
    setNotes(h.notes || '');
    setShowNotes(Boolean(h.notes));
    setReferenceNo(h.referenceNo || '');
    setTransactionNo(h.transactionNo || '');
    setManualTotal(Number(h.net || 0) || null);
  };

  const requestAdvance = async () => {
    const amount = prompt('Cash advance amount');
    if (!amount) return;
    const row = { ...employee, cashAdvanceTotal: Number(employee.cashAdvanceTotal || 0) + Number(amount) };
    setEmployee(row);
    setCashAdvance(Number(amount));
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row }) });
  };

  const downloadSalary = async () => {
    const XLSX = await import('xlsx');
    const data = [{ Name: employee.name, Position: employee.position, Days: days, Base: base, Allowance: allowance, 'Cash Advance Request': advanceRequest, 'Cash Advance Deduction': cashAdvance, SSS: sss, PhilHealth: phil, PAGIBIG: pagibig, 'Total Earnings': totalPayout, 'Current Cash Advance Balance': cashAdvanceBalance }];
    const sheet = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Salary');
    XLSX.writeFile(wb, `salary-${employee.name}.xlsx`);
  };

  const printSalary = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><body style="font-family:Arial;text-align:center"><img src="/logo.png" style="height:70px"/><h2>${LETTERHEAD[employee.branch] || employee.branch}</h2><h3>Salary Computation</h3><div style="text-align:left"><p>${employee.name}</p><p>Salary ${money(salaryNet)}</p><p>Cash Advance Request ${money(advanceRequest)}</p><p>Cash Advance Deduction ${money(cashAdvance)}</p><h2>Total Earnings ${money(totalPayout)}</h2></div></body></html>`);
    w.document.close();
    w.print();
  };

  return (
    <div className="p-4 bg-gray-50 min-h-screen overflow-x-auto">
      <div className="bg-[#1e3a8a] text-white rounded-t-xl px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="Logo" className="w-10 h-10 object-contain bg-white rounded" />
          <div className="font-black tracking-wide">AUTO PARTS INVENTORY SYSTEM</div>
        </div>
        <label className="cursor-pointer">
          {employee.photo ? <img src={employee.photo} alt="" className="h-[153px] w-[153px] object-cover rounded-full border-2 border-white" /> : <div className="h-[153px] w-[153px] rounded-full bg-white/30" />}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
      </div>
      <div className="bg-white rounded-b-xl shadow p-4 mb-4">
        <button onClick={() => (window.location.href = '/employee-salary')} className="bg-slate-600 text-white px-4 py-2 rounded-lg mb-3">← Back to Employee Salary</button>
        <h1 className="text-3xl font-black text-[#1e3a8a] mb-4">Employee Profile</h1>
        <div className="grid gap-3 text-base overflow-x-auto" style={{ gridTemplateColumns: '1.8fr 1fr 1.2fr', minWidth: '900px' }}>
          <div className="border rounded-xl p-3 min-w-0 bg-white">
            <div className="font-bold text-lg mb-2">1. Employee Information</div>
            <div className="flex justify-between items-start mb-2">
              <div>
                <div className="text-2xl font-black">{employee.name}</div>
                <label className="text-sm text-gray-600 block mt-1">Birthday
                  <input type="date" className="border rounded px-2 py-1 h-8 text-sm ml-2" value={employee.birthdate || ''} onChange={(e) => setEmployee({ ...employee, birthdate: e.target.value })} />
                  {employee.birthdate && <span className="ml-2 font-bold">{new Date(`${employee.birthdate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()}</span>}
                </label>
                <label className="text-sm text-gray-600 block mt-1">Day Started
                  <input type="date" className="border rounded px-2 py-1 h-8 text-sm ml-2" value={employee.started || ''} onChange={(e) => setEmployee({ ...employee, started: e.target.value })} />
                  {employee.started && <span className="ml-2 font-bold">{new Date(`${employee.started}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()}</span>}
                </label>
                {editing ? (
                  <div className="flex gap-1 mt-1">
                    <select className="border rounded px-2 py-1 text-sm" value={employee.payoutType || ''} onChange={(e) => setEmployee({ ...employee, payoutType: e.target.value })}>
                      <option value="">Payout type</option><option>Cash</option><option>Gcash</option><option>Gotym</option><option>Bank Transfer</option>
                    </select>
                    <select className="border rounded px-2 py-1 text-sm" value={employee.payout || 'weekly'} onChange={(e) => setEmployee({ ...employee, payout: e.target.value })}>
                      <option value="weekly">Weekly</option><option value="semi">15th and 30th</option>
                    </select>
                  </div>
                ) : <div className="text-sm text-gray-600">Payout: {employee.payoutType || '—'} · {employee.payout === 'semi' ? '15th and 30th' : 'Weekly'}</div>}
              </div>
              <button onClick={() => editing ? saveProfile() : setEditing(true)} className="bg-[#1e3a8a] text-white px-3 py-1 rounded text-sm">{editing ? 'Save' : 'Edit Employee'}</button>
            </div>
            {editing ? (
              <div className="grid grid-cols-1 gap-1 text-sm">
                <input className="border rounded px-2 py-1 h-8" value={employee.name || ''} onChange={(e) => setEmployee({ ...employee, name: e.target.value })} placeholder="Name" />
                <input className="border rounded px-2 py-1 h-8" value={employee.position || ''} onChange={(e) => setEmployee({ ...employee, position: e.target.value })} placeholder="Position" />
                <input className="border rounded px-2 py-1 h-8" value={employee.phone || ''} onChange={(e) => setEmployee({ ...employee, phone: e.target.value })} placeholder="Contact Number" />
                <input className="border rounded px-2 py-1 h-8" value={employee.address || ''} onChange={(e) => setEmployee({ ...employee, address: e.target.value })} placeholder="Address" />
                <input className="border rounded px-2 py-1 h-8" value={employee.email || ''} onChange={(e) => setEmployee({ ...employee, email: e.target.value })} placeholder="Email" />
                <input className="border rounded px-2 py-1 h-8" value={employee.dailyRate || ''} onChange={(e) => setEmployee({ ...employee, dailyRate: e.target.value })} placeholder="Rate" />
                <input className="border rounded px-2 py-1 h-8" value={employee.dailyAllowance || ''} onChange={(e) => setEmployee({ ...employee, dailyAllowance: e.target.value })} placeholder="Daily Allowance" />
                <input className="border rounded px-2 py-1 h-8" value={employee.sssNo || ''} onChange={(e) => setEmployee({ ...employee, sssNo: e.target.value })} placeholder="SSS No." />
                <input className="border rounded px-2 py-1 h-8" value={employee.sssAmount || ''} onChange={(e) => setEmployee({ ...employee, sssAmount: e.target.value })} placeholder="SSS Amount" />
                <input className="border rounded px-2 py-1 h-8" value={employee.philhealthNo || ''} onChange={(e) => setEmployee({ ...employee, philhealthNo: e.target.value })} placeholder="PhilHealth No." />
                <input className="border rounded px-2 py-1 h-8" value={employee.philhealthAmount || ''} onChange={(e) => setEmployee({ ...employee, philhealthAmount: e.target.value })} placeholder="PhilHealth Amount" />
                <input className="border rounded px-2 py-1 h-8" value={employee.pagibigNo || ''} onChange={(e) => setEmployee({ ...employee, pagibigNo: e.target.value })} placeholder="PAGIBIG No." />
                <input className="border rounded px-2 py-1 h-8" value={employee.pagibigAmount || ''} onChange={(e) => setEmployee({ ...employee, pagibigAmount: e.target.value })} placeholder="PAGIBIG Amount" />
                <input className="border rounded px-2 py-1 h-8" value={employee.accountNumber || ''} onChange={(e) => setEmployee({ ...employee, accountNumber: e.target.value })} placeholder="Payout Account No." />
              </div>
            ) : (<>
            <div className="text-sm space-y-1 mb-2">
              <div>Position: {employee.position || '—'}</div>
              <div>Phone: {employee.phone || '—'}</div>
              <div>Address: {employee.address || '—'}</div>
            </div>
            <div className="font-bold text-sm mt-3">Government Numbers</div>
            <div className="text-sm space-y-1 mb-2">
              <div>SSS Number: {employee.sssNo || '—'}</div>
              <div>PhilHealth Number: {employee.philhealthNo || '—'}</div>
              <div>Pag-IBIG Number: {employee.pagibigNo || '—'}</div>
            </div>
            <div className="mt-3 overflow-x-auto">
              <div className="flex items-center justify-between mb-1">
                <div className="font-bold text-sm">Salary History</div>
                <div className="flex gap-1">
                  <button onClick={downloadHistory} className="bg-purple-600 text-white px-2 py-1 rounded text-xs">Download</button>
                  <label className="bg-green-600 text-white px-2 py-1 rounded text-xs cursor-pointer">
                    Mass Upload
                    <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleSalaryUpload} />
                  </label>
                </div>
              </div>
              <table className="w-full text-sm table-fixed leading-tight">
                <thead><tr className="bg-gray-100"><th className="px-1 py-0.5 text-left">Transaction</th><th className="px-1 py-0.5 text-left">Dates</th><th className="px-1 py-0.5 text-left">Payout</th><th className="px-1 py-0.5 text-right">Total</th><th className="px-1 py-0.5"></th></tr></thead>
                <tbody>{sortHistory(history).map((h) => <tr key={h.id} className="border-t"><td className="px-1 py-0.5 font-bold">{h.transactionNo || '—'}</td><td className="px-1 py-0.5">{historyDate(h)}</td><td className="px-1 py-0.5">{h.payoutType || '—'}{h.payoutType && h.payoutType !== 'Cash' && h.accountNumber ? ` — ${h.accountNumber}` : ''}</td><td className="px-1 py-0.5 text-right">{money(h.net)}</td><td className="px-1 py-0.5 whitespace-nowrap"><button onClick={() => loadHistory(h)} className="text-blue-700">Edit / Load</button> <button onClick={() => deleteHistory(h)} className="text-red-600">X</button></td></tr>)}</tbody>
              </table>
            </div>
            </>)}
          </div>
          <div className="border rounded-xl p-3 min-w-0">
            <div className="font-bold text-lg mb-2">2. Payroll Adjustments</div>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <label className="text-sm">From <input type="date" className="border rounded px-2 py-1" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPresentDates([]); }} /> To <input type="date" className="border rounded px-2 py-1" value={toDate} onChange={(e) => { setToDate(e.target.value); setPresentDates([]); }} /></label>
              {['Cash', 'Gcash', 'Gotym', 'Bank Transfer'].map((type) => (
                <div key={type} className="text-sm">
                  <label className="flex items-center gap-1"><input type="checkbox" checked={employee.payoutType === type} onChange={() => setEmployee({ ...employee, payoutType: type })} /> {type}</label>
                  {type !== 'Cash' && employee.payoutType === type && <input className="border rounded w-28 px-1 py-0.5 mt-1 block" placeholder="Account no." value={employee.accountNumber || ''} onChange={(e) => setEmployee({ ...employee, accountNumber: e.target.value })} />}
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              {(() => {
                const start = new Date(`${fromDate}T00:00:00`);
                const end = new Date(`${toDate}T00:00:00`);
                if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
                const count = Math.min(31, Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1));
                return Array.from({ length: count }, (_, i) => {
                const date = new Date(start);
                date.setDate(date.getDate() + i);
                const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                const label = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
                return <div key={key} className="flex items-center gap-2 text-sm">
                  <label className="flex items-center gap-1"><input type="checkbox" checked={presentDates.includes(key)} onChange={(e) => { setPresentDates((prev) => e.target.checked ? [...prev, key] : prev.filter((d) => d !== key)); if (!e.target.checked && halfDate === key) setHalfDate(''); }} />{label}</label>
                  {presentDates.includes(key) && <label className="flex items-center gap-1 text-xs text-orange-700"><input type="radio" name="halfday" checked={halfDate === key} onChange={() => setHalfDate(key)} />Half day</label>}
                </div>;
              });
              })()}
            </div>
            <label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={showOvertime} onChange={(e) => { setShowOvertime(e.target.checked); if (!e.target.checked) setOvertime(0); }} /> Overtime Hours {showOvertime && <input className="border rounded w-20 px-2 py-1" value={overtime || ''} onChange={(e) => setOvertime(parseFloat(e.target.value) || 0)} />}</label>
            <label className="flex items-center gap-2 text-sm mt-1"><input type="checkbox" checked={showAdvance} onChange={(e) => { setShowAdvance(e.target.checked); if (!e.target.checked) setAdvanceRequest(0); }} /> Cash Advance Request {showAdvance && <input className="border rounded w-20 px-2 py-1" value={advanceRequest || ''} onChange={(e) => setAdvanceRequest(parseFloat(e.target.value) || 0)} />}</label>
            <label className="flex items-center gap-2 text-sm mt-1 flex-wrap"><input type="checkbox" checked={showIncentive} onChange={(e) => { setShowIncentive(e.target.checked); if (!e.target.checked) { setIncentive(0); setIncentiveDetails(''); } }} /> Incentive Bonus {showIncentive && <><input className="border rounded w-20 px-2 py-1" placeholder="Amount" value={incentive || ''} onChange={(e) => setIncentive(parseFloat(e.target.value) || 0)} /><input className="border rounded w-28 px-2 py-1" placeholder="Details" value={incentiveDetails} onChange={(e) => setIncentiveDetails(e.target.value)} /></>}</label>
            <label className="flex items-center gap-2 text-sm mt-1"><input type="checkbox" checked={showCommission} onChange={(e) => { setShowCommission(e.target.checked); if (!e.target.checked) { setCommission(0); setCommissionDetails(""); } }} /> Monthly Commission {showCommission && <><input className="border rounded w-20 px-2 py-1" value={commission || ''} onChange={(e) => setCommission(parseFloat(e.target.value) || 0)} /><input className="border rounded w-28 px-2 py-1" placeholder="Details" value={commissionDetails} onChange={(e) => setCommissionDetails(e.target.value)} /></>}</label>
            <label className="flex items-center gap-2 text-sm mt-1"><input type="checkbox" checked={showHoliday} onChange={(e) => { setShowHoliday(e.target.checked); if (!e.target.checked) { setHolidayPay(0); setHolidayDetails(""); } }} /> Holiday Pay {showHoliday && <><input className="border rounded w-20 px-2 py-1" value={holidayPay || ''} onChange={(e) => setHolidayPay(parseFloat(e.target.value) || 0)} /><input className="border rounded w-28 px-2 py-1" placeholder="Details" value={holidayDetails} onChange={(e) => setHolidayDetails(e.target.value)} /></>}</label>
            <div className="font-bold mt-3">Deductibles</div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deductGov} onChange={(e) => setDeductGov(e.target.checked)} /> Government Mandatory Contribution</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showCADeduct} onChange={(e) => { setShowCADeduct(e.target.checked); if (!e.target.checked) setCashAdvance(0); }} /> Less Cash Advance {showCADeduct && <input className="border rounded w-20 px-2 py-1" value={cashAdvance || ''} onChange={(e) => setCashAdvance(parseFloat(e.target.value) || 0)} />}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showUndertime} onChange={(e) => { setShowUndertime(e.target.checked); if (!e.target.checked) setUndertimeAmount(0); }} /> Undertime {showUndertime && <input className="border rounded w-20 px-2 py-1" value={undertimeAmount || ''} onChange={(e) => setUndertimeAmount(parseFloat(e.target.value) || 0)} />}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showPersonal} onChange={(e) => { setShowPersonal(e.target.checked); if (!e.target.checked) { setPersonalCharge(0); setPersonalDetails(""); } }} /> Personal Charge {showPersonal && <><input className="border rounded w-20 px-2 py-1" value={personalCharge || ''} onChange={(e) => setPersonalCharge(parseFloat(e.target.value) || 0)} /><input className="border rounded w-28 px-2 py-1" placeholder="Details" value={personalDetails} onChange={(e) => setPersonalDetails(e.target.value)} /></>}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showNotes} onChange={(e) => { setShowNotes(e.target.checked); if (!e.target.checked) setNotes(''); }} /> Notes {showNotes && <input className="border rounded flex-1 px-2 py-1" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />}</label>
          </div>
          <div className="border rounded-xl p-3 min-w-0 bg-white">
            <div className="text-center mb-3">
              <div className="text-lg font-black text-[#1e3a8a]">Transaction No. {shownTxn}</div>
              <div className="text-xs text-gray-500 mb-1">Auto-Generated</div>
              <div className="font-black text-xl text-[#1e3a8a]">{LETTERHEAD[employee.branch] || employee.branch}</div>
              <div className="font-bold">SALARY PAYOUT {new Date(`${fromDate}T00:00:00`).toLocaleString('en-US', { month: 'short', day: 'numeric' })} - {new Date(`${toDate}T00:00:00`).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
              <div className="text-sm font-bold text-blue-800">{employee.payoutType || 'No payout type ticked'}{employee.payoutType && employee.payoutType !== 'Cash' && employee.accountNumber ? ` — ${employee.accountNumber}` : ''}</div>
            </div>
            <div className="font-bold text-left mb-2">Salary Computation</div>
            <div className="text-sm space-y-1">
              <div className="flex justify-between"><span>Daily Rate {money(dayRate)} x {worked} = Basic Total Salary</span><b>{money(base)}</b></div>
              <div className="flex justify-between"><span>Allowance x {allowanceDays}</span><b>{money(allowance)}</b></div>
              {showAdvance && <div className="flex justify-between text-blue-700 font-bold"><span>Cash Advance Request</span><span>{money(advanceRequest)}</span></div>}
              {showIncentive && <div className="flex justify-between"><span>Incentive Bonus{incentiveDetails ? ` — ${incentiveDetails}` : ''}</span><span>{money(incentive)}</span></div>}
              {showCommission && <div className="flex justify-between text-blue-700 font-bold"><span>Monthly Commission {commissionDetails}</span><span>{money(commission)}</span></div>}
              {showHoliday && <div className="flex justify-between text-blue-700 font-bold"><span>Holiday Pay {holidayDetails}</span><span>{money(holidayPay)}</span></div>}
              {showOvertime && <div className="flex justify-between"><span>Overtime Pay</span><span>{money(overtimePay)}</span></div>}
              <div className="font-bold pt-2">Deductibles</div>
              {!deductGov && !showCADeduct && !showUndertime && !showPersonal && <div>No Deductions</div>}
              {deductGov && <>
                <div className="flex justify-between text-red-600 font-bold"><span>SSS</span><span>{money(employee.sssAmount)}</span></div>
                <div className="flex justify-between text-red-600 font-bold"><span>PhilHealth</span><span>{money(employee.philhealthAmount)}</span></div>
                <div className="flex justify-between text-red-600 font-bold"><span>PAGIBIG</span><span>{money(employee.pagibigAmount)}</span></div>
              </>}
              {showCADeduct && <div className="flex justify-between text-red-600 font-bold"><span>Less: Cash Advance Deduction</span><span>{money(cashAdvance)}</span></div>}
              {showUndertime && <div className="flex justify-between text-red-600 font-bold"><span>Undertime {undertimeAmount} hrs x {money(dayRate / 8)}{!dayRate ? ' — set daily rate on profile' : ''}</span><span>{money((dayRate / 8) * undertimeAmount)}</span></div>}
              {showPersonal && <div className="flex justify-between text-red-600 font-bold"><span>Personal Charge {personalDetails}</span><span>{money(personalCharge)}</span></div>}
              <div className="flex justify-between items-end pt-3">
                <div className="text-xs"><span className="font-bold">Cash Advance Balance</span><br/><b>{money(cashAdvanceBalance)}</b>{showNotes && notes && <div className="mt-2"><span className="font-bold">Notes:</span> {notes}</div>}</div>
                <div className="text-right">
                  <div className="text-sm">Total Payout</div>
                  {editingId ? (
                    <input
                      type="number"
                      step="0.01"
                      value={manualTotal ?? payoutAmount}
                      onChange={(e) => setManualTotal(Number(e.target.value) || 0)}
                      className="text-4xl font-black border-b-4 border-double text-right w-40 bg-yellow-50"
                    />
                  ) : (
                    <div className="text-4xl font-black border-b-4 border-double">{money(payoutAmount)}</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <button onClick={() => setReleaseOpen(true)} className="bg-blue-700 text-white px-6 py-2 rounded-lg">{editingId ? 'Update' : 'Save Salary'}</button>
          <button onClick={downloadSalary} className="border border-green-700 text-green-700 px-4 py-2 rounded-lg">Download</button>
          <button onClick={printSalary} className="border border-blue-700 text-blue-700 px-4 py-2 rounded-lg">Print</button>
        </div>
      </div>
      {releaseOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200]">
          <form className="bg-white rounded-xl p-4 w-full max-w-sm" onSubmit={(e) => { e.preventDefault(); confirmRelease(); }}>
            <div className="font-bold text-lg mb-2">Released Payment?</div>
            <div className="text-sm mb-2">Amount to transfer: <b>{money(payoutAmount)}</b></div>
            <input autoFocus className="border rounded w-full px-2 py-1 mb-3" placeholder="Reference No. of payment transfer" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
            <div className="flex gap-2">
              <button type="submit" disabled={releasing} className="bg-blue-700 text-white px-4 py-2 rounded disabled:opacity-50">{releasing ? 'Saving...' : 'Released'}</button>
              <button type="button" onClick={() => setReleaseOpen(false)} className="border px-4 py-2 rounded">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
