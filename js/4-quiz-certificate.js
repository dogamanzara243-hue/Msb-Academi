// =========================================================
// MSB-ACADEMI | 4. SINAV, BELGE ÜRETİMİ & QR DOĞRULAMA
// =========================================================

let activeQuizCourse = null;
let activeQuizQuestions = [];

function formatIdentityLabel(rawId) {
  const clean = normalizeSicil(rawId || '');
  if (!clean) return '-';
  return /^\d{11}$/.test(clean) ? `T.C. No: ${clean}` : `Sicil No: ${clean}`;
}

function formatAudienceLabel(courseObj) {
  const t = courseObj?.audience_type || 'all';
  if (t === 'civil') return 'Sivil Eğitim (Sadece T.C.)';
  if (t === 'corporate') return 'Kurumsal Eğitim (Sadece Sicil)';
  return 'Herkese Açık Eğitim';
}

function generateCertificateNo() {
  const yr = new Date().getFullYear();
  const rnd = Math.floor(100000 + Math.random() * 900000);
  return `MSB-${yr}-${rnd}`;
}

function buildVerifyUrl(certNo) {
  const base = PORTAL_BASE_URL.endsWith('/') ? PORTAL_BASE_URL : `${PORTAL_BASE_URL}/`;
  return `${base}?cert=${encodeURIComponent(certNo)}`;
}

function closeQuizModal() {
  const modal = document.getElementById('quiz-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  activeQuizCourse = null;
  activeQuizQuestions = [];
}

async function openQuizModal(courseId) {
  if (!student || !student.sicil_no) {
    showToast('Sınava girmek için önce Kullanıcı Girişi yapmalısınız.', true);
    openStudentModal();
    return;
  }

  const course = (courses || []).find(c => c.id === courseId) || currentCourse;
  if (!course) return;

  const access = typeof canAccessCourse === 'function'
    ? canAccessCourse(course)
    : { allowed: true, reason: '' };

  if (!access.allowed) {
    showToast(access.reason || 'Bu sınava erişim yetkiniz bulunmuyor.', true);
    return;
  }

  let progress = currentProgress;
  if (sb) {
    const { data } = await sb
      .from('user_progress')
      .select('*')
      .eq('sicil_no', student.sicil_no)
      .eq('course_id', course.id)
      .maybeSingle();
    progress = data || progress;
  }

  let lessons = currentLessons;
  if (sb && (!lessons || !lessons.length || currentCourse?.id !== course.id)) {
    const { data } = await sb
      .from('lessons')
      .select('*')
      .eq('course_id', course.id)
      .order('order_no', { ascending: true });
    lessons = data || [];
  }

  const completedIds = Array.isArray(progress?.completed_lessons) ? progress.completed_lessons : [];
  if (!lessons.length || completedIds.length < lessons.length) {
    showToast('Sınava girebilmek için kursun tüm derslerini tamamlamalısınız.', true);
    return;
  }

  const maxAttempts = Number(course.max_attempts || 3);
  const attemptsUsed = Number(progress?.attempts_used || 0);
  if (attemptsUsed >= maxAttempts && !progress?.passed) {
    showToast(`Sınav hakkınız (${maxAttempts}) dolmuştur. Yönetici ile iletişime geçin.`, true);
    return;
  }

  let questions = [];
  if (sb) {
    const { data, error } = await sb
      .from('quiz_questions')
      .select('*')
      .eq('course_id', course.id)
      .order('created_at', { ascending: true });
    if (error) {
      showToast('Sınav soruları yüklenemedi: ' + error.message, true);
      return;
    }
    questions = data || [];
  }

  if (!questions.length) {
    showToast('Bu eğitim için henüz sınav sorusu tanımlanmamış.', true);
    return;
  }

  activeQuizCourse = course;
  activeQuizQuestions = questions;
  currentProgress = progress;

  const body = document.getElementById('quiz-modal-body');
  if (!body) return;

  body.innerHTML = `
    <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
      <div>
        <div class="text-xs font-bold uppercase text-emerald-700">Değerlendirme Sınavı</div>
        <h3 class="font-extrabold text-lg text-slate-900">${escapeHtml(course.title)}</h3>
      </div>
      <button type="button" onclick="closeQuizModal()" class="text-slate-400 hover:text-slate-700">
        <i class="fa-solid fa-xmark text-lg"></i>
      </button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">
      <span>Geçme Notu: <strong>%${course.passing_score || 70}</strong></span>
      <span>Kullanılan Hak: <strong>${attemptsUsed} / ${maxAttempts}</strong></span>
      <span>Soru Sayısı: <strong>${questions.length}</strong></span>
    </div>

    <form id="quiz-submit-form" onsubmit="submitQuiz(event)" class="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
      ${questions.map((q, idx) => `
        <div class="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
          <div class="font-bold text-sm text-slate-900">${idx + 1}. ${escapeHtml(q.question_text)}</div>
          <div class="space-y-1.5 text-xs sm:text-sm">
            ${['A', 'B', 'C', 'D'].map(opt => {
              const colKey = `option_${opt.toLowerCase()}`;
              return `
                <label class="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input type="radio" name="q_${q.id}" value="${opt}" required class="accent-blue-900" />
                  <span class="font-bold text-slate-700">${opt})</span>
                  <span class="text-slate-800">${escapeHtml(q[colKey] || '')}</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>
      `).join('')}

      <div class="flex items-center justify-end gap-2 pt-2">
        <button type="button" onclick="closeQuizModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">
          Vazgeç
        </button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold">
          Sınavı Bitir ve Değerlendir
        </button>
      </div>
    </form>
  `;

  const modal = document.getElementById('quiz-modal');
  modal?.classList.remove('hidden');
  modal?.classList.add('flex');
}

async function submitQuiz(e) {
  e.preventDefault();
  if (!activeQuizCourse || !activeQuizQuestions.length || !student?.sicil_no) return;

  let correctCount = 0;
  for (const q of activeQuizQuestions) {
    const chosen = document.querySelector(`input[name="q_${q.id}"]:checked`)?.value || '';
    if (chosen === q.correct_option) {
      correctCount += 1;
    }
  }

  const score = Math.round((correctCount / activeQuizQuestions.length) * 100);
  const passScore = Number(activeQuizCourse.passing_score || 70);
  const passed = score >= passScore;
  const nextAttempts = Number(currentProgress?.attempts_used || 0) + 1;

  const progressPayload = {
    sicil_no: student.sicil_no,
    full_name: student.full_name || '',
    rank: student.rank || '',
    user_type: student.user_type || 'corporate',
    email: student.email || '',
    phone: student.phone || '',
    bio: student.bio || '',
    course_id: activeQuizCourse.id,
    completed_lessons: Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [],
    daily_completed: (currentProgress?.daily_completed && typeof currentProgress.daily_completed === 'object')
      ? currentProgress.daily_completed
      : {},
    attempts_used: nextAttempts,
    last_score: score,
    passed: Boolean(currentProgress?.passed || passed),
    completed_at: currentProgress?.completed_at || new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  if (sb) {
    const { data, error } = await sb
      .from('user_progress')
      .upsert(progressPayload, { onConflict: 'sicil_no,course_id' })
      .select()
      .maybeSingle();

    if (error) {
      showToast('Sınav sonucu kaydedilemedi: ' + error.message, true);
      return;
    }
    currentProgress = data || progressPayload;
  } else {
    currentProgress = progressPayload;
  }

  const finishedCourse = activeQuizCourse;
  closeQuizModal();

  if (!passed) {
    showToast(`Puanınız: %${score} (Geçme notu: %${passScore}). Tekrar deneyebilirsiniz.`, true);
    if (currentCourse?.id === finishedCourse.id && typeof selectCourse === 'function') {
      await selectCourse(finishedCourse.id);
    }
    return;
  }

  let certRecord = null;
  if (sb) {
    const { data: existingCert } = await sb
      .from('certificates')
      .select('*')
      .eq('sicil_no', student.sicil_no)
      .eq('course_id', finishedCourse.id)
      .maybeSingle();

    if (existingCert) {
      certRecord = existingCert;
    } else {
      const certPayload = {
        cert_no: generateCertificateNo(),
        sicil_no: student.sicil_no,
        full_name: student.full_name || '',
        rank: student.rank || '',
        course_id: finishedCourse.id,
        course_title: finishedCourse.title,
        certificate_type: finishedCourse.certificate_type || 'Eğitim Sertifikası',
        score,
        validity_period: finishedCourse.validity_period || 'Süresiz',
        is_valid: true
      };

      const { data: inserted, error: certErr } = await sb
        .from('certificates')
        .insert([certPayload])
        .select()
        .maybeSingle();

      if (certErr) {
        showToast('Belge kaydı oluşturulamadı: ' + certErr.message, true);
        return;
      }
      certRecord = inserted || certPayload;
    }
  }

  showToast(`Tebrikler! Sınavı %${score} puanla geçtiniz ve belgeniz oluşturuldu.`);

  if (currentCourse?.id === finishedCourse.id && typeof selectCourse === 'function') {
    await selectCourse(finishedCourse.id);
  }

  if (certRecord) {
    openCertificateModal(certRecord, finishedCourse);
  }
}

async function openCourseCertificate(courseId) {
  if (!student || !student.sicil_no) {
    showToast('Belgeyi görüntülemek için önce Kullanıcı Girişi yapmalısınız.', true);
    openStudentModal();
    return;
  }

  const course = (courses || []).find(c => c.id === courseId) || currentCourse;
  if (!sb) return;

  const { data: cert, error } = await sb
    .from('certificates')
    .select('*')
    .eq('sicil_no', student.sicil_no)
    .eq('course_id', courseId)
    .maybeSingle();

  if (error || !cert) {
    showToast('Bu eğitim için düzenlenmiş belge bulunamadı.', true);
    return;
  }

  openCertificateModal(cert, course);
}

function closeCertificateModal() {
  const modal = document.getElementById('certificate-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function printCertificateSheet() {
  const certArea = document.getElementById('printable-cert-area');
  const portal = document.getElementById('print-portal');
  if (!certArea || !portal) {
    window.print();
    return;
  }
  portal.innerHTML = certArea.outerHTML;
  portal.classList.remove('hidden');
  window.print();
  setTimeout(() => {
    portal.innerHTML = '';
    portal.classList.add('hidden');
  }, 400);
}

function openCertificateModal(cert, courseObj = null) {
  const body = document.getElementById('certificate-modal-body');
  if (!body || !cert) return;

  const cObj = courseObj || (courses || []).find(c => c.id === cert.course_id) || {};
  const fullName = formatDisplayName(cert) || cert.full_name || '';
  const idLabel = formatIdentityLabel(cert.sicil_no);
  const audienceText = formatAudienceLabel(cObj);
  const issueDate = formatDateTR(cert.issued_at);
  const verifyUrl = buildVerifyUrl(cert.cert_no);
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(verifyUrl)}`;

  const templateText = (cObj.cert_body_template || '').trim();
  const bodyText = templateText
    ? templateText
        .replace(/\{TARIH\}/g, issueDate)
        .replace(/\{EGITIM_ADI\}/g, cert.course_title || '')
        .replace(/\{AD_SOYAD\}/g, fullName)
        .replace(/\{ERISIM_TURU\}/g, audienceText)
    : `${fullName} (${idLabel}), "${cert.course_title}" (${audienceText}) eğitim programını %${cert.score || 0} başarı puanıyla tamamlayarak bu belgeyi almaya hak kazanmıştır.`;

  const statusBadge = cert.is_valid === false
    ? '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800">İPTAL EDİLMİŞ BELGE</span>'
    : '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">GEÇERLİ BELGE</span>';

  body.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
      <div class="flex items-center gap-2">
        <h3 class="font-extrabold text-base text-slate-900">Belge Görüntüleme</h3>
        ${statusBadge}
      </div>
      <div class="flex items-center gap-2">
        <button type="button" onclick="printCertificateSheet()" class="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
          <i class="fa-solid fa-print mr-1"></i>Yazdır / PDF
        </button>
        <button type="button" onclick="closeCertificateModal()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">
          Kapat
        </button>
      </div>
    </div>

    <div id="printable-cert-area" class="cert-frame">
      <div class="cert-sheet space-y-6">
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-stone-400/50 pb-4">
          <div class="flex items-center gap-3">
            ${cObj.cert_image_url
              ? `<img src="${escapeHtml(cObj.cert_image_url)}" alt="Belge Görseli" class="w-16 h-16 object-contain rounded border border-stone-400/50 bg-white/70 p-1" />`
              : `<div class="w-12 h-12 rounded-full border-2 border-stone-600 flex items-center justify-center font-extrabold text-sm">MSB</div>`
            }
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-stone-700">${escapeHtml(cObj.org_header || 'Msb-Academi')}</div>
              <div class="text-[11px] font-semibold text-stone-600">${escapeHtml(cObj.unit_header || 'EĞİTİM VE BELGELENDİRME MERKEZİ')}</div>
            </div>
          </div>

          <div class="text-right text-xs space-y-0.5">
            <div><strong>Belge No:</strong> ${escapeHtml(cert.cert_no)}</div>
            <div><strong>${escapeHtml(idLabel)}</strong></div>
            <div><strong>Tarih:</strong> ${escapeHtml(issueDate)}</div>
            <div><strong>Geçerlilik:</strong> ${escapeHtml(cert.validity_period || 'Süresiz')}</div>
          </div>
        </div>

        <div class="text-center space-y-3 py-2">
          <h2 class="cert-title text-2xl sm:text-3xl font-bold text-stone-900">
            ${escapeHtml(cObj.cert_title || cert.certificate_type || 'EĞİTİM SERTİFİKASI')}
          </h2>
          <div class="text-xl sm:text-2xl font-extrabold text-stone-950">${escapeHtml(fullName)}</div>
          <p class="text-sm sm:text-base text-stone-800 max-w-2xl mx-auto leading-relaxed">
            ${escapeHtml(bodyText)}
          </p>
        </div>

        <div class="flex flex-wrap items-end justify-between gap-4 pt-4 border-t border-stone-400/50 text-xs">
          <div>
            <div class="font-extrabold text-stone-900">${escapeHtml(cObj.signer_name || 'Msb-Academi Koordinatörlüğü')}</div>
            <div class="text-stone-600">${escapeHtml(cObj.signer_title || 'Eğitim Yetkilisi')}</div>
          </div>

          <div class="flex items-center gap-3">
            <div class="text-right">
              <div class="font-bold text-stone-800">QR Doğrulama</div>
              <div class="text-[11px] text-stone-600 break-all max-w-[180px]">${escapeHtml(verifyUrl)}</div>
            </div>
            <img src="${escapeHtml(qrUrl)}" alt="Belge Doğrulama QR Kodu" class="w-20 h-20 rounded border border-stone-500/40 bg-white p-1" />
          </div>
        </div>
      </div>
    </div>
  `;

  const modal = document.getElementById('certificate-modal');
  modal?.classList.remove('hidden');
  modal?.classList.add('flex');
}

async function loadMyCertificates() {
  const box = document.getElementById('my-certs-list');
  if (!box) return;

  if (!student || !student.sicil_no) {
    box.innerHTML = '<div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">Belgelerinizi görmek için önce Kullanıcı Girişi yapmalısınız.</div>';
    return;
  }

  if (!sb) {
    box.innerHTML = '<div class="text-xs text-slate-500">Veritabanı bağlantısı bulunamadı.</div>';
    return;
  }

  const { data, error } = await sb
    .from('certificates')
    .select('*')
    .eq('sicil_no', student.sicil_no)
    .order('issued_at', { ascending: false });

  if (error) {
    box.innerHTML = `<div class="text-xs text-rose-700">Belgeler yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  if (!data || !data.length) {
    box.innerHTML = '<div class="text-xs text-slate-500">Adınıza kayıtlı henüz belge bulunmuyor.</div>';
    return;
  }

  box.innerHTML = data.map(cert => {
    const cObj = (courses || []).find(c => c.id === cert.course_id) || null;
    const validBadge = cert.is_valid === false
      ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">İptal Edilmiş</span>'
      : '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">Geçerli</span>';

    return `
      <div class="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-extrabold text-sm text-slate-900">${escapeHtml(cert.course_title)}</span>
            ${validBadge}
          </div>
          <div class="text-xs text-slate-600">
            Belge No: <strong>${escapeHtml(cert.cert_no)}</strong> • ${escapeHtml(formatIdentityLabel(cert.sicil_no))} • ${escapeHtml(formatAudienceLabel(cObj))} • Tarih: ${escapeHtml(formatDateTR(cert.issued_at))}
          </div>
        </div>
        <button type="button" onclick="openCourseCertificate('${cert.course_id}')"
          class="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
          Görüntüle / Yazdır
        </button>
      </div>
    `;
  }).join('');
}

async function verifyCertificate(presetCertNo = '') {
  const input = document.getElementById('verify-cert-input');
  const box = document.getElementById('verify-result');
  const certNo = normalizeSicil(presetCertNo || input?.value || '');

  if (input && presetCertNo) {
    input.value = certNo;
  }

  if (!box) return;
  if (!certNo) {
    box.innerHTML = '<div class="text-xs text-amber-800">Lütfen bir belge numarası girin.</div>';
    return;
  }

  if (!sb) {
    box.innerHTML = '<div class="text-xs text-slate-500">Veritabanı bağlantısı bulunamadı.</div>';
    return;
  }

  const { data, error } = await sb
    .from('certificates')
    .select('*')
    .eq('cert_no', certNo)
    .maybeSingle();

  if (error || !data) {
    box.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">Belge numarası (${escapeHtml(certNo)}) sistemde bulunamadı.</div>`;
    return;
  }

  const cObj = (courses || []).find(c => c.id === data.course_id) || null;
  const isValid = data.is_valid !== false;

  box.innerHTML = `
    <div class="p-4 rounded-2xl border ${isValid ? 'border-emerald-200 bg-emerald-50/70' : 'border-rose-200 bg-rose-50/70'} space-y-2 text-xs sm:text-sm">
      <div class="font-extrabold ${isValid ? 'text-emerald-900' : 'text-rose-900'}">
        ${isValid ? 'Belge Doğrulandı: Geçerli Kayıt' : 'Uyarı: Bu Belge İptal Edilmiştir'}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-800">
        <div><strong>Belge No:</strong> ${escapeHtml(data.cert_no)}</div>
        <div><strong>Katılımcı:</strong> ${escapeHtml(formatDisplayName(data))}</div>
        <div><strong>Kimlik:</strong> ${escapeHtml(formatIdentityLabel(data.sicil_no))}</div>
        <div><strong>Eğitim:</strong> ${escapeHtml(data.course_title)}</div>
        <div><strong>Kapsam:</strong> ${escapeHtml(formatAudienceLabel(cObj))}</div>
        <div><strong>Veriliş Tarihi:</strong> ${escapeHtml(formatDateTR(data.issued_at))}</div>
      </div>
    </div>
  `;
      }
