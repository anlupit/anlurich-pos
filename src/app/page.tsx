'use client';

import { useState, useEffect } from 'react';
import { loadUsers } from '../lib/users';

const BUTTONS = [
  { id: 'anlurich', name: 'Anlurich OPC', location: 'Silang Cavite' },
  { id: 'avenders', name: 'Avenders', location: 'Sta.Rosa Laguna' },
  { id: 'dasma', name: 'Dasma Auto Parts', location: 'Dasma Cavite' },
  { id: 'lipa', name: 'Lipa Auto Parts', location: 'Lipa Batangas' },
  { id: 'sezan', name: 'Baliwag Auto Parts', location: 'Baliwag Bulacan' },
  { id: 'admin', name: 'Anlu Pit', location: 'Admin' },
];
const BRANCH_KEY = 'anlurich-branch';

export default function Home() {
  const [askKey, setAskKey] = useState(false);
  const [passkey, setPasskey] = useState('');
  const [keyError, setKeyError] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [loginFor, setLoginFor] = useState<string | null>(null);
  const [loginName, setLoginName] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const openSecret = () => {
    if (passkey.trim() !== '2026') return setKeyError('Wrong passkey');
    setAskKey(false);
    setShowOld(true);
  };

  const submitLogin = async () => {
    if (!loginFor) return;
    const users = await loadUsers();
    const ok = users.some((u) => u.branch === loginFor && u.name === loginName.trim() && u.password === loginPassword);
    if (ok) {
      localStorage.setItem(BRANCH_KEY, loginFor);
      sessionStorage.setItem('anlurich-auth', loginFor);
      window.location.href = loginFor === 'admin' ? '/admin' : `/branch/${loginFor}`;
      return;
    }
    setLoginError('Wrong login name or password');
  };

  if (showOld) return (
    <div className="min-h-screen p-4" style={{ background: '#f4f6fb' }}>
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl font-black text-center text-blue-900 mb-4">AUTO PARTS INVENTORY SYSTEM</h1>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {BUTTONS.map((b) => (
            <button key={b.id} onClick={() => { setLoginFor(b.id); setLoginName(''); setLoginPassword(''); setLoginError(''); }} className="bg-indigo-600 text-white rounded-xl py-4 font-bold">{b.name}</button>
          ))}
        </div>
        <button onClick={() => setShowOld(false)} className="mt-4 text-sm text-gray-500">Back</button>
      </div>
      {loginFor && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-sm">
            <h2 className="font-bold mb-3">{BUTTONS.find((b) => b.id === loginFor)?.name}</h2>
            <form onSubmit={(e) => { e.preventDefault(); submitLogin(); }}>
              <input className="w-full border rounded px-3 py-2 mb-2" placeholder="Login Name" value={loginName} onChange={(e) => setLoginName(e.target.value)} />
              <input type="password" className="w-full border rounded px-3 py-2 mb-2" placeholder="Password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} />
              {loginError && <p className="text-red-600 text-sm mb-2">{loginError}</p>}
              <div className="flex gap-3">
                <button type="button" onClick={() => setLoginFor(null)} className="flex-1 bg-gray-400 text-white py-2 rounded">Cancel</button>
                <button type="submit" className="flex-1 bg-blue-700 text-white py-2 rounded">Enter</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: '#f4f6fb' }}>
      <header className="bg-white px-6 py-4 flex items-center justify-between shadow-sm">
        <button onClick={() => { setAskKey(true); setPasskey(''); setKeyError(''); }} className="flex items-center gap-3">
          <img src="/logo.png" alt="Anlurich" className="h-14 object-contain" />
          <div className="text-left">
            <div className="text-2xl font-black text-blue-900">ANLURICH</div>
            <div className="text-xs tracking-widest text-gray-500">AUTO PARTS</div>
          </div>
        </button>
      </header>
      <main className="max-w-6xl mx-auto p-4 grid md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl shadow p-5 text-center">
          <h2 className="text-xl font-black text-blue-900">AUTOMOTIVE PARTS</h2>
          <div className="h-1 w-16 bg-yellow-400 mx-auto my-2" />
          <p className="text-sm text-gray-600 mb-4">Quality parts for every vehicle. Search by part name, OEM or vehicle model.</p>
          <button onClick={() => (window.location.href = '/product-catalog')} className="w-full bg-blue-900 text-white py-3 rounded-xl font-bold">SEARCH PARTS</button>
        </div>
        <div className="bg-white rounded-2xl shadow p-5 text-center">
          <h2 className="text-xl font-black text-blue-900">BOSCH POWER TOOLS</h2>
          <div className="h-1 w-16 bg-yellow-400 mx-auto my-2" />
          <p className="text-sm text-gray-600 mb-4">Professional tools for every job. Power, precision and reliability.</p>
          <button onClick={() => (window.location.href = '/bosch-catalog')} className="w-full bg-blue-900 text-white py-3 rounded-xl font-bold">BOSCH CATALOG</button>
        </div>
        <div className="bg-white rounded-2xl shadow p-5 text-center">
          <h2 className="text-xl font-black text-blue-900">AUTOMOTIVE REPAIR SERVICE</h2>
          <div className="h-1 w-16 bg-yellow-400 mx-auto my-2" />
          <p className="text-sm text-gray-600 mb-4">Expert service for your vehicle. Book an appointment today.</p>
          <button onClick={() => (window.location.href = '/booking')} className="w-full bg-blue-900 text-white py-3 rounded-xl font-bold">BOOK SERVICE</button>
        </div>
      </main>
      {askKey && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <form onSubmit={(e) => { e.preventDefault(); openSecret(); }} className="bg-white rounded-xl p-5 w-full max-w-xs">
            <div className="font-bold mb-2">Passkey</div>
            <input type="password" className="w-full border rounded px-3 py-2 mb-2" value={passkey} onChange={(e) => setPasskey(e.target.value)} autoFocus />
            {keyError && <p className="text-red-600 text-sm mb-2">{keyError}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setAskKey(false)} className="flex-1 bg-gray-400 text-white py-2 rounded">Cancel</button>
              <button type="submit" className="flex-1 bg-blue-900 text-white py-2 rounded">Enter</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
