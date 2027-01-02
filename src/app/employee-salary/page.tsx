'use client';

import { useEffect, useState } from 'react';

const formatDate = (iso: string) => {
  if (!iso) return '—';
  const d = new Date(iso + (iso.includes('T') ? '' : 'T00:00:00'));
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
};

const yearsOfService = (started: string) => {
  if (!started) return '—';
  const d = new Date(started + (started.includes('T') ? '' : 'T00:00:00'));
  if (isNaN(d.getTime())) return '—';
  const now = new Date();
  let years = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) years--;
  return years < 0 ? '0' : String(years);
};
import { currentBranch } from '../../lib/branchData';

const PASSWORDS: Record<string, string> = {
  anlurich: 'Vghie',
  avenders: 'Vghie',
  dasma: 'YLanzano',
  lipa: 'Gengen',
  sezan: 'Mjohn',
};
const NAMES: Record<string, string> = {
  anlurich: 'Anlurich OPC',
  dasma: 'Dasma Auto Parts',
  lipa: 'Lipa Auto Parts',
  sezan: 'Baliwag Auto Parts',
  avenders: 'Avenders',
};

type Employee = {
  id: string;
  branch: string;
  name: string;
  dailyRate: number;
  dailyAllowance: number;
  position: string;
  address?: string;
  phone?: string;
  email?: string;
  payoutType?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  rateType?: string;
  accountNumber?: string;
  started: string;
  sssNo: string;
  philhealthNo: string;
  pagibigNo: string;
  sssAmount?: number;
  philhealthAmount?: number;
  pagibigAmount?: number;
  cashAdvanceTotal?: number;
  birthdate: string;
  photo?: string;
  payout: 'weekly' | 'semi';
};

const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const logo = '/logo.png';
const monthName = (d: Date) => d.toLocaleString('en-US', { month: 'long' });

function weekHeader(date: string) {
  const d = new Date(`${date}T00:00:00`);
  const day = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((day + 6) % 7));
  const saturday = new Date(monday);
  saturday.setDate(monday.getDate() + 5);
  const start = new Date(monday.getFullYear(), 0, 1);
  const week = Math.ceil((((monday.getTime() - start.getTime()) / 86400000) + start.getDay() + 1) / 7);
  return `Salary WEEK ${week} ${monthName(monday)} ${monday.getDate()}-${saturday.getDate()} ${monday.getFullYear()}`;
}

function semiHeader(date: string) {
  const d = new Date(`${date}T00:00:00`);
  if (d.getDate() <= 15) return `${monthName(d).slice(0, 3)} 1-15 ${d.getFullYear()}`;
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return `${monthName(d)} 16-${last} ${d.getFullYear()}`;
}

export default function EmployeeSalaryPage() {
  const [branch, setBranch] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadNote, setLoadNote] = useState('');
  const [form, setForm] = useState<any>({ name: '', surname: '', givenName: '', middleName: '', position: '', rateType: 'daily', started: '', dailyRate: '', address: '', currentAddress: '', birthdate: '', phone: '', dailyAllowance: '', email: '', payoutType: '', accountNumber: '', sssNo: '', sssAmount: '', philhealthNo: '', philhealthAmount: '', pagibigNo: '', pagibigAmount: '', emergencyName: '', emergencyPhone: '', emergencyRelationship: '', photo: '', payout: 'weekly', cashAdvanceTotal: '' });
  const [showAdd, setShowAdd] = useState(false);
  const [showList, setShowList] = useState(false);
  const [searchName, setSearchName] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [show13th, setShow13th] = useState(false);
  const [presentDays, setPresentDays] = useState<Record<string, number>>({});
  const [periodDate, setPeriodDate] = useState(new Date().toISOString().slice(0, 10));
  const [days, setDays] = useState<Record<string, number>>({});
  const [advances, setAdvances] = useState<Record<string, number>>({});
  const [extra, setExtra] = useState<Record<string, any>>({});

  useEffect(() => {
    const b = currentBranch() || '';
    setBranch(b);
    if (sessionStorage.getItem(`salary-ok-${b}`) === '1') setUnlocked(true);
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('add') === '1') setShowAdd(true);
  }, []);

  useEffect(() => {
    if (!unlocked || !branch || (!showList && !searchName.trim())) return;
    Promise.all([
      fetch(`/api/records?table=employee_profiles&branch=${branch}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
      fetch(`/api/records?table=employees&branch=${branch}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
      fetch(`/api/records?table=employee_profiles`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
    ]).then(async ([profiles, oldRows, allProfiles]) => {
      const rows = [...(Array.isArray(profiles) ? profiles : []), ...(Array.isArray(oldRows) ? oldRows : []), ...(Array.isArray(allProfiles) ? allProfiles : []).filter((r) => String(r.branch || '') === branch)];
      const seen = new Set<string>();
      const list = rows.filter((r) => {
        const key = String(r.name || r.id || '').toLowerCase();
        if (!r.name || String(r.id || '').startsWith('payroll-') || r.status === 'terminated' || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const first = (name: string) => String(name || '').trim().split(/\s+/)[0].toLowerCase();
      list.sort((a, b) => String(a.position || '').localeCompare(String(b.position || '')) || first(a.name).localeCompare(first(b.name)));
      setEmployees(list);
      if (!list.length) {
        const local: any[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i) || '';
          if (!/employ/i.test(key)) continue;
          try {
            const value = JSON.parse(localStorage.getItem(key) || 'null');
            const rows = Array.isArray(value) ? value : value?.name ? [value] : [];
            local.push(...rows.filter((r) => r?.name));
          } catch {}
        }
        if (local.length) {
          const first = (name: string) => String(name || '').trim().split(/\s+/)[0].toLowerCase();
          local.sort((a, b) => String(a.position || '').localeCompare(String(b.position || '')) || first(a.name).localeCompare(first(b.name)));
          setEmployees(local);
          for (const row of local) {
            await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row: { ...row, branch } }) });
          }
        }
      }
    });
  }, [unlocked, branch, showList, searchName]);

  const unlock = () => {
    const b = branch || currentBranch() || '';
    if (!b) return alert('Login to a branch first, then open Employee Salary.');
    if (pin.trim() === PASSWORDS[b]) {
      sessionStorage.setItem(`salary-ok-${b}`, '1');
      setBranch(b);
      setUnlocked(true);
    } else alert('Wrong password for this branch.');
  };

  if (!unlocked) {
    return (
      <div className="p-6 max-w-md">
        <div className="flex items-center gap-3 mb-4">
          <img src={logo} alt="Logo" className="w-14 h-14 object-contain" />
          <div>
            <div className="font-black text-[#1e3a8a]">AUTO PARTS INVENTORY SYSTEM</div>
            <div className="text-sm text-gray-500">Employee Salary</div>
          </div>
        </div>
        <p className="text-sm text-gray-500 mb-4">{NAMES[branch || currentBranch() || ''] || 'Branch'} — enter the branch password</p>
        <form onSubmit={(e) => { e.preventDefault(); unlock(); }}>
          <input type="password" className="border rounded px-3 py-2 w-full mb-3" placeholder="Branch password" value={pin} onChange={(e) => setPin(e.target.value)} />
          <button type="submit" className="bg-blue-700 text-white px-4 py-2 rounded">Open</button>
        </form>
        <button onClick={() => { sessionStorage.removeItem(`salary-ok-${branch || currentBranch() || ''}`); window.location.href = `/branch/${branch || currentBranch() || 'anlurich'}`; }} className="block mt-3 text-sm text-blue-600">← Dashboard</button>
      </div>
    );
  }

  const saveEmployee = async () => {
    const fullName = [form.surname, form.givenName, form.middleName].filter(Boolean).join(' ').trim() || form.name.trim();
    if (!fullName) return alert('Enter surname or name');
    const row: any = {
      id: editingId || Date.now().toString(),
      branch: branch || currentBranch() || '',
      name: fullName,
      surname: form.surname,
      givenName: form.givenName,
      middleName: form.middleName,
      dailyRate: Number(form.dailyRate || 0),
      dailyAllowance: Number(form.dailyAllowance || 0),
      position: form.position,
      address: form.address,
      currentAddress: form.currentAddress,
      phone: form.phone,
      email: form.email,
      payoutType: form.payoutType,
      emergencyName: form.emergencyName,
      emergencyPhone: form.emergencyPhone,
      emergencyRelationship: form.emergencyRelationship,
      started: form.started,
      sssNo: form.sssNo,
      philhealthNo: form.philhealthNo,
      pagibigNo: form.pagibigNo,
      sssAmount: Number(form.sssAmount || 0),
      philhealthAmount: Number(form.philhealthAmount || 0),
      pagibigAmount: Number(form.pagibigAmount || 0),
      cashAdvanceTotal: Number(form.cashAdvanceTotal || 0),
      birthdate: form.birthdate,
      photo: form.photo,
      payout: form.payout,
      rateType: form.rateType,
      accountNumber: form.accountNumber,
    };
    const saved = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', row }) });
    const result = await saved.json().catch(() => ({}));
    if (!saved.ok) return alert(result.error || 'Not saved to Supabase. Check the connection and try again.');
    alert(`Saved to Supabase for ${NAMES[row.branch] || row.branch}.`);
    setEmployees((prev) => prev.some((e) => e.id === row.id) ? prev.map((e) => e.id === row.id ? row : e) : [...prev, row]);
    setForm({ name: '', surname: '', givenName: '', middleName: '', dailyRate: '', dailyAllowance: '', position: '', started: '', sssNo: '', philhealthNo: '', pagibigNo: '', birthdate: '', photo: '', payout: 'weekly', address: '', currentAddress: '', emergencyName: '', emergencyPhone: '', emergencyRelationship: '' });
    setEditingId(null);
    setShowAdd(false);
  };

  const onPhoto = (file?: File) => {
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 150 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(img, 0, 0, canvas.width, canvas.height); }
      setForm((f: any) => ({ ...f, photo: canvas.toDataURL('image/jpeg', 0.4) }));
    };
    img.src = URL.createObjectURL(file);
  };

  const editEmployee = (e: any) => {
    setForm({
      name: e.name || '',
      surname: e.surname || (e.name || '').split(' ')[0] || '',
      givenName: e.givenName || '',
      middleName: e.middleName || '',
      currentAddress: e.currentAddress || '',
      emergencyRelationship: e.emergencyRelationship || '',
      position: e.position || '',
      rateType: e.rateType || 'daily',
      started: e.started || '',
      dailyRate: e.dailyRate || '',
      address: e.address || '',
      birthdate: e.birthdate || '',
      phone: e.phone || '',
      dailyAllowance: e.dailyAllowance || '',
      email: e.email || '',
      payoutType: e.payoutType || '',
      accountNumber: e.accountNumber || '',
      sssNo: e.sssNo || '',
      sssAmount: e.sssAmount || '',
      philhealthNo: e.philhealthNo || '',
      philhealthAmount: e.philhealthAmount || '',
      pagibigNo: e.pagibigNo || '',
      pagibigAmount: e.pagibigAmount || '',
      emergencyName: e.emergencyName || '',
      emergencyPhone: e.emergencyPhone || '',
      photo: e.photo || '',
      payout: e.payout || 'weekly',
      cashAdvanceTotal: e.cashAdvanceTotal || '',
    });
    setEditingId(e.id);
    setShowAdd(true);
  };

  const deleteEmployee = async (e: any) => {
    const pin = prompt('Enter delete password');
    if (pin !== 'anlupit') { alert('Wrong password.'); return; }
    if (!confirm(`Delete ${e.name} and all salary and payout records?`)) return;
    const b = e.branch || branch;
    const [salaries, payouts] = await Promise.all([
      fetch(`/api/records?table=employee_salaries&branch=${b}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
      fetch(`/api/records?table=payout_summaries&branch=${b}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
    ]);
    const mine = (row: any) => String(row.employeeName || row.name || '').toLowerCase() === String(e.name || '').toLowerCase() || String(row.id || '').includes(String(e.id));
    for (const row of (Array.isArray(salaries) ? salaries : []).filter(mine)) {
      await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_salaries', deleteId: row.id, branch: b }) });
    }
    for (const row of (Array.isArray(payouts) ? payouts : []).filter(mine)) {
      await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'payout_summaries', deleteId: row.id, branch: b }) });
    }
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'employee_profiles', deleteId: e.id, branch: b }) });
    const result = await res.json().catch(() => ({}));
    if (!res.ok || result.ok === false) { alert('Employee was not deleted in Supabase.'); return; }
    setEmployees((prev) => prev.filter((row) => row.id !== e.id));
  };

  const handleEmployeeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const XLSX = await import('xlsx');
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    const b = branch || currentBranch() || 'unknown';
    let saved = 0;
    for (const row of rows as any[]) {
      const emp = {
        id: `${b}-${row.Name || row.name || Date.now()}`,
        branch: b,
        name: row.Name || row.name || '',
        position: row.Position || row.position || '',
        phone: row.Contact || row.phone || '',
        email: row.Email || row.email || '',
        address: row.Address || '',
        birthdate: row.Birthdate || '',
        started: row.Started || '',
        rateType: row['Rate Type'] || row.rateType || 'daily',
        dailyRate: Number(row['Daily Rate'] || row.dailyRate || 0),
        payout: row.Payout || row.payout || 'weekly',
        payoutType: row['Payout Type'] || row.payoutType || 'Cash',
        accountNumber: row['Account No'] || row.accountNumber || '',
        sssAmount: Number(row.SSS || 0),
        philhealthAmount: Number(row.PhilHealth || 0),
        pagibigAmount: Number(row.PAGIBIG || 0),
      };
      try {
        await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table: 'employee_profiles', row: emp }),
        });
        saved++;
      } catch {}
    }
    alert(`Uploaded ${saved} of ${rows.length} employees.`);
    e.target.value = '';
  };

  const handleSalaryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const XLSX = await import('xlsx');
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data);
    const sheet = wb.SheetNames.includes('Salary History') ? wb.Sheets['Salary History'] : wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);
    const b = branch || currentBranch() || 'unknown';
    let saved = 0;
    for (const row of rows as any[]) {
      const salary = {
        id: `${b}-${row.Employee || row.employeeName}-${row.Period || row['Transaction No'] || Date.now()}`,
        branch: b,
        employeeName: row.Employee || row.employeeName || '',
        period: row.Period || row.period || '',
        toDate: row['To Date'] || '',
        daysPresent: Number(row['Days Present'] || 0),
        dailyRate: Number(row['Daily Rate'] || 0),
        basic: Number(row['Basic Pay'] || 0),
        net: Number(row['Total Payout'] || row.net || 0),
        payoutType: row['Payout Type'] || '',
        accountNumber: row['Account No'] || '',
        referenceNo: row['Ref No'] || '',
        transactionNo: row['Transaction No'] || '',
      };
      try {
        await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table: 'employee_salaries', row: salary }),
        });
        saved++;
      } catch {}
    }
    alert(`Uploaded ${saved} of ${rows.length} salary records.`);
    e.target.value = '';
  };

  const downloadAllEmployees = async () => {
    const b = branch || currentBranch() || '';
    const [profilesRes, salariesRes] = await Promise.all([
      fetch(`/api/records?table=employee_profiles&branch=${b}`, { cache: 'no-store' }),
      fetch(`/api/records?table=employee_salaries&branch=${b}`, { cache: 'no-store' }),
    ]);
    const profiles = await profilesRes.json().catch(() => []);
    const salaries = await salariesRes.json().catch(() => []);
    const profileList = Array.isArray(profiles) ? profiles : [];
    const salaryList = Array.isArray(salaries) ? salaries : [];
    if (!profileList.length && !salaryList.length) return alert('No employee records found.');
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    if (profileList.length) {
      const profileData = profileList.map((e: any) => ({
        Name: e.name || '',
        Position: e.position || '',
        Contact: e.phone || e.contact || '',
        Email: e.email || '',
        Address: e.address || '',
        Birthdate: e.birthdate || '',
        Started: e.started || '',
        'Rate Type': e.rateType || '',
        'Daily Rate': e.dailyRate || '',
        Payout: e.payout || '',
        'Payout Type': e.payoutType || '',
        'Account No': e.accountNumber || '',
        SSS: e.sssAmount || '',
        PhilHealth: e.philhealthAmount || '',
        PAGIBIG: e.pagibigAmount || '',
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(profileData), 'Employees');
    }
    if (salaryList.length) {
      const salaryData = salaryList.map((s: any) => ({
        Employee: s.employeeName || s.name || '',
        Period: s.period || s.periodDate || s.period_date || s.fromDate || '',
        'To Date': s.toDate || '',
        'Days Present': s.daysPresent || s.days || '',
        'Daily Rate': s.dailyRate || '',
        'Basic Pay': s.basic || s.basicPay || s.basic_pay || '',
        'Total Payout': s.net || s.totalPayout || s.total_payout || s.payoutAmount || 0,
        'Payout Type': s.payoutType || '',
        'Account No': s.accountNumber || '',
        'Ref No': s.referenceNo || s.refNo || '',
        'Transaction No': s.transactionNo || '',
        Branch: s.branch || b,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salaryData), 'Salary History');
    }
    XLSX.writeFile(wb, `employees-and-salaries-${b}.xlsx`);
  };

  const downloadList = async () => {
    const XLSX = await import('xlsx');
    const salaries = await fetch(`/api/records?table=employee_salaries&branch=${branch}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => []);
    const latest = new Map<string, any>();
    (Array.isArray(salaries) ? salaries : []).forEach((row: any) => {
      const key = String(row.employeeName || '').toLowerCase();
      if (!latest.has(key)) latest.set(key, row);
    });
    const order = ['Gcash', 'Gotym', 'Bank Transfer', 'Cash'];
    const rows = employees.map((e) => {
      const saved = latest.get(String(e.name || '').toLowerCase());
      const net = Number(saved?.net || compute(e).net || 0);
      return { group: e.payoutType || 'Cash', 'Employee Name': e.name, Position: e.position || '', 'Account No of Payout': e.accountNumber || '', 'Net Total of Payout': net };
    }).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a['Employee Name'].localeCompare(b['Employee Name']));
    const data = rows.map((r) => ({ Group: r.group, 'Employee Name': r['Employee Name'], Position: r.Position, 'Account No of Payout': r['Account No of Payout'], 'Net Total of Payout': r['Net Total of Payout'] }));
    const sheet = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Salary Summary');
    XLSX.writeFile(wb, `salary-summary-${branch}.xlsx`);
  };

  const periodEmployees = employees.filter((e) => e.payout === (new Date(`${periodDate}T00:00:00`).getDate() <= 15 || new Date(`${periodDate}T00:00:00`).getDate() > 15 ? e.payout : e.payout));
  const weekly = periodEmployees.filter((e) => e.payout === 'weekly');
  const semi = periodEmployees.filter((e) => e.payout === 'semi');

  const getExtra = (id: string) => extra[id] || { incentive: 0, undertime: 0, overtime: 0, regularHoliday: 0, specialHoliday: 0, halfDays: 0, absent: 0, restDays: 0, sssLoan: 0, pagibigLoan: 0, companyLoan: 0, shortage: 0, uniform: 0, tools: 0 };
  const setOne = (id: string, field: string, value: number) => setExtra((prev) => ({ ...prev, [id]: { ...getExtra(id), [field]: value } }));

  const compute = (e: Employee) => {
    const x = getExtra(e.id);
    const fullDays = Number(days[e.id] ?? (e.payout === 'weekly' ? 6 : 13));
    const halfDays = Number(x.halfDays || 0);
    const worked = fullDays + halfDays * 0.5;
    const rate = Number(e.dailyRate || 0);
    const hourly = (e.rateType === 'monthly' ? rate / 26 : rate) / 8;
    const dayRate = e.rateType === 'monthly' ? rate / 26 : rate;
    const base = e.rateType === 'monthly' ? (e.payout === 'weekly' ? rate / 4 : rate / 2) : dayRate * worked;
    const undertimePay = hourly * Number(x.undertime || 0);
    const overtimePay = hourly * 1.25 * Number(x.overtime || 0);
    const restDayPay = dayRate * 0.3 * Number(x.restDays || 0);
    const regularHolidayPay = dayRate * 0.3 * Number(x.regularHoliday || 0);
    const specialHolidayPay = dayRate * Number(x.specialHoliday || 0);
    const gross = base + Number(e.dailyAllowance || 0) * worked + Number(x.incentive || 0) + overtimePay + restDayPay + regularHolidayPay + specialHolidayPay;
    const advance = Math.min(Number(advances[e.id] || 0), Number(e.cashAdvanceTotal || advances[e.id] || 0) || Number(advances[e.id] || 0));
    const totalAdvance = Number(e.cashAdvanceTotal || advance);
    const remaining = Math.max(0, totalAdvance - advance);
    const sss = Number(e.sssAmount || 0);
    const phil = Number(e.philhealthAmount || 0);
    const pagibig = Number(e.pagibigAmount || 0);
    const other = Number(x.sssLoan || 0) + Number(x.pagibigLoan || 0) + Number(x.companyLoan || 0) + Number(x.shortage || 0) + Number(x.uniform || 0) + Number(x.tools || 0);
    return { worked, halfDays, absent: Number(x.absent || 0), gross, advance, totalAdvance, remaining, sss, phil, pagibig, undertimePay, overtimePay, restDayPay, regularHolidayPay, specialHolidayPay, incentive: Number(x.incentive || 0), other, net: gross - undertimePay - advance - sss - phil - pagibig - other };
  };

  const savePayroll = async () => {
    const rows = employees.map((e) => ({ id: `${branch}-${e.id}-${periodDate}`, branch, periodDate, employeeName: e.name, payout: e.payout, ...compute(e) }));
    await Promise.all(rows.map((row) => fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'salary', row }) })));
    alert(`Saved ${rows.length} salary records to Supabase for ${NAMES[branch] || branch}.`);
  };

  const postExpense = async () => {
    const total = employees.reduce((n, e) => n + compute(e).net, 0);
    await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'expenses', row: { id: `salary-${branch}-${periodDate}`, branch, date: periodDate, category: 'Salaries and Wages', payee: 'Employees', amount: total, note: `Salary ${periodDate}` } }) });
    alert(`Posted ${money(total)} to Company Expense.`);
  };

  const printSlip = (e: Employee) => {
    const c = compute(e);
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><body style="font-family:Arial;width:420px"><h2>${e.name}</h2><div>${e.payout === 'weekly' ? weekHeader(periodDate) : semiHeader(periodDate)}</div><p>Days ${c.worked} · Half days ${c.halfDays} · Absent ${c.absent}</p><p>Gross ${money(c.gross)}</p><p>Undertime ${money(c.undertimePay)} · OT ${money(c.overtimePay)} · Rest day ${money(c.restDayPay)}</p><p>SSS ${money(c.sss)} · PhilHealth ${money(c.phil)} · PAGIBIG ${money(c.pagibig)}</p><p>Loans and other ${money(c.other)} · Advance ${money(c.advance)}</p><h3>Net ${money(c.net)}</h3><p>Remaining cash advance ${money(c.remaining)}</p></body></html>`);
    w.print();
  };

  return (
    <div className="p-4 overflow-x-auto">
      <div className="flex items-center gap-3 mb-2">
        {logo ? <img src={logo} alt="Logo" className="w-14 h-14 object-contain" /> : null}
        <div>
          <h1 className="text-xl md:text-2xl font-black tracking-wide text-[#1e3a8a]">AUTO PARTS INVENTORY SYSTEM</h1>
          <div className="text-yellow-600 font-bold">Create Employee Salary</div>
        </div>
      </div>
      <div className="text-xs text-gray-500 mb-4">{NAMES[branch] || branch}</div>
      <button onClick={() => setShowAdd(true)} className="bg-blue-700 text-white px-4 py-2 rounded-lg text-sm mb-4 font-bold">Add Employee</button>
      <button onClick={() => {
        if (!selectedId) { alert('Click an employee name first, then Create Salary.'); return; }
        const e = employees.find(x => x.id === selectedId);
        if (!e) return;
        const b = (branch || currentBranch() || '').toLowerCase();
        sessionStorage.setItem(`salary-ok-${b}`, '1');
        sessionStorage.setItem(`employee-${e.id}`, JSON.stringify({ ...e, photo: '' }));
        window.location.href = `/employee-profile?id=${e.id}`;
      }} className="bg-green-700 text-white px-4 py-2 rounded-lg text-sm mb-4 ml-2 font-bold">Create Salary</button>
      <button onClick={() => setShowList(true)} className="bg-teal-600 text-white px-4 py-2 rounded-lg text-sm mb-4 ml-2 font-bold">Show Employee List</button>

      <div className="relative mb-4">
        <input className="border rounded-lg px-3 py-2 w-full max-w-md" placeholder="Search employee name" value={searchName} onChange={(e) => { setSearchName(e.target.value); setShowSuggest(true); }} onFocus={() => setShowSuggest(true)} onBlur={() => setTimeout(() => setShowSuggest(false), 200)} />
        {showSuggest && searchName.trim() && (
          <div className="absolute z-10 bg-white border rounded-lg shadow mt-1 w-full max-w-2xl max-h-64 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-100 sticky top-0">
                <tr>
                  <th className="p-1 text-left">Date Hired</th>
                  <th className="p-1 text-left">Name</th>
                  <th className="p-1 text-left">Position</th>
                  <th className="p-1 text-left">Years of Service</th>
                  <th className="p-1 text-left">Contact</th>
                  <th className="p-1 text-left">Birthday</th>
                  <th className="p-1 text-left">Emergency Contact</th>
                  <th className="p-1 text-left">Emergency No.</th>
                  <th className="p-1"></th>
                </tr>
              </thead>
              <tbody>
                {employees.filter(e => e.name.toLowerCase().includes(searchName.toLowerCase())).slice(0, 10).map(e => (
                  <tr key={e.id} onMouseDown={() => { setSelectedId(e.id); setSearchName(e.name); setShowSuggest(false); setShowList(true); }} className="border-t hover:bg-blue-50 cursor-pointer">
                    <td className="p-1">{formatDate(e.started)}</td>
                    <td className="p-1 font-medium">{e.name}</td>
                    <td className="p-1">{e.position || '—'}</td>
                    <td className="p-1">{yearsOfService(e.started)}</td>
                    <td className="p-1">{e.phone || '—'}</td>
                    <td className="p-1">{formatDate(e.birthdate)}</td>
                    <td className="p-1">{e.emergencyName || '—'}</td>
                    <td className="p-1">{e.emergencyPhone || '—'}</td>
                    <td className="p-1 text-right whitespace-nowrap"><button onMouseDown={(ev) => { ev.stopPropagation(); editEmployee(e); }} className="text-blue-700 text-xs mr-2">Edit</button><button onMouseDown={(ev) => { ev.stopPropagation(); deleteEmployee(e); }} className="text-red-600 font-bold text-xs">X</button></td>
                  </tr>
                ))}
                {employees.filter(e => e.name.toLowerCase().includes(searchName.toLowerCase())).length === 0 && <tr><td colSpan={9} className="p-2 text-gray-400">No match</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>



      {showList && (
        <div className="bg-white rounded-xl shadow overflow-x-auto mb-4">
          <table className="w-full text-sm">
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="p-2 text-left">Date Hired</th>
                <th className="p-2 text-left">Employee Name</th>
                <th className="p-2 text-left">Position</th>
                <th className="p-2 text-left">Years of Service</th>
                <th className="p-2 text-left">Contact Number</th>
                <th className="p-2 text-left">Birthday</th>
                <th className="p-2 text-left">Contact in case of Emergency</th>
                <th className="p-2 text-left">Emergency Contact Number</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {employees.filter(e => !searchName || e.name.toLowerCase().includes(searchName.toLowerCase())).map((e) => (
                <tr key={e.id} onClick={() => setSelectedId(e.id)} className={`border-t cursor-pointer ${selectedId === e.id ? 'bg-blue-100' : 'hover:bg-blue-50'}`}>
                  <td className="p-2">{formatDate(e.started)}</td>
                  <td className="p-2 font-medium">{e.name}</td>
                  <td className="p-2">{e.position || '—'}</td>
                  <td className="p-2">{yearsOfService(e.started)}</td>
                  <td className="p-2">{e.phone || '—'}</td>
                  <td className="p-2">{formatDate(e.birthdate)}</td>
                  <td className="p-2">{e.emergencyName || '—'}</td>
                  <td className="p-2">{e.emergencyPhone || '—'}</td>
                  <td className="p-2 text-right whitespace-nowrap"><button onClick={(ev) => { ev.stopPropagation(); editEmployee(e); }} className="text-blue-700 mr-3">Edit</button><button onClick={(ev) => { ev.stopPropagation(); deleteEmployee(e); }} className="text-red-600 font-bold">X</button></td>
                </tr>
              ))}
              {employees.length === 0 && <tr><td colSpan={9} className="p-4 text-center text-gray-400">No employees</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {showAdd && <div className="bg-white rounded-xl shadow p-6 mb-4">
        <button onClick={() => setShowAdd(false)} className="text-sm text-blue-600 mb-3">← Back to Employee Dashboard</button>
        <div className="text-center mb-5">
          <h2 className="text-2xl font-black text-[#1e3a8a]">AUTO PARTS INVENTORY SYSTEM</h2>
          <div className="text-yellow-600 font-bold text-lg">Create Employee Salary</div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="text-sm">Surname<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} /></label>
          <label className="text-sm">Given Name<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.givenName} onChange={(e) => setForm({ ...form, givenName: e.target.value })} /></label>
          <label className="text-sm">Middle Name<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.middleName} onChange={(e) => setForm({ ...form, middleName: e.target.value })} /></label>
          <label className="text-sm">Position<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} /></label>
          <label className="text-sm">Date of Employment<input type="date" className="h-10 w-full rounded-lg border px-3 mt-1" value={form.started} onChange={(e) => setForm({ ...form, started: e.target.value })} /></label>
          <label className="text-sm">Contact Number<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label className="text-sm">Home Province Address<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
          <label className="text-sm">Current Address<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.currentAddress} onChange={(e) => setForm({ ...form, currentAddress: e.target.value })} /></label>
          <label className="text-sm">Birthdate<input type="date" className="h-10 w-full rounded-lg border px-3 mt-1" value={form.birthdate} onChange={(e) => setForm({ ...form, birthdate: e.target.value })} /></label>
          <label className="text-sm">Salary Type<select className="h-10 w-full rounded-lg border px-3 mt-1" value={form.rateType} onChange={(e) => setForm({ ...form, rateType: e.target.value })}><option value="monthly">Monthly</option><option value="daily">Daily</option></select></label>
          <label className="text-sm">Monthly Rate / Daily Rate<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.dailyRate} onChange={(e) => setForm({ ...form, dailyRate: e.target.value })} /></label>
          <label className="text-sm">Email Address<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="text-sm">Weekly Payout<select className="h-10 w-full rounded-lg border px-3 mt-1" value={form.payout} onChange={(e) => setForm({ ...form, payout: e.target.value })}><option value="weekly">Weekly</option><option value="semi">15th and 30th</option></select></label>
          <label className="text-sm">Payout Type<select className="h-10 w-full rounded-lg border px-3 mt-1" value={form.payoutType} onChange={(e) => setForm({ ...form, payoutType: e.target.value })}><option value="">Select</option><option>Cash</option><option>Gcash</option><option>Gotym</option><option>Bank Transfer</option></select></label>
          <label className="text-sm">Payout Account No<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} /></label>
          <label className="text-sm">Daily Allowance<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.dailyAllowance} onChange={(e) => setForm({ ...form, dailyAllowance: e.target.value })} /></label>
        </div>
        <div className="border rounded-xl p-4 mt-5">
          <h2 className="font-bold mb-3">Deductibles</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <label className="text-sm">SSS No.<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.sssNo} onChange={(e) => setForm({ ...form, sssNo: e.target.value })} /></label>
            <label className="text-sm">SSS Deduction Amount<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.sssAmount} onChange={(e) => setForm({ ...form, sssAmount: e.target.value })} /></label>
            <label className="text-sm">Philhealth No.<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.philhealthNo} onChange={(e) => setForm({ ...form, philhealthNo: e.target.value })} /></label>
            <label className="text-sm">Philhealth Deduction Amount<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.philhealthAmount} onChange={(e) => setForm({ ...form, philhealthAmount: e.target.value })} /></label>
            <label className="text-sm">PAGIBIG No.<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.pagibigNo} onChange={(e) => setForm({ ...form, pagibigNo: e.target.value })} /></label>
            <label className="text-sm">PAGIBIG Deduction Amount<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.pagibigAmount} onChange={(e) => setForm({ ...form, pagibigAmount: e.target.value })} /></label>
          </div>
        </div>
        <div className="border rounded-xl p-4 mt-4">
          <h2 className="font-bold mb-3">In case of Emergency</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="text-sm">Contact Person<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.emergencyName} onChange={(e) => setForm({ ...form, emergencyName: e.target.value })} /></label>
            <label className="text-sm">Relationship<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.emergencyRelationship} onChange={(e) => setForm({ ...form, emergencyRelationship: e.target.value })} /></label>
            <label className="text-sm">Contact Number<input className="h-10 w-full rounded-lg border px-3 mt-1" value={form.emergencyPhone} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} /></label>
          </div>
        </div>
        <div className="flex justify-center gap-3 mt-5">
          <label className="bg-blue-600 text-white rounded-lg px-6 py-3 cursor-pointer">Upload Photo<input type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} /></label>
          <button onClick={saveEmployee} className="bg-blue-700 text-white rounded-lg px-8 py-3 font-bold">{editingId ? 'UPDATE EMPLOYEE' : '+ ADD EMPLOYEE'}</button>
        </div>
      </div>}


    </div>
  );
}
