'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function NewSalaryDashboard() {
  const router = useRouter();
  const [employees, setEmployees] = useState<any[]>([]);
  const [branch, setBranch] = useState('');
  const [password, setPassword] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const id = (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || '').toLowerCase();
    setBranch(id);
    if (sessionStorage.getItem(`new-salary-ok-${id}`) === '1') {
      setUnlocked(true);
      loadEmployees(id);
    }
  }, []);

  const loadEmployees = async (b: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/records?table=employee_profiles&branch=${b}`, { cache: 'no-store' });
      const rows = await res.json();
      setEmployees((Array.isArray(rows) ? rows : []).filter((e: any) => e.name && e.status !== 'terminated'));
    } catch {}
    setLoading(false);
  };

  const login = () => {
    if (password === 'anlupit') {
      sessionStorage.setItem(`new-salary-ok-${branch}`, '1');
      setUnlocked(true);
      loadEmployees(branch);
    } else {
      alert('Wrong password');
    }
  };

  if (!branch) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-xl shadow-lg text-center">
          <h1 className="text-xl font-bold mb-2">NEW SALARY SYSTEM</h1>
          <p className="text-gray-600">Please log in to a branch first, then open this page.</p>
          <a href="/" className="inline-block mt-4 bg-blue-700 text-white px-4 py-2 rounded">Go to Login</a>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-xl shadow-lg w-96">
          <h1 className="text-2xl font-bold text-center mb-4 text-blue-800">NEW SALARY SYSTEM</h1>
          <p className="text-center text-sm text-gray-600 mb-6">Enter password to access</p>
          <input type="password" className="w-full border rounded px-3 py-2 mb-4" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && login()} />
          <button onClick={login} className="w-full bg-blue-700 text-white py-2 rounded font-bold">Enter</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-6xl mx-auto">
        <div className="bg-gradient-to-r from-blue-700 to-purple-700 text-white p-6 rounded-xl mb-6 text-center">
          <h1 className="text-3xl font-bold">NEW SALARY SYSTEM</h1>
          <p className="text-lg">Philippine Government Compliant • SSS • PhilHealth • PAG-IBIG</p>
          <p className="text-sm mt-1">Branch: {branch.toUpperCase()}</p>
        </div>

        <div className="flex gap-3 mb-6">
          <button onClick={() => router.push('/new-salary/add')} className="bg-green-600 text-white px-6 py-3 rounded-lg font-bold">+ Add Employee</button>
          <button onClick={() => router.push('/new-salary/payout-summary')} className="bg-indigo-600 text-white px-6 py-3 rounded-lg font-bold">Payout Summary</button>
          <button onClick={() => router.push('/new-salary/13th-month')} className="bg-orange-600 text-white px-6 py-3 rounded-lg font-bold">13th Month</button>
        </div>

        <div className="bg-white rounded-xl shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-blue-800 text-white">
              <tr>
                <th className="p-3 text-left">Name</th>
                <th className="p-3 text-left">Position</th>
                <th className="p-3 text-left">Salary Type</th>
                <th className="p-3 text-right">Rate</th>
                <th className="p-3 text-left">Payout</th>
                <th className="p-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan={6} className="p-8 text-center">Loading...</td></tr> :
               employees.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-gray-500">No employees yet. Click Add Employee.</td></tr> :
               employees.map((e) => (
                <tr key={e.id} className="border-t hover:bg-blue-50">
                  <td className="p-3 font-medium">{e.name}</td>
                  <td className="p-3">{e.position}</td>
                  <td className="p-3">{e.salaryType || 'Daily'}</td>
                  <td className="p-3 text-right">₱{Number(e.rate || 0).toLocaleString()}</td>
                  <td className="p-3">{e.payoutType || '-'}</td>
                  <td className="p-3 text-center">
                    <button onClick={() => router.push(`/new-salary/profile?id=${e.id}`)} className="bg-blue-600 text-white px-3 py-1 rounded text-xs font-bold">View / Create Salary</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
