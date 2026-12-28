// Single-purpose RN Solutions URL for the existing, server-gated directory.
// Keep all project addresses in the directory service, never in this public repository.
const UPSTREAM = 'https://northgate-project-email-directory.crncmk.chatgpt.site/';
const ROUTES = new Set(['/directoryQR','/directoryQR/','/directoryqr','/directoryqr/','/SAK/directory','/SAK/directory/','/sak/directory','/sak/directory/']);
const headers = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'private, no-store, max-age=0',
  'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};
function reply(body, status = 200) { return new Response(body, { status, headers }); }
export default async function directoryQR(request) {
  const path = new URL(request.url).pathname;
  if (!ROUTES.has(path)) return reply('Not found', 404);
  const method = request.method;
  if (method !== 'GET' && method !== 'POST') return reply('Method not allowed', 405);
  const init = { method, redirect: 'manual', headers: { 'Accept': 'text/html' } };
  if (method === 'POST') {
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return reply('Invalid form submission.', 400);
    // Forward only the single form field; do not forward HQ cookies, auth, or unrelated headers.
    const body = await request.text();
    if (body.length > 1500) return reply('Invalid form submission.', 400);
    const fields = new URLSearchParams(body);
    if (fields.getAll('email').length !== 1) return reply('Invalid form submission.', 400);
    init.body = new URLSearchParams({ email: fields.get('email') });
    init.headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }
  try {
    const upstream = await fetch(UPSTREAM, init);
    if (![200,400].includes(upstream.status) || !upstream.headers.get('content-type')?.includes('text/html')) {
      return reply('Project email directory is temporarily unavailable. Please try again shortly.', 502);
    }
    let html = await upstream.text();
    if (method === 'GET' && html.includes('com-inbound-')) return reply('Project email directory is temporarily unavailable.', 502);
    const action = /^\/sak\//i.test(path) ? '/SAK/directory' : '/directoryQR';
    html = html.replace('action="/"', `action="${action}"`);
    return reply(html, upstream.status);
  } catch {
    return reply('Project email directory is temporarily unavailable. Please try again shortly.', 502);
  }
}
export const config = { path: ['/directoryQR','/directoryQR/','/directoryqr','/directoryqr/','/SAK/directory','/SAK/directory/','/sak/directory','/sak/directory/'] };
