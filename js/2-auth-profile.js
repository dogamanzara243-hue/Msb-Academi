// =========================================================
// 2. KULLANICI GİRİŞİ, PROFİL, İZİN KONTROLÜ VE İLETİŞİM
// =========================================================

function openSidebar() {
  document.getElementById('sidebar-drawer')?.classList.remove('-translate-x-full');
  document.getElementById('sidebar-backdrop')?.classList.remove('hidden');
}

function closeSidebar() {
  document.getElementById('sidebar-drawer')?.classList.add('-translate-x-full');
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
}

function formatDisplayName(s) {
  if (!s) return '';
  const rank = (s.rank || '').trim();
  const name = (s.full_name || '').trim();
  return [rank, name].filter(Boolean).join(' ').trim();
}

function normalizeTcNo(val) {
  return String(val ?? '').replace(/\D+/g, '').slice(0, 11);
}

function normalizeUserIdentifier(val, loginType = 'sicil') {
  if (loginType === 'tc') {
    return normalizeTcNo(val);
  }
  return normalizeSicil(val);
}

function isValidTcNo(val) {
  const tc = normalizeTcNo(val);
  if (!/^[1-9]\d{10}$/.test(tc)) {
    return false;
  }

  const digits = tc.split('').map(Number);
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];

  let tenthDigit = ((oddSum * 7) - evenSum) % 10;
  if (tenthDigit < 0) tenthDigit += 10;

  if (digits[9] !== tenthDigit) {
    return false;
  }

  const firstTenSum = digits.slice(0, 10).reduce((acc, d) => acc + d, 0);
  const eleventhDigit = firstTenSum % 10;

  return digits[10] === eleventhDigit;
}

function getAudienceBadgeInfo(audienceType) {
  const type = audienceType || 'all';
  if (type === 'corporate') {
    return {
      label: 'Kurumsal Eğitim (Sadece Sicil)',
      badgeClass: 'bg-blue-100 text-blue-950'
    };
  }
  if (type === 'civil') {
    return {
      label: 'Sivil Eğitim (Sadece T.C.)',
      badgeClass: 'bg-teal-100 text-teal-950'
    };
  }
  return {
    label: 'Herkese Açık (Sicil + T.C.)',
    badgeClass: 'bg-slate-100 text-slate-800'
  };
}

function canStudentAccessCourse(courseObj, activeStudent = student) {
  const audience = courseObj?.audience_type || 'all';
  if (audience === 'all') return true;
  if (!activeStudent) return true;

  const userType = activeStudent.login_type || 'sicil';
  if (audience === 'corporate') {
    return userType === 'sicil';
  }
  if (audience === 'civil') {
    return userType === 'tc';
  }
  return true;
}

function getCourseRestrictionMessage(courseObj, activeStudent = student) {
  const audience = courseObj?.audience_type || 'all';
  const userType = activeStudent?.login_type || 'sicil';
  if (audience === 'corporate' && userType === 'tc') {
    return 'Bu eğitim yalnızca kurumsal (sicil numarası ile giriş yapan) katılımcılara açıktır. Sivil T.C. girişi ile bu eğitime giremezsiniz.';
  }
  if (audience === 'civil' && userType === 'sicil') {
    return 'Bu eğitim yalnızca sivil (T.C. kimlik numarası ile giriş yapan) katılımcılara açıktır.';
  }
  return '';
}

function onStudentLoginTypeChange() {
  const typeEl = document.getElementById('st-login-type');
  const idLabel = document.getElementById('st-id-label');
  const idInput = document.getElementById('st-sicil');
  const rankLabel = document.getElementById('st-rank-label');
  const rankInput = document.getElementById('st-rank');
  if (!typeEl || !idLabel || !idInput || !rankLabel || !rankInput) return;

  if (typeEl.value === 'tc') {
    idLabel.textContent = 'T.C. Kimlik No (11 Hane) *';
    idInput.placeholder = '11 haneli T.C. Kimlik Numarası';
    idInput.maxLength = 11;
    rankLabel.textContent = 'Unvan / Meslek (Sivil)';
    rankInput.required = false;
    rankInput.placeholder = 'Örn: Sivil Katılımcı, Öğrenci, Uzman...';
  } else {
    idLabel.textContent = 'Sicil Numarası *';
    idInput.placeholder = 'Örn: 2025-B.19';
    idInput.removeAttribute('maxLength');
    rankLabel.textContent = 'Rütbe / Unvan *';
    rankInput.required = true;
    rankInput.placeholder = 'Örn: Başkomiser, Uzman, Memur...';
  }
}

function renderStudentBanner() {
  const el = document.getElementById('active-student-label');
  const sidebarEl = document.getElementById('sidebar-student-status');
  const topLoginBtn = document.getElementById('btn-student-login-top');
  const sidebarCertsBtn = document.getElementById('sidebar-my-certs-btn');
  const sidebarLogoutBtn = document.getElementById('sidebar-logout-btn');

  if (!el) return;

  if (student) {
    const displayName = formatDisplayName(student);
    const idPrefix = student.login_type === 'tc' ? 'T.C.' : 'Sicil';
    const extra = [student.email, student.phone].filter(Boolean).join(' • ');
    el.innerHTML = `<strong class="text-slate-900">${escapeHtml(displayName)}</strong> (${idPrefix}: ${escapeHtml(student.sicil_no)})${extra ? ` <span class="text-slate-500">• ${escapeHtml(extra)}</span>` : ''}`;
    if (sidebarEl) sidebarEl.textContent = `${displayName} (${student.sicil_no})`;
    if (topLoginBtn) topLoginBtn.textContent = 'Profil / Bilgilerim';
    sidebarCertsBtn?.classList.remove('hidden');
    sidebarLogoutBtn?.classList.remove('hidden');
  } else {
    el.textContent = 'Henüz giriş yapılmadı';
    if (sidebarEl) sidebarEl.textContent = 'Oturum kapalı';
    if (topLoginBtn) topLoginBtn.textContent = 'Kullanıcı Girişi / Profilim';
    sidebarCertsBtn?.classList.remove('hidden');
    sidebarLogoutBtn?.classList.add('hidden');
  }
}

function prefillContactFormFromStudent() {
  if (!student) return;
  const nameEl = document.getElementById('cnt-name');
  const rankEl = document.getElementById('cnt-rank');
  const sicilEl = document.getElementById('cnt-sicil');
  const bioEl = document.getElementById('cnt-bio');
  const emailEl = document.getElementById('cnt-email');
  const phoneEl = document.getElementById('cnt-phone');

  if (nameEl && !nameEl.value) nameEl.value = student.full_name || '';
  if (rankEl && !rankEl.value) rankEl.value = student.rank || '';
  if (sicilEl && !sicilEl.value) sicilEl.value = student.sicil_no || '';
  if (bioEl && !bioEl.value) bioEl.value = student.bio || '';
  if (emailEl && !emailEl.value) emailEl.value = student.email || '';
  if (phoneEl && !phoneEl.value) phoneEl.value = student.phone || '';
}

function openStudentModal() {
  const typeEl = document.getElementById('st-login-type');
  if (typeEl) typeEl.value = student?.login_type || 'sicil';
  onStudentLoginTypeChange();
  document.getElementById('st-sicil').value = student?.sicil_no || '';
  document.getElementById('st-rank').value = student?.rank || '';
  document.getElementById('st-fullname').value = student?.full_name || '';
  document.getElementById('st-email').value = student?.email || '';
  document.getElementById('st-phone').value = student?.phone || '';
  document.getElementById('st-bio').value = student?.bio || '';
  document.getElementById('student-modal').classList.remove('hidden');
}

function closeStudentModal() {
  document.getElementById('student-modal').classList.add('hidden');
}

function logoutStudent() {
  student = null;
  currentProgress = null;
  localStorage.removeItem('msa_student');
  renderStudentBanner();
  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }
  if (currentCourse && typeof renderCourseDetail === 'function') {
    renderCourseDetail();
  }
  showToast('Çıkış yapıldı.');
}

async function isSicilAllowed(sicilNo) {
  const clean = normalizeSicil(sicilNo);
  if (!clean) return { allowed: false, record: null };
  if (!REQUIRE_ALLOWLIST || !sb) return { allowed: true, record: null };

  const { data, error } = await sb
    .from('allowed_students')
    .select('sicil_no, rank, full_name')
    .eq('sicil_no', clean)
    .maybeSingle();

  if (error) {
    return { allowed: false, record: null, error };
  }
  return { allowed: Boolean(data), record: data || null };
}

async function verifyStudentStillAllowed() {
  if (!student || !REQUIRE_ALLOWLIST || !sb) return true;
  const check = await isSicilAllowed(student.sicil_no);
  if (!check.allowed) {
    student = null;
    currentProgress = null;
    localStorage.removeItem('msa_student');
    renderStudentBanner();
    showToast('Sicil/T.C. numaranız izinli listede bulunmadığı için oturum kapatıldı.', true);
    return false;
  }
  return true;
}

async function saveStudentProfile(e) {
  e.preventDefault();
  const loginType = document.getElementById('st-login-type')?.value || 'sicil';
  const rawId = document.getElementById('st-sicil').value;
  const sicil_no = normalizeUserIdentifier(rawId, loginType);
  const rank = document.getElementById('st-rank').value.trim() || (loginType === 'tc' ? 'Sivil Katılımcı' : '');
  const full_name = document.getElementById('st-fullname').value.trim();
  const email = document.getElementById('st-email').value.trim();
  const phone = document.getElementById('st-phone').value.trim();
  const bio = document.getElementById('st-bio').value.trim();

  if (loginType === 'tc' && !isValidTcNo(sicil_no)) {
    return showToast('Lütfen geçerli 11 haneli bir T.C. Kimlik Numarası girin.', true);
  }
  if (!sicil_no || !full_name || (loginType === 'sicil' && !rank)) {
    return showToast('Lütfen zorunlu kimlik ve ad soyad alanlarını doldurun.', true);
  }

  const check = await isSicilAllowed(sicil_no);
  if (check.error) {
    return showToast('İzin listesi kontrol edilemedi: ' + check.error.message, true);
  }
  if (REQUIRE_ALLOWLIST && !check.allowed) {
    return showToast('Bu sicil / T.C. numarası sisteme giriş için izinli değil. Yönetici ile görüşün.', true);
  }

  const isFirstLogin = !student || normalizeSicil(student.sicil_no) !== normalizeSicil(sicil_no);
  const finalRank = rank || (check.record?.rank || '').trim();
  const finalName = full_name || (check.record?.full_name || '').trim();

  student = { sicil_no, login_type: loginType, rank: finalRank, full_name: finalName, email, phone, bio };
  localStorage.setItem('msa_student', JSON.stringify(student));
  renderStudentBanner();
  prefillContactFormFromStudent();
  closeStudentModal();

  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }

  if (sb && currentCourse && typeof loadCourseProgress === 'function') {
    await loadCourseProgress();
    if (typeof renderCourseDetail === 'function') renderCourseDetail();
    if (typeof renderLessonList === 'function') renderLessonList();
  }

  const idPrefix = loginType === 'tc' ? 'T.C. No' : 'Sicil No';
  const fullLabel = [finalRank, finalName].filter(Boolean).join(' ');
  const tgMsg = isFirstLogin
    ? `🆕 Ms-Academia Yeni Katılımcı Girişi\nTür: ${loginType === 'tc' ? 'Sivil (T.C.)' : 'Kurumsal (Sicil)'}\nAd Soyad: ${fullLabel}\n${idPrefix}: ${sicil_no}${email ? `\nE-posta: ${email}` : ''}${phone ? `\nTelefon: ${phone}` : ''}`
    : `✏️ Ms-Academia Katılımcı Profil Güncellemesi\nTür: ${loginType === 'tc' ? 'Sivil (T.C.)' : 'Kurumsal (Sicil)'}\nAd Soyad: ${fullLabel}\n${idPrefix}: ${sicil_no}${email ? `\nE-posta: ${email}` : ''}${phone ? `\nTelefon: ${phone}` : ''}${bio ? `\nNot: ${bio}` : ''}`;

  await notifyTelegram(tgMsg);
  showToast('Katılımcı bilgileri kaydedildi.');
}

async function sendContactQuestion(e) {
  e.preventDefault();

  const senderName = (document.getElementById('cnt-name')?.value || '').trim();
  const rank = (document.getElementById('cnt-rank')?.value || '').trim();
  const sicilNo = normalizeSicil(document.getElementById('cnt-sicil')?.value || '');
  const bio = (document.getElementById('cnt-bio')?.value || '').trim();
  const email = (document.getElementById('cnt-email')?.value || '').trim();
  const phone = (document.getElementById('cnt-phone')?.value || '').trim();
  const topic = (document.getElementById('cnt-topic')?.value || '').trim();
  const message = (document.getElementById('cnt-message')?.value || '').trim();

  if (!senderName || !topic || !message) {
    return showToast('Lütfen zorunlu alanları (Ad Soyad, Konu, Mesaj) doldurun.', true);
  }

  if (sb) {
    const payload = {
      sender_name: senderName,
      rank: rank || null,
      sicil_no: sicilNo || null,
      bio: bio || null,
      email: email || null,
      phone: phone || null,
      topic,
      message
    };
    const { error } = await sb.from('support_messages').insert(payload);
    if (error) {
      console.warn('support_messages kayıt uyarısı:', error.message);
    }
  }

  const tgText = [
    '📩 Ms-Academia İletişim / Başvuru Mesajı',
    `Ad Soyad: ${senderName}`,
    rank ? `Rütbe/Unvan: ${rank}` : null,
    sicilNo ? `Sicil/T.C.: ${sicilNo}` : null,
    bio ? `Birim/Görev: ${bio}` : null,
    email ? `E-posta: ${email}` : null,
    phone ? `Telefon: ${phone}` : null,
    `Konu: ${topic}`,
    `Mesaj: ${message}`
  ].filter(Boolean).join('\n');

  const sent = await notifyTelegram(tgText);
  if (sent) {
    showToast('Mesajınız / başvurunuz Telegram ile iletildi.');
    e.target.reset();
    prefillContactFormFromStudent();
    if (adminUnlocked && typeof loadSupportMessages === 'function') {
      loadSupportMessages();
    }
  } else {
    showToast('Telegram bildirimi gönderilemedi. Bot ayarlarını kontrol edin.', true);
  }
    }
