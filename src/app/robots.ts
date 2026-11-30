export default function robots() {
  return new Response(`User-agent: *\nAllow: /shop\nAllow: /\nSitemap: https://new.anlurichopc.com/sitemap.xml`, {
    headers: { 'Content-Type': 'text/plain' },
  });
}
