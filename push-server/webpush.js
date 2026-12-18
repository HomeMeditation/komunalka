// Web Push: шифрування повідомлення (RFC 8291) і підпис сервера VAPID (RFC 8292).
const enc = new TextEncoder();
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { r.set(x, o); o += x.length; } return r; };
const hkdf = async (salt, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info },
  await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));

export async function encrypt(text, p256dh, auth, test) {
  const ua = unb64(p256dh), curve = { name: 'ECDH', namedCurve: 'P-256' };
  const keys = test?.keys || await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const salt = test?.salt || crypto.getRandomValues(new Uint8Array(16));
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, curve, false, []) }, keys.privateKey, 256));
  const ikm = await hkdf(unb64(auth), shared, cat(enc.encode('WebPush: info\0'), ua, as), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), cat(enc.encode(text), new Uint8Array([2])));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), as, new Uint8Array(body));
}

export async function vapid(endpoint, jwk, publicKey, subject, now = Date.now()) {
  const part = o => b64(enc.encode(JSON.stringify(o)));
  const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject });
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head)))}, k=${publicKey}`;
}

// Надсилаємо лише на справжні служби сповіщень браузерів.
export const goodEndpoint = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };

export async function send(sub, message, env) {
  const body = await encrypt(JSON.stringify(message), sub.keys.p256dh, sub.keys.auth);
  return fetch(sub.endpoint, { method: 'POST', body, headers: {
    Authorization: await vapid(sub.endpoint, JSON.parse(env.VAPID_PRIVATE), env.VAPID_PUBLIC, env.SITE),
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '14400', Urgency: 'high' } });
}
