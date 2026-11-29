'use client';

import { useState } from 'react';

export default function ChatBox() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', message: '' });
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (!form.name.trim() || !form.message.trim()) return alert('Name and message are required.');
    const row = { ...form, id: Date.now().toString(), branch: 'anlurich', status: 'New', createdAt: new Date().toISOString() };
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'inquiries', row }) });
    if (!res.ok) return alert('Message was not sent. Please call the shop.');
    setSent(true);
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="fixed bottom-4 right-4 z-[180] bg-blue-900 text-white rounded-full px-4 py-3 shadow-lg font-bold">Chat Inquiry</button>
      {open && (
        <div className="fixed bottom-20 right-4 z-[190] w-80 bg-white rounded-xl shadow-xl p-4">
          <div className="font-bold mb-2">Ask Anlurich</div>
          {sent ? (
            <p className="text-sm text-green-700">Message sent. We will reply by phone.</p>
          ) : (
            <>
              <input className="border rounded px-3 py-2 w-full mb-2" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="border rounded px-3 py-2 w-full mb-2" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <textarea className="border rounded px-3 py-2 w-full mb-2" rows={3} placeholder="Your inquiry" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              <button onClick={send} className="w-full bg-blue-900 text-white py-2 rounded">Send</button>
            </>
          )}
          <button onClick={() => setOpen(false)} className="text-xs text-gray-500 mt-2">Close</button>
        </div>
      )}
    </>
  );
}
