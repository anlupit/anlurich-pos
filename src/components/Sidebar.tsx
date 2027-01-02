'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { adjustStockByItem } from '../lib/branchData';

const MAIN = [
  { href: '/pos', label: 'Sales' },
  { href: '/products-menu', label: 'Products' },
  { href: '/accounting', label: 'Accounting' },
  { href: '/stock-request', label: 'Stock Request' },
  { href: '/download-reports', label: 'Download Reports' },
  { href: '/employee-salary', label: 'Create Employee Salary' },
  { href: '/new-salary', label: 'NEW SALARY SYSTEM' },
  { href: '/check-voucher', label: 'Check Voucher' },
  { href: '/mobile', label: 'Phone App Mode' },
];

const ADMIN_MAIN = [
  { href: '/personal-expense', label: 'Record Expense' },
  { href: '/users', label: 'Password Manager' },
  { href: '/activity', label: 'Activity Log' },
  { href: '/check-voucher', label: 'Check Voucher' },
  { href: '/low-stock', label: 'Low Stock' },
  { href: '/stock-history', label: 'Stock History' },
  { href: '/backup', label: 'Backup and Restore' },
];

const GROUPS: Record<string, { title: string; items: { href: string; label: string }[] }> = {
  sales: {
    title: 'Sales',
    items: [
      { href: '/pos', label: 'Create Sale Invoice' },
      { href: '/bosch-pos', label: 'Bosch POS' },
      { href: '/bosch-dashboard', label: 'Bosch Dashboard' },
      { href: '/no-invoice', label: 'NO Invoice Sale' },
      { href: '/search-invoice', label: 'Search Sales Invoice' },
      { href: '/customers', label: 'Customer List' },
      { href: '/crm', label: 'CRM Salesman' },
      { href: '/quotation', label: 'Quotation' },
      { href: '/lazada-sale', label: 'Lazada Sale' },
      { href: '/online-returns', label: 'Online Returns' },
      { href: '/unpaid', label: 'Unpaid Invoice' },
      { href: '/credit-payment', label: 'Credit Payment Adjustment' },
      { href: '/download', label: 'Download' },
      { href: '/print', label: 'Print Reports' },
    ],
  },
  products: {
    title: 'Products',
    items: [
      { href: '/product-catalog', label: 'Product Catalog' },
      { href: '/bosch-catalog', label: 'Bosch Catalog' },
      { href: '/products', label: 'Product Inventory' },
      { href: '/low-stock', label: 'Low Stock Report' },
      { href: '/stock-history', label: 'Stock History' },
      { href: '/backup', label: 'Backup and Restore' },
      { href: '/activity', label: 'Activity Log' },
      { href: '/online-sales', label: 'Shopee and Lazada' },
    ],
  },
  accounting: {
    title: 'Accounting',
    items: [
      { href: '/add-supplier', label: 'Add Supplier' },
      { href: '/supplier-receipt', label: 'Record Supplier Invoice' },
      { href: '/bosch-supplier', label: 'Record Bosch Invoice' },
      { href: '/search-bosch', label: 'Search Bosch Invoice' },
      { href: '/search-purchase', label: 'Search Purchase Invoice' },
      { href: '/supplier-return', label: 'Supplier Return' },
      { href: '/expenses', label: 'Company Expense' },
    ],
  },
};

const ICONS: Record<string, string> = {
  Sales: 'M3 17l6-6 4 4 8-8',
  Products: 'M3 7l9-4 9 4-9 4-9-4zm0 0v10l9 4 9-4V7',
  Accounting: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
  'Stock Request': 'M7 3h10v18H7zM9 7h6M9 11h6M9 15h4',
  'Download Reports': 'M12 4v10m0 0l-4-4m4 4l4-4M5 20h14',
  'Create Employee Salary': 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20a8 8 0 0116 0',
  'Phone App Mode': 'M8 3h8v18H8zM11 18h2',
  'Create Sale Invoice': 'M4 6h16v10H4zM8 20h8',
  'Bosch POS': 'M4 6h16v10H4zM8 20h8',
  'NO Invoice Sale': 'M6 3h8l4 4v14H6zM10 11h6M10 15h4',
  'Search Sales Invoice': 'M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4-4',
  Quotation: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
  'Unpaid Invoice': 'M4 7h16v10H4zM4 11h16',
  Download: 'M12 4v10m0 0l-4-4m4 4l4-4M5 20h14',
  'Print Reports': 'M6 8V4h12v4M6 16H4V10h16v6h-2M8 14h8v6H8z',
  'Product Catalog': 'M4 5h16v14H4zM8 9h8M8 13h6',
  'Product Inventory': 'M3 7l9-4 9 4v10l-9 4-9-4V7z',
  'Low Stock Report': 'M4 19h16M6 16l3-6 3 4 2-3 4 5',
  'Stock History': 'M4 6h16v12H4zM8 10h8M8 14h5',
  'Backup and Restore': 'M12 4v8m0 0l-3-3m3 3l3-3M5 18h14',
  'Add Supplier': 'M12 5v14M5 12h14',
  'Record Supplier Invoice': 'M6 3h12v18H6zM9 8h6M9 12h6',
  'Search Bosch Invoice': 'M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4-4',
  'Search Purchase Invoice': 'M11 4a7 7 0 100 14 7 7 0 000-14zm9 16l-4-4',
  'Supplier Return': 'M7 7l-3 5h16l-3-5M8 17h8',
  'Record Expense': 'M4 6h16v12H4zM4 10h16',
  'Password Manager': 'M7 11V8a5 5 0 0110 0v3M6 11h12v9H6z',
};

function Icon({ label }: { label: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
      <path d={ICONS[label] || 'M4 6h16v12H4z'} />
    </svg>
  );
}

function groupOf(pathname: string) {
  if (['/sales', '/pos', '/bosch-pos', '/no-invoice', '/search-invoice', '/quotation', '/unpaid', '/credit-payment', '/download', '/print', '/customers', '/crm', '/activity', '/online-sales', '/lazada-sale', '/online-returns', '/shopee-dashboard', '/shopee-return'].includes(pathname)) return 'sales';
  if (['/products-menu', '/product-catalog', '/bosch-catalog', '/products', '/low-stock', '/stock-history', '/backup'].includes(pathname)) return 'products';
  if (['/accounting', '/add-supplier', '/supplier-receipt', '/bosch-supplier', '/search-bosch', '/search-purchase', '/supplier-return', '/expenses'].includes(pathname)) return 'accounting';
  return '';
}

export default function Sidebar() {
  const pathname = usePathname();
  const [branchName, setBranchName] = useState('');
  const [branchId, setBranchId] = useState('');
  const [employees, setEmployees] = useState<any[]>([]);
  const [salaryUnlocked, setSalaryUnlocked] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const names: Record<string, string> = {
      anlurich: 'ANLURICH OPC',
      dasma: 'Dasma Auto Parts',
      sezan: 'Sezan',
      timitsu: 'Timitsu',
      avenders: 'Avenders',
      lipa: 'Lipa Auto Parts',
      admin: 'ADMIN',
    };
    const id = (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || '').toLowerCase();
    setBranchId(id);
    setBranchName(names[id] || '');
    const unlocked = sessionStorage.getItem(`salary-ok-${id}`) === '1';
    setSalaryUnlocked(unlocked);
    if (unlocked && (pathname.startsWith('/employee-salary') || pathname.startsWith('/employee-profile') || pathname.startsWith('/payout-summary') || pathname.startsWith('/13th-month'))) {
      fetch(`/api/records?table=employee_profiles&branch=${id}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((rows) => setEmployees((Array.isArray(rows) ? rows : []).filter((e) => e.name && e.status !== 'terminated')))
        .catch(() => setEmployees([]));
    } else setEmployees([]);
  }, [pathname]);

  const [invBatch, setInvBatch] = useState(0);
  const [noInvBatch, setNoInvBatch] = useState(0);
  const [supBatch, setSupBatch] = useState(0);
  const refreshBatch = () => {
    try {
      const rows = JSON.parse(sessionStorage.getItem('pos-batch') || '[]');
      setInvBatch(rows.filter((r: any) => !r.noInvoice).length);
      setNoInvBatch(rows.filter((r: any) => r.noInvoice).length);
    } catch { setInvBatch(0); setNoInvBatch(0); }
    try {
      const b = (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || 'unknown').toLowerCase();
      const sup = JSON.parse(sessionStorage.getItem('supplier-batch-' + b) || '[]');
      setSupBatch(Array.isArray(sup) ? sup.length : 0);
    } catch { setSupBatch(0); }
  };
  useEffect(() => {
    refreshBatch();
    const t = setInterval(refreshBatch, 800);
    window.addEventListener('pos-batch-changed', refreshBatch);
    window.addEventListener('supplier-batch-changed', refreshBatch);
    return () => { clearInterval(t); window.removeEventListener('pos-batch-changed', refreshBatch); window.removeEventListener('supplier-batch-changed', refreshBatch); };
  }, []);

  const saveSupplierBatch = async () => {
    const b = (sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || 'unknown').toLowerCase();
    const rows = JSON.parse(sessionStorage.getItem('supplier-batch-' + b) || '[]');
    if (!rows.length) return alert('No supplier invoices in the batch.');
    if (!confirm('Save ' + rows.length + ' supplier invoice(s) to the database? Stock will be added.')) return;
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: 'supplier_invoices', rows }) });
    if (!res.ok) { alert('Save failed. Try again.'); return; }
    // Add stock for each line
    for (const inv of rows) {
      for (const l of (inv.lines || [])) {
        await adjustStockByItem({ partNumber: l.partNumber, barcode: l.barcode, qty: l.qty }, Number(l.qty || 0), inv.branch, 'supplier-invoice').catch(() => {});
      }
    }
    sessionStorage.removeItem('supplier-batch-' + b);
    refreshBatch();
    alert('Saved ' + rows.length + ' supplier invoice(s).');
  };

  const saveSideBatch = async (kind: 'sales' | 'no') => {
    const rows = JSON.parse(sessionStorage.getItem('pos-batch') || '[]');
    const mine = rows.filter((r: any) => kind === 'no' ? r.noInvoice : !r.noInvoice);
    if (!mine.length) return alert('No batch to save.');
    if (!confirm('Save ' + mine.length + ' ' + (kind === 'no' ? 'No Invoice' : 'Invoice') + ' record(s) to the database?')) return;
    const table = kind === 'no' ? 'no_invoices' : 'sales';
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table, rows: mine }) });
    if (!res.ok) { alert('Save failed. Try again.'); return; }
    const left = rows.filter((r: any) => kind === 'no' ? !r.noInvoice : r.noInvoice);
    if (left.length) sessionStorage.setItem('pos-batch', JSON.stringify(left));
    else sessionStorage.removeItem('pos-batch');
    refreshBatch();
    alert('Saved ' + mine.length + ' record(s).');
  };

  if (pathname === '/' || pathname.startsWith('/customer') || pathname.includes('booking') || pathname.startsWith('/mobile') || pathname.startsWith('/iphone') || pathname.startsWith('/shop') || pathname.startsWith('/bosch-shop')) return null;

  const logout = () => {
    localStorage.removeItem('anlurich-branch');
    window.location.href = '/';
  };

  const goDashboard = () => {
    const id = (localStorage.getItem('anlurich-branch') || '').toLowerCase();
    sessionStorage.removeItem(`salary-ok-${id}`);
    if (id && id !== 'admin') window.location.href = `/branch/${id}`;
    else if (id === 'admin') window.location.href = '/admin';
    else window.location.href = '/';
  };

  const group = groupOf(pathname);
  const boschOk = ['anlurich', 'sezan', 'baliwag', 'admin'].includes(branchId);
  const menu = (group && branchId !== 'admin' ? GROUPS[group].items : branchId === 'admin' ? ADMIN_MAIN : MAIN)
    .filter((item) => item.href !== pathname)
    .filter((item) => boschOk || !item.href.startsWith('/bosch'));
  const title = group ? GROUPS[group].title : 'MENU';

  return (
    <>
      <button onClick={() => setOpen(true)} className="md:hidden fixed top-2 left-2 z-[80] bg-blue-800 text-white rounded-lg px-3 py-2 font-bold shadow">Menu</button>
      {open && <div onClick={() => setOpen(false)} className="md:hidden fixed inset-0 z-[90] bg-black/40" />}
      <aside className={`side-menu w-52 shrink-0 h-screen overflow-y-auto bg-gradient-to-b from-blue-500 to-orange-400 text-white p-2 flex flex-col print:hidden md:flex ${open ? 'fixed top-0 left-0 z-[100] flex' : 'hidden md:flex'}`}>
      <button onClick={goDashboard} className="text-left mb-2 bg-blue-800 hover:bg-blue-900 rounded-lg px-3 py-3 w-full">
        <div className="text-lg font-black">Main Page</div>
        <div className="text-sm font-bold opacity-90">{title}</div>
      </button>
      {branchName && <div className="bg-blue-700 rounded-lg px-2 py-1 mb-2 text-center font-bold text-[15px] leading-tight break-words">{branchName}</div>}
      {invBatch > 0 && (
        <button onClick={() => saveSideBatch('sales')} className="mb-1 bg-green-700 hover:bg-green-800 rounded-lg px-2 py-2 text-xs font-black text-left w-full">
          SAVE Invoice Batch ({invBatch})
        </button>
      )}
      {noInvBatch > 0 && (
        <button onClick={() => saveSideBatch('no')} className="mb-1 bg-orange-700 hover:bg-orange-800 rounded-lg px-2 py-2 text-xs font-black text-left w-full">
          Save No Invoice Batch ({noInvBatch})
        </button>
      )}
      {supBatch > 0 && (
        <button onClick={saveSupplierBatch} className="mb-1 bg-purple-700 hover:bg-purple-800 rounded-lg px-2 py-2 text-xs font-black text-left w-full">
          SAVE Supplier Invoice Batch ({supBatch})
        </button>
      )}
      {!group && branchId && branchId !== 'admin' && branchId !== 'alstarosa' && (
        <a href="/shopee-dashboard" className="mb-2 rounded-lg px-3 py-3 text-center font-black text-sm shadow-lg" style={{ background: 'linear-gradient(135deg, #ff6a00, #ffd200)', color: '#1a1a1a', boxShadow: '0 4px 12px rgba(255,106,0,0.45)' }}>
          SHOPEE
        </a>
      )}
      {!group && branchId === 'alstarosa' && (
        <div className="mb-2 rounded-lg px-3 py-3 text-center font-black text-sm shadow-lg" style={{ background: 'linear-gradient(135deg, #1e3a8a, #3b82f6)', color: '#fff' }}>
          A & L Auto Supply
        </div>
      )}
      <nav className="flex flex-col gap-1 flex-1">
        {(pathname.startsWith('/employee-salary') || pathname.startsWith('/employee-profile') || pathname.startsWith('/payout-summary') || pathname.startsWith('/13th-month')) && salaryUnlocked ? (
          [
            <button key="report" onClick={() => (window.location.href = '/payout-summary')} className="bg-teal-700 hover:bg-teal-800 rounded-lg px-2 py-2 text-xs font-bold text-left">Generate Report</button>,
            <button key="thirteenth" onClick={() => (window.location.href = '/13th-month')} className="bg-indigo-700 hover:bg-indigo-800 rounded-lg px-2 py-2 text-xs font-bold text-left">Compute 13th Month</button>,
            <button key="add" onClick={() => (window.location.href = '/employee-salary?add=1')} className="bg-blue-800 hover:bg-blue-900 rounded-lg px-2 py-2 text-xs font-bold text-left">Add Employee</button>
          ]
        ) : menu.map((item) => (
          item.href === '/employee-salary' ? (
            <button key={item.href} onClick={() => { sessionStorage.removeItem(`salary-ok-${branchId}`); window.location.href = '/employee-salary'; }} className="bg-blue-700 hover:bg-blue-800 rounded-lg px-2 py-1.5 text-xs font-medium flex items-center gap-2 w-full text-left">
              <Icon label={item.label} />
              <span className="flex-1 text-left">{item.label}</span>
            </button>
          ) : (
          <a key={item.href} href={item.href} className="bg-blue-700 hover:bg-blue-800 rounded-lg px-2 py-1.5 text-xs font-medium flex items-center gap-2">
            <Icon label={item.label} />
            <span className="flex-1 text-left">{item.label}</span>
          </a>
          )
        ))}
        {group && <a href="/branch-menu" className="bg-white/20 rounded-lg px-3 py-3 text-base font-bold flex items-center gap-2"><Icon label="Main Menu" /><span>Main Menu</span></a>}
      </nav>
      <button onClick={logout} className="mt-2 bg-purple-600 hover:bg-purple-700 rounded-lg py-1.5 text-xs font-medium">
        LOG OUT
      </button>
      <div className="text-[10px] mt-2 opacity-80">Powered & Designed by Anlu</div>
    </aside>
    </>
  );
}
