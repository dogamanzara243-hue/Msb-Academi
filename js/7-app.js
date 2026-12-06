// =========================================================
// 7. GÖRÜNÜM YÖNETİMİ, BAŞLANGIÇ VE BAĞLANTI AYARLARI
// =========================================================

let activeView = 'home';

function updateSeoMeta(viewName) {
  const titles = {
    home: 'Msb-Academi | Çevrimiçi Eğitim, Katılım Belgesi ve Sertifika Portalı',
    courses: 'Eğitimler | Msb-Academi Portalı',
    categories: 'Eğitim Kategorileri | Msb-Academi Portalı',
    'my-certs': 'Belgelerim | Msb-Academi Portalı',
    verify: 'Belge Doğrulama | Msb-Academi Portalı',
    contact: 'İletişim ve Başvuru | Msb-Academi Portalı',
    admin: 'Yönetici Paneli | Msb-Academi Portalı'
  };
  document.title = titles[viewName] || titles.home;
}

function navigateView(viewName) {
  if (viewName === 'admin' && !adminUnlocked) {
    openAdminAccess();
    return;
  }

  activeView = viewName;
  updateSeoMeta(viewName);

  const heroEl = document.getElementById('home-hero');
  const seoInfoEl = document.getElementById('home-seo-info');
  const catalogSec = document.getElementById('tab-catalog');
  const catFilterBar = document.getElementById('category-filter-bar');
  const coursesGrid = document.getElementById('courses-grid');
  const detailPanel = document.getElementById('course-detail-panel');
  const classroomPanel = document.getElementById('classroom-panel');
  const myCertsSec = document.getElementById('tab-my-certs');
  const verifySec = document.getElementById('tab-verify');
  const contactSec = document.getElementById('tab-contact');
  const adminSec = document.getElementById('tab-admin');

  if (typeof stopVideoTracker === 'function') {
    stopVideoTracker();
  }

  heroEl?.classList.toggle('hidden', viewName !== 'home');
  seoInfoEl?.classList.toggle('hidden', viewName !== 'home');

  const showCatalog = (viewName === 'home' || viewName === 'courses' || viewName === 'categories');
  catalogSec?.classList.toggle('hidden', !showCatalog);

  myCertsSec?.classList.toggle('hidden', viewName !== 'my-certs');
  verifySec?.classList.toggle('hidden', viewName !== 'verify');
  contactSec?.classList.toggle('hidden', viewName !== 'contact');
  adminSec?.classList.toggle('hidden', viewName !== 'admin');

  if (showCatalog) {
    if (viewName === 'categories') {
      catFilterBar?.classList.remove('hidden');
      detailPanel?.classList.add('hidden');
      classroomPanel?.classList.add('hidden');
      coursesGrid?.classList.remove('hidden');
    } else if (viewName === 'courses') {
      catFilterBar?.classList.add('hidden');
      if (selectedCategory !== 'ALL') {
        selectedCategory = 'ALL';
      }
      detailPanel?.classList.add('hidden');
      classroomPanel?.classList.add('hidden');
      coursesGrid?.classList.remove('hidden');
    } else {
      catFilterBar?.classList.add('hidden');
      if (!currentCourse) {
        detailPanel?.classList.add('hidden');
        classroomPanel?.classList.add('hidden');
        coursesGrid?.classList.remove('hidden');
      }
    }
    if (typeof renderCategoryChips === 'function') renderCategoryChips();
    if (typeof renderCoursesGrid === 'function') renderCoursesGrid();
  }

  if (viewName === 'my-certs' && typeof loadMyCertificates === 'function') {
    loadMyCertificates();
  }

  if (viewName === 'contact') {
    if (typeof prefillContactFormFromStudent === 'function') prefillContactFormFromStudent();
    if (typeof renderTelegramStatus === 'function') renderTelegramStatus();
  }

  if (viewName === 'admin' && adminUnlocked) {
    if (typeof syncAdLayoutControls === 'function') syncAdLayoutControls();
    if (typeof loadSupportMessages === 'function') loadSupportMessages();
    if (typeof loadAdsAdmin === 'function') loadAdsAdmin();
    if (typeof populateAdminCategories === 'function') populateAdminCategories();
    if (typeof loadFaqs === 'function') loadFaqs();
    if (typeof loadAllowedStudents === 'function') loadAllowedStudents();
    if (typeof populateAdminCourseSelects === 'function') populateAdminCourseSelects();
    if (typeof loadAdminTracking === 'function') loadAdminTracking();
  }
}

function openConfigModal() {
  const cfg = getSavedSupabaseConfig();
  document.getElementById('cfg-url').value = cfg.url || '';
  document.getElementById('cfg-key').value = cfg.key || '';
  document.getElementById('config-modal')?.classList.remove('hidden');
}

function closeConfigModal() {
  document.getElementById('config-modal')?.classList.add('hidden');
}

async function saveSupabaseConfig(e) {
  e.preventDefault();
  const url = document.getElementById('cfg-url').value.trim();
  const key = document.getElementById('cfg-key').value.trim();
  if (!url || !key) return showToast('URL ve anon key zorunludur.', true);

  localStorage.setItem('msa_sb_url', url);
  localStorage.setItem('msa_sb_key', key);
  initSupabaseClient();
  closeConfigModal();
  showToast('Supabase bağlantı ayarları kaydedildi.');

  await bootstrapAppData();
}

async function syncAdminSessionState() {
  if (!sb?.auth?.getSession) {
    adminUnlocked = false;
    return;
  }
  const { data } = await sb.auth.getSession();
  adminUnlocked = Boolean(data?.session);
}

async function bootstrapAppData() {
  if (sb) {
    await syncAdminSessionState();
  }

  if (typeof renderStudentBanner === 'function') renderStudentBanner();
  if (typeof prefillContactFormFromStudent === 'function') prefillContactFormFromStudent();
  if (typeof renderTelegramStatus === 'function') renderTelegramStatus();
  if (typeof syncAdLayoutControls === 'function') syncAdLayoutControls();

  if (sb && typeof verifyStudentStillAllowed === 'function') {
    await verifyStudentStillAllowed();
  }

  if (typeof loadFaqs === 'function') {
    await loadFaqs();
  }

  if (typeof loadCategoriesAndCourses === 'function') {
    await loadCategoriesAndCourses();
  }

  if (typeof loadPublicAds === 'function') {
    await loadPublicAds();
  }

  const urlParams = new URLSearchParams(window.location.search);
  const certParam = (urlParams.get('cert') || '').trim();
  if (certParam) {
    navigateView('verify');
    if (typeof verifyCertificate === 'function') {
      verifyCertificate(null, certParam);
    }
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initSupabaseClient();
  await bootstrapAppData();
  if (!new URLSearchParams(window.location.search).get('cert')) {
    navigateView('home');
  }
});
