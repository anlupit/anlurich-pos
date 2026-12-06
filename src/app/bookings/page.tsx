'use client';

import { useEffect, useMemo, useState } from 'react';
import { currentBranch } from '../../lib/branchData';

const MENUS = ['Today', 'This Week', 'Pending', 'Confirmed', 'Done', 'All Bookings'];

export default function BookingListPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [branch, setBranch] = useState('');
  const [menu, setMenu] = useState('Today');

  const load = async (id: string) => {
    const res = await fetch(`/api/bookings?branch=${encodeURIComponent(id)}`, { cache: 'no-store' });
    const data = await res.json().catch(() => []);
    setRows(Array.isArray(data) ? data : []);
  };

  useEffect(() => {
    const id = currentBranch() || 'anlurich';
    setBranch(id);
    load(id);
  }, []);

  const update = async (row: any, changes: any) => {
    await fetch('/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...row, ...changes }) });
    load(branch);
  };

  const today = new Date().toISOString().slice(0, 10);
  const weekEnd = new Date();
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekTo = weekEnd.toISOString().slice(0, 10);
  const shown = useMemo(() => rows.filter((r) => {
    if (menu === 'Today') return r.date === today;
    if (menu === 'This Week') return r.date >= today && r.date <= weekTo;
    if (menu === 'Pending') return r.status === 'Pending';
    if (menu === 'Confirmed') return r.status === 'Confirmed';
    if (menu === 'Done') return r.status === 'Done';
    return true;
  }), [rows, menu, today, weekTo]);

  const goDashboard = () => {
    const id = (localStorage.getItem('anlurich-branch') || branch || '').toLowerCase();
    window.location.href = id && id !== 'admin' ? `/branch/${id}` : '/';
  };

  return (
    <div className="min-h-screen flex" style={{ background: '#f4f6fb' }}>
      <aside className="w-52 bg-gradient-to-b from-blue-700 to-blue-500 text-white p-2 flex flex-col">
        <button onClick={goDashboard} className="bg-blue-900 rounded-lg px-3 py-3 text-left font-black mb-2">Main Page</button>
        <div className="text-center font-bold mb-2">Booking Schedule</div>
        {MENUS.map((item) => (
          <button key={item} onClick={() => setMenu(item)} className={`rounded-lg px-3 py-2 text-left mb-1 ${menu === item ? 'bg-white text-blue-800 font-bold' : 'bg-blue-800'}`}>{item}</button>
        ))}
        <button onClick={() => window.open('/booking', '_blank')} className="bg-green-600 rounded-lg px-3 py-2 text-left mt-2">Open Customer Link</button>
      </aside>
      <div className="flex-1 p-4 overflow-x-auto">
        <h1 className="text-xl font-bold text-yellow-600 mb-3">{menu}</h1>
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-teal-500 text-white">
              <tr>
                <th className="p-2 text-center">Date</th>
                <th className="p-2 text-center">Time</th>
                <th className="p-2 text-center">Customer</th>
                <th className="p-2 text-center">Phone</th>
                <th className="p-2 text-center">Plate</th>
                <th className="p-2 text-center">Service</th>
                <th className="p-2 text-center">Mechanic</th>
                <th className="p-2 text-center">Status</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-2 text-center">{r.date}</td>
                  <td className="p-2 text-center">{r.time}</td>
                  <td className="p-2 text-center">{r.customerName}</td>
                  <td className="p-2 text-center">{r.phone}</td>
                  <td className="p-2 text-center">{r.plateNo || '—'}</td>
                  <td className="p-2 text-center">{r.service}</td>
                  <td className="p-2 text-center">
                    <input className="border rounded px-2 py-1 w-28 text-center" defaultValue={r.mechanic || ''} onBlur={(e) => update(r, { mechanic: e.target.value })} />
                  </td>
                  <td className="p-2 text-center font-bold">{r.status}</td>
                  <td className="p-2 text-center">
                    <button onClick={() => update(r, { status: 'Confirmed' })} className="text-green-700 text-xs mr-2">Confirm</button>
                    <button onClick={() => update(r, { status: 'Done' })} className="text-blue-700 text-xs">Done</button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={9} className="p-4 text-center text-gray-400">No bookings in this list.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
