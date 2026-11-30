export async function GET() {
  const base = 'https://new.anlurichopc.com';
  let urls = [`${base}/`, `${base}/shop`, `${base}/booking`];
  try {
    const res = await fetch(`${base}/api/records?table=products`, { cache: 'no-store' });
    const rows = await res.json();
    if (Array.isArray(rows)) urls = urls.concat(rows.slice(0, 500).map((p: { id: string }) => `${base}/shop/${p.id}`));
  } catch {}
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${u}</loc></url>`).join('\n')}\n</urlset>`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
}
