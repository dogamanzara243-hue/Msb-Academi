// =========================================================
// 1. TEMEL YAPILANDIRMA VE YARDIMCI FONKSİYONLAR
// =========================================================

// Supabase istemci ayarları: yalnızca herkese açık publishable key kullanılır.
const DEFAULT_SUPABASE_URL = 'https://mhvpckmdskdxohswvwfj.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_VnwmtUfV0w1DEQWJTBqkyg_9v154oNC';
// Telegram bot anahtarı ve yönetici parolası istemci kodunda tutulmaz.
// Sadece izinli T.C. / Sicil numaralarının girişine izin vermek için true
const REQUIRE_ALLOWLIST = true;

let sb = null;
let courses = [];
let categories = [];
let faqs = [];
let currentCourse = null;
let currentLessons = [];
let currentLessonIndex = 0;
let currentProgress = null;
let adminUnlocked = false;

let student = null;

function getSavedSupabaseConfig() {
  return {
    url: DEFAULT_SUPABASE_URL,
    key: DEFAULT_SUPABASE_ANON_KEY
  };
}

function initSupabaseClient() {
  const { url, key } = getSavedSupabaseConfig();
  if (window.supabase && url && key) {
    sb = window.supabase.createClient(url, key);
  } else {
    sb = null;
  }
  return sb;
}

function normalizeSicil(val) {
  return String(val ?? '').trim().toUpperCase();
}

function isValidTcKimlik(tc) {
  const clean = String(tc ?? '').replace(/\D/g, '');
  if (!/^[1-9][0-9]{10}$/.test(clean)) return false;
  const digits = clean.split('').map(Number);
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];
  const d10 = ((oddSum * 7) - evenSum) % 10;
  if (d10 !== digits[9]) return false;
  const d11 = (digits.slice(0, 10).reduce((acc, n) => acc + n, 0)) % 10;
  return d11 === digits[10];
}

function todayISO() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + '-' + values.month + '-' + values.day;
}

function formatDisplayName(userObj) {
  if (!userObj) return '';
  const rank = String(userObj.rank || '').trim();
  const name = String(userObj.full_name || '').trim();
  return rank ? `${rank} ${name}`.trim() : name;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJs(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '');
}

function showToast(message, isError = false) {
  const box = document.getElementById('toast-box');
  if (!box) return;
  box.textContent = message;
  box.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-xl text-sm font-semibold ${
    isError ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'
  }`;
  box.classList.remove('hidden');

  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    box.classList.add('hidden');
  }, 4000);
}

function isTelegramConfigured() {
  return Boolean(sb && sb.functions);
}

function renderTelegramStatus() {
  const el = document.getElementById('tg-status-label');
  if (!el) return;
  el.textContent = 'Sunucu tarafı Telegram işlevi yapılandırıldığında etkinleşir';
  el.className = 'font-bold text-amber-700';
}

async function notifyTelegram(message) {
  if (!sb || !message) return false;
  try {
    const { data, error } = await sb.functions.invoke('telegram-notify', {
      body: { message: String(message) }
    });
    if (error) {
      console.warn('Telegram sunucu bildirimi kullanılamıyor:', error.message);
      return false;
    }
    return data?.ok === true;
  } catch (err) {
    console.warn('Telegram bildirimi gönderilemedi:', err);
    return false;
  }
}
