'use client';

import { useEffect, useState } from 'react';
import { currentBranch } from '../../lib/branchData';

const money = (n: number) => `₱${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ShopeeDashboard() {
  const [branch, setBranch] = useState('');
  const [sales, setSales] = useState<any[]>([]);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  useEffect(() => {
    const b = currentBranch() || '';
    setBranch(b);
    fetch(`/api/records?table=shopee_sales&branch=${b}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((list) => setSales(Array.isArray(list) ? list : []))
      .catch(() => setSales([]));
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const incomeOf = (s: any) => Number(s.estimatedIncome ?? s.total ?? 0);
  const orderMonth = (s: any) => String(s.createdAt || s.date || '').slice(0, 7);
  const orderDay = (s: any) => String(s.createdAt || s.date || '').slice(0, 10);
  const returnMonth = (s: any) => String(s.returnedDate || s.returnedAt || '').slice(0, 7);

  const monthOrders = sales.filter((s) => orderMonth(s) === month);
  const monthIncome = monthOrders.filter((s) => !s.returned).reduce((n, s) => n + incomeOf(s), 0);
  const todayIncome = sales.filter((s) => orderDay(s) === today && !s.returned).reduce((n, s) => n + incomeOf(s), 0);
  const monthReturns = sales.filter((s) => s.returned && (returnMonth(s) === month || orderMonth(s) === month));
  const returnsTotal = monthReturns.reduce((n, s) => n + Number(s.returnedAmount || incomeOf(s) || 0), 0);

  return (
    <div className="p-4 bg-gray-50 min-h-screen">
      <div className="rounded-xl px-4 py-3 mb-4 text-white" style={{ background: 'linear-gradient(135deg, #ee4d2d, #ff6a00)' }}>
        <div className="text-xs opacity-80">{(branch || '').toUpperCase()}</div>
        <h1 className="text-2xl font-black">Shopee Dashboard</h1>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <a href="/shopee-sale" className="bg-orange-600 hover:bg-orange-700 text-white rounded-lg px-5 py-3 font-bold shadow">Shopee Sale</a>
        <a href="/shopee-return" className="bg-amber-500 hover:bg-amber-600 text-white rounded-lg px-5 py-3 font-bold shadow">Shopee Return</a>
        <div className="ml-auto">
          <label className="text-xs text-gray-500 block">Month</label>
          <input type="month" className="border rounded px-3 py-2" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        <div className="bg-white rounded-xl p-4 shadow">
          <div className="text-sm text-gray-500">Daily Estimated Income</div>
          <div className="text-2xl font-black text-green-700">{money(todayIncome)}</div>
          <div className="text-xs text-gray-400">{today}</div>
        </div>
        <div className="bg-white rounded-xl p-4 shadow">
          <div className="text-sm text-gray-500">Total Estimated Income (Month)</div>
          <div className="text-2xl font-black text-blue-700">{money(monthIncome)}</div>
          <div className="text-xs text-gray-400">{month} · returned orders excluded</div>
        </div>
        <div className="bg-white rounded-xl p-4 shadow">
          <div className="text-sm text-gray-500">Total Returns (Month)</div>
          <div className="text-2xl font-black text-red-600">{money(returnsTotal)}</div>
          <div className="text-xs text-gray-400">{monthReturns.length} order{monthReturns.length === 1 ? '' : 's'}</div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-orange-600 text-white">
            <tr>
              <th className="p-2 text-left">Date</th>
              <th className="p-2 text-left">Order No.</th>
              <th className="p-2 text-left">Customer</th>
              <th className="p-2 text-left">Courier</th>
              <th className="p-2 text-right">Est. Income</th>
              <th className="p-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {monthOrders.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="p-2">{orderDay(s)}</td>
                <td className="p-2 font-bold">{s.orderNo}</td>
                <td className="p-2">{s.customerName}</td>
                <td className="p-2">{s.courier || '—'}</td>
                <td className="p-2 text-right">{money(incomeOf(s))}</td>
                <td className="p-2 text-center">{s.returned ? <span className="text-red-600 font-bold">Returned</span> : <span className="text-green-700">Sold</span>}</td>
              </tr>
            ))}
            {monthOrders.length === 0 && <tr><td colSpan={6} className="p-4 text-gray-400 text-center">No Shopee orders this month.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
