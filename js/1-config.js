// =========================================================
// MSB-ACADEMI | 1. TEMEL YAPILANDIRMA VE ORTAK YARDIMCILAR
// =========================================================

const PORTAL_NAME = 'Msb-Academi';
const PORTAL_BASE_URL = 'https://dogamanzara243-hue.github.io/Msb-Academi/';

// 1. SUPABASE AYARLARI
    const DEFAULT_SB_URL = 'https://ihcsdndxmxafafdqkpap.supabase.co';
    const DEFAULT_SB_KEY = 'sb_publishable_yOYQ53T5tj9mY9ScnpHCGQ_6Pv-m0tV';
    // 2. YÖNETİCİ ŞİFRESİ
    const DEFAULT_ADMIN_PASS = '194639bbb'
    // 4. TELEGRAM BİLDİRİM AYARLARI
    const TG_BOT_TOKEN = '9238868792:AAEpLAt6GUgBhkQazWEnjKyo_Ews1bcnchY';
    const TG_CHAT_ID = '6080654699';

const REQUIRE_ALLOWLIST = true;
const PAGE_SIZE_20 = 20;

let sb = null;
let courses = [];
let categories = [];
let faqs = [];
let featuredItems = [];
let adsList = [];
let currentCourse = null;
let currentLessons = [];
let currentLessonIndex = 0;
let currentProgress = null;
let adminUnlocked = false;

let student = JSON.parse(localStorage.getItem('msb_student') || 'null');

function getSavedSupabaseConfig() {
  const rawUrl = (localStorage.getItem('msb_sb_url') || '').trim();
  const rawKey = (localStorage.getItem('msb_sb_key') || '').trim();

  const url = rawUrl && !rawUrl.includes('YOUR-PROJECT') && !rawUrl.includes('PROJE-IDNIZ')
    ? rawUrl
    : DEFAULT_SUPABASE_URL.trim();

  const key = rawKey && !rawKey.includes('ANON-KEYINIZ')
    ? rawKey
    : DEFAULT_SUPABASE_ANON_KEY.trim();

  return { url, key };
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
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateTR(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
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

function renderTelegramStatus() {
  const el = document.getElementById('tg-status-label');
  if (!el) return;

  if (TELEGRAM_BOT_TOKEN.trim() && TELEGRAM_CHAT_ID.trim()) {
    el.textContent = 'Aktif (Telegram Bot API)';
    el.className = 'font-bold text-emerald-700';
  } else if (sb) {
    el.textContent = 'Aktif (Supabase Edge Function)';
    el.className = 'font-bold text-emerald-700';
  } else {
    el.textContent = 'Bağlantı Bekleniyor';
    el.className = 'font-bold text-amber-700';
  }
}

async function notifyTelegram(text) {
  if (!text) return false;

  if (TELEGRAM_BOT_TOKEN.trim() && TELEGRAM_CHAT_ID.trim()) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN.trim()}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: TELEGRAM_CHAT_ID.trim(),
          text
        })
      });
      const json = await res.json().catch(() => ({}));
      return Boolean(res.ok && json?.ok !== false);
    } catch (err) {
      console.warn('Telegram Bot API gönderim hatası:', err);
      return false;
    }
  }

  if (!sb) return false;

  try {
    const { data, error } = await sb.functions.invoke('notify-telegram', {
      body: { text }
    });
    if (error) {
      console.warn('Telegram Edge Function hatası:', error.message);
      return false;
    }
    return Boolean(data?.ok);
  } catch (err) {
    console.warn('Telegram bildirimi gönderilemedi:', err);
    return false;
  }
}
