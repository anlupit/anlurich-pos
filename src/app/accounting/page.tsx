'use client';

import { useEffect, useState } from 'react';
import GroupPage from '../../components/GroupPage';

const ALL = [
  { href: '/add-supplier', label: 'Add Supplier' },
  { href: '/supplier-receipt', label: 'Record Supplier Invoice' },
  { href: '/bosch-supplier', label: 'Record Bosch Invoice' },
  { href: '/search-bosch', label: 'Search Bosch Invoice' },
  { href: '/search-purchase', label: 'Search Purchase Invoice' },
  { href: '/supplier-return', label: 'Supplier Return' },
  { href: '/expenses', label: 'Company Expense' },
];

export default function AccountingPage() {
  const [branch, setBranch] = useState('');

  useEffect(() => {
    setBranch((sessionStorage.getItem('anlurich-auth') || localStorage.getItem('anlurich-branch') || '').toLowerCase());
  }, []);

  const items = ['anlurich', 'sezan', 'baliwag', 'admin'].includes(branch)
    ? ALL
    : ALL.filter((i) => !i.href.startsWith('/bosch'));

  return <GroupPage title="Accounting" items={items} />;
}
