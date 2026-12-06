// =========================================================
// 4. DEĞERLENDİRME SINAVI, SERTİFİKA / KATILIM BELGESİ VE QR DOĞRULAMA
// =========================================================

let activeQuizQuestions = [];
let activeCertificateData = null;

function formatCertIdLabel(rawId) {
  const clean = normalizeSicil(rawId || '');
  if (!clean) return '-';
  return /^\d{11}$/.test(clean) ? `T.C. No: ${clean}` : `Sicil No: ${clean}`;
}

function formatCertAudienceLabel(courseObj) {
  const type = courseObj?.audience_type || 'all';
  if (type === 'corporate') return 'Kurumsal Eğitim (Sadece Sicil)';
  if (type === 'civil') return 'Sivil Eğitim (Sadece T.C.)';
  return 'Herkese Açık Eğitim (Sicil + T.C.)';
}

async function openQuizModal() {
  if (!sb || !student || !currentCourse) return;
  if (typeof canStudentAccessCourse === 'function' && !canStudentAccessCourse(currentCourse, student)) {
    return showToast(
      (typeof getCourseRestrictionMessage === 'function' && getCourseRestrictionMessage(currentCourse, student)) ||
      'Bu eğitimin sınavına erişim yetkiniz yok.',
      true
    );
  }

  const doneIds = getCompletedLessonIds();
  if (!currentLessons.length || doneIds.length < currentLessons.length) {
    return showToast('Sınava girebilmek için önce tüm dersleri tamamlamalısınız.', true);
  }

  const attemptsUsed = Number(currentProgress?.quiz_attempts || 0);
  const maxAttempts = Number(currentCourse.max_quiz_attempts || 3);
  if (attemptsUsed >= maxAttempts) {
    return showToast('Sınav hakkınız dolmuştur.', true);
  }

  const { data, error } = await sb
    .from('quiz_questions')
    .select('*')
    .eq('course_id', currentCourse.id)
    .order('created_at', { ascending: true });

  if (error) {
    return showToast('Sorular yüklenemedi: ' + error.message, true);
  }

  activeQuizQuestions = data || [];
  if (!activeQuizQuestions.length) {
    return showToast('Bu kurs için henüz sınav sorusu eklenmemiş.', true);
  }

  const formEl = document.getElementById('quiz-form');
  if (!formEl) return;

  formEl.innerHTML = activeQuizQuestions.map((q, idx) => {
    const opts = q.options || {};
    return `
      <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
        <div class="font-bold text-sm text-slate-900">${idx + 1}. ${escapeHtml(q.question)}</div>
        <div class="space-y-1.5 text-sm">
          ${['A', 'B', 'C', 'D'].map(letter => `
            <label class="flex items-center gap-2.5 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-blue-400">
              <input type="radio" name="q_${escapeHtml(q.id)}" value="${letter}" required />
              <span class="font-bold text-blue-950">${letter})</span>
              <span class="text-slate-800">${escapeHtml(opts[letter] || '')}</span>
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  document.getElementById('quiz-modal')?.classList.remove('hidden');
}

function closeQuizModal() {
  document.getElementById('quiz-modal')?.classList.add('hidden');
}

async function submitQuiz(e) {
  e.preventDefault();
  if (!sb || !student || !currentCourse || !activeQuizQuestions.length) return;
  if (typeof canStudentAccessCourse === 'function' && !canStudentAccessCourse(currentCourse, student)) {
    closeQuizModal();
    return showToast(
      (typeof getCourseRestrictionMessage === 'function' && getCourseRestrictionMessage(currentCourse, student)) ||
      'Bu eğitime erişim yetkiniz yok.',
      true
    );
  }

  let correctCount = 0;
  for (const q of activeQuizQuestions) {
    const selected = document.querySelector(`input[name="q_${CSS.escape(q.id)}"]:checked`)?.value;
    if (selected && selected === q.correct_option) {
      correctCount++;
    }
  }

  const score = Math.round((correctCount / activeQuizQuestions.length) * 100);
  const passScore = Number(currentCourse.pass_score || 70);
  const passed = score >= passScore;
  const nextAttempts = Number(currentProgress?.quiz_attempts || 0) + 1;
  const cleanSicil = normalizeSicil(student.sicil_no);
  const displayName = formatDisplayName(student);

  const progressPayload = {
    sicil_no: cleanSicil,
    full_name: displayName,
    email: student.email || null,
    phone: student.phone || null,
    bio: student.bio || null,
    course_id: currentCourse.id,
    completed_lesson_ids: getCompletedLessonIds(),
    daily_date: currentProgress?.daily_date || todayISO(),
    daily_completed_count: Number(currentProgress?.daily_completed_count || 0),
    quiz_score: score,
    quiz_attempts: nextAttempts,
    passed,
    updated_at: new Date().toISOString()
  };

  const { data: progSaved, error: progErr } = await sb
    .from('user_progress')
    .upsert(progressPayload, { onConflict: 'sicil_no,course_id' })
    .select()
    .maybeSingle();

  if (progErr) {
    return showToast('Sınav sonucu kaydedilemedi: ' + progErr.message, true);
  }

  currentProgress = progSaved || progressPayload;
  closeQuizModal();
  renderCourseDetail();

  if (!passed) {
    return showToast(`Sınav puanınız: ${score}. Geçme notu (${passScore}) altında kaldınız.`, true);
  }

  const certNo = `MSA/${new Date().getFullYear()}-${Math.floor(10000000 + Math.random() * 90000000)}`;
  const docType = currentCourse.doc_type || 'Eğitim Sertifikası';
  const certPayload = {
    cert_no: certNo,
    sicil_no: cleanSicil,
    full_name: displayName,
    course_id: currentCourse.id,
    course_title: currentCourse.title,
    doc_type: docType,
    score,
    issued_at: new Date().toISOString()
  };

  const { data: certSaved, error: certErr } = await sb
    .from('certificates')
    .upsert(certPayload, { onConflict: 'sicil_no,course_id' })
    .select()
    .maybeSingle();

  if (certErr) {
    return showToast('Belge oluşturulamadı: ' + certErr.message, true);
  }

  showToast(`Tebrikler! ${score} puan ile geçtiniz. ${docType} oluşturuldu.`);
  openCertificateView(certSaved || certPayload, currentCourse);
}

function openCertificateForCurrentCourse() {
  if (!currentCourse || !student) return;
  openCertificateView({
    cert_no: `MSA/${new Date().getFullYear()}-KAYITLI`,
    sicil_no: normalizeSicil(student.sicil_no),
    full_name: formatDisplayName(student),
    course_id: currentCourse.id,
    course_title: currentCourse.title,
    doc_type: currentCourse.doc_type || 'Eğitim Sertifikası',
    score: currentProgress?.quiz_score || 100,
    issued_at: currentProgress?.updated_at || new Date().toISOString()
  }, currentCourse);
}

function openCertificateView(certObj, courseObj = null) {
  const course = courseObj || courses.find(c => c.id === certObj.course_id) || currentCourse || {};
  activeCertificateData = { cert: certObj, course };

  const docType = certObj.doc_type || course.doc_type || 'Eğitim Sertifikası';
  const heading = (course.cert_heading || '').trim() || docType.toLocaleUpperCase('tr-TR');
  const issueDate = certObj.issued_at
    ? new Date(certObj.issued_at).toLocaleDateString('tr-TR')
    : new Date().toLocaleDateString('tr-TR');
  const fullName = certObj.full_name || formatDisplayName(student) || 'Katılımcı';
  const idLabel = formatCertIdLabel(certObj.sicil_no || student?.sicil_no);
  const audienceLabel = formatCertAudienceLabel(course);
  const courseTitle = certObj.course_title || course.title || 'Eğitim Programı';

  document.getElementById('cert-modal-header-title').textContent = `${docType} — ${courseTitle}`;
  document.getElementById('cert-org-top-val').textContent = course.org_top_title || 'Ms-Academia';
  document.getElementById('cert-org-sub-val').textContent = course.org_sub_title || 'EĞİTİM VE BELGELENDİRME MERKEZİ';
  document.getElementById('cert-no-val').textContent = certObj.cert_no || '-';
  document.getElementById('cert-sicil-val').textContent = idLabel;
  document.getElementById('cert-issue-val').textContent = issueDate;
  document.getElementById('cert-validity-val').textContent = course.validity_period || '3 Yıl';
  document.getElementById('cert-doc-heading').textContent = heading;
  document.getElementById('cert-name-val').textContent = fullName;

  let statement = '';
  if ((course.cert_body_template || '').trim()) {
    statement = course.cert_body_template
      .replace(/\{TARIH\}/g, issueDate)
      .replace(/\{EGITIM_ADI\}/g, courseTitle)
      .replace(/\{AD_SOYAD\}/g, fullName)
      .replace(/\{ERISIM_TURU\}/g, audienceLabel)
      .replace(/\{KIMLIK_NO\}/g, idLabel);
  } else {
    statement = `${fullName} (${idLabel}), "${courseTitle}" (${audienceLabel}) eğitim programını ${issueDate} tarihinde başarıyla tamamlayarak ${docType.toLocaleLowerCase('tr-TR')} almaya hak kazanmıştır.`;
  }

  document.getElementById('cert-statement-text').textContent = statement;
  document.getElementById('cert-signer-val').textContent = course.signer_name || 'Ms-Academia Yönetimi';
  document.getElementById('cert-auth-val').textContent = course.authority_title || 'Eğitim Koordinatörlüğü';
  document.getElementById('cert-qr-code-label').textContent = `${certObj.cert_no || ''} • ${audienceLabel}`;

  const verifyUrl = `${window.location.origin}${window.location.pathname}?cert=${encodeURIComponent(certObj.cert_no || '')}`;
  const qrImg = document.getElementById('cert-qr-img');
  if (qrImg) {
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(verifyUrl)}`;
  }

  document.getElementById('cert-modal')?.classList.remove('hidden');
}

function closeCertModal() {
  document.getElementById('cert-modal')?.classList.add('hidden');
}

async function loadMyCertificates() {
  const box = document.getElementById('my-certs-list');
  if (!box) return;

  if (!student) {
    box.innerHTML = `
      <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
        Belgelerinizi görüntülemek için önce <button type="button" onclick="openStudentModal()" class="underline font-bold">Sicil veya T.C. ile giriş yapın</button>.
      </div>
    `;
    return;
  }

  if (!sb) {
    box.innerHTML = '<div class="text-slate-500">Supabase bağlantısı yok.</div>';
    return;
  }

  const cleanSicil = normalizeSicil(student.sicil_no);
  const { data, error } = await sb
    .from('certificates')
    .select('*')
    .eq('sicil_no', cleanSicil)
    .order('issued_at', { ascending: false });

  if (error) {
    box.innerHTML = `<div class="text-red-600">Belgeler yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  const certs = data || [];
  if (!certs.length) {
    box.innerHTML = `<div class="text-slate-500"><strong>${escapeHtml(formatCertIdLabel(cleanSicil))}</strong> adına kayıtlı belge bulunamadı.</div>`;
    return;
  }

  box.innerHTML = certs.map(c => {
    const courseObj = courses.find(x => x.id === c.course_id) || null;
    const audienceLabel = formatCertAudienceLabel(courseObj);
    const idLabel = formatCertIdLabel(c.sicil_no || cleanSicil);
    return `
      <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50">
        <div class="space-y-1">
          <div class="font-extrabold text-slate-900">${escapeHtml(c.course_title || 'Eğitim')}</div>
          <div class="text-xs text-slate-600">
            ${escapeHtml(c.doc_type || 'Eğitim Sertifikası')} • <span class="font-mono">${escapeHtml(c.cert_no)}</span> • ${escapeHtml(idLabel)}
          </div>
          <div class="text-[11px] font-bold text-blue-900">${escapeHtml(audienceLabel)}</div>
        </div>
        <button type="button" onclick='openCertificateView(${JSON.stringify(c).replace(/'/g, "&#39;")})'
          class="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
          Görüntüle / Yazdır
        </button>
      </div>
    `;
  }).join('');
}

async function verifyCertificate(e, presetCertNo = null) {
  if (e) e.preventDefault();
  const inputEl = document.getElementById('verify-cert-input');
  const box = document.getElementById('verify-result-box');
  const certNo = (presetCertNo || inputEl?.value || '').trim().toUpperCase();
  if (!certNo || !box) return;

  if (inputEl && !presetCertNo) inputEl.value = certNo;

  if (!sb) {
    box.classList.remove('hidden');
    box.innerHTML = '<div class="p-4 rounded-xl bg-red-50 text-red-800 text-sm font-semibold">Supabase bağlantısı bulunamadı.</div>';
    return;
  }

  const { data, error } = await sb
    .from('certificates')
    .select('*')
    .eq('cert_no', certNo)
    .maybeSingle();

  box.classList.remove('hidden');

  if (error || !data) {
    box.innerHTML = `
      <div class="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
        <strong>${escapeHtml(certNo)}</strong> numaralı geçerli bir belge kaydı bulunamadı.
      </div>
    `;
    return;
  }

  const courseObj = courses.find(x => x.id === data.course_id) || null;
  const audienceLabel = formatCertAudienceLabel(courseObj);
  const idLabel = formatCertIdLabel(data.sicil_no);

  box.innerHTML = `
    <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-sm space-y-1.5">
      <div class="font-extrabold text-emerald-900"><i class="fa-solid fa-circle-check mr-1"></i>Belge Geçerli ve Kayıtlı</div>
      <div><strong>Belge No:</strong> <span class="font-mono">${escapeHtml(data.cert_no)}</span></div>
      <div><strong>Katılımcı:</strong> ${escapeHtml(data.full_name || '-')} (${escapeHtml(idLabel)})</div>
      <div><strong>Eğitim:</strong> ${escapeHtml(data.course_title || '-')} (${escapeHtml(audienceLabel)})</div>
      <div><strong>Belge Türü:</strong> ${escapeHtml(data.doc_type || 'Eğitim Sertifikası')}</div>
      <div><strong>Düzenlenme Tarihi:</strong> ${data.issued_at ? new Date(data.issued_at).toLocaleDateString('tr-TR') : '-'}</div>
    </div>
  `;
      }
