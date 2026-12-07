// =========================================================
// MSB-ACADEMI | 2. GÜVENLİ OTURUM, PROFİL VE İLETİŞİM
// Kimlik numarası ve parola yalnızca identity-login Edge Function'a gönderilir.
// Kimlik numarası / parola localStorage'a veya profiles tablosuna yazılmaz.
// =========================================================

function openSidebar() {
  document.getElementById('sidebar-backdrop')?.classList.remove('hidden');
  document.getElementById('sidebar-drawer')?.classList.remove('-translate-x-full');
}
function closeSidebar() {
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
  document.getElementById('sidebar-drawer')?.classList.add('-translate-x-full');
}

function openStudentModal() { openStudentLoginModal(); }
function closeStudentModal() { closeStudentLoginModal(); }
function openStudentLoginModal() {
  const modal = document.getElementById('student-login-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.getElementById('login-password-input')?.focus();
}
function closeStudentLoginModal() {
  const modal = document.getElementById('student-login-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function onLoginModeChange() {
  const type = document.getElementById('login-type-select')?.value || 'civil';
  const idLabel = document.querySelector('label[for="login-sicil-input"]');
  const idInput = document.getElementById('login-sicil-input');
  const hint = document.getElementById('login-mode-hint');
  const isCivil = type === 'civil';
  if (idLabel) idLabel.textContent = isCivil ? 'T.C. Kimlik Numarası *' : 'Personel Sicil Numarası *';
  if (idInput) {
    idInput.placeholder = isCivil ? '11 haneli T.C. Kimlik No' : 'Sicil numaranız';
    idInput.inputMode = isCivil ? 'numeric' : 'text';
    idInput.maxLength = isCivil ? 11 : 32;
  }
  if (hint) hint.textContent = isCivil
    ? 'Sivil kullanıcılar T.C. kimlik numarası ve kendilerine tanımlanan parola ile giriş yapar.'
    : 'Kurumsal kullanıcılar personel sicil numarası ve kendilerine tanımlanan parola ile giriş yapar.';
}

function buildStudentFromProfile(profile, user, identityType) {
  const isCivil = identityType === 'tc' || profile?.identity_type === 'tc' || profile?.user_type === 'civil';
  const last4 = profile?.identity_last4 ? String(profile.identity_last4) : '';
  return {
    id: user.id,
    user_id: user.id,
    identity_type: isCivil ? 'tc' : 'sicil',
    user_type: isCivil ? 'civil' : 'corporate',
    identity_last4: last4,
    sicil_no: (isCivil ? 'T.C. •••••••' : 'Sicil •••••••') + (last4 ? last4 : ''),
    full_name: profile?.full_name || user.user_metadata?.full_name || '',
    rank: profile?.rank || user.user_metadata?.rank || '',
    email: user.email || profile?.email || '',
    phone: user.user_metadata?.phone || profile?.phone || '',
    bio: user.user_metadata?.bio || profile?.bio || '',
    is_active: profile?.is_active !== false
  };
}

async function loadAuthenticatedStudent(user, identityType) {
  if (!sb || !user?.id) return null;
  const { data: profile, error } = await sb
    .from('profiles')
    .select('id,user_type,identity_type,identity_last4,full_name,rank,email,phone,bio,is_active')
    .eq('id', user.id)
    .maybeSingle();
  if (error) {
    console.error('Profil okunamadı:', error);
    throw new Error('Oturum açıldı ancak profil bilgileri yüklenemedi. Yöneticiyle iletişime geçin.');
  }
  if (!profile || profile.is_active === false) {
    await sb.auth.signOut();
    throw new Error('Kullanıcı profili bulunamadı veya pasif durumda.');
  }
  student = buildStudentFromProfile(profile, user, identityType);
  currentProgress = null;
  renderStudentSessionUI();
  return student;
}

async function restoreAuthSession() {
  if (!sb) initSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb.auth.getSession();
  if (error) {
    console.warn('Supabase oturumu okunamadı:', error.message);
    student = null;
    renderStudentSessionUI();
    return null;
  }
  if (!data?.session?.user) {
    student = null;
    renderStudentSessionUI();
    return null;
  }
  try {
    return await loadAuthenticatedStudent(data.session.user);
  } catch (err) {
    console.error('Oturum geri yükleme hatası:', err);
    student = null;
    renderStudentSessionUI();
    return null;
  }
}

function renderStudentSessionUI() {
  const sideLabel = document.getElementById('sidebar-student-status');
  const loginTopBtn = document.getElementById('btn-student-login-top');
  const logoutBtns = ['sidebar-logout-btn','btn-student-logout','btn-logout-top'];
  const profileBtn = document.getElementById('btn-profile-top');
  const certBtn = document.getElementById('btn-my-certs-top');
  const activeLabel = document.getElementById('active-student-label');
  if (student?.id) {
    const typeTag = student.user_type === 'civil' ? 'SİVİL' : 'KURUMSAL';
    const display = typeTag + ' • ' + formatDisplayName(student) + ' (' + student.sicil_no + ')';
    if (sideLabel) sideLabel.textContent = display;
    if (activeLabel) activeLabel.textContent = display;
    if (loginTopBtn) loginTopBtn.textContent = 'Profil / Giriş';
    logoutBtns.forEach(id => document.getElementById(id)?.classList.remove('hidden'));
    profileBtn?.classList.remove('hidden');
    certBtn?.classList.remove('hidden');
    document.getElementById('btn-open-student-login')?.classList.add('hidden');
  } else {
    if (sideLabel) sideLabel.textContent = 'Oturum kapalı';
    if (activeLabel) activeLabel.textContent = 'Henüz giriş yapılmadı';
    if (loginTopBtn) loginTopBtn.textContent = 'Kullanıcı Girişi';
    logoutBtns.forEach(id => document.getElementById(id)?.classList.add('hidden'));
    profileBtn?.classList.add('hidden');
    certBtn?.classList.add('hidden');
    document.getElementById('btn-open-student-login')?.classList.remove('hidden');
  }
  populateProfileForm();
}

function populateProfileForm() {
  const notice = document.getElementById('profile-login-notice');
  const fields = {
    'prf-sicil': student?.sicil_no || '',
    'prf-rank': student?.rank || '',
    'prf-fullname': student?.full_name || '',
    'prf-email': student?.email || '',
    'prf-phone': student?.phone || '',
    'prf-bio': student?.bio || ''
  };
  if (!student) notice?.classList.remove('hidden');
  else notice?.classList.add('hidden');
  Object.entries(fields).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = value;
      if (id === 'prf-sicil' || id === 'prf-fullname' || id === 'prf-rank') el.readOnly = true;
    }
  });
}

async function saveStudentLogin(e) {
  e.preventDefault();
  if (!sb) initSupabaseClient();
  if (!sb) return showToast('Supabase bağlantısı kurulamadı.', true);

  const selectedType = document.getElementById('login-type-select')?.value || 'civil';
  const identityType = selectedType === 'civil' ? 'tc' : 'sicil';
  const identityRaw = document.getElementById('login-sicil-input')?.value || '';
  const identity = identityType === 'tc'
    ? String(identityRaw).replace(/\D/g, '')
    : normalizeSicil(identityRaw);
  const password = document.getElementById('login-password-input')?.value || '';

  if (!identity || !password) return showToast('Kimlik numarası ve parola zorunludur.', true);
  if (identityType === 'tc' && !isValidTcKimlik(identity)) {
    return showToast('Geçerli 11 haneli T.C. Kimlik Numarası girin.', true);
  }
  if (identityType === 'sicil' && !/^[A-Z0-9._/-]{3,32}$/.test(identity)) {
    return showToast('Sicil numarası biçimi geçersiz.', true);
  }

  const submit = document.querySelector('#student-login-modal button[type="submit"]');
  if (submit) { submit.disabled = true; submit.textContent = 'Kontrol ediliyor…'; }
  try {
    const { data, error } = await sb.functions.invoke('identity-login', {
      body: { identity_type: identityType, identity: identity, password: password }
    });
    if (error) throw error;
    if (!data?.session?.access_token || !data?.session?.refresh_token) {
      throw new Error(data?.error || 'Giriş yanıtı geçersiz. Lütfen tekrar deneyin.');
    }
    const { data: sessionData, error: sessionError } = await sb.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    });
    if (sessionError) throw sessionError;
    if (!sessionData?.user) throw new Error('Supabase oturumu oluşturulamadı.');
    await loadAuthenticatedStudent(sessionData.user, identityType);
    const passwordEl = document.getElementById('login-password-input');
    if (passwordEl) passwordEl.value = '';
    const identityEl = document.getElementById('login-sicil-input');
    if (identityEl) identityEl.value = '';
    closeStudentLoginModal();
    showToast('Giriş başarılı. Hoş geldiniz, ' + formatDisplayName(student) + '.');
    if (currentCourse && typeof selectCourse === 'function') await selectCourse(currentCourse.id);
    if (typeof renderCoursesGrid === 'function') renderCoursesGrid();
  } catch (err) {
    console.error('Kimlik girişi başarısız:', err);
    showToast(err?.message || 'Giriş yapılamadı. Kimlik ve parolanızı kontrol edin.', true);
  } finally {
    if (submit) { submit.disabled = false; submit.textContent = 'Giriş Yap'; }
  }
}

async function submitStudentLogin(e) { return saveStudentLogin(e); }
async function saveStudentProfile(e) { return saveStudentLogin(e); }

async function verifyStudentStillAllowed() {
  if (!sb) return;
  const { data } = await sb.auth.getUser();
  const user = data?.user;
  if (!user) {
    student = null;
    renderStudentSessionUI();
    return;
  }
  if (!student || student.id !== user.id) await loadAuthenticatedStudent(user);
}

async function updateProfileDetails(e) {
  e.preventDefault();
  if (!student?.id || !sb) {
    showToast('Önce güvenli kullanıcı girişi yapmalısınız.', true);
    openStudentLoginModal();
    return;
  }
  const email = (document.getElementById('prf-email')?.value || '').trim();
  const phone = (document.getElementById('prf-phone')?.value || '').trim();
  const bio = (document.getElementById('prf-bio')?.value || '').trim();
  const updates = { data: { phone: phone, bio: bio } };
  const emailChanged = Boolean(email && email !== student.email);
  if (emailChanged) updates.email = email;
  const { error } = await sb.auth.updateUser(updates);
  if (error) return showToast('Profil güncellenemedi: ' + error.message, true);
  student = { ...student, phone: phone, bio: bio };
  renderStudentSessionUI();
  showToast(emailChanged
    ? 'İletişim bilgileriniz kaydedildi. E-posta değişikliği için doğrulama bağlantısını kontrol edin.'
    : 'İletişim bilgileriniz güncellendi.');
}

async function logoutStudent() {
  if (sb) {
    const { error } = await sb.auth.signOut();
    if (error) return showToast('Çıkış yapılamadı: ' + error.message, true);
  }
  student = null;
  currentProgress = null;
  renderStudentSessionUI();
  if (currentCourse && typeof selectCourse === 'function') await selectCourse(currentCourse.id);
  if (typeof renderCoursesGrid === 'function') renderCoursesGrid();
  showToast('Kullanıcı oturumu kapatıldı.');
}

async function submitContactForm(e) {
  e.preventDefault();
  if (!sb) return showToast('Başvuru şu anda kaydedilemiyor. Lütfen daha sonra tekrar deneyin.', true);
  const fullName = (document.getElementById('cnt-fullname')?.value || '').trim();
  const email = (document.getElementById('cnt-email')?.value || '').trim();
  const phone = (document.getElementById('cnt-phone')?.value || '').trim();
  const topic = document.getElementById('cnt-type')?.value || 'Genel Başvuru';
  const message = (document.getElementById('cnt-message')?.value || '').trim();
  if (!fullName || !message) return showToast('Ad Soyad ve mesaj alanları zorunludur.', true);

  const payload = { full_name: fullName, topic: topic, message: message, status: 'Bekliyor' };
  const { error } = await sb.from('support_messages').insert(payload);
  if (error) return showToast('Başvuru kaydedilemedi: ' + error.message, true);

  const sent = await notifyTelegram(
    '📩 MSB-ACADEMI YENİ BAŞVURU / SORU\n' +
    'Konu: ' + topic + '\n' +
    'Ad Soyad: ' + fullName + '\n' +
    'İletişim: ' + (email || '-') + ' | ' + (phone || '-') + '\n' +
    'Mesaj: ' + message
  );
  document.getElementById('contact-form')?.reset();
  showToast(sent ? 'Başvurunuz kaydedildi ve yönetime iletildi.' : 'Başvurunuz kaydedildi.');
  if (adminUnlocked && typeof loadSupportMessages === 'function') await loadSupportMessages();
}

