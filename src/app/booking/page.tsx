'use client';

import { useState } from 'react';

const BRANCH = 'anlurich';

const PMS = [
  { name: 'Change Oil', price: 500 },
  { name: 'Brake Cleaning and Re-adjustment', price: 800 },
  { name: 'Coolant Flushing', price: 300 },
  { name: 'Brake and Clutch Fluid Flushing', price: 300 },
  { name: 'Spark Plug Change and Throttle Cleaning', price: 400 },
  { name: 'Fuel Filter Change', price: 500 },
  { name: 'Transmission Oil Change', price: 450 },
  { name: 'Differential Gear Oil Change', price: 450 },
];
const slotsFor = (date: string) => {
  const day = date ? new Date(date + 'T00:00:00').getDay() : 1;
  const morning = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00'];
  if (day === 0) return morning;
  return [...morning, '11:30', '12:00', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30'];
};
const OTHER = ['Engine Diagnose', 'Underchasis Repair', 'Aircon Repair', 'Transmission Service'];

export default function BookingPage() {
  const [form, setForm] = useState({
    customerName: '', phone: '', plateNo: '', vehicle: '', branch: 'anlurich',
    date: '', time: '09:00', notes: '',
  });
  const [pms, setPms] = useState(false);
  const [pmsItems, setPmsItems] = useState<string[]>([]);
  const [other, setOther] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState('');
  const [pickBranch, setPickBranch] = useState(true);
  const [chosen, setChosen] = useState('');

  const set = (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value }));
  const toggle = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };
  const pmsTotal = PMS.filter((item) => pmsItems.includes(item.name)).reduce((sum, item) => sum + item.price, 0);

  const save = async () => {
    if (!form.customerName.trim() || !form.phone.trim() || !form.date) return alert('Name, phone, and date are required.');
    if (!pms && other.length === 0) return alert('Select a service.');
    setSaving(true);
    const service = [
      pms ? `PMS: ${pmsItems.join(', ') || 'No item selected'}` : '',
      ...other,
    ].filter(Boolean).join(' | ');
    const row = { ...form, branch: chosen || 'anlurich', service, pms, pmsItems, other, pmsTotal, id: Date.now().toString(), status: 'Pending', createdAt: new Date().toISOString() };
    const res = await fetch('/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(row) });
    const body = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok || body.ok === false) return alert(body.error || 'Booking was not saved.');
    setDone(body.id);
  };

  if (done) return (
    <div className="min-h-screen p-4" style={{ background: '#f4f6fb' }}>
      <div className="max-w-lg mx-auto bg-white rounded-xl shadow p-6 text-center mt-10">
        <img src="/logo.png" alt="Anlurich" className="h-16 mx-auto object-contain" />
        <h1 className="text-2xl font-black mt-3" style={{ color: '#002366' }}>Booking Received</h1>
        <p className="mt-2">Reference No. {done}</p>
        <p className="text-gray-600 mt-2">We will confirm your service schedule by phone.</p>
        <button onClick={() => { setDone(''); setForm({ ...form, notes: '' }); }} className="mt-4 bg-blue-700 text-white px-5 py-2 rounded-lg">Book Another</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen fixed inset-0 overflow-auto z-[150]" style={{ background: '#f4f6fb' }}>
      {pickBranch && (
        <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-sm text-center">
            <div className="font-bold text-lg mb-3">Where do you want to book?</div>
            <button onClick={() => { setChosen('anlurich'); setPickBranch(false); }} className="w-full bg-blue-900 text-white py-3 rounded-lg mb-2">Anlurich OPC (SILANG CAVITE) near SM NUVALI</button>
            <button onClick={() => { setChosen('avenders'); setPickBranch(false); }} className="w-full bg-orange-600 text-white py-3 rounded-lg">Avenders Auto Parts (Sta. Rosa Balibago) near Enchanted Kingdom</button>
          </div>
        </div>
      )}
      <div className="min-h-screen">
        <header className="px-4 py-4 text-center" style={{ background: 'linear-gradient(90deg,#bfdbfe,#ddd6fe)' }}>
          <h1 className="text-2xl font-black text-blue-900">Service Repair Booking</h1>
          <div className="h-1 w-16 bg-yellow-400 mx-auto mt-2" />
        </header>
        <div className="grid md:grid-cols-2 max-w-6xl mx-auto p-4 gap-4">
        <div className="p-5 bg-white rounded-2xl shadow border border-gray-200 flex flex-col gap-3">
          <label className="text-sm font-medium">Customer Name<input className="border rounded px-3 py-2 w-full mt-1" value={form.customerName} onChange={(e) => set('customerName', e.target.value)} /></label>
          <label className="text-sm font-medium">Contact Number<input className="border rounded px-3 py-2 w-full mt-1" value={form.phone} onChange={(e) => set('phone', e.target.value)} /></label>
          <label className="text-sm font-medium">Plate No.<input className="border rounded px-3 py-2 w-full mt-1" value={form.plateNo} onChange={(e) => set('plateNo', e.target.value)} /></label>
          <label className="text-sm font-medium">Vehicle<input className="border rounded px-3 py-2 w-full mt-1" placeholder="Toyota Innova 2015" value={form.vehicle} onChange={(e) => set('vehicle', e.target.value)} /></label>
          <div className="text-sm font-bold text-blue-900">{chosen === 'avenders' ? 'Avenders Auto Parts — Sta. Rosa Balibago' : 'Anlurich OPC — Silang, Cavite'}</div>
          <div className="border rounded p-3">
            <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={pms} onChange={(e) => setPms(e.target.checked)} /> PMS Service Labor Cost</label>
            {pms && (
              <div className="mt-2 grid gap-1">
                {PMS.map((item) => (
                  <label key={item.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2"><input type="checkbox" checked={pmsItems.includes(item.name)} onChange={() => toggle(pmsItems, item.name, setPmsItems)} /> {item.name}</span>
                    <span>₱{item.price.toLocaleString()}.00</span>
                  </label>
                ))}
                <div className="text-right font-bold mt-1">PMS Labor Total ₱{pmsTotal.toLocaleString()}.00</div>
                <div className="text-xs text-gray-500 text-right">Labor only. Parts are not included.</div>
              </div>
            )}
          </div>
          {OTHER.map((item) => (
            <div key={item}>
              <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={other.includes(item)} onChange={() => toggle(other, item, setOther)} /> {item}</label>
              {other.includes(item) && <div className="text-sm text-green-700 ml-6">Free Check Up and Estimate</div>}
            </div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium">Date<input type="date" className="border rounded px-3 py-2 w-full mt-1" value={form.date} onChange={(e) => set('date', e.target.value)} /></label>
            <label className="text-sm font-medium">Time<input type="time" className="border rounded px-3 py-2 w-full mt-1" value={form.time} onChange={(e) => set('time', e.target.value)} /></label>
          </div>
          <label className="text-sm font-medium">Notes<textarea className="border rounded px-3 py-2 w-full mt-1" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></label>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <button onClick={() => (window.location.href = '/')} className="text-white py-3 rounded-xl font-bold" style={{ background: 'linear-gradient(90deg,#1e3a8a,#7c3aed)' }}>Back</button>
            <button onClick={save} disabled={saving} className="text-white py-3 rounded-xl font-bold disabled:opacity-50" style={{ background: 'linear-gradient(90deg,#1e3a8a,#7c3aed)' }}>{saving ? 'Saving...' : 'Book Service'}</button>
          </div>
        </div>
        <div className="min-h-[50vh] md:min-h-screen bg-white rounded-2xl shadow border border-gray-200">
          <img src="/mechanic.jpg" alt="Anlurich Mechanic" className="w-full h-full object-contain object-center" />
        </div>
        </div>
      </div>
    </div>
  );
}
