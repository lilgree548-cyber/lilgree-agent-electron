'use strict';
/* Local-only accounts. Passwords are never stored or uploaded:
   only a scrypt hash + random salt per user, kept in userData/accounts.json. */
const crypto = require('crypto');

const USERNAME_RE = /^[\p{L}\p{N}_.-]{2,24}$/u;

function validateCredentials(username, password) {
  if (!USERNAME_RE.test(String(username || '')))
    return '用户名需 2–24 位（字母/数字/中文/._-）';
  if (String(password || '').length < 6) return '密码至少 6 位';
  return null;
}
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}
/* Custom avatar: locally-cropped square image as data URL, stored only on
   this device. Accept png/jpeg/webp, cap size so accounts.json stays small. */
function sanitizeAvatar(v) {
  if (!v) return null;
  const s = String(v);
  if (s.length > 400000) return null;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : null;
}
function createAccount({ username, password, displayName, emoji, color, avatarDataUrl }) {
  const err = validateCredentials(username, password);
  if (err) throw new Error(err);
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    id: 'u_' + crypto.randomBytes(8).toString('hex'),
    username: String(username).trim(),
    displayName: String(displayName || username).trim().slice(0, 24),
    emoji: String(emoji || '').slice(0, 4) || null, // null -> initial letter avatar
    color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#0a84ff',
    avatarDataUrl: sanitizeAvatar(avatarDataUrl),
    salt, hash: hashPassword(password, salt),
    createdAt: Date.now(),
  };
}
function verifyPassword(account, password) {
  if (!account || !account.salt || !account.hash) return false;
  const got = Buffer.from(hashPassword(password, account.salt), 'hex');
  const want = Buffer.from(account.hash, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
function publicProfile(account) {
  if (!account) return null;
  const { id, username, displayName, emoji, color, avatarDataUrl, createdAt } = account;
  return { id, username, displayName, emoji, color, avatarDataUrl: sanitizeAvatar(avatarDataUrl), createdAt };
}
/* Pure store logic over {users:[], currentUserId} so it is unit-testable. */
function register(store, input) {
  const name = String(input.username || '').trim().toLowerCase();
  if (store.users.some(u => u.username.toLowerCase() === name))
    throw new Error('该用户名已被注册（本机），换一个或直接登录');
  const account = createAccount(input);
  store.users.push(account);
  store.currentUserId = account.id;
  return publicProfile(account);
}
function login(store, username, password) {
  const name = String(username || '').trim().toLowerCase();
  const account = store.users.find(u => u.username.toLowerCase() === name);
  if (!account || !verifyPassword(account, password))
    throw new Error('用户名或密码不正确');
  store.currentUserId = account.id;
  return publicProfile(account);
}
module.exports = { validateCredentials, hashPassword, createAccount, verifyPassword, publicProfile, register, login, sanitizeAvatar };
