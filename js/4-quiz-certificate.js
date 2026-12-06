// =========================================================
// 4. DEĞERLENDİRME SINAVI, BELGE OLUŞTURMA, LİSTELEME VE DOĞRULAMA
// =========================================================

let activeQuizQuestions = [];
let currentIssuedCertificate = null;

function generateCertificateNumber() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `MSB-${year}-${rand}`;
}

function addYearsToDateStr(baseDateStr, yearsToAdd) {
  const parts = String(baseDateStr || '').split('-').map(Number);
  const d = (parts.length === 3 && !parts.some(isNaN))
    ? new Date(parts[0], parts[1] - 1, parts[2])
    : new Date();
  d.setFullYear(d.getFullYear() + Number(yearsToAdd || 3));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeValidUntilDate(course, issuedDateStr) {
  const raw = String(course?.validity_period || '').trim();
  const yrMatch = raw.match(/(\d+)\s*yıl/i);
  if (yrMatch) {
    return addYearsToDateStr(issuedDateStr, Number(yrMatch[1]));
  }
  if (/süresiz/i.test(raw)) {
    return 'Süresiz';
  }
  return addYearsToDateStr(issuedDateStr, 3);
}

async function openQuizModal() {
  if (!currentCourse) return;
  const access = typeof canStudentAccessCourse === 'function'
    ? canStudentAccessCourse(currentCourse)
    : { allowed: true, reason: '' };

  if (!access.allowed) {
    return showToast(access.reason, true);
  }
  if (!student) {
    if (typeof openStudentLoginModal === 'function') openStudentLoginModal();
    return showToast('Sınava girmek için önce giriş yapmalısınız.', true);
  }
  if (!sb) {
    return showToast('Supabase bağlantısı kurulmamış.', true);
  }

  const completedArr = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const allDone = currentLessons.length > 0 && currentLessons.every(l => completedArr.includes(l.id));
  if (!allDone) {
    return showToast('Sınava girebilmek için önce tüm dersleri tamamlamalısınız.', true);
  }

  const maxAttempts = Number(currentCourse.max_quiz_attempts || 3);
  const usedAttempts = Number(currentProgress?.quiz_attempts || 0);
  if (!currentProgress?.quiz_passed && usedAttempts >= maxAttempts) {
    return showToast(`Maksimum sınav hakkınız (${maxAttempts}) dolmuştur.`, true);
  }

  const { data: questions, error } = await sb
    .from('quiz_questions')
    .select('*')
    .eq('course_id', currentCourse.id)
    .order('created_at', { ascending: true });

  if (error) {
    return showToast('Sınav soruları yüklenemedi: ' + error.message, true);
  }

  activeQuizQuestions = questions || [];
  if (!activeQuizQuestions.length) {
    return showToast('Bu eğitime henüz sınav sorusu eklenmemiş.', true);
  }

  document.getElementById('quiz-course-title').textContent = currentCourse.title || '';
  document.getElementById('quiz-pass-info').textContent =
    `Geçme Notu: %${currentCourse.pass_score || 70} • Kalan Hak: ${Math.max(0, maxAttempts - usedAttempts)}`;

  const qContainer = document.getElementById('quiz-questions-container');
  qContainer.innerHTML = activeQuizQuestions.map((q, idx) => {
    const opts = q.options || {};
    const keys = ['A', 'B', 'C', 'D'].filter(k => opts[k] !== undefined && opts[k] !== null && String(opts[k]).trim() !== '');
    return `
      <div class="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
        <div class="font-bold text-sm text-slate-900">${idx + 1}. ${escapeHtml(q.question)}</div>
        <div class="space-y-1.5">
          ${keys.map(k => `
            <label class="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 cursor-pointer text-xs sm:text-sm">
              <input type="radio" name="quiz_q_${escapeHtml(q.id)}" value="${escapeHtml(k)}" class="accent-blue-900" required />
              <span class="font-bold text-blue-900">${escapeHtml(k)})</span>
              <span class="text-slate-800">${escapeHtml(opts[k])}</span>
            </label>
          `).join('')}
        </div>
      </div>`;
  }).join('');

  document.getElementById('quiz-modal')?.classList.remove('hidden');
}

function closeQuizModal() {
  document.getElementById('quiz-modal')?.classList.add('hidden');
}

async function submitQuiz(e) {
  e.preventDefault();
  if (!sb || !currentCourse || !student || !activeQuizQuestions.length) return;

  let correctCount = 0;
  for (const q of activeQuizQuestions) {
    const selected = document.querySelector(`input[name="quiz_q_${CSS.escape(String(q.id))}"]:checked`)?.value;
    if (selected && String(selected).toUpperCase() === String(q.correct_option || '').toUpperCase()) {
      correctCount += 1;
    }
  }

  const score = Math.round((correctCount / activeQuizQuestions.length) * 100);
  const passScore = Number(currentCourse.pass_score || 70);
  const passed = score >= passScore;
  const newAttempts = Number(currentProgress?.quiz_attempts || 0) + 1;
  const sicil = normalizeSicil(student.sicil_no);

  let certNo = currentProgress?.certificate_no || null;
  let issuedCert = null;

  if (passed) {
    if (!certNo) {
      certNo = generateCertificateNumber();
    }
    const issuedDate = todayISO();
    const validUntil = computeValidUntilDate(currentCourse, issuedDate);

    const certPayload = {
      certificate_no: certNo,
      sicil_no: sicil,
      full_name: student.full_name || '',
      rank: student.rank || '',
      course_id: currentCourse.id,
      course_title: currentCourse.title || '',
      doc_type: currentCourse.doc_type || 'Eğitim Sertifikası',
      score,
      issued_date: issuedDate,
      valid_until: validUntil
    };

    const { data: savedCert, error: certErr } = await sb
      .from('certificates')
      .upsert(certPayload, { onConflict: 'certificate_no' })
      .select()
      .maybeSingle();

    if (certErr) {
      return showToast('Belge kaydedilemedi: ' + certErr.message, true);
    }
    issuedCert = savedCert || certPayload;

    if (typeof notifyTelegram === 'function') {
      await notifyTelegram(
        `🎓 Yeni Belge Oluşturuldu (Msb-Academi)\n• Katılımcı: ${certPayload.full_name} (${certPayload.sicil_no})\n• Eğitim: ${certPayload.course_title}\n• Belge Türü: ${certPayload.doc_type}\n• Puan: %${score}\n• Belge No: ${certPayload.certificate_no}`
      );
    }
  }

  const progPayload = {
    sicil_no: sicil,
    full_name: student.full_name || '',
    rank: student.rank || '',
    course_id: currentCourse.id,
    completed_lessons: Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [],
    daily_completed_count: Number(currentProgress?.daily_completed_count || 0),
    last_lesson_date: currentProgress?.last_lesson_date || todayISO(),
    quiz_attempts: newAttempts,
    quiz_passed: Boolean(currentProgress?.quiz_passed || passed),
    certificate_no: certNo
  };

  const { data: updatedProg, error: progErr } = await sb
    .from('user_progress')
    .upsert(progPayload, { onConflict: 'sicil_no,course_id' })
    .select()
    .maybeSingle();

  if (progErr) {
    return showToast('Sınav sonucu kaydedilemedi: ' + progErr.message, true);
  }

  currentProgress = updatedProg || progPayload;
  closeQuizModal();
  if (typeof refreshCourseProgressState === 'function') {
    await refreshCourseProgressState();
  }

  if (passed && issuedCert) {
    showToast(`Tebrikler! %${score} puan ile sınavı geçtiniz ve belgeniz oluşturuldu.`);
    openCertificateModal(issuedCert);
  } else {
    showToast(`Sınav puanınız %${score} (Geçme notu: %${passScore}). Tekrar deneyebilirsiniz.`, true);
  }
}

function buildCertificateBodyText(cert, course) {
  const template = (course?.cert_body_template || '').trim();
  const fullNameWithRank = [cert.rank, cert.full_name].filter(Boolean).join(' ').trim() || cert.full_name || '';
  if (template) {
    return template
      .replace(/\{TARIH\}/g, cert.issued_date || todayISO())
      .replace(/\{EGITIM_ADI\}/g, cert.course_title || '')
      .replace(/\{AD_SOYAD\}/g, fullNameWithRank)
      .replace(/\{BELGE_NO\}/g, cert.certificate_no || '')
      .replace(/\{PUAN\}/g, `%${cert.score ?? 0}`);
  }
  return `${fullNameWithRank}, "${cert.course_title}" programını ${cert.issued_date || todayISO()} tarihinde başarıyla tamamlayarak %${cert.score ?? 0} başarı puanı elde etmiş ve işbu belgeyi almaya hak kazanmıştır.`;
}

function openCertificateModal(cert) {
  if (!cert) return;
  currentIssuedCertificate = cert;
  const course = courses.find(c => String(c.id) === String(cert.course_id)) || currentCourse || {};

  const orgTop = document.getElementById('cert-org-top');
  const orgSub = document.getElementById('cert-org-sub');
  const heading = document.getElementById('cert-heading');
  const docNo = document.getElementById('cert-doc-no');
  const idNo = document.getElementById('cert-id-no');
  const issuedEl = document.getElementById('cert-issued-date');
  const validEl = document.getElementById('cert-valid-until');
  const recipientEl = document.getElementById('cert-recipient-name');
  const bodyEl = document.getElementById('cert-body-text');
  const signerEl = document.getElementById('cert-signer-name');
  const authEl = document.getElementById('cert-authority-title');
  const qrImg = document.getElementById('cert-qr-img');
  const qrLink = document.getElementById('cert-verify-link');

  if (orgTop) orgTop.textContent = course.org_top_title || 'Msb-Academi';
  if (orgSub) orgSub.textContent = course.org_sub_title || 'EĞİTİM VE BELGELENDİRME MERKEZİ';
  if (heading) heading.textContent = (course.cert_heading || cert.doc_type || 'EĞİTİM SERTİFİKASI').toUpperCase();
  if (docNo) docNo.textContent = cert.certificate_no || '';
  if (idNo) idNo.textContent = cert.sicil_no || '';
  if (issuedEl) issuedEl.textContent = cert.issued_date || '';
  if (validEl) validEl.textContent = cert.valid_until || '3 Yıl';

  const displayName = [cert.rank, cert.full_name].filter(Boolean).join(' ').trim() || cert.full_name || '';
  if (recipientEl) recipientEl.textContent = displayName;
  if (bodyEl) bodyEl.textContent = buildCertificateBodyText(cert, course);
  if (signerEl) signerEl.textContent = course.signer_name || 'Msb-Academi Yönetimi';
  if (authEl) authEl.textContent = course.authority_title || 'Eğitim Koordinatörlüğü';

  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const verifyUrl = `${baseUrl}?cert=${encodeURIComponent(cert.certificate_no || '')}`;
  if (qrLink) qrLink.href = verifyUrl;
  if (qrImg) {
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(verifyUrl)}`;
  }

  document.getElementById('certificate-modal')?.classList.remove('hidden');
}

function closeCertificateModal() {
  document.getElementById('certificate-modal')?.classList.add('hidden');
}

async function openCourseCertificate(courseId) {
  if (!sb || !student) return;
  const sicil = normalizeSicil(student.sicil_no);
  const { data, error } = await sb
    .from('certificates')
    .select('*')
    .eq('course_id', courseId)
    .eq('sicil_no', sicil)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return showToast('Bu eğitime ait kayıtlı belge bulunamadı.', true);
  }
  openCertificateModal(data);
}

async function loadMyCertificates() {
  const box = document.getElementById('my-certs-list');
  if (!box) return;

  if (!sb) {
    box.innerHTML = `
      <div class="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-sm text-amber-950">
        <strong>Supabase bağlantısı bekleniyor:</strong> Belgelerinizi görüntülemek için üstteki <strong>Bağlantı</strong> penceresinden Supabase ayarlarını kaydedin.
      </div>`;
    return;
  }

  if (!student || !student.sicil_no) {
    box.innerHTML = `
      <div class="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
        <div class="font-bold text-slate-800 text-sm">Belgelerinizi görmek için Sicil veya T.C. Kimlik Numaranızla giriş yapın.</div>
        <button type="button" onclick="openStudentLoginModal()" class="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
          Kullanıcı Girişi Yap
        </button>
      </div>`;
    return;
  }

  box.innerHTML = '<div class="text-xs text-slate-500 p-4">Belgeler yükleniyor...</div>';
  const sicil = normalizeSicil(student.sicil_no);

  const { data, error } = await sb
    .from('certificates')
    .select('*')
    .eq('sicil_no', sicil)
    .order('created_at', { ascending: false });

  if (error) {
    box.innerHTML = `
      <div class="bg-red-50 border border-red-200 rounded-2xl p-6 text-sm text-red-900">
        Belgeler yüklenirken hata oluştu: ${escapeHtml(error.message)}
      </div>`;
    return;
  }

  const list = data || [];
  if (!list.length) {
    box.innerHTML = `
      <div class="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <div class="font-bold text-slate-800">Henüz tanımlanmış belgeniz bulunmuyor.</div>
        <p class="text-xs text-slate-500">Eğitim derslerini tamamlayıp değerlendirme sınavını geçtiğinizde belgeniz burada listelenir.</p>
      </div>`;
    return;
  }

  box.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">` + list.map(cert => `
    <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900">${escapeHtml(cert.doc_type || 'Eğitim Sertifikası')}</span>
          <span class="text-xs font-mono font-bold text-slate-600">${escapeHtml(cert.certificate_no)}</span>
        </div>
        <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(cert.course_title)}</h3>
        <div class="text-xs text-slate-600">
          Katılımcı: <strong>${escapeHtml([cert.rank, cert.full_name].filter(Boolean).join(' ') || cert.full_name)}</strong> (${escapeHtml(cert.sicil_no)})
        </div>
        <div class="text-xs text-slate-500">
          Veriliş: <strong>${escapeHtml(cert.issued_date)}</strong> • Geçerlilik: <strong>${escapeHtml(cert.valid_until || '3 Yıl')}</strong> • Puan: <strong>%${escapeHtml(cert.score)}</strong>
        </div>
      </div>
      <div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
        <button type="button" onclick='openCertificateModal(${JSON.stringify(cert).replace(/'/g, "&#39;")})'
          class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
          Belgeyi Görüntüle / Yazdır
        </button>
      </div>
    </div>
  `).join('') + `</div>`;
}

async function verifyCertificate(e, presetCertNo = '') {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
  }

  const inputEl = document.getElementById('verify-cert-input');
  const resultBox = document.getElementById('verify-result-box');
  const rawQuery = (presetCertNo || inputEl?.value || '').trim().toUpperCase();

  if (presetCertNo && inputEl) {
    inputEl.value = rawQuery;
  }

  if (!rawQuery) {
    return showToast('Lütfen doğrulanacak belge numarasını girin.', true);
  }

  if (!sb) {
    if (resultBox) {
      resultBox.classList.remove('hidden');
      resultBox.innerHTML = `
        <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 font-semibold">
          Supabase bağlantısı kurulmamış. Belge doğrulama için önce bağlantı ayarlarını kaydedin.
        </div>`;
    }
    return;
  }

  if (resultBox) {
    resultBox.classList.remove('hidden');
    resultBox.innerHTML = '<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">Belge sorgulanıyor...</div>';
  }

  const { data, error } = await sb
    .from('certificates')
    .select('*')
    .eq('certificate_no', rawQuery)
    .maybeSingle();

  if (error || !data) {
    if (resultBox) {
      resultBox.innerHTML = `
        <div class="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-900 space-y-1">
          <div class="font-extrabold">Belge Bulunamadı veya Geçersiz</div>
          <div>"${escapeHtml(rawQuery)}" numaralı kayıt sistemde doğrulanamadı.</div>
        </div>`;
    }
    return;
  }

  const fullName = [data.rank, data.full_name].filter(Boolean).join(' ').trim() || data.full_name;
  if (resultBox) {
    resultBox.innerHTML = `
      <div class="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-950 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-extrabold text-base text-emerald-900">
            <i class="fa-solid fa-circle-check mr-1"></i> Belge Doğrulandı (Geçerli Kayıt)
          </span>
          <span class="font-mono font-bold px-2.5 py-0.5 rounded bg-white border border-emerald-300">${escapeHtml(data.certificate_no)}</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-emerald-200/80">
          <div><strong>Katılımcı:</strong> ${escapeHtml(fullName)}</div>
          <div><strong>Sicil / T.C. No:</strong> ${escapeHtml(data.sicil_no)}</div>
          <div><strong>Eğitim:</strong> ${escapeHtml(data.course_title)}</div>
          <div><strong>Belge Türü:</strong> ${escapeHtml(data.doc_type || 'Eğitim Sertifikası')}</div>
          <div><strong>Veriliş Tarihi:</strong> ${escapeHtml(data.issued_date)}</div>
          <div><strong>Geçerlilik Süresi:</strong> ${escapeHtml(data.valid_until || '3 Yıl')}</div>
        </div>
      </div>`;
  }
                             }
