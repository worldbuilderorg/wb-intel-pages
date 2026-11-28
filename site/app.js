const passwordInput = document.getElementById('password');
const button = document.getElementById('unlock-button');
const status = document.getElementById('status');
const frame = document.getElementById('frame');
const selector = document.getElementById('report');
const ORIGIN = 'https://research.invalid';
const NAVIGATE = 'research:navigate';
let bundle = null;
let currentPath = '';
const bytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const decode = value => new TextDecoder().decode(bytes(value));

function bridge(config) {
  const scroll = anchor => {
    try { document.getElementById(decodeURIComponent(anchor))?.scrollIntoView(); } catch { /* Invalid fragment. */ }
  };
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data?.kind === 'research:scroll') scroll(event.data.anchor);
  });
  document.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement)) return;
    const url = new URL(link.href);
    if (url.origin === config.origin) {
      event.preventDefault();
      window.parent.postMessage({ kind: config.kind, path: decodeURIComponent(url.pathname.slice(1)), anchor: url.hash.slice(1) }, '*');
    } else if (['https:', 'http:', 'mailto:'].includes(url.protocol)) {
      link.target = '_blank'; link.rel = 'noopener noreferrer';
    } else event.preventDefault();
  });
  if (config.anchor) requestAnimationFrame(() => scroll(config.anchor));
}

function documentFor(path, anchor) {
  const file = bundle.files[path];
  let doc;
  if (file.mediaType === 'text/html') doc = new DOMParser().parseFromString(decode(file.content), 'text/html');
  else {
    doc = document.implementation.createHTMLDocument(path);
    if (file.mediaType === 'image/png') {
      const image = doc.createElement('img'); image.src = `data:${file.mediaType};base64,${file.content}`;
      image.alt = path; image.style.maxWidth = '100%'; doc.body.append(image);
    } else {
      const pre = doc.createElement('pre'); pre.textContent = decode(file.content); pre.style.whiteSpace = 'pre-wrap'; doc.body.append(pre);
    }
  }
  doc.querySelectorAll('base,meta[http-equiv="Content-Security-Policy"]').forEach(el => el.remove());
  const policy = doc.createElement('meta'); policy.httpEquiv = 'Content-Security-Policy';
  policy.content = `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri ${ORIGIN}`;
  const base = doc.createElement('base'); base.href = `${ORIGIN}/${path}`;
  doc.head.prepend(policy, base);
  for (const image of doc.querySelectorAll('img[src]')) {
    const url = new URL(image.getAttribute('src'), base.href);
    if (url.origin === ORIGIN) {
      const asset = bundle.files[decodeURIComponent(url.pathname.slice(1))];
      image.setAttribute('src', asset ? `data:${asset.mediaType};base64,${asset.content}` : '');
    }
  }
  const script = doc.createElement('script');
  const config = JSON.stringify({ origin: ORIGIN, kind: NAVIGATE, anchor }).replace(/</g, '\\u003c');
  script.textContent = `(${bridge.toString()})(${config});`; doc.body.append(script);
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

function openReport(path, anchor = '', updateHash = true) {
  if (!bundle || !Object.hasOwn(bundle.files, path) || typeof anchor !== 'string' || anchor.length > 1000) return;
  if (path === currentPath) frame.contentWindow?.postMessage({ kind: 'research:scroll', anchor }, '*');
  else { currentPath = path; frame.srcdoc = documentFor(path, anchor); }
  selector.value = bundle.pages.some(page => page.path === path) ? path : '';
  if (updateHash) history.pushState(null, '', `#${new URLSearchParams({ report: path, ...(anchor ? { anchor } : {}) })}`);
}
function fromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const path = params.get('report');
  openReport(path && Object.hasOwn(bundle.files, path) ? path : bundle.entry, params.get('anchor') ?? '', false);
}

window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow || !event.data || typeof event.data !== 'object') return;
  const message = event.data;
  if (message.kind === NAVIGATE && typeof message.path === 'string') openReport(message.path, message.anchor);
});
window.addEventListener('hashchange', () => { if (bundle) fromHash(); });
selector.addEventListener('change', () => openReport(selector.value));
document.getElementById('home').addEventListener('click', event => { event.preventDefault(); openReport(bundle.entry); });
document.getElementById('lock').addEventListener('click', () => location.reload());

document.getElementById('unlock').addEventListener('submit', async event => {
  event.preventDefault(); button.disabled = true; status.textContent = 'Unlocking…';
  let password = passwordInput.value;
  try {
    if (!crypto.subtle || !window.DecompressionStream) throw new Error('unsupported');
    const response = await fetch('format.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('load');
    const format = await response.json();
    if (format.format !== 1 || format.iterations !== 600000 || format.payload !== 'payload.enc' || format.aad !== 'wb-intel-pages:v1') throw new Error('format');
    const encrypted = await fetch('payload.enc', { cache: 'no-store' });
    if (!encrypted.ok) throw new Error('load');
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: bytes(format.salt), iterations: format.iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    password = ''; passwordInput.value = '';
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(format.iv), additionalData: new TextEncoder().encode(format.aad) }, key, await encrypted.arrayBuffer());
    bundle = await new Response(new Blob([plaintext]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    if (!Object.hasOwn(bundle.files, bundle.entry)) throw new Error('format');
    selector.replaceChildren();
    for (const page of bundle.pages) {
      const option = document.createElement('option'); option.value = page.path;
      option.textContent = new DOMParser().parseFromString(page.title, 'text/html').documentElement.textContent;
      selector.append(option);
    }
    document.getElementById('gate').hidden = true; document.getElementById('viewer').hidden = false;
    status.textContent = ''; fromHash();
  } catch (error) {
    bundle = null; currentPath = ''; passwordInput.value = '';
    status.textContent = error.message === 'unsupported' ? 'Use a current browser with Web Crypto support.' : 'Could not unlock. Check the password and try again.';
    passwordInput.focus();
  } finally { password = ''; button.disabled = false; }
});
