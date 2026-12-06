// =========================================================
// MSB-ACADEMI | 2. GİRİŞ, PROFİL, İZİN LİSTESİ & MENÜ
// =========================================================

function openSidebar() {
  document.getElementById('sidebar-backdrop')?.classList.remove('hidden');
  document.getElementById('sidebar-drawer')?.classList.remove('-translate-x-full');
}

function closeSidebar() {
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
  document.getElementById('sidebar-drawer')?.classList.add('-translate-x-full');
}

function openStudentModal() {
  const modal = document.getElementById('student-login-modal');
  if (!modal) return;

  if (student) {
    document.getElementById('stu-sicil').value = student.sicil_no || '';
    document.getElementById('stu-rank').value = student.rank || '';
    document.getElementById('stu-fullname').value = student.full_name || '';
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeStudentModal() {
  const modal = document.getElementById('student-login-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function renderStudentSessionUI() {
  const sideLabel = document.getElementById('sidebar-student-status');
  const loginTopBtn = document.getElementById('btn-student-login-top');
  const sideLogoutBtn = document.getElementById('sidebar-logout-btn');

  if (student && student.sicil_no) {
    const typeTag = student.user_type === 'civil' ? 'SİVİL' : 'KURUMSAL';
    const text = `${typeTag} • ${formatDisplayName(student)} (${student.sicil_no})`;
    if (sideLabel) sideLabel.textContent = text;
    if (loginTopBtn) loginTopBtn.textContent = 'Profil / Giriş';
    sideLogoutBtn?.classList.remove('hidden');
  } else {
    if (sideLabel) sideLabel.textContent = 'Oturum kapalı';
    if (loginTopBtn) loginTopBtn.textContent = 'Kullanıcı Girişi';
    sideLogoutBtn?.classList.add('hidden');
  }

  populateProfileForm();
}

function populateProfileForm() {
  const notice = document.getElementById('profile-login-notice');
  const sicilEl = document.getElementById('prf-sicil');
  const rankEl = document.getElementById('prf-rank');
  const nameEl = document.getElementById('prf-fullname');
  const emailEl = document.getElementById('prf-email');
  const phoneEl = document.getElementById('prf-phone');
  const bioEl = document.getElementById('prf-bio');

  if (!student) {
    notice?.classList.remove('hidden');
    if (sicilEl) sicilEl.value = '';
    if (rankEl) rankEl.value = '';
    if (nameEl) nameEl.value = '';
    if (emailEl) emailEl.value = '';
    if (phoneEl) phoneEl.value = '';
    if (bioEl) bioEl.value = '';
    return;
  }

  notice?.classList.add('hidden');
  if (sicilEl) sicilEl.value = student.sicil_no || '';
  if (rankEl) rankEl.value = student.rank || '';
  if (nameEl) nameEl.value = student.full_name || '';
  if (emailEl) emailEl.value = student.email || '';
  if (phoneEl) phoneEl.value = student.phone || '';
  if (bioEl) bioEl.value = student.bio || '';
}

async function checkSicilAllowed(sicilNo) {
  const clean = normalizeSicil(sicilNo);
  if (!clean) return { allowed: false, record: null };

  if (!REQUIRE_ALLOWLIST) {
    const digitsOnly = clean.replace(/\D/g, '');
    return {
      allowed: true,
      record: {
        sicil_no: clean,
        user_type: digitsOnly.length === 11 ? 'civil' : 'corporate'
      }
    };
  }

  if (!sb) {
    return { allowed: false, record: null, noDb: true };
  }

  try {
    const { data, error } = await sb
      .from('allowed_students')
      .select('*')
      .eq('sicil_no', clean)
      .maybeSingle();

    if (error) {
      console.error('İzin listesi sorgu hatası:', error);
      return { allowed: false, record: null, error };
    }

    if (!data || data.is_active === false) {
      return { allowed: false, record: data || null };
    }

    const digitsOnly = clean.replace(/\D/g, '');
    const inferredType = data.user_type || (digitsOnly.length === 11 ? 'civil' : 'corporate');

    return {
      allowed: true,
      record: {
        ...data,
        user_type: inferredType
      }
    };
  } catch (err) {
    console.error('İzin listesi kontrol hatası:', err);
    return { allowed: false, record: null, error: err };
  }
}

async function verifyStudentStillAllowed() {
  if (!student || !student.sicil_no) return;
  const check = await checkSicilAllowed(student.sicil_no);
  if (check.noDb) return;
  if (!check.allowed) {
    student = null;
    currentProgress = null;
    localStorage.removeItem('msb_student');
    renderStudentSessionUI();
    showToast('Oturumunuzdaki T.C. / Sicil kaydı pasif veya izin listesi dışında.', true);
  }
}

async function saveStudentLogin(e) {
  e.preventDefault();

  const rawSicil = document.getElementById('stu-sicil')?.value || '';
  const rank = (document.getElementById('stu-rank')?.value || '').trim();
  const fullName = (document.getElementById('stu-fullname')?.value || '').trim();
  const sicilNo = normalizeSicil(rawSicil);

  if (!sicilNo || !fullName) {
    showToast('Lütfen T.C. / Sicil numarası ve Ad Soyad alanlarını doldurun.', true);
    return;
  }

  const digitsOnly = sicilNo.replace(/\D/g, '');
  if (digitsOnly.length === 11 && !isValidTcKimlik(digitsOnly)) {
    showToast('Geçersiz 11 haneli T.C. Kimlik Numarası girdiniz.', true);
    return;
  }

  const check = await checkSicilAllowed(sicilNo);
  if (check.noDb) {
    showToast('Veritabanı bağlantısı kurulamadığı için izin listesi doğrulanamadı.', true);
    return;
  }

  if (!check.allowed) {
    showToast('Bu T.C. / Sicil numarası onaylı listede değil. İletişim / Başvuru alanından talep gönderebilirsiniz.', true);
    return;
  }

  const rec = check.record || {};
  student = {
    sicil_no: sicilNo,
    rank: rank || rec.rank || '',
    full_name: fullName || rec.full_name || '',
    user_type: rec.user_type || (digitsOnly.length === 11 ? 'civil' : 'corporate'),
    email: rec.email || (student?.sicil_no === sicilNo ? student.email : '') || '',
    phone: rec.phone || (student?.sicil_no === sicilNo ? student.phone : '') || '',
    bio: rec.bio || (student?.sicil_no === sicilNo ? student.bio : '') || ''
  };

  localStorage.setItem('msb_student', JSON.stringify(student));
  renderStudentSessionUI();
  closeStudentModal();
  showToast(`Hoş geldiniz, ${formatDisplayName(student)}`);

  if (currentCourse && typeof selectCourse === 'function') {
    await selectCourse(currentCourse.id);
  }
  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }
}

async function updateProfileDetails(e) {
  e.preventDefault();
  if (!student) {
    showToast('Önce kullanıcı girişi yapmalısınız.', true);
    openStudentModal();
    return;
  }

  const rank = (document.getElementById('prf-rank')?.value || '').trim();
  const fullName = (document.getElementById('prf-fullname')?.value || '').trim();
  const email = (document.getElementById('prf-email')?.value || '').trim();
  const phone = (document.getElementById('prf-phone')?.value || '').trim();
  const bio = (document.getElementById('prf-bio')?.value || '').trim();

  if (!fullName) {
    showToast('Ad Soyad boş bırakılamaz.', true);
    return;
  }

  student = {
    ...student,
    rank,
    full_name: fullName,
    email,
    phone,
    bio
  };

  localStorage.setItem('msb_student', JSON.stringify(student));
  renderStudentSessionUI();

  if (sb) {
    try {
      await sb
        .from('allowed_students')
        .update({ rank, full_name: fullName, email, phone, bio })
        .eq('sicil_no', student.sicil_no);

      await sb
        .from('user_progress')
        .update({
          rank,
          full_name: fullName,
          email,
          phone,
          bio,
          updated_at: new Date().toISOString()
        })
        .eq('sicil_no', student.sicil_no);
    } catch (err) {
      console.warn('Profil Supabase güncelleme uyarısı:', err);
    }
  }

  showToast('Profil ve iletişim bilgileriniz güncellendi.');
}

function logoutStudent() {
  student = null;
  currentProgress = null;
  localStorage.removeItem('msb_student');
  renderStudentSessionUI();
  if (currentCourse && typeof selectCourse === 'function') {
    selectCourse(currentCourse.id);
  }
  if (typeof renderCoursesGrid === 'function') {
    renderCoursesGrid();
  }
  showToast('Kullanıcı oturumu kapatıldı.');
}

async function submitContactForm(e) {
  e.preventDefault();

  const sicilNo = normalizeSicil(document.getElementById('cnt-sicil')?.value || '');
  const rank = (document.getElementById('cnt-rank')?.value || '').trim();
  const fullName = (document.getElementById('cnt-fullname')?.value || '').trim();
  const email = (document.getElementById('cnt-email')?.value || '').trim();
  const phone = (document.getElementById('cnt-phone')?.value || '').trim();
  const unit = (document.getElementById('cnt-unit')?.value || '').trim();
  const requestType = document.getElementById('cnt-type')?.value || 'Eğitim Katılım Başvurusu';
  const message = (document.getElementById('cnt-message')?.value || '').trim();

  if (!sicilNo || !fullName || !message) {
    showToast('Lütfen T.C. / Sicil No, Ad Soyad ve Mesaj / Gerekçe alanlarını doldurun.', true);
    return;
  }

  const payload = {
    sicil_no: sicilNo,
    rank,
    full_name: fullName,
    email,
    phone,
    unit,
    request_type: requestType,
    message,
    status: 'Beklemede'
  };

  if (sb) {
    const { error } = await sb.from('support_messages').insert([payload]);
    if (error) {
      showToast('Başvuru kaydedilemedi: ' + error.message, true);
      return;
    }
  }

  const tgText =
    `📩 MSB-ACADEMI YENİ BAŞVURU / SORU\n` +
    `Tür: ${requestType}\n` +
    `T.C. / Sicil: ${sicilNo}\n` +
    `Rütbe / Unvan: ${rank || '-'}\n` +
    `Ad Soyad: ${fullName}\n` +
    `Birim: ${unit || '-'}\n` +
    `İletişim: ${email || '-'} | ${phone || '-'}\n` +
    `Mesaj / Gerekçe: ${message}`;

  const sent = await notifyTelegram(tgText);

  document.getElementById('contact-form')?.reset();
  if (sent) {
    showToast('Başvurunuz kaydedildi ve Telegram üzerinden yönetime iletildi.');
  } else {
    showToast('Başvurunuz kaydedildi. (Telegram bildirimi için ayar veya Edge Function kontrol edin.)');
  }

  if (adminUnlocked && typeof loadSupportMessages === 'function') {
    loadSupportMessages();
  }
}
