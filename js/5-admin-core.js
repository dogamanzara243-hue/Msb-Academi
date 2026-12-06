// =========================================================
// 5. YÖNETİCİ PANELİ: GİRİŞ, EĞİTİM, DERS, SINAV VE İZİN LİSTESİ
// =========================================================

function openAdminAccess() {
  if (adminUnlocked) {
    navigateView('admin');
    return;
  }
  const modal = document.getElementById('admin-login-modal');
  if (modal) {
    modal.classList.remove('hidden');
  } else {
    navigateView('admin');
  }
}

function closeAdminLoginModal() {
  document.getElementById('admin-login-modal')?.classList.add('hidden');
}

async function submitAdminLogin(e) {
  e.preventDefault();
  if (!sb) {
    return showToast('Supabase bağlantısı kurulmamış.', true);
  }

  const email = (document.getElementById('admin-email')?.value || '').trim();
  const password = document.getElementById('admin-password')?.value || '';

  if (!email || !password) {
    return showToast('E-posta ve şifre zorunludur.', true);
  }

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    return showToast('Yönetici girişi başarısız: ' + error.message, true);
  }

  adminUnlocked = Boolean(data?.session);
  closeAdminLoginModal();
  showToast('Yönetici oturumu açıldı.');
  navigateView('admin');
}

async function logoutAdmin() {
  if (sb?.auth?.signOut) {
    await sb.auth.signOut().catch(() => {});
  }
  adminUnlocked = false;
  showToast('Yönetici oturumu kapatıldı.');
  navigateView('home');
}

function populateAdminCategories() {
  const select = document.getElementById('admin-course-category');
  const listEl = document.getElementById('admin-categories-list');

  const names = new Set(['Genel']);
  categories.forEach(c => { if (c.name) names.add(c.name); });
  courses.forEach(c => { if (c.category) names.add(c.category); });

  if (select) {
    const currentVal = select.value;
    select.innerHTML = Array.from(names).map(n =>
      `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`
    ).join('');
    if (currentVal && Array.from(names).includes(currentVal)) {
      select.value = currentVal;
    }
  }

  if (listEl) {
    listEl.innerHTML = categories.length
      ? categories.map(c => `
          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <span class="font-bold text-slate-800">${escapeHtml(c.name)}</span>
            <button type="button" onclick="deleteCategory('${escapeJs(c.id)}')" class="text-red-600 hover:underline font-bold">Sil</button>
          </div>`).join('')
      : '<div class="text-xs text-slate-500">Ek kategori kaydı yok (varsayılan: Genel).</div>';
  }
}

async function addCategory(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı kurulmamış.', true);
  const input = document.getElementById('admin-new-category');
  const name = (input?.value || '').trim();
  if (!name) return showToast('Kategori adı girin.', true);

  const { error } = await sb.from('categories').upsert({ name }, { onConflict: 'name' });
  if (error) return showToast('Kategori eklenemedi: ' + error.message, true);

  if (input) input.value = '';
  showToast('Kategori eklendi.');
  if (typeof loadCategoriesAndCourses === 'function') await loadCategoriesAndCourses();
  populateAdminCategories();
}

async function deleteCategory(id) {
  if (!sb) return;
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) return showToast('Kategori silinemedi: ' + error.message, true);
  showToast('Kategori silindi.');
  if (typeof loadCategoriesAndCourses === 'function') await loadCategoriesAndCourses();
  populateAdminCategories();
}

function resetCourseForm() {
  const form = document.getElementById('admin-course-form');
  form?.reset();
  const idEl = document.getElementById('admin-course-id');
  if (idEl) idEl.value = '';

  const audEl = document.getElementById('admin-course-audience');
  if (audEl) audEl.value = 'all';

  const limitEl = document.getElementById('admin-course-limit');
  if (limitEl) limitEl.value = '2';

  const passEl = document.getElementById('admin-course-pass');
  if (passEl) passEl.value = '70';

  const attEl = document.getElementById('admin-course-attempts');
  if (attEl) attEl.value = '3';

  const valEl = document.getElementById('admin-course-validity');
  if (valEl) valEl.value = '3 Yıl';

  const orgTopEl = document.getElementById('admin-cert-org-top');
  if (orgTopEl) orgTopEl.value = 'Msb-Academi';

  const orgSubEl = document.getElementById('admin-cert-org-sub');
  if (orgSubEl) orgSubEl.value = 'EĞİTİM VE BELGELENDİRME MERKEZİ';

  const signerEl = document.getElementById('admin-cert-signer');
  if (signerEl) signerEl.value = 'Msb-Academi Yönetimi';

  const authEl = document.getElementById('admin-cert-authority');
  if (authEl) authEl.value = 'Eğitim Koordinatörlüğü';
}

function editCourseForAdmin(courseId) {
  const c = courses.find(x => String(x.id) === String(courseId));
  if (!c) return;

  document.getElementById('admin-course-id').value = c.id || '';
  document.getElementById('admin-course-title').value = c.title || '';
  document.getElementById('admin-course-desc').value = c.description || '';
  document.getElementById('admin-course-category').value = c.category || 'Genel';
  document.getElementById('admin-course-cover').value = c.cover_image_url || '';
  document.getElementById('admin-course-audience').value = c.audience_type || 'all';
  document.getElementById('admin-course-doctype').value = c.doc_type || 'Eğitim Sertifikası';
  document.getElementById('admin-course-limit').value = c.daily_lesson_limit ?? 2;
  document.getElementById('admin-course-pass').value = c.pass_score ?? 70;
  document.getElementById('admin-course-attempts').value = c.max_quiz_attempts ?? 3;
  document.getElementById('admin-course-validity').value = c.validity_period || '3 Yıl';

  if (document.getElementById('admin-cert-org-top')) {
    document.getElementById('admin-cert-org-top').value = c.org_top_title || 'Msb-Academi';
  }
  if (document.getElementById('admin-cert-org-sub')) {
    document.getElementById('admin-cert-org-sub').value = c.org_sub_title || 'EĞİTİM VE BELGELENDİRME MERKEZİ';
  }
  if (document.getElementById('admin-cert-heading')) {
    document.getElementById('admin-cert-heading').value = c.cert_heading || '';
  }
  if (document.getElementById('admin-cert-signer')) {
    document.getElementById('admin-cert-signer').value = c.signer_name || 'Msb-Academi Yönetimi';
  }
  if (document.getElementById('admin-cert-authority')) {
    document.getElementById('admin-cert-authority').value = c.authority_title || 'Eğitim Koordinatörlüğü';
  }
  if (document.getElementById('admin-cert-body')) {
    document.getElementById('admin-cert-body').value = c.cert_body_template || '';
  }

  document.getElementById('admin-course-form')?.scrollIntoView({ behavior: 'smooth' });
  showToast(`"${c.title}" düzenleme moduna alındı.`);
}

async function saveCourseForAdmin(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı kurulmamış.', true);

  const id = (document.getElementById('admin-course-id')?.value || '').trim();
  const title = (document.getElementById('admin-course-title')?.value || '').trim();
  if (!title) return showToast('Eğitim başlığı zorunludur.', true);

  const payload = {
    title,
    description: (document.getElementById('admin-course-desc')?.value || '').trim(),
    category: (document.getElementById('admin-course-category')?.value || 'Genel').trim(),
    cover_image_url: (document.getElementById('admin-course-cover')?.value || '').trim() || null,
    audience_type: document.getElementById('admin-course-audience')?.value || 'all',
    doc_type: (document.getElementById('admin-course-doctype')?.value || 'Eğitim Sertifikası').trim(),
    daily_lesson_limit: Math.max(1, Number(document.getElementById('admin-course-limit')?.value || 2)),
    pass_score: Math.min(100, Math.max(1, Number(document.getElementById('admin-course-pass')?.value || 70))),
    max_quiz_attempts: Math.max(1, Number(document.getElementById('admin-course-attempts')?.value || 3)),
    validity_period: (document.getElementById('admin-course-validity')?.value || '3 Yıl').trim(),
    org_top_title: (document.getElementById('admin-cert-org-top')?.value || 'Msb-Academi').trim(),
    org_sub_title: (document.getElementById('admin-cert-org-sub')?.value || 'EĞİTİM VE BELGELENDİRME MERKEZİ').trim(),
    cert_heading: (document.getElementById('admin-cert-heading')?.value || '').trim() || null,
    signer_name: (document.getElementById('admin-cert-signer')?.value || 'Msb-Academi Yönetimi').trim(),
    authority_title: (document.getElementById('admin-cert-authority')?.value || 'Eğitim Koordinatörlüğü').trim(),
    cert_body_template: (document.getElementById('admin-cert-body')?.value || '').trim() || null
  };

  let res;
  if (id) {
    res = await sb.from('courses').update(payload).eq('id', id).select().maybeSingle();
  } else {
    res = await sb.from('courses').insert(payload).select().maybeSingle();
  }

  if (res.error) {
    return showToast('Eğitim kaydedilemedi: ' + res.error.message, true);
  }

  showToast(id ? 'Eğitim güncellendi.' : 'Yeni eğitim oluşturuldu.');
  resetCourseForm();

  if (typeof loadCategoriesAndCourses === 'function') await loadCategoriesAndCourses();
  populateAdminCategories();
  populateAdminCourseSelects();
}

async function deleteCourseForAdmin(courseId) {
  if (!sb || !courseId) return;
  const { error } = await sb.from('courses').delete().eq('id', courseId);
  if (error) return showToast('Eğitim silinemedi: ' + error.message, true);

  showToast('Eğitim silindi.');
  if (typeof loadCategoriesAndCourses === 'function') await loadCategoriesAndCourses();
  populateAdminCategories();
  populateAdminCourseSelects();
}

function populateAdminCourseSelects() {
  const lessonCourseSel = document.getElementById('admin-lesson-course');
  const quizCourseSel = document.getElementById('admin-quiz-course');
  const adminCoursesList = document.getElementById('admin-courses-list');

  const optionsHtml = courses.length
    ? courses.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('')
    : '<option value="">Önce eğitim ekleyin</option>';

  if (lessonCourseSel) {
    const prev = lessonCourseSel.value;
    lessonCourseSel.innerHTML = optionsHtml;
    if (prev && courses.some(c => String(c.id) === String(prev))) lessonCourseSel.value = prev;
  }

  if (quizCourseSel) {
    const prev = quizCourseSel.value;
    quizCourseSel.innerHTML = optionsHtml;
    if (prev && courses.some(c => String(c.id) === String(prev))) quizCourseSel.value = prev;
  }

  if (adminCoursesList) {
    adminCoursesList.innerHTML = courses.length
      ? courses.map(c => {
          const badge = typeof getAudienceBadgeInfo === 'function'
            ? getAudienceBadgeInfo(c.audience_type)
            : { label: c.audience_type || 'Herkese Açık', badgeClass: 'bg-slate-100 text-slate-800' };
          return `
            <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <strong class="text-sm text-slate-900">${escapeHtml(c.title)}</strong>
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge.badgeClass}">${escapeHtml(badge.label)}</span>
                  <span class="text-[11px] text-slate-500">${escapeHtml(c.category || 'Genel')}</span>
                </div>
                <div class="text-xs text-slate-500">
                  Kota: ${c.daily_lesson_limit || 2}/gün • Geçme: %${c.pass_score || 70} • Hak: ${c.max_quiz_attempts || 3} • Geçerlilik: ${escapeHtml(c.validity_period || '3 Yıl')}
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" onclick="editCourseForAdmin('${escapeJs(c.id)}')" class="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-bold">Düzenle</button>
                <button type="button" onclick="deleteCourseForAdmin('${escapeJs(c.id)}')" class="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold">Sil</button>
              </div>
            </div>`;
        }).join('')
      : '<div class="text-xs text-slate-500">Henüz kayıtlı eğitim yok.</div>';
  }

  if (lessonCourseSel?.value) loadAdminCourseLessons(lessonCourseSel.value);
  if (quizCourseSel?.value) loadAdminCourseQuestions(quizCourseSel.value);
}

async function loadAdminCourseLessons(courseId) {
  const listEl = document.getElementById('admin-lessons-list');
  if (!listEl) return;
  if (!sb || !courseId) {
    listEl.innerHTML = '<div class="text-xs text-slate-500">Dersleri görmek için eğitim seçin.</div>';
    return;
  }

  const { data, error } = await sb
    .from('lessons')
    .select('*')
    .eq('course_id', courseId)
    .order('lesson_order', { ascending: true });

  if (error) {
    listEl.innerHTML = `<div class="text-xs text-red-600">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  listEl.innerHTML = rows.length
    ? rows.map((l, idx) => `
        <div class="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs">
          <div>
            <strong>${idx + 1}.</strong> ${escapeHtml(l.title)}
            ${l.video_url ? '<span class="ml-2 text-blue-700 font-semibold">[Video]</span>' : ''}
          </div>
          <button type="button" onclick="deleteLessonForAdmin('${escapeJs(l.id)}', '${escapeJs(courseId)}')" class="text-red-600 font-bold hover:underline">Sil</button>
        </div>`).join('')
    : '<div class="text-xs text-slate-500">Bu eğitime henüz ders eklenmemiş.</div>';
}

async function addLessonForAdmin(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı kurulmamış.', true);

  const courseId = document.getElementById('admin-lesson-course')?.value;
  const title = (document.getElementById('admin-lesson-title')?.value || '').trim();
  const content = (document.getElementById('admin-lesson-content')?.value || '').trim();
  const videoUrl = (document.getElementById('admin-lesson-video')?.value || '').trim();
  const orderVal = Number(document.getElementById('admin-lesson-order')?.value || 1);

  if (!courseId || !title) {
    return showToast('Eğitim seçimi ve ders başlığı zorunludur.', true);
  }

  const { error } = await sb.from('lessons').insert({
    course_id: courseId,
    title,
    content,
    video_url: videoUrl || null,
    lesson_order: Math.max(1, orderVal)
  });

  if (error) return showToast('Ders eklenemedi: ' + error.message, true);

  document.getElementById('admin-lesson-title').value = '';
  document.getElementById('admin-lesson-content').value = '';
  document.getElementById('admin-lesson-video').value = '';
  showToast('Ders eklendi.');
  await loadAdminCourseLessons(courseId);
}

async function deleteLessonForAdmin(lessonId, courseId) {
  if (!sb || !lessonId) return;
  const { error } = await sb.from('lessons').delete().eq('id', lessonId);
  if (error) return showToast('Ders silinemedi: ' + error.message, true);
  showToast('Ders silindi.');
  await loadAdminCourseLessons(courseId);
}

async function loadAdminCourseQuestions(courseId) {
  const listEl = document.getElementById('admin-questions-list');
  if (!listEl) return;
  if (!sb || !courseId) {
    listEl.innerHTML = '<div class="text-xs text-slate-500">Soruları görmek için eğitim seçin.</div>';
    return;
  }

  const { data, error } = await sb
    .from('quiz_questions')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: true });

  if (error) {
    listEl.innerHTML = `<div class="text-xs text-red-600">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  listEl.innerHTML = rows.length
    ? rows.map((q, idx) => `
        <div class="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs">
          <div>
            <strong>S${idx + 1}:</strong> ${escapeHtml(q.question)}
            <span class="ml-2 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">Doğru: ${escapeHtml(q.correct_option)}</span>
          </div>
          <button type="button" onclick="deleteQuestionForAdmin('${escapeJs(q.id)}', '${escapeJs(courseId)}')" class="text-red-600 font-bold hover:underline">Sil</button>
        </div>`).join('')
    : '<div class="text-xs text-slate-500">Bu eğitime henüz sınav sorusu eklenmemiş.</div>';
}

async function addQuestionForAdmin(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı kurulmamış.', true);

  const courseId = document.getElementById('admin-quiz-course')?.value;
  const question = (document.getElementById('admin-quiz-question')?.value || '').trim();
  const optA = (document.getElementById('admin-quiz-a')?.value || '').trim();
  const optB = (document.getElementById('admin-quiz-b')?.value || '').trim();
  const optC = (document.getElementById('admin-quiz-c')?.value || '').trim();
  const optD = (document.getElementById('admin-quiz-d')?.value || '').trim();
  const correctOption = (document.getElementById('admin-quiz-correct')?.value || 'A').toUpperCase();

  if (!courseId || !question || !optA || !optB) {
    return showToast('Eğitim, soru metni ve en az A-B şıkları zorunludur.', true);
  }

  const options = { A: optA, B: optB };
  if (optC) options.C = optC;
  if (optD) options.D = optD;

  const { error } = await sb.from('quiz_questions').insert({
    course_id: courseId,
    question,
    options,
    correct_option: correctOption
  });

  if (error) return showToast('Soru eklenemedi: ' + error.message, true);

  document.getElementById('admin-quiz-question').value = '';
  document.getElementById('admin-quiz-a').value = '';
  document.getElementById('admin-quiz-b').value = '';
  document.getElementById('admin-quiz-c').value = '';
  document.getElementById('admin-quiz-d').value = '';
  showToast('Sınav sorusu eklendi.');
  await loadAdminCourseQuestions(courseId);
}

async function deleteQuestionForAdmin(questionId, courseId) {
  if (!sb || !questionId) return;
  const { error } = await sb.from('quiz_questions').delete().eq('id', questionId);
  if (error) return showToast('Soru silinemedi: ' + error.message, true);
  showToast('Soru silindi.');
  await loadAdminCourseQuestions(courseId);
}

async function loadAllowedStudents() {
  const listEl = document.getElementById('admin-allowed-list');
  if (!listEl) return;
  if (!sb) {
    listEl.innerHTML = '<div class="text-xs text-amber-700">Supabase bağlantısı bekleniyor.</div>';
    return;
  }

  const { data, error } = await sb
    .from('allowed_students')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    listEl.innerHTML = `<div class="text-xs text-red-600">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  listEl.innerHTML = rows.length
    ? rows.map(r => {
        const typeLabel = r.login_type === 'civil' ? 'Sivil (T.C.)' : 'Kurumsal (Sicil)';
        const statusLabel = r.is_active === false ? 'Pasif' : 'Aktif';
        return `
          <div class="p-3 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <strong class="text-slate-900">${escapeHtml(r.full_name)}</strong>
              <span class="ml-2 font-mono text-slate-600">${escapeHtml(r.sicil_no)}</span>
              <span class="ml-2 px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-700">${escapeHtml(typeLabel)}</span>
              ${r.rank ? `<span class="ml-2 text-slate-500">• ${escapeHtml(r.rank)}</span>` : ''}
              <span class="ml-2 font-bold ${r.is_active === false ? 'text-red-600' : 'text-emerald-700'}">[${statusLabel}]</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="toggleAllowedStudentActive('${escapeJs(r.id)}', ${r.is_active === false})" class="px-2.5 py-1 rounded bg-slate-200 hover:bg-slate-300 font-bold">
                ${r.is_active === false ? 'Aktif Et' : 'Pasif Yap'}
              </button>
              <button type="button" onclick="deleteAllowedStudent('${escapeJs(r.id)}')" class="text-red-600 font-bold hover:underline">Sil</button>
            </div>
          </div>`;
      }).join('')
    : '<div class="text-xs text-slate-500">İzin listesinde henüz kayıt bulunmuyor.</div>';
}

async function addAllowedStudent(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı kurulmamış.', true);

  const rawId = (document.getElementById('allow-sicil')?.value || '').trim();
  const fullName = (document.getElementById('allow-name')?.value || '').trim();
  const rank = (document.getElementById('allow-rank')?.value || '').trim();
  const loginType = document.getElementById('allow-type')?.value || 'corporate';

  const normalizedId = loginType === 'civil'
    ? rawId.replace(/\D/g, '')
    : normalizeSicil(rawId);

  if (!normalizedId || !fullName) {
    return showToast('Kimlik/Sicil No ve Ad Soyad zorunludur.', true);
  }

  if (loginType === 'civil' && typeof validateTurkishId === 'function' && !validateTurkishId(normalizedId)) {
    return showToast('Geçersiz 11 haneli T.C. Kimlik Numarası.', true);
  }

  const { error } = await sb.from('allowed_students').upsert({
    sicil_no: normalizedId,
    full_name: fullName,
    rank: loginType === 'civil' ? 'Sivil Katılımcı' : (rank || 'Personel'),
    login_type: loginType,
    is_active: true
  }, { onConflict: 'sicil_no' });

  if (error) return showToast('İzin kaydı eklenemedi: ' + error.message, true);

  document.getElementById('allow-sicil').value = '';
  document.getElementById('allow-name').value = '';
  document.getElementById('allow-rank').value = '';
  showToast('İzin listesi güncellendi.');
  await loadAllowedStudents();
}

async function toggleAllowedStudentActive(id, nextActive) {
  if (!sb || !id) return;
  const { error } = await sb.from('allowed_students').update({ is_active: Boolean(nextActive) }).eq('id', id);
  if (error) return showToast('Durum güncellenemedi: ' + error.message, true);
  showToast('İzin durumu güncellendi.');
  await loadAllowedStudents();
}

async function deleteAllowedStudent(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('allowed_students').delete().eq('id', id);
  if (error) return showToast('Kayıt silinemedi: ' + error.message, true);
  showToast('Kayıt silindi.');
  await loadAllowedStudents();
}

async function loadFaqs() {
  const listEl = document.getElementById('faq-accordion-list') || document.getElementById('admin-faq-list');
  if (!listEl) return;
  if (!sb) return;

  const { data } = await sb.from('faqs').select('*').order('created_at', { ascending: true });
  const rows = data || [];

  if (document.getElementById('faq-accordion-list')) {
    document.getElementById('faq-accordion-list').innerHTML = rows.length
      ? rows.map
