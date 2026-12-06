// =========================================================
// 2. KULLANICI GİRİŞİ (T.C. / SİCİL), PROFİL VE İZİN KONTROLÜ
// =========================================================

function validateTurkishId(tcRaw) {
  const tc = String(tcRaw ?? '').replace(/\D/g, '').trim();
  if (!/^[1-9]\d{10}$/.test(tc)) {
    return false;
  }

  const digits = tc.split('').map(Number);
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];

  const tenthDigit = ((oddSum * 7) - evenSum) % 10;
  const normalizedTenth = tenthDigit < 0 ? tenthDigit + 10 : tenthDigit;
  if (normalizedTenth !== digits[9]) {
    return false;
  }

  const firstTenSum = digits.slice(0, 10).reduce((acc, n) => acc + n, 0);
  const eleventhDigit = firstTenSum % 10;
  return eleventhDigit === digits[10];
}

function detectLoginModeFromIdentifier(rawId) {
  const cleaned = String(rawId ?? '').trim();
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (/^\d{11}$/.test(cleaned) || digitsOnly.length === 11) {
    return 'civil';
  }
  return 'corporate';
}

function normalizeIdentifier(rawId, mode) {
  const cleaned = String(rawId ?? '').trim();
  if (mode === 'civil') {
    return cleaned.replace(/\D/g, '');
  }
  return normalizeSicil(cleaned);
}

function openStudentLoginModal(presetMode = null) {
  const modal = document.getElementById('student-login-modal');
  if (!modal) return;

  const idInput = document.getElementById('login-sicil-input');
  const nameInput = document.getElementById('login-name-input');
  const rankInput = document.getElementById('login-rank-input');
  const modeSelect = document.getElementById('login-type-select');

  if (student) {
    if (idInput) idInput.value = student.sicil_no || '';
    if (nameInput) nameInput.value = student.full_name || '';
    if (rankInput) rankInput.value = student.rank || '';
    if (modeSelect) {
      modeSelect.value = student.login_type || (student.is_civil ? 'civil' : 'corporate');
    }
  } else {
    if (idInput) idInput.value = '';
    if (nameInput) nameInput.value = '';
    if (rankInput) rankInput.value = '';
    if (modeSelect && presetMode) {
      modeSelect.value = presetMode;
    }
  }

  onLoginModeChange();
  modal.classList.remove('hidden');
}

function closeStudentLoginModal() {
  document.getElementById('student-login-modal')?.classList.add('hidden');
}

function onLoginModeChange() {
  const modeSelect = document.getElementById('login-type-select');
  const idInput = document.getElementById('login-sicil-input');
  const rankWrap = document.getElementById('login-rank-wrap');
  const hintEl = document.getElementById('login-mode-hint');

  const mode = modeSelect?.value || 'auto';
  if (idInput) {
    if (mode === 'civil') {
      idInput.placeholder = '11 Haneli T.C. Kimlik No';
      idInput.maxLength = 11;
    } else if (mode === 'corporate') {
      idInput.placeholder = 'Kurumsal Sicil No (Örn: 2024-1045)';
      idInput.maxLength = 32;
    } else {
      idInput.placeholder = '11 Haneli T.C. Kimlik No veya Sicil No';
      idInput.maxLength = 32;
    }
  }

  if (rankWrap) {
    rankWrap.classList.toggle('hidden', mode === 'civil');
  }

  if (hintEl) {
    if (mode === 'civil') {
      hintEl.textContent = 'Sivil giriş: Geçerli 11 haneli T.C. Kimlik Numarası zorunludur; yalnızca sivil ve herkese açık eğitimlere erişilir.';
    } else if (mode === 'corporate') {
      hintEl.textContent = 'Kurumsal giriş: Sicil Numarası ile yapılır; kurumsal ve herkese açık eğitimlere erişilir.';
    } else {
      hintEl.textContent = '11 haneli sayısal girildiğinde Sivil (T.C. algoritması doğrulanır), diğer durumlarda Kurumsal (Sicil) giriş kabul edilir.';
    }
  }
}

async function checkStudentAllowlist(identifier, mode) {
  if (!REQUIRE_ALLOWLIST || !sb) {
    return { allowed: true, record: null };
  }

  const { data, error } = await sb
    .from('allowed_students')
    .select('*')
    .eq('sicil_no', identifier)
    .maybeSingle();

  if (error) {
    console.warn('İzin listesi sorgu hatası:', error.message);
    return { allowed: false, message: 'İzin listesi doğrulanamadı: ' + error.message };
  }

  if (!data) {
    return {
      allowed: false,
      message: mode === 'civil'
        ? 'Bu T.C. Kimlik Numarası sivil katılımcı izin listesinde bulunmuyor.'
        : 'Bu Sicil Numarası kurumsal izin listesinde bulunmuyor.'
    };
  }

  if (data.is_active === false) {
    return {
      allowed: false,
      message: 'Hesabınız şu anda pasif durumda. Eğitim koordinatörlüğü ile iletişime geçin.'
    };
  }

  if (data.login_type && data.login_type !== 'both' && data.login_type !== mode) {
    return {
      allowed: false,
      message: `Bu kayıt "${data.login_type === 'civil' ? 'Sivil (T.C.)' : 'Kurumsal (Sicil)'}" tipinde tanımlanmış.`
    };
  }

  return { allowed: true, record: data };
}

async function submitStudentLogin(e) {
  e.preventDefault();

  const rawId = document.getElementById('login-sicil-input')?.value || '';
  const rawName = document.getElementById('login-name-input')?.value || '';
  const rawRank = document.getElementById('login-rank-input')?.value || '';
  const selectedMode = document.getElementById('login-type-select')?.value || 'auto';

  const mode = selectedMode === 'auto' ? detectLoginModeFromIdentifier(rawId) : selectedMode;
  const normalizedId = normalizeIdentifier(rawId, mode);
  const fullName = String(rawName).trim();
  const rank = mode === 'civil' ? 'Sivil Katılımcı' : String(rawRank).trim();

  if (!normalizedId) {
    return showToast(
      mode === 'civil' ? 'Lütfen 11 haneli T.C. Kimlik Numaranızı girin.' : 'Lütfen Sicil Numaranızı girin.',
      true
    );
  }

  if (mode === 'civil' && !validateTurkishId(normalizedId)) {
    return showToast('Geçersiz T.C. Kimlik Numarası! 11 haneli ve T.C. kimlik algoritmasına uygun olmalıdır.', true);
  }

  if (!fullName) {
    return showToast('Lütfen Ad Soyad bilgisini girin.', true);
  }

  const allowCheck = await checkStudentAllowlist(normalizedId, mode);
  if (!allowCheck.allowed) {
    return showToast(allowCheck.message || 'Giriş izni bulunamadı.', true);
  }

  const finalName = allowCheck.record?.full_name || fullName;
  const finalRank = mode === 'civil'
    ? 'Sivil Katılımcı'
    : (allowCheck.record?.rank || rank || 'Personel');

  student = {
    sicil_no: normalizedId,
    full_name: finalName,
    rank: finalRank,
    login_type: mode,
    is_civil: mode === 'civil',
    logged_in_at: new Date().toISOString()
  };

  localStorage.setItem('msa_student', JSON.stringify(student));
  closeStudentLoginModal();
  renderStudentBanner();
  prefillContactFormFromStudent();

  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }
  if (currentCourse && typeof openCourseDetail === 'function') {
    await openCourseDetail(currentCourse.id);
  }
  if (activeView === 'my-certs' && typeof loadMyCertificates === 'function') {
    await loadMyCertificates();
  }

  showToast(`Hoş geldiniz, ${student.full_name} (${mode === 'civil' ? 'Sivil / T.C.' : 'Kurumsal / Sicil'}).`);
}

function logoutStudent() {
  student = null;
  localStorage.removeItem('msa_student');
  renderStudentBanner();
  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }
  if (currentCourse && typeof refreshCourseProgressState === 'function') {
    refreshCourseProgressState();
  }
  if (activeView === 'my-certs' && typeof loadMyCertificates === 'function') {
    loadMyCertificates();
  }
  showToast('Oturum kapatıldı.');
}

function renderStudentBanner() {
  const banner = document.getElementById('student-session-banner');
  const loginBtn = document.getElementById('btn-open-student-login');
  const logoutBtn = document.getElementById('btn-student-logout');

  if (!student) {
    if (banner) {
      banner.innerHTML = `
        <span class="text-xs text-slate-600">
          Oturum açılmadı — <strong>T.C. Kimlik No (Sivil)</strong> veya <strong>Sicil No (Kurumsal)</strong> ile giriş yapabilirsiniz.
        </span>`;
    }
    loginBtn?.classList.remove('hidden');
    logoutBtn?.classList.add('hidden');
    return;
  }

  const mode = student.login_type || (student.is_civil ? 'civil' : 'corporate');
  const modeLabel = mode === 'civil' ? 'Sivil (T.C.)' : 'Kurumsal (Sicil)';
  const modeBadgeClass = mode === 'civil'
    ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
    : 'bg-indigo-100 text-indigo-900 border border-indigo-200';

  if (banner) {
    banner.innerHTML = `
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span class="px-2.5 py-0.5 rounded-full font-bold ${modeBadgeClass}">${escapeHtml(modeLabel)}</span>
        <strong class="text-slate-900">${escapeHtml(student.full_name)}</strong>
        <span class="text-slate-500">(${escapeHtml(student.sicil_no)})</span>
        ${student.rank ? `<span class="text-slate-600">• ${escapeHtml(student.rank)}</span>` : ''}
      </div>`;
  }
  loginBtn?.classList.add('hidden');
  logoutBtn?.classList.remove('hidden');
}

async function verifyStudentStillAllowed() {
  if (!REQUIRE_ALLOWLIST || !sb || !student?.sicil_no) return;
  const mode = student.login_type || (student.is_civil ? 'civil' : 'corporate');
  const res = await checkStudentAllowlist(student.sicil_no, mode);
  if (!res.allowed) {
    logoutStudent();
    showToast(res.message || 'İzin durumunuz güncellendiği için oturum kapatıldı.', true);
  }
}

function prefillContactFormFromStudent() {
  if (!student) return;
  const nameEl = document.getElementById('contact-name');
  const idEl = document.getElementById('contact-sicil');
  const rankEl = document.getElementById('contact-rank');

  if (nameEl && !nameEl.value.trim()) nameEl.value = student.full_name || '';
  if (idEl && !idEl.value.trim()) idEl.value = student.sicil_no || '';
  if (rankEl && !rankEl.value.trim()) rankEl.value = student.rank || '';
      }
