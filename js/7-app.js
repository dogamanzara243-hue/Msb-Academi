// =========================================================
// MSB-ACADEMI | 7. GÖRÜNÜM GEÇİŞLERİ VE BAŞLATMA AKIŞI
// =========================================================

const ALL_VIEWS = [
  'home',
  'courses',
  'course-detail',
  'classroom',
  'my-certs',
  'verify',
  'faq',
  'contact',
  'profile',
  'admin'
];

function navigateView(viewName) {
  if (viewName !== 'classroom' && typeof clearVideoGuards === 'function') {
    clearVideoGuards();
  }

  ALL_VIEWS.forEach(v => {
    document.getElementById(`view-${v}`)?.classList.toggle('hidden', v !== viewName);
  });

  if (viewName === 'home') {
    if (typeof renderFeaturedSection === 'function') renderFeaturedSection();
    if (typeof renderCategoryChips === 'function') renderCategoryChips();
    if (typeof renderCoursesGrid === 'function') renderCoursesGrid();
    renderFaqLists();
  }

  if (viewName === 'courses') {
    if (typeof renderCategoryChips === 'function') renderCategoryChips();
    if (typeof renderCoursesGrid === 'function') renderCoursesGrid();
  }

  if (viewName === 'my-certs' && typeof loadMyCertificates === 'function') {
    loadMyCertificates();
  }

  if (viewName === 'faq') {
    renderFaqLists();
  }

  if (viewName === 'contact') {
    mountContactTabClone();
    renderTelegramStatus();
  }

  if (viewName === 'profile' && typeof populateProfileForm === 'function') {
    populateProfileForm();
  }

  if (viewName === 'admin') {
    if (typeof renderAdminVisibility === 'function') renderAdminVisibility();
    if (adminUnlocked && typeof initAdminModules === 'function') {
      initAdminModules();
    }
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function mountContactTabClone() {
  const mount = document.getElementById('contact-tab-mount');
  const homeContact = document.getElementById('home-contact-section');
  if (!mount || !homeContact) return;

  mount.innerHTML = `
    <p class="text-xs text-slate-600 mb-3">
      Başvuru ve sorularınız güvenli şekilde kaydedilir ve yönetici panelindeki destek kutusuna düşer.
    </p>
    <button type="button" onclick="navigateView('home'); setTimeout(() => document.getElementById('home-contact-section')?.scrollIntoView({ behavior: 'smooth' }), 100);"
      class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
      İletişim ve Başvuru Formunu Aç
    </button>
  `;
}

function renderFaqLists() {
  const html = (faqs && faqs.length)
    ? faqs.map(item => `
        <details class="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <summary class="cursor-pointer font-bold text-slate-900">${escapeHtml(item.question)}</summary>
          <p class="mt-2 text-xs sm:text-sm text-slate-600 whitespace-pre-line leading-relaxed">${escapeHtml(item.answer)}</p>
        </details>
      `).join('')
    : '<div class="text-xs text-slate-500">Henüz sıkça sorulan soru eklenmemiş.</div>';

  const homeFaq = document.getElementById('faq-list');
  const tabFaq = document.getElementById('faq-tab-list');
  if (homeFaq) homeFaq.innerHTML = html;
  if (tabFaq) tabFaq.innerHTML = html;
}

async function loadCategories() {
  if (!sb) return;
  const { data } = await sb.from('categories').select('*').order('name', { ascending: true });
  categories = data || [];
  if (typeof renderCategoryChips === 'function') renderCategoryChips();
}

async function loadCourses() {
  if (!sb) return;
  const { data } = await sb.from('courses').select('*').eq('is_published', true).order('created_at', { ascending: false });
  courses = data || [];
  if (typeof renderCoursesGrid === 'function') renderCoursesGrid();
}

async function loadFaqs() {
  if (!sb) return;
  const { data } = await sb.from('faqs').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
  faqs = data || [];
  renderFaqLists();
}

async function loadFeaturedItems() {
  if (!sb) return;
  const { data } = await sb.from('highlights').select('*').eq('is_active', true).order('sort_order', { ascending: true }).order('created_at', { ascending: false });
  featuredItems = data || [];
  if (typeof renderFeaturedSection === 'function') renderFeaturedSection();
}

async function loadPublicAdsData() {
  if (!sb) return;
  const { data } = await sb.from('ads').select('*').eq('is_active', true).order('sort_order', { ascending: true });
  adsList = data || [];
  if (typeof renderPublicAds === 'function') renderPublicAds();
}

function loadYouTubeIframeSdk() {
  if (window.YT || document.getElementById('yt-iframe-sdk')) return;
  const tag = document.createElement('script');
  tag.id = 'yt-iframe-sdk';
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);
}

async function initApp() {
  initSupabaseClient();
  loadYouTubeIframeSdk();

  if (typeof restoreAuthSession === 'function') {
    await restoreAuthSession();
  }
  if (typeof renderStudentSessionUI === 'function') {
    renderStudentSessionUI();
  }
  renderTelegramStatus();

  await Promise.all([
    loadCategories(),
    loadCourses(),
    loadFaqs(),
    loadFeaturedItems(),
    loadPublicAdsData()
  ]);

  if (typeof verifyStudentStillAllowed === 'function') {
    await verifyStudentStillAllowed();
  }

  const params = new URLSearchParams(window.location.search);
  const certParam = params.get('cert') || params.get('belge');
  if (certParam && typeof verifyCertificate === 'function') {
    navigateView('verify');
    await verifyCertificate(certParam);
  } else {
    navigateView('home');
  }
}

document.addEventListener('DOMContentLoaded', initApp);
