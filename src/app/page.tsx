'use client';

import { useState, useEffect } from 'react';
import { loadUsers } from '../lib/users';
import ChatBox from '../components/ChatBox';

const BUTTONS = [
  { id: 'anlurich', name: 'Anlurich OPC', location: 'Silang Cavite' },
  { id: 'avenders', name: 'Avenders', location: 'Sta.Rosa Laguna' },
  { id: 'dasma', name: 'Dasma Auto Parts', location: 'Dasma Cavite' },
  { id: 'lipa', name: 'Lipa Auto Parts', location: 'Lipa Batangas' },
  { id: 'sezan', name: 'Sezan', location: 'Baliwag Bulacan' },
  { id: 'admin', name: 'Anlu Pit', location: 'Admin' },
];

const EXTRA_BUTTONS = [
  { id: 'alstarosa', name: 'A & L Auto Parts', location: 'Sta. Rosa' },
  { id: 'timitsu', name: 'Timitsu', location: 'Baliwag' },
];
const ANNOUNCEMENTS_KEY = 'anlurich-announcements';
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
  const [announcements, setAnnouncements] = useState<{ id: string; text: string; author: string; date: string }[]>([]);
  const [bg, setBg] = useState('#f4f6fb');
  const [banner, setBanner] = useState('');
  const [logo, setLogo] = useState('');

  useEffect(() => {
    const loadAnnouncements = async () => {
      try {
        const res = await fetch('/api/data', { cache: 'no-store' });
        if (res.ok) {
          const rows: { key: string; value: string }[] = await res.json();
          const row = rows.find((r) => r.key === ANNOUNCEMENTS_KEY);
          if (row?.value) {
            setAnnouncements(JSON.parse(row.value));
            localStorage.setItem(ANNOUNCEMENTS_KEY, row.value);
            return;
          }
        }
      } catch {}
      const ann = localStorage.getItem(ANNOUNCEMENTS_KEY);
      if (ann) setAnnouncements(JSON.parse(ann));
    };
    loadAnnouncements();
    setBg(localStorage.getItem('anlurich-index-bg') || '#f4f6fb');
    setBanner(localStorage.getItem('anlurich-index-banner') || '/banner.jpg');
    setLogo(localStorage.getItem('anlurich-index-logo') || '/logo.png');
  }, []);

  const openSecret = () => {
    if (passkey.trim() !== '2026') return setKeyError('Wrong passkey');
    setAskKey(false);
    setShowOld(true);
  };

  const BRANCH_PASSKEYS: Record<string, string> = {
    anlurich: 'Apples!',
    dasma: 'Grapes!',
    lipa: 'Oranges!',
    sezan: 'Mangoes!',
    timitsu: 'Mangoes!',
    alstarosa: 'Lorie',
    avenders: 'Thor!',
    admin: 'Guitar88!',
  };

  const submitLogin = () => {
    if (!loginFor) return;
    const expected = BRANCH_PASSKEYS[loginFor];
    if (expected && loginPassword.trim() === expected) {
      localStorage.setItem(BRANCH_KEY, loginFor);
      sessionStorage.setItem('anlurich-auth', loginFor);
      window.location.href = loginFor === 'admin' ? '/admin' : `/branch/${loginFor}`;
      return;
    }
    setLoginError('Wrong passkey');
  };

  if (showOld) return (
    <div className="h-screen overflow-hidden text-gray-900" style={{ background: bg }}>
      <div className="h-full max-w-[1600px] mx-auto px-3 pt-2 pb-2 md:px-[15ch] md:pb-8 flex flex-col">
        <div className="flex items-center justify-center gap-2 md:gap-3 mb-2 md:mb-1">
          {logo ? <img src={logo} alt="Logo" className="w-12 h-12 md:w-[185px] md:h-[185px] object-contain bg-transparent" /> : null}
          <h1 className="text-sm leading-tight md:text-3xl font-black tracking-wide text-[#1e3a8a]">AUTO PARTS INVENTORY SYSTEM</h1>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 mb-2 justify-items-center">
          {BUTTONS.map((b) => (
            <button key={b.id} onClick={() => { setLoginFor(b.id); setLoginName(''); setLoginPassword(''); setLoginError(''); }} className="text-center w-full md:w-[85%]">
              <div className="h-12 md:h-12 bg-gradient-to-b from-[#7c6bff] to-[#6d5efc] text-white rounded-xl px-2 py-1 md:px-3 text-xs md:text-sm font-semibold shadow flex items-center justify-center text-center">{b.name}</div>
            </button>
          ))}
        </div>
        <div className="flex-1 rounded-xl overflow-hidden mb-2 shadow bg-white min-h-0">
          {banner ? <img src={banner} alt="Banner" className="w-full h-full object-cover object-center" /> : <div className="w-full h-full bg-gradient-to-r from-sky-200 via-blue-100 to-orange-200" />}
        </div>
        <div className="flex items-start gap-4 mb-2">
          <div className="flex gap-2">
            {EXTRA_BUTTONS.map((b) => (
              <button key={b.id} onClick={() => { setLoginFor(b.id); setLoginName(''); setLoginPassword(''); setLoginError(''); }} className="text-center">
                <div className="h-10 w-36 bg-gradient-to-b from-[#7c6bff] to-[#6d5efc] text-white rounded-xl px-2 py-1 text-xs font-semibold shadow flex items-center justify-center">{b.name}</div>
              </button>
            ))}
          </div>
          <div className="flex-1 text-sm font-semibold text-right">Powered & Designed by Anlu</div>
        </div>
        <div className="bg-white text-gray-900 rounded-xl shadow p-3 mb-2">
          <h2 className="font-semibold mb-1 text-base">Announcements</h2>
          {announcements.length === 0 ? (
            <p className="text-gray-400 text-base">No announcements</p>
          ) : announcements.slice(0, 1).map((a) => (
            <div key={a.id} className="text-base md:text-lg">
              <div className="font-medium text-blue-700">{a.author}</div>
              <div>{a.text}</div>
            </div>
          ))}
        </div>
      </div>
      {loginFor && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-sm">
            <h2 className="font-bold mb-1">Passkey</h2>
            <p className="text-sm text-gray-500 mb-3">{[...BUTTONS, ...EXTRA_BUTTONS].find((b) => b.id === loginFor)?.name}</p>
            <form onSubmit={(e) => { e.preventDefault(); submitLogin(); }}>
              <input type="password" className="w-full border rounded px-3 py-2 mb-2" placeholder="Passkey" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} autoFocus onKeyDown={(e) => { if (e.key === 'Enter') submitLogin(); }} />
              {loginError && <p className="text-red-600 text-sm mb-2">{loginError}</p>}
              <div className="flex gap-3">
                <button type="button" onClick={() => setLoginFor(null)} className="flex-1 bg-gray-400 text-white py-2 rounded">Cancel</button>
                <button type="submit" className="flex-1 bg-purple-600 text-white py-2 rounded">Enter</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: '#f4f6fb' }}>
      <header className="bg-white px-4 py-0 shadow-sm text-center">
        <button onClick={() => { setAskKey(true); setPasskey(''); setKeyError(''); }} className="block w-full">
          <img src="/letterhead.jpg" alt="Anlurich OPC" className="mx-auto object-contain" style={{ width: '42%', height: 'auto' }} />
        </button>
      </header>
      <main className="max-w-6xl mx-auto p-4 grid md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl shadow p-5 text-center flex flex-col">
          <h2 className="text-xl font-black text-blue-900">AUTOMOTIVE PARTS</h2>
          <div className="h-1 w-16 bg-yellow-400 mx-auto my-2" />
          <p className="text-base text-gray-700 mb-2">Quality parts for every vehicle. Search by part name, OEM or vehicle model.</p>
          <img src="/parts-bg.jpg" alt="Auto parts" className="h-96 w-full object-contain mb-2" />
          <button onClick={() => (window.location.href = '/shop')} className="w-full text-white py-3 rounded-xl font-bold mt-auto" style={{ background: 'linear-gradient(90deg,#1e3a8a,#7c3aed)' }}>SEARCH PARTS</button>
        </div>
        <div className="bg-white rounded-2xl shadow p-5 text-center flex flex-col">
          <h2 className="text-xl font-black text-blue-900">BOSCH POWER TOOLS</h2>
          <div className="h-1 w-16 bg-yellow-400 mx-auto my-2" />
          <p className="text-base text-gray-700 mb-2">Professional tools for every job. Power, precision and reliability.</p>
          <img src="/bosch-panel.jpg" alt="Bosch Power Tools" className="h-80 mx-auto object-contain mb-2" />
          <button onClick={() => (window.location.href = '/bosch-shop')} className="w-full text-white py-3 rounded-xl font-bold mt-auto" style={{ background: 'linear-gradient(90deg,#1e3a8a,#7c3aed)' }}>SEARCH TOOLS</button>
        </div>
        <div className="bg-white rounded-2xl shadow p-5 text-center flex flex-col">
          <h2 className="text-xl font-black text-blue-900">AUTOMOTIVE REPAIR SERVICE</h2>
          <div className="h-1 w-16 bg-yellow-400 mx-auto my-2" />
          <p className="text-base text-gray-700 mb-2">Book your vehicle service. PMS, underchassis, aircon, and transmission.</p>
          <img src="/service-bay.jpg" alt="Automotive Repair Service" className="h-80 w-full object-contain mb-2" />
          <button onClick={() => (window.location.href = '/booking')} className="w-full text-white py-3 rounded-xl font-bold mt-auto" style={{ background: 'linear-gradient(90deg,#1e3a8a,#7c3aed)' }}>SCHEDULE AN APPOINTMENT</button>
        </div>
      </main>
      <ChatBox />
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
