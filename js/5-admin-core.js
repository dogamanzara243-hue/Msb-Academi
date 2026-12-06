// =========================================================
// 5. YÖNETİCİ PANELİ: GİRİŞ, REKLAM, KATEGORİ, SSS, İZİNLİ SİCİL & KURS/DERS/SORU
// =========================================================

let adLayoutSettings = JSON.parse(localStorage.getItem('msa_ad_layout') || 'null') || {
  top: { cols: 1, size: 'md' },
  middle: { cols: 1, size: 'md' },
  bottom: { cols: 1, size: 'md' }
};

let cachedAllowedStudents = [];
let cachedFaqs = JSON.parse(localStorage.getItem('msa_custom_faqs') || '[]');

function openAdminAccess() {
  if (adminUnlocked) {
    navigateView('admin');
  } else {
    document.getElementById('adm-pass-input').value = '';
    document.getElementById('admin-login-modal').classList.remove('hidden');
  }
}

function closeAdminLoginModal() {
  document.getElementById('admin-login-modal').classList.add('hidden');
}

function verifyAdminPassword(e) {
  e.preventDefault();
  const pass = document.getElementById('adm-pass-input').value;
  if (pass === DEFAULT_ADMIN_PASS) {
    adminUnlocked = true;
    sessionStorage.setItem('msa_admin_ok', '1');
    closeAdminLoginModal();
    navigateView('admin');
    showToast('Yönetici paneli açıldı.');
  } else {
    showToast('Hatalı yönetici şifresi.', true);
  }
}

function lockAdmin() {
  adminUnlocked = false;
  sessionStorage.removeItem('msa_admin_ok');
  navigateView('home');
  showToast('Yönetici paneli kilitlendi.');
}

function syncAdLayoutControls() {
  ['top', 'middle', 'bottom'].forEach(pos => {
    const colsEl = document.getElementById(`adm-ad-cols-${pos}`);
    const sizeEl = document.getElementById(`adm-ad-size-${pos}`);
    if (colsEl) colsEl.value = String(adLayoutSettings[pos]?.cols || 1);
    if (sizeEl) sizeEl.value = String(adLayoutSettings[pos]?.size || 'md');
  });
}

function saveAdLayoutSettings() {
  ['top', 'middle', 'bottom'].forEach(pos => {
    const cols = Number(document.getElementById(`adm-ad-cols-${pos}`)?.value || 1);
    const size = document.getElementById(`adm-ad-size-${pos}`)?.value || 'md';
    adLayoutSettings[pos] = { cols, size };
  });
  localStorage.setItem('msa_ad_layout', JSON.stringify(adLayoutSettings));
  loadPublicAds();
  showToast('Reklam yerleşim ve boyut ayarları uygulandı.');
}

function getAdGridClass(cols) {
  if (Number(cols) === 3) return 'grid-cols-1 md:grid-cols-3';
  if (Number(cols) === 2) return 'grid-cols-1 md:grid-cols-2';
  return 'grid-cols-1';
}

function getAdImageClass(size) {
  if (size === 'sm') return 'w-full max-h-32 object-cover rounded-xl';
  if (size === 'lg') return 'w-full max-h-72 object-cover rounded-xl';
  return 'w-full max-h-48 object-cover rounded-xl';
}

async function loadPublicAds() {
  if (!sb) return;
  const { data } = await sb.from('ads').select('*').order('created_at', { ascending: false });
  const list = data || [];
  ['top', 'middle', 'bottom'].forEach(pos => {
    const slot = document.getElementById(`ad-slot-${pos}`);
    if (!slot) return;
    const items = list.filter(a => a.position === pos);
    if (!items.length) {
      slot.classList.add('hidden');
      slot.innerHTML = '';
      return;
    }
    const cfg = adLayoutSettings[pos] || { cols: 1, size: 'md' };
    const gridClass = getAdGridClass(cfg.cols);
    const imgClass = getAdImageClass(cfg.size);
    slot.classList.remove('hidden');
    slot.innerHTML = `<div class="grid ${gridClass} gap-3">` + items.map(a => `
      <a href="${escapeHtml(a.target_url || '#')}" ${a.target_url ? 'target="_blank" rel="noopener"' : ''}
         class="block bg-white border border-slate-200 rounded-2xl p-3 shadow-sm hover:border-blue-300 transition">
        <img src="${escapeHtml(a.image_url)}" alt="${escapeHtml(a.title || 'Duyuru')}" class="${imgClass}" />
        ${a.title ? `<div class="text-xs font-bold text-slate-700 mt-2">${escapeHtml(a.title)}</div>` : ''}
      </a>
    `).join('') + `</div>`;
  });
}

async function loadAdsAdmin() {
  if (!sb) return;
  const { data } = await sb.from('ads').select('*').order('created_at', { ascending: false });
  const list = data || [];
  const badge = document.getElementById('admin-ads-count-badge');
  if (badge) badge.textContent = `${list.length} Reklam`;
  const box = document.getElementById('admin-ads-list');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<div class="text-slate-500">Henüz reklam/duyuru eklenmemiş.</div>';
    return;
  }
  const posMap = { top: 'Üst Alan', middle: 'Orta Alan', bottom: 'Alt Alan' };
  box.innerHTML = list.map(a => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-purple-200">
      <div class="truncate">
        <span class="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-bold mr-1.5">${posMap[a.position] || a.position}</span>
        <strong class="text-slate-900">${escapeHtml(a.title || 'Başlıksız')}</strong>
        <span class="text-slate-400 ml-1">${escapeHtml(a.image_url)}</span>
      </div>
      <button type="button" onclick="deleteAdBanner('${escapeJs(a.id)}')" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold">Sil</button>
    </div>
  `).join('');
}

async function addAdBanner(e) {
  e.preventDefault();
  if (!sb) return;
  const position = document.getElementById('adm-ad-pos').value;
  const title = document.getElementById('adm-ad-title').value.trim();
  const image_url = document.getElementById('adm-ad-img').value.trim();
  const target_url = document.getElementById('adm-ad-link').value.trim() || null;
  const { error } = await sb.from('ads').insert({ position, title, image_url, target_url });
  if (error) return showToast('Reklam eklenemedi: ' + error.message, true);
  e.target.reset();
  showToast('Reklam eklendi.');
  loadAdsAdmin();
  loadPublicAds();
}

async function deleteAdBanner(id) {
  if (!sb) return;
  const { error } = await sb.from('ads').delete().eq('id', id);
  if (error) return showToast('Silinemedi: ' + error.message, true);
  showToast('Reklam silindi.');
  loadAdsAdmin();
  loadPublicAds();
}

function populateAdminCategories() {
  const selects = document.querySelectorAll('.admin-category-select');
  const opts = categories.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
  selects.forEach(s => { s.innerHTML = opts; });

  const badge = document.getElementById('admin-cat-count-badge');
  if (badge) badge.textContent = `${categories.length} Kategori`;

  const listEl = document.getElementById('admin-categories-list');
  if (listEl) {
    listEl.innerHTML = categories.map(c => `
      <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-300 text-xs font-bold text-amber-950">
        ${escapeHtml(c.name)}
        <button type="button" onclick="deleteCategory('${escapeJs(c.id)}', '${escapeJs(c.name)}')" class="text-red-600 hover:text-red-800" title="Sil">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </span>
    `).join('');
  }
}

async function addCategory(e) {
  e.preventDefault();
  if (!sb) return;
  const name = document.getElementById('adm-cat-name').value.trim();
  if (!name) return;
  const { error } = await sb.from('categories').insert({ name });
  if (error) return showToast('Kategori eklenemedi: ' + error.message, true);
  document.getElementById('adm-cat-name').value = '';
  showToast('Kategori eklendi.');
  await loadCategoriesAndCourses();
  populateAdminCategories();
}

async function deleteCategory(id, name) {
  if (!sb) return;
  if (!confirm(`"${name}" kategorisini silmek istediğinize emin misiniz?`)) return;
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) return showToast('Kategori silinemedi: ' + error.message, true);
  showToast('Kategori silindi.');
  await loadCategoriesAndCourses();
  populateAdminCategories();
}

function renderPublicCustomFaqs() {
  const container = document.getElementById('home-faq-list');
  if (!container) return;

  container.querySelectorAll('.custom-faq-item').forEach(el => el.remove());

  cachedFaqs.forEach(item => {
    const details = document.createElement('details');
    details.className = 'custom-faq-item group rounded-xl border border-slate-200 bg-slate-50 p-4';

    const summary = document.createElement('summary');
    summary.className = 'cursor-pointer font-bold text-slate-900 select-none';
    summary.textContent = item.question;

    const p = document.createElement('p');
    p.className = 'mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line';
    p.textContent = item.answer;

    details.appendChild(summary);
    details.appendChild(p);
    container.appendChild(details);
  });
}

function renderAdminFaqs() {
  const badge = document.getElementById('admin-faq-count-badge');
  const box = document.getElementById('admin-faq-list');
  if (badge) badge.textContent = `${cachedFaqs.length} Soru`;
  if (!box) return;

  if (!cachedFaqs.length) {
    box.innerHTML = '<div class="text-slate-500">Yönetici panelinden eklenmiş özel SSS bulunmuyor.</div>';
    return;
  }

  box.innerHTML = cachedFaqs.map(item => `
    <div class="flex items-start justify-between gap-3 p-3 rounded-xl bg-white border border-emerald-200">
      <div class="space-y-1">
        <div class="font-bold text-slate-900">${escapeHtml(item.question)}</div>
        <div class="text-slate-600 whitespace-pre-line">${escapeHtml(item.answer)}</div>
      </div>
      <button type="button" onclick="deleteFaqItem('${escapeJs(item.id)}')"
        class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shrink-0">
        Sil
      </button>
    </div>
  `).join('');
}

async function loadFaqs() {
  if (sb) {
    const { data, error } = await sb.from('faqs').select('*').order('created_at', { ascending: true });
    if (!error && Array.isArray(data)) {
      cachedFaqs = data;
      localStorage.setItem('msa_custom_faqs', JSON.stringify(cachedFaqs));
    }
  }
  renderPublicCustomFaqs();
  renderAdminFaqs();
}

async function addFaqItem(e) {
  e.preventDefault();
  const question = (document.getElementById('adm-faq-question')?.value || '').trim();
  const answer = (document.getElementById('adm-faq-answer')?.value || '').trim();
  if (!question || !answer) return;

  const newItem = {
    id: String(Date.now()),
    question,
    answer
  };

  if (sb) {
    const { data, error } = await sb.from('faqs').insert({ question, answer }).select().maybeSingle();
    if (!error && data) {
      newItem.id = data.id;
    }
  }

  cachedFaqs.push(newItem);
  localStorage.setItem('msa_custom_faqs', JSON.stringify(cachedFaqs));

  e.target.reset();
  renderPublicCustomFaqs();
  renderAdminFaqs();
  showToast('SSS eklendi ve ana sayfada yayınlandı.');
}

async function deleteFaqItem(id) {
  if (!confirm('Bu SSS kaydını silmek istediğinize emin misiniz?')) return;

  if (sb) {
    await sb.from('faqs').delete().eq('id', id);
  }

  cachedFaqs = cachedFaqs.filter(x => String(x.id) !== String(id));
  localStorage.setItem('msa_custom_faqs', JSON.stringify(cachedFaqs));

  renderPublicCustomFaqs();
  renderAdminFaqs();
  showToast('SSS silindi.');
}

async function loadAllowedStudents() {
  if (!sb) return;
  const { data } = await sb.from('allowed_students').select('*').order('sicil_no', { ascending: true });
  const list = data || [];
  cachedAllowedStudents = list;
  const badge = document.getElementById('allowed-count-badge');
  if (badge) badge.textContent = `${list.length} İzinli Kişi`;
  const box = document.getElementById('allowed-students-list');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<span class="text-slate-500">Henüz izinli sicil/T.C. eklenmemiş.</span>';
    return;
  }
  box.innerHTML = list.map(item => {
    const label = [item.rank, item.full_name].filter(Boolean).join(' ').trim();
    return `
      <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-blue-200 font-semibold text-blue-950">
        ${escapeHtml(item.sicil_no)}${label ? ` • ${escapeHtml(label)}` : ''}
        <button type="button" onclick="removeAllowedStudent('${escapeJs(item.sicil_no)}')" class="text-red-600 hover:text-red-800" title="Çıkar">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </span>
    `;
  }).join('');
}

function exportAllowedStudentsTxt() {
  if (!cachedAllowedStudents.length) {
    return showToast('İndirilecek izinli sicil/T.C. kaydı bulunamadı.', true);
  }
  const lines = cachedAllowedStudents.map(item => {
    const parts = [normalizeSicil(item.sicil_no)];
    if ((item.full_name || '').trim()) parts.push(item.full_name.trim());
    if ((item.rank || '').trim()) parts.push(item.rank.trim());
    return parts.join(' - ');
  });
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `izinli-sicil-tc-${todayISO()}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('İzinli sicil/T.C. listesi TXT olarak indirildi.');
}

async function addAllowedStudent(e) {
  e.preventDefault();
  if (!sb) return;
  const sicil_no = normalizeSicil(document.getElementById('adm-allow-sicil').value);
  const rank = document.getElementById('adm-allow-rank').value.trim() || null;
  const full_name = document.getElementById('adm-allow-name').value.trim() || null;
  if (!sicil_no) return;
  const { error } = await sb.from('allowed_students').upsert({ sicil_no, rank, full_name }, { onConflict: 'sicil_no' });
  if (error) return showToast('Kayıt eklenemedi: ' + error.message, true);
  e.target.reset();
  showToast(`${sicil_no} izin listesine eklendi.`);
  loadAllowedStudents();
}

async function addBulkAllowedStudents(e) {
  e.preventDefault();
  if (!sb) return;
  const raw = document.getElementById('adm-bulk-sicil').value || '';
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return;

  const records = lines.map(line => {
    const parts = line.split(/\s+-\s+|\t|;/).map(p => p.trim());
    const sicil_no = normalizeSicil(parts[0]);
    const full_name = parts[1] || null;
    const rank = parts[2] || null;
    return { sicil_no, full_name, rank };
  }).filter(r => r.sicil_no);

  if (!records.length) return showToast('Geçerli satır bulunamadı.', true);

  const { error } = await sb.from('allowed_students').upsert(records, { onConflict: 'sicil_no' });
  if (error) return showToast('Toplu ekleme hatası: ' + error.message, true);
  e.target.reset();
  showToast(`${records.length} kayıt işlendi.`);
  loadAllowedStudents();
}

async function removeAllowedStudent(sicilNo) {
  if (!sb) return;
  const clean = normalizeSicil(sicilNo);
  const { error } = await sb.from('allowed_students').delete().eq('sicil_no', clean);
  if (error) return showToast('Silinemedi: ' + error.message, true);
  showToast(`${clean} izin listesinden çıkarıldı.`);
  loadAllowedStudents();
}

function populateAdminCourseSelects() {
  const selects = document.querySelectorAll('.admin-course-select');
  const opts = courses.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('');
  selects.forEach(s => {
    const prev = s.value;
    s.innerHTML = opts;
    if (prev && Array.from(s.options).some(o => o.value === prev)) s.value = prev;
  });
  refreshQuizCountForSelectedCourse();
  loadAdminCourseItems();
}

async function refreshQuizCountForSelectedCourse() {
  const badge = document.getElementById('adm-quiz-count-badge');
  const courseId = document.getElementById('adm-quiz-course')?.value;
  if (!badge || !sb || !courseId) {
    if (badge) badge.textContent = 'Seçili Kursta: 0 Soru';
    return;
  }
  const { count } = await sb
    .from('quiz_questions')
    .select('id', { count: 'exact', head: true })
    .eq('course_id', courseId);
  badge.textContent = `Seçili Kursta: ${count || 0} Soru`;
}

async function createCourse(e) {
  e.preventDefault();
  if (!sb) return;
  const payload = {
    title: document.getElementById('adm-course-title').value.trim(),
    category: document.getElementById('adm-course-category').value,
    cover_image_url: document.getElementById('adm-course-cover').value.trim() || null,
    doc_type: document.getElementById('adm-course-doctype').value,
    audience_type: document.getElementById('adm-course-audience')?.value || 'all',
    daily_lesson_limit: Number(document.getElementById('adm-course-limit').value || 2),
    pass_score: Number(document.getElementById('adm-course-pass').value || 70),
    max_quiz_attempts: Number(document.getElementById('adm-course-attempts').value || 3),
    validity_period: document.getElementById('adm-course-validity').value.trim() || '3 Yıl',
    org_top_title: document.getElementById('adm-course-orgtop').value.trim() || 'Ms-Academia',
    org_sub_title: document.getElementById('adm-course-orgsub').value.trim() || 'EĞİTİM VE BELGELENDİRME MERKEZİ',
    cert_heading: document.getElementById('adm-course-certheading').value.trim() || null,
    signer_name: document.getElementById('adm-course-signer').value.trim() || 'Ms-Academia Yönetimi',
    authority_title: document.getElementById('adm-course-auth').value.trim() || 'Eğitim Koordinatörlüğü',
    cert_body_template: document.getElementById('adm-course-certbody').value.trim() || null,
    description: document.getElementById('adm-course-desc').value.trim()
  };

  const { error } = await sb.from('courses').insert(payload);
  if (error) return showToast('Eğitim kaydedilemedi: ' + error.message, true);
  e.target.reset();
  showToast('Yeni eğitim oluşturuldu.');
  await loadCategoriesAndCourses();
  populateAdminCourseSelects();
}

async function createLesson(e) {
  e.preventDefault();
  if (!sb) return;
  const course_id = document.getElementById('adm-lesson-course').value;
  const title = document.getElementById('adm-lesson-title').value.trim();
  const lesson_order = Number(document.getElementById('adm-lesson-order').value || 1);
  const video_url = document.getElementById('adm-lesson-video').value.trim() || null;
  const content = document.getElementById('adm-lesson-text').value.trim();

  const { error } = await sb.from('lessons').insert({ course_id, title, lesson_order, video_url, content });
  if (error) return showToast('Ders eklenemedi: ' + error.message, true);

  document.getElementById('adm-lesson-title').value = '';
  document.getElementById('adm-lesson-order').value = String(lesson_order + 1);
  document.getElementById('adm-lesson-video').value = '';
  document.getElementById('adm-lesson-text').value = '';
  showToast('Ders eklendi.');
  loadAdminCourseItems();
}

async function createQuizQuestion(e) {
  e.preventDefault();
  if (!sb) return;
  const course_id = document.getElementById('adm-quiz-course').value;
  const question = document.getElementById('adm-quiz-q').value.trim();
  const options = {
    A: document.getElementById('adm-opt-a').value.trim(),
    B: document.getElementById('adm-opt-b').value.trim(),
    C: document.getElementById('adm-opt-c').value.trim(),
    D: document.getElementById('adm-opt-d').value.trim()
  };
  const correct_option = document.getElementById('adm-quiz-correct').value;

  const { error } = await sb.from('quiz_questions').insert({ course_id, question, options, correct_option });
  if (error) return showToast('Soru eklenemedi: ' + error.message, true);

  document.getElementById('adm-quiz-q').value = '';
  document.getElementById('adm-opt-a').value = '';
  document.getElementById('adm-opt-b').value = '';
  document.getElementById('adm-opt-c').value = '';
  document.getElementById('adm-opt-d').value = '';
  showToast('Soru kaydedildi.');
  refreshQuizCountForSelectedCourse();
  loadAdminCourseItems();
}

async function loadAdminCourseItems() {
  const coursesBox = document.getElementById('adm-courses-manage-list');
  const lessonsBox = document.getElementById('adm-lessons-manage-list');
  const questionsBox = document.getElementById('adm-questions-manage-list');
  if (!coursesBox || !lessonsBox || !questionsBox || !sb) return;

  coursesBox.innerHTML = courses.map(c => {
    const aud = typeof getAudienceBadgeInfo === 'function'
      ? getAudienceBadgeInfo(c.audience_type).label
      : 'Herkese Açık';
    return `
      <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50">
        <div>
          <strong class="text-slate-900">${escapeHtml(c.title)}</strong>
          <span class="text-xs text-slate-500 ml-2">${escapeHtml(c.category || '')} • ${escapeHtml(aud)} • ${escapeHtml(c.doc_type || 'Eğitim Sertifikası')}</span>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="openEditCourseModal('${escapeJs(c.id)}')" class="px-3 py-1 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">Düzenle</button>
          <button type="button" onclick="deleteCourseItem('${escapeJs(c.id)}', '${escapeJs(c.title)}')" class="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold">Sil</button>
        </div>
      </div>
    `;
  }).join('') || '<div class="text-slate-500 text-xs">Kayıtlı eğitim yok.</div>';

  const selectedCourseId = document.getElementById('adm-manage-course')?.value;
  if (!selectedCourseId) {
    lessonsBox.innerHTML = '<div class="text-slate-500 text-xs">Kurs seçin.</div>';
    questionsBox.innerHTML = '<div class="text-slate-500 text-xs">Kurs seçin.</div>';
    return;
  }

  const [{ data: lData }, { data: qData }] = await Promise.all([
    sb.from('lessons').select('*').eq('course_id', selectedCourseId).order('lesson_order', { ascending: true }),
    sb.from('quiz_questions').select('*').eq('course_id', selectedCourseId).order('created_at', { ascending: true })
  ]);

  lessonsBox.innerHTML = (lData || []).map(l => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white">
      <div class="truncate text-xs">
        <span class="font-bold text-indigo-900">#${l.lesson_order}</span>
        <strong class="text-slate-900 ml-1">${escapeHtml(l.title)}</strong>
        ${l.video_url ? '<span class="ml-1 text-emerald-700 font-semibold">[Video]</span>' : ''}
      </div>
      <button type="button" onclick="deleteLessonItem('${escapeJs(l.id)}')" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold">Sil</button>
    </div>
  `).join('') || '<div class="text-slate-500 text-xs">Bu kursa ait ders yok.</div>';

  questionsBox.innerHTML = (qData || []).map((q, idx) => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white">
      <div class="truncate text-xs">
        <span class="font-bold text-emerald-800">S${idx + 1}:</span>
        <span class="text-slate-900 ml-1">${escapeHtml(q.question)}</span>
        <span class="ml-1 font-bold text-blue-900">[${escapeHtml(q.correct_option)}]</span>
      </div>
      <button type="button" onclick="deleteQuizQuestionItem('${escapeJs(q.id)}')" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold">Sil</button>
    </div>
  `).join('') || '<div class="text-slate-500 text-xs">Bu kursa ait sınav sorusu yok.</div>';
}

function openEditCourseModal(courseId) {
  const c = courses.find(x => x.id === courseId);
  if (!c) return;
  document.getElementById('edit-c-id').value = c.id;
  document.getElementById('edit-c-title').value = c.title || '';
  document.getElementById('edit-c-category').value = c.category || '';
  document.getElementById('edit-c-cover').value = c.cover_image_url || '';
  document.getElementById('edit-c-doctype').value = c.doc_type || 'Eğitim Sertifikası';
  if (document.getElementById('edit-c-audience')) {
    document.getElementById('edit-c-audience').value = c.audience_type || 'all';
  }
  document.getElementById('edit-c-limit').value = c.daily_lesson_limit || 2;
  document.getElementById('edit-c-pass').value = c.pass_score || 70;
  document.getElementById('edit-c-attempts').value = c.max_quiz_attempts || 3;
  document.getElementById('edit-c-validity').value = c.validity_period || '3 Yıl';
  document.getElementById('edit-c-orgtop').value = c.org_top_title || 'Ms-Academia';
  document.getElementById('edit-c-orgsub').value = c.org_sub_title || 'EĞİTİM VE BELGELENDİRME MERKEZİ';
  document.getElementById('edit-c-certheading').value = c.cert_heading || '';
  document.getElementById('edit-c-signer').value = c.signer_name || 'Ms-Academia Yönetimi';
  document.getElementById('edit-c-auth').value = c.authority_title || 'Eğitim Koordinatörlüğü';
  document.getElementById('edit-c-certbody').value = c.cert_body_template || '';
  document.getElementById('edit-c-desc').value = c.description || '';
  document.getElementById('edit-course-modal').classList.remove('hidden');
}

function closeEditCourseModal() {
  document.getElementById('edit-course-modal').classList.add('hidden');
}

async function saveEditedCourse(e) {
  e.preventDefault();
  if (!sb) return;
  const id = document.getElementById('edit-c-id').value;
  const payload = {
    title: document.getElementById('edit-c-title').value.trim(),
    category: document.getElementById('edit-c-category').value,
    cover_image_url: document.getElementById('edit-c-cover').value.trim() || null,
    doc_type: document.getElementById('edit-c-doctype').value,
    audience_type: document.getElementById('edit-c-audience')?.value || 'all',
    daily_lesson_limit: Number(document.getElementById('edit-c-limit').value || 2),
    pass_score: Number(document.getElementById('edit-c-pass').value || 70),
    max_quiz_attempts: Number(document.getElementById('edit-c-attempts').value || 3),
    validity_period: document.getElementById('edit-c-validity').value.trim() || '3 Yıl',
    org_top_title: document.getElementById('edit-c-orgtop').value.trim() || 'Ms-Academia',
    org_sub_title: document.getElementById('edit-c-orgsub').value.trim() || 'EĞİTİM VE BELGELENDİRME MERKEZİ',
    cert_heading: document.getElementById('edit-c-certheading').value.trim() || null,
    signer_name: document.getElementById('edit-c-signer').value.trim() || 'Ms-Academia Yönetimi',
    authority_title: document.getElementById('edit-c-auth').value.trim() || 'Eğitim Koordinatörlüğü',
    cert_body_template: document.getElementById('edit-c-certbody').value.trim() || null,
    description: document.getElementById('edit-c-desc').value.trim()
  };

  const { error } = await sb.from('courses').update(payload).eq('id', id);
  if (error) return showToast('Güncellenemedi: ' + error.message, true);
  closeEditCourseModal();
  showToast('Eğitim bilgileri güncellendi.');
  await loadCategoriesAndCourses();
  populateAdminCourseSelects();
}

async function deleteCourseItem(id, title) {
  if (!sb) return;
  if (!confirm(`"${title}" eğitimini silmek istediğinize emin misiniz?`)) return;
  const { error } = await sb.from('courses').delete().eq('id', id);
  if (error) return showToast('Eğitim silinemedi: ' + error.message, true);
  showToast('Eğitim silindi.');
  await loadCategoriesAndCourses();
  populateAdminCourseSelects();
}

async function deleteLessonItem(id) {
  if (!sb) return;
  if (!confirm('Bu dersi silmek istediğinize emin misiniz?')) return;
  const { error } = await sb.from('lessons').delete().eq('id', id);
  if (error) return showToast('Ders silinemedi: ' + error.message, true);
  showToast('Ders silindi.');
  loadAdminCourseItems();
}

async function deleteQuizQuestionItem(id) {
  if (!sb) return;
  if (!confirm('Bu sınav sorusunu silmek istediğinize emin misiniz?')) return;
  const { error } = await sb.from('quiz_questions').delete().eq('id', id);
  if (error) return showToast('Soru silinemedi: ' + error.message, true);
  showToast('Soru silindi.');
  refreshQuizCountForSelectedCourse();
  loadAdminCourseItems();
}
