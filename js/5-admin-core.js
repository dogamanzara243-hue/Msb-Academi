// =========================================================
// MSB-ACADEMI | 5. YÖNETİCİ ÇEKİRDEK İŞLEMLERİ
// =========================================================

let selectedManageCourseId = '';

async function unlockAdminPanel(e) {
  if (e) e.preventDefault();
  if (!sb) {
    showToast('Veritabanı bağlantısı kurulamadı.', true);
    return;
  }
  const { data: authData, error: authError } = await sb.auth.getUser();
  const user = authData?.user;
  if (authError || !user) {
    showToast('Yönetici paneli için önce güvenli yönetici oturumu açılmalıdır.', true);
    return;
  }
  const { data: role, error: roleError } = await sb
    .from('admin_roles')
    .select('role')
    .eq('user_id', user.id)
    .eq('role', 'super_admin')
    .maybeSingle();
  if (roleError || !role) {
    showToast('Bu hesapta yönetici yetkisi bulunmuyor.', true);
    return;
  }
  adminUnlocked = true;
  renderAdminVisibility();
  initAdminModules();
  showToast('Yönetici paneli açıldı.');
}

function lockAdminPanel() {
  adminUnlocked = false;
  const pwInput = document.getElementById('adm-password');
  if (pwInput) pwInput.value = '';
  renderAdminVisibility();
  showToast('Yönetici paneli kilitlendi.');
}

function renderAdminVisibility() {
  const lockBox = document.getElementById('admin-lock-box');
  const workspace = document.getElementById('admin-workspace');
  if (!lockBox || !workspace) return;

  if (adminUnlocked) {
    lockBox.classList.add('hidden');
    workspace.classList.remove('hidden');
  } else {
    lockBox.classList.remove('hidden');
    workspace.classList.add('hidden');
  }
}

function initAdminModules() {
  renderAdminApprovalBox();
  renderAdminCategoriesBox();
  renderAdminAllowlistBox();
  renderAdminNewCourseBox();
  renderAdminNewLessonBox();
  renderAdminQuizBox();
  renderAdminManageBox();
  renderAdminFaqBox();
  renderAdminFeaturedBox();

  if (typeof initAdminReportsModules === 'function') {
    initAdminReportsModules();
  }
}

function populateCourseSelects() {
  const selects = document.querySelectorAll('.admin-course-select');
  const optionsHtml = (courses || []).map(c =>
    `<option value="${c.id}" ${c.id === selectedManageCourseId ? 'selected' : ''}>${escapeHtml(c.title)}</option>`
  ).join('');

  selects.forEach(sel => {
    const prev = sel.value || selectedManageCourseId;
    sel.innerHTML = optionsHtml || '<option value="">Kayıtlı kurs yok</option>';
    if (prev && (courses || []).some(c => c.id === prev)) {
      sel.value = prev;
    } else if ((courses || []).length) {
      sel.value = courses[0].id;
    }
  });

  if (!selectedManageCourseId && (courses || []).length) {
    selectedManageCourseId = courses[0].id;
  }
}

// 2. T.C. / SİCİL EKLEME VE ONAYLAMA
function renderAdminApprovalBox() {
  const mount = document.getElementById('adm-approval-mount');
  if (!mount) return;

  mount.innerHTML = `
    <form onsubmit="quickApproveIdentity(event)" class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs sm:text-sm">
      <input id="app-sicil" type="text" required placeholder="T.C. No (11 hane) veya Sicil No *"
        class="px-3.5 py-2.5 rounded-xl border border-slate-300 uppercase" />
      <input id="app-fullname" type="text" required placeholder="Ad Soyad *"
        class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
      <input id="app-rank" type="text" placeholder="Rütbe / Unvan"
        class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
      <input id="app-email" type="email" required placeholder="E-posta *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
      <input id="app-password" type="password" required minlength="8" placeholder="İlk parola (en az 8 karakter) *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
      <button type="submit" class="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
        T.C. / Sicil Ekle ve Onayla
      </button>
    </form>
  `;
}

async function addOrApproveIdentityRecord({ sicilNo, fullName, rank = '', userType = '', email = '', password = '', phone = '' }) {
  const identity = normalizeSicil(sicilNo);
  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!identity || !cleanName || !cleanEmail || !password) {
    return { ok: false, message: 'Kimlik, ad soyad, e-posta ve ilk parola zorunludur.' };
  }
  const digits = identity.replace(/\D/g, '');
  const identityType = digits.length === 11 ? 'tc' : 'sicil';
  if (identityType === 'tc' && !isValidTcKimlik(digits)) {
    return { ok: false, message: 'Geçerli 11 haneli T.C. Kimlik Numarası girin.' };
  }
  if (identityType === 'sicil' && !/^[A-Z0-9._/-]{3,32}$/.test(identity)) {
    return { ok: false, message: 'Sicil numarası biçimi geçersiz.' };
  }
  if (String(password).length < 8) return { ok: false, message: 'İlk parola en az 8 karakter olmalıdır.' };
  if (!sb) return { ok: false, message: 'Supabase bağlantısı kurulu değil.' };

  const { data, error } = await sb.functions.invoke('provision-user', {
    body: {
      identity_type: identityType,
      user_type: userType || (identityType === 'tc' ? 'civil' : 'corporate'),
      identity: identity,
      full_name: cleanName,
      email: cleanEmail,
      password: password,
      rank: String(rank || '').trim(),
      phone: String(phone || '').trim()
    }
  });
  if (error) return { ok: false, message: error.message || 'Kullanıcı oluşturulamadı.' };
  if (!data || data.ok === false || data.success === false) {
    return { ok: false, message: data?.message || 'Kullanıcı oluşturulamadı.' };
  }
  return { ok: true, sicilNo: identity };
}

async function quickApproveIdentity(e) {
  e.preventDefault();
  const sicilNo = document.getElementById('app-sicil')?.value || '';
  const fullName = document.getElementById('app-fullname')?.value || '';
  const rank = document.getElementById('app-rank')?.value || '';
  const email = document.getElementById('app-email')?.value || '';
  const password = document.getElementById('app-password')?.value || '';
  const res = await addOrApproveIdentityRecord({ sicilNo, fullName, rank, email, password });
  if (!res.ok) return showToast(res.message, true);
  document.getElementById('app-sicil').value = '';
  document.getElementById('app-fullname').value = '';
  document.getElementById('app-rank').value = '';
  document.getElementById('app-email').value = '';
  document.getElementById('app-password').value = '';
  showToast('Kullanıcı hesabı oluşturuldu ve giriş izni tanımlandı.');
  await loadAdminAllowlist();
}

// 4. EĞİTİM KATEGORİ EKLEME / SİLME
function renderAdminCategoriesBox() {
  const mount = document.getElementById('adm-categories-mount');
  if (!mount) return;

  mount.innerHTML = `
    <div class="space-y-3">
      <form onsubmit="addCategoryItem(event)" class="flex flex-col sm:flex-row gap-2.5">
        <input id="adm-new-category" type="text" required placeholder="Yeni kategori adı..."
          class="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
        <button type="submit" class="px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold">
          Kategori Ekle
        </button>
      </form>
      <div id="adm-categories-list" class="flex flex-wrap gap-2 text-xs"></div>
    </div>
  `;

  renderAdminCategoriesList();
}

function renderAdminCategoriesList() {
  const listEl = document.getElementById('adm-categories-list');
  if (!listEl) return;

  if (!categories || !categories.length) {
    listEl.innerHTML = '<span class="text-slate-500">Henüz kategori eklenmemiş.</span>';
    return;
  }

  listEl.innerHTML = categories.map(cat => `
    <span class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 font-bold text-slate-800">
      ${escapeHtml(cat.name)}
      <button type="button" onclick="deleteCategoryItem('${cat.id}')" class="text-rose-700 hover:text-rose-900" title="Sil">
        <i class="fa-solid fa-trash"></i>
      </button>
    </span>
  `).join('');
}

async function addCategoryItem(e) {
  e.preventDefault();
  const input = document.getElementById('adm-new-category');
  const name = (input?.value || '').trim();
  if (!name || !sb) return;

  const { error } = await sb.from('categories').insert([{ name }]);
  if (error) {
    showToast('Kategori eklenemedi: ' + error.message, true);
    return;
  }

  input.value = '';
  if (typeof loadCategories === 'function') await loadCategories();
  renderAdminCategoriesList();
  showToast('Kategori eklendi.');
}

async function deleteCategoryItem(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) {
    showToast('Kategori silinemedi: ' + error.message, true);
    return;
  }
  if (typeof loadCategories === 'function') await loadCategories();
  renderAdminCategoriesList();
  showToast('Kategori silindi.');
}

// 5. İZİNLİ SİCİL / T.C. YÖNETİMİ (TEKLİ & 100+ TOPLU)
function renderAdminAllowlistBox() {
  const mount = document.getElementById('adm-allowlist-mount');
  if (!mount) return;

  mount.innerHTML = `
    <div class="space-y-4">
      <form onsubmit="addSingleAllowedStudent(event)" class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs sm:text-sm">
        <input id="allow-sicil" type="text" required placeholder="Sicil / T.C. No *"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300 uppercase" />
        <input id="allow-fullname" type="text" required placeholder="Ad Soyad *"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="allow-rank" type="text" placeholder="Rütbe / Unvan"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="allow-email" type="email" required placeholder="E-posta *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="allow-password" type="password" required minlength="8" placeholder="İlk parola *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <button type="submit" class="px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold">
          Tekli Ekle
        </button>
      </form>

      <div class="space-y-2 pt-2 border-t border-slate-100">
        <label class="block text-xs font-bold text-slate-700">
          Toplu Ekleme (Her satır: KİMLİK - AD SOYAD - RÜTBE - E-POSTA - İLK PAROLA)
        </label>
        <textarea id="bulk-allowlist-text" rows="5"
          placeholder="123456 - Ahmet Yılmaz - Uzman - ahmet@example.com - IlkParola123&#10;10000000146 - Ayşe Demir - Sivil - ayse@example.com - IlkParola456"
          class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm"></textarea>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="bulkAddAllowedStudents()"
            class="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold">
            Toplu Listeyi Kaydet
          </button>
          <button type="button" onclick="loadAdminAllowlist()"
            class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">
            Listeyi Yenile
          </button>
        </div>
      </div>

      <div id="adm-allowlist-table" class="overflow-x-auto text-xs">Yükleniyor...</div>
    </div>
  `;

  loadAdminAllowlist();
}

async function addSingleAllowedStudent(e) {
  e.preventDefault();
  const sicilNo = document.getElementById('allow-sicil')?.value || '';
  const fullName = document.getElementById('allow-fullname')?.value || '';
  const rank = document.getElementById('allow-rank')?.value || '';
  const email = document.getElementById('allow-email')?.value || '';
  const password = document.getElementById('allow-password')?.value || '';

  const res = await addOrApproveIdentityRecord({ sicilNo, fullName, rank, email, password });
  if (!res.ok) {
    showToast(res.message, true);
    return;
  }

  document.getElementById('allow-sicil').value = '';
  document.getElementById('allow-fullname').value = '';
  document.getElementById('allow-rank').value = '';
  document.getElementById('allow-email').value = '';
  document.getElementById('allow-password').value = '';
  showToast('Kullanıcı hesabı oluşturuldu ve giriş izni tanımlandı.');
  await loadAdminAllowlist();
}

async function bulkAddAllowedStudents() {
  const rawText = (document.getElementById('bulk-allowlist-text')?.value || '').trim();
  if (!rawText) {
    showToast('Lütfen en az bir satır kayıt girin.', true);
    return;
  }

  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let added = 0;
  let failed = 0;

  for (const line of lines) {
    const parts = line.split(/\s*(?:-|\||;|,|\t)\s*/).filter(Boolean);
    const sicilNo = parts[0] || '';
    const fullName = parts[1] || '';
    const rank = parts[2] || '';
    const email = parts[3] || '';
    const password = parts[4] || '';

    const res = await addOrApproveIdentityRecord({ sicilNo, fullName, rank, email, password });
    if (res.ok) added += 1;
    else failed += 1;
  }

  showToast(`Toplu işlem tamamlandı: ${added} eklendi, ${failed} hatalı/eksik satır.`);
  await loadAdminAllowlist();
}

async function loadAdminAllowlist() {
  const box = document.getElementById('adm-allowlist-table');
  if (!box || !sb) return;

  const { data, error } = await sb
    .from('allowed_students')
    .select('id,identity_type,identity_last4,user_type,full_name,rank,created_at,is_active')
    .order('created_at', { ascending: false });

  if (error) {
    box.innerHTML = `<div class="text-rose-700">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  if (!rows.length) {
    box.innerHTML = '<div class="text-slate-500">İzinli kayıt bulunmuyor.</div>';
    return;
  }

  box.innerHTML = `
    <div class="mb-2 font-bold text-slate-700">Toplam İzinli Kişi: ${rows.length}</div>
    <table class="min-w-full border border-slate-200 rounded-xl overflow-hidden">
      <thead class="bg-slate-100 text-slate-800">
        <tr>
          <th class="p-2.5 text-left">T.C. / Sicil</th>
          <th class="p-2.5 text-left">Ad Soyad</th>
          <th class="p-2.5 text-left">Rütbe / Unvan</th>
          <th class="p-2.5 text-left">Tür</th>
          <th class="p-2.5 text-right">İşlem</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-200 bg-white">
        ${rows.map(r => `
          <tr>
            <td class="p-2.5 font-bold">${escapeHtml((r.identity_type === 'tc' ? 'T.C.' : 'Sicil') + ' •••• ' + (r.identity_last4 || ''))}</td>
            <td class="p-2.5">${escapeHtml(r.full_name)}</td>
            <td class="p-2.5">${escapeHtml(r.rank || '-')}</td>
            <td class="p-2.5">${r.user_type === 'civil' ? 'Sivil' : 'Kurumsal'}</td>
            <td class="p-2.5 text-right">
              <button type="button" onclick="deleteAllowedStudent('${r.id}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold">
                Sil
              </button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

async function deleteAllowedStudent(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('allowed_students').delete().eq('id', id);
  if (error) {
    showToast('Kayıt silinemedi: ' + error.message, true);
    return;
  }
  showToast('İzinli kaydı silindi.');
  await loadAdminAllowlist();
}

// 7. YENİ EĞİTİM / KURS VE BELGE TASARIMI EKLE (RESİM, METİN, KAYNAK DAHİL)
function renderAdminNewCourseBox() {
  const mount = document.getElementById('adm-new-course-mount');
  if (!mount) return;

  const catOptions = (categories || []).map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');

  mount.innerHTML = `
    <form onsubmit="createCourseItem(event)" class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Eğitim Adı *</label>
        <input id="nc-title" type="text" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Kategori *</label>
        <select id="nc-category" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white">
          ${catOptions || '<option value="Genel">Genel</option>'}
        </select>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Hedef Kitle</label>
        <select id="nc-audience" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white">
          <option value="all">Herkese Açık</option>
          <option value="civil">Sivil (T.C.)</option>
          <option value="corporate">Kurumsal (Sicil)</option>
        </select>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Kapak Görseli URL</label>
        <input id="nc-cover" type="url" placeholder="https://..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Verilecek Belge Türü</label>
        <input id="nc-cert-type" type="text" value="Eğitim Sertifikası" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Belge Resmi / Amblem URL</label>
        <input id="nc-cert-img" type="url" placeholder="https://..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Günlük Ders Limiti</label>
        <input id="nc-daily-limit" type="number" min="1" value="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Geçme Notu (%) &amp; Sınav Hakkı</label>
        <div class="grid grid-cols-2 gap-2">
          <input id="nc-pass-score" type="number" min="1" max="100" value="70" class="w-full px-3 py-2.5 rounded-xl border border-slate-300" />
          <input id="nc-max-attempts" type="number" min="1" value="3" class="w-full px-3 py-2.5 rounded-xl border border-slate-300" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Belge Başlığı</label>
        <input id="nc-cert-title" type="text" placeholder="Örn: EĞİTİM SERTİFİKASI" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">İmza Yetkilisi &amp; Unvanı</label>
        <div class="grid grid-cols-2 gap-2">
          <input id="nc-signer-name" type="text" placeholder="Ad Soyad" class="w-full px-3 py-2.5 rounded-xl border border-slate-300" />
          <input id="nc-signer-title" type="text" placeholder="Unvan" class="w-full px-3 py-2.5 rounded-xl border border-slate-300" />
        </div>
      </div>
      <div class="md:col-span-2">
        <label class="block text-xs font-bold text-slate-700 mb-1">Sertifika Metni ({TARIH}, {EGITIM_ADI}, {AD_SOYAD})</label>
        <textarea id="nc-cert-template" rows="2" placeholder="İsteğe bağlı özel sertifika metni..."
          class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"></textarea>
      </div>
      <div class="md:col-span-2">
        <label class="block text-xs font-bold text-slate-700 mb-1">Eğitim Kaynakları (Doküman, Mevzuat, Bağlantı)</label>
        <textarea id="nc-sources" rows="2" placeholder="Kaynak listesi..."
          class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"></textarea>
      </div>
      <div class="md:col-span-2">
        <label class="block text-xs font-bold text-slate-700 mb-1">Eğitim Açıklaması *</label>
        <textarea id="nc-desc" rows="3" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"></textarea>
      </div>
      <div class="md:col-span-2 flex justify-end">
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold">
          Eğitimi Kaydet
        </button>
      </div>
    </form>
  `;
}

async function createCourseItem(e) {
  e.preventDefault();
  if (!sb) return;

  const payload = {
    title: (document.getElementById('nc-title')?.value || '').trim(),
    category: document.getElementById('nc-category')?.value || 'Genel',
    audience_type: document.getElementById('nc-audience')?.value || 'all',
    cover_image_url: (document.getElementById('nc-cover')?.value || '').trim(),
    certificate_type: (document.getElementById('nc-cert-type')?.value || 'Eğitim Sertifikası').trim(),
    cert_image_url: (document.getElementById('nc-cert-img')?.value || '').trim(),
    daily_limit: Number(document.getElementById('nc-daily-limit')?.value || 2),
    passing_score: Number(document.getElementById('nc-pass-score')?.value || 70),
    max_attempts: Number(document.getElementById('nc-max-attempts')?.value || 3),
    cert_title: (document.getElementById('nc-cert-title')?.value || '').trim(),
    signer_name: (document.getElementById('nc-signer-name')?.value || '').trim(),
    signer_title: (document.getElementById('nc-signer-title')?.value || '').trim(),
    cert_body_template: (document.getElementById('nc-cert-template')?.value || '').trim(),
    source_materials: (document.getElementById('nc-sources')?.value || '').trim(),
    description: (document.getElementById('nc-desc')?.value || '').trim(),
    is_published: true
  };

  const { error } = await sb.from('courses').insert([payload]);
  if (error) {
    showToast('Eğitim kaydedilemedi: ' + error.message, true);
    return;
  }

  e.target.reset();
  if (typeof loadCourses === 'function') await loadCourses();
  populateCourseSelects();
  renderAdminManageBox();
  showToast('Yeni eğitim ve belge tasarımı kaydedildi.');
}

// 8. KURSA DERS EKLE (YOUTUBE + METİN)
function renderAdminNewLessonBox() {
  const mount = document.getElementById('adm-new-lesson-mount');
  if (!mount) return;

  mount.innerHTML = `
    <form onsubmit="createLessonItem(event)" class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Kurs Seçin *</label>
        <select id="nl-course" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white admin-course-select"></select>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Sıra No *</label>
        <input id="nl-order" type="number" min="1" value="1" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Ders Başlığı *</label>
        <input id="nl-title" type="text" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">YouTube / Video Bağlantısı</label>
        <input id="nl-video" type="url" placeholder="https://www.youtube.com/watch?v=..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
      </div>
      <div class="md:col-span-2">
        <label class="block text-xs font-bold text-slate-700 mb-1">Ders Metni *</label>
        <textarea id="nl-content" rows="4" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"></textarea>
      </div>
      <div class="md:col-span-2 flex justify-end">
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold">
          Dersi Ekle
        </button>
      </div>
    </form>
  `;
  populateCourseSelects();
}

async function createLessonItem(e) {
  e.preventDefault();
  if (!sb) return;

  const courseId = document.getElementById('nl-course')?.value;
  if (!courseId) {
    showToast('Önce bir kurs seçin.', true);
    return;
  }

  const payload = {
    course_id: courseId,
    order_no: Number(document.getElementById('nl-order')?.value || 1),
    title: (document.getElementById('nl-title')?.value || '').trim(),
    video_url: (document.getElementById('nl-video')?.value || '').trim(),
    content_text: (document.getElementById('nl-content')?.value || '').trim(),
    is_published: true
  };

  const { error } = await sb.from('lessons').insert([payload]);
  if (error) {
    showToast('Ders eklenemedi: ' + error.message, true);
    return;
  }

  document.getElementById('nl-title').value = '';
  document.getElementById('nl-video').value = '';
  document.getElementById('nl-content').value = '';
  selectedManageCourseId = courseId;
  renderAdminManageBox();
  showToast('Ders eklendi.');
}

// 9. SINAV SORUSU EKLEME & SINAV KAĞIDI PDF ÇIKTISI
function renderAdminQuizBox() {
  const mount = document.getElementById('adm-quiz-mount');
  if (!mount) return;

  mount.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <label class="text-xs font-bold text-slate-700">Kurs:</label>
          <select id="nq-course" onchange="selectedManageCourseId = this.value; renderAdminManageBox();"
            class="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm admin-course-select"></select>
        </div>
        <button type="button" onclick="printExamPaperPdf()"
          class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
          <i class="fa-solid fa-file-pdf mr-1.5"></i>Sınav Kağıdı PDF Çıktısı Al
        </button>
      </div>

      <form onsubmit="createQuizQuestionItem(event)" class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
        <div class="md:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Soru Metni *</label>
          <textarea id="nq-text" rows="2" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"></textarea>
        </div>
        <input id="nq-a" type="text" required placeholder="A Şıkkı *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="nq-b" type="text" required placeholder="B Şıkkı *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="nq-c" type="text" required placeholder="C Şıkkı *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="nq-d" type="text" required placeholder="D Şıkkı *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <div class="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <label class="text-xs font-bold text-slate-700">Doğru Şık:</label>
            <select id="nq-correct" class="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold">
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
              <option value="D">D</option>
            </select>
          </div>
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
            Soruyu Kaydet
          </button>
        </div>
      </form>
    </div>
  `;
  populateCourseSelects();
}

async function createQuizQuestionItem(e) {
  e.preventDefault();
  if (!sb) return;

  const courseId = document.getElementById('nq-course')?.value;
  if (!courseId) {
    showToast('Önce bir kurs seçin.', true);
    return;
  }

  const payload = {
    course_id: courseId,
    question_text: (document.getElementById('nq-text')?.value || '').trim(),
    option_a: (document.getElementById('nq-a')?.value || '').trim(),
    option_b: (document.getElementById('nq-b')?.value || '').trim(),
    option_c: (document.getElementById('nq-c')?.value || '').trim(),
    option_d: (document.getElementById('nq-d')?.value || '').trim()
  };

  const { data: question, error } = await sb.from('quiz_questions').insert(payload).select('id').single();
  if (error || !question) {
    showToast('Soru eklenemedi: ' + (error?.message || 'Kayıt oluşturulamadı.'), true);
    return;
  }
  const keyResult = await sb.from('quiz_answer_keys').insert({
    question_id: question.id,
    correct_option: document.getElementById('nq-correct')?.value || 'A'
  });
  if (keyResult.error) {
    await sb.from('quiz_questions').delete().eq('id', question.id);
    showToast('Cevap anahtarı kaydedilemedi: ' + keyResult.error.message, true);
    return;
  }

  document.getElementById('nq-text').value = '';
  document.getElementById('nq-a').value = '';
  document.getElementById('nq-b').value = '';
  document.getElementById('nq-c').value = '';
  document.getElementById('nq-d').value = '';
  selectedManageCourseId = courseId;
  renderAdminManageBox();
  showToast('Sınav sorusu eklendi.');
}

async function printExamPaperPdf() {
  const courseId = document.getElementById('nq-course')?.value || selectedManageCourseId;
  const course = (courses || []).find(c => c.id === courseId);
  if (!course || !sb) {
    showToast('Önce sınav kağıdı alınacak eğitimi seçin.', true);
    return;
  }

  const { data: questions } = await sb
    .from('quiz_questions')
    .select('*')
    .eq('course_id', course.id)
    .order('created_at', { ascending: true });

  const list = questions || [];
  if (!list.length) {
    showToast('Bu eğitim için yazdırılacak sınav sorusu bulunmuyor.', true);
    return;
  }

  const portal = document.getElementById('print-portal');
  if (!portal) return;

  portal.innerHTML = `
    <div class="p-6 space-y-5 text-slate-900">
      <div class="border-b-2 border-slate-900 pb-3 flex items-start justify-between">
        <div>
          <div class="text-xs font-bold uppercase">Msb-Academi • Değerlendirme Sınav Kağıdı</div>
          <h2 class="text-xl font-extrabold">${escapeHtml(course.title)}</h2>
          <div class="text-xs text-slate-600">Soru Sayısı: ${list.length} • Geçme Notu: %${course.passing_score || 70}</div>
        </div>
        <div class="text-xs space-y-1 text-right">
          <div>Ad Soyad: ________________________</div>
          <div>T.C. / Sicil: _______________________</div>
          <div>Tarih: ${escapeHtml(todayISO())}</div>
        </div>
      </div>

      <div class="space-y-4 text-sm">
        ${list.map((q, idx) => `
          <div class="space-y-1.5 break-inside-avoid">
            <div class="font-bold">${idx + 1}. ${escapeHtml(q.question_text)}</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1 pl-4 text-xs">
              <div>A) ${escapeHtml(q.option_a)}</div>
              <div>B) ${escapeHtml(q.option_b)}</div>
              <div>C) ${escapeHtml(q.option_c)}</div>
              <div>D) ${escapeHtml(q.option_d)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  portal.classList.remove('hidden');
  window.print();
  setTimeout(() => {
    portal.innerHTML = '';
    portal.classList.add('hidden');
  }, 400);
}

// 10. EĞİTİM / SERTİFİKA AYARLARI DÜZENLEME, DERS/VİDEO VE SORU SİLME
function renderAdminManageBox() {
  const mount = document.getElementById('adm-manage-mount');
  if (!mount) return;

  const activeId = selectedManageCourseId || (courses[0]?.id || '');
  selectedManageCourseId = activeId;

  mount.innerHTML = `
    <div class="space-y-5 text-xs sm:text-sm">
      <div class="flex flex-wrap items-center gap-2">
        <label class="font-bold text-slate-700">Yönetilecek Eğitim:</label>
        <select id="adm-manage-course" onchange="selectedManageCourseId = this.value; loadAdminManageDetails();"
          class="px-3.5 py-2 rounded-xl border border-slate-300 bg-white admin-course-select"></select>
      </div>

      <div id="adm-course-edit-form-box" class="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3"></div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
          <div class="font-extrabold text-slate-900">Dersler / Videolar</div>
          <div id="adm-lessons-manage-list" class="space-y-2">Yükleniyor...</div>
        </div>
        <div class="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
          <div class="font-extrabold text-slate-900">Sınav Soruları</div>
          <div id="adm-questions-manage-list" class="space-y-2">Yükleniyor...</div>
        </div>
      </div>
    </div>
  `;

  populateCourseSelects();
  loadAdminManageDetails();
}

async function loadAdminManageDetails() {
  const courseId = document.getElementById('adm-manage-course')?.value || selectedManageCourseId;
  selectedManageCourseId = courseId;

  const formBox = document.getElementById('adm-course-edit-form-box');
  const lessonsBox = document.getElementById('adm-lessons-manage-list');
  const questionsBox = document.getElementById('adm-questions-manage-list');

  const course = (courses || []).find(c => c.id === courseId);
  if (!course) {
    if (formBox) formBox.innerHTML = '<div class="text-slate-500">Düzenlenecek eğitim seçilmedi.</div>';
    if (lessonsBox) lessonsBox.innerHTML = '';
    if (questionsBox) questionsBox.innerHTML = '';
    return;
  }

  const catOptions = (categories || []).map(c =>
    `<option value="${escapeHtml(c.name)}" ${c.name === course.category ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
  ).join('');

  if (formBox) {
    formBox.innerHTML = `
      <form onsubmit="saveEditedCourseItem(event, '${course.id}')" class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Eğitim Adı</label>
          <input id="ec-title" type="text" required value="${escapeHtml(course.title)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
          <select id="ec-category" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
            ${catOptions || `<option value="${escapeHtml(course.category || 'Genel')}">${escapeHtml(course.category || 'Genel')}</option>`}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Hedef Kitle</label>
          <select id="ec-audience" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
            <option value="all" ${course.audience_type === 'all' ? 'selected' : ''}>Herkese Açık</option>
            <option value="civil" ${course.audience_type === 'civil' ? 'selected' : ''}>Sivil (T.C.)</option>
            <option value="corporate" ${course.audience_type === 'corporate' ? 'selected' : ''}>Kurumsal (Sicil)</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kapak Görseli URL</label>
          <input id="ec-cover" type="url" value="${escapeHtml(course.cover_image_url || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Belge Türü &amp; Belge Görseli URL</label>
          <div class="grid grid-cols-2 gap-2">
            <input id="ec-cert-type" type="text" value="${escapeHtml(course.certificate_type || 'Eğitim Sertifikası')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white" />
            <input id="ec-cert-img" type="url" value="${escapeHtml(course.cert_image_url || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Kota / Geçme Notu / Hak</label>
          <div class="grid grid-cols-3 gap-2">
            <input id="ec-daily" type="number" min="1" value="${course.daily_limit || 2}" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white" />
            <input id="ec-pass" type="number" min="1" max="100" value="${course.passing_score || 70}" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white" />
            <input id="ec-attempts" type="number" min="1" value="${course.max_attempts || 3}" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white" />
          </div>
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Sertifika Metni</label>
          <textarea id="ec-cert-template" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">${escapeHtml(course.cert_body_template || '')}</textarea>
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Kaynaklar</label>
          <textarea id="ec-sources" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">${escapeHtml(course.source_materials || '')}</textarea>
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-bold text-slate-700 mb-1">Açıklama</label>
          <textarea id="ec-desc" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">${escapeHtml(course.description || '')}</textarea>
        </div>
        <div class="md:col-span-2 flex items-center justify-between gap-2">
          <button type="button" onclick="deleteCourseItem('${course.id}')" class="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold">
            Eğitimi Sil
          </button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold">
            Değişiklikleri Kaydet
          </button>
        </div>
      </form>
    `;
  }

  if (!sb) return;

  const [{ data: lessons }, { data: questions }, { data: answerKeys }] = await Promise.all([
    sb.from('lessons').select('*').eq('course_id', course.id).order('order_no', { ascending: true }),
    sb.from('quiz_questions').select('id,course_id,question_text,option_a,option_b,option_c,option_d').eq('course_id', course.id).order('created_at', { ascending: true }),
    sb.from('quiz_answer_keys').select('question_id,correct_option')
  ]);

  if (lessonsBox) {
    const lRows = lessons || [];
    lessonsBox.innerHTML = lRows.length ? lRows.map(l => `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
        <div class="truncate"><strong>${l.order_no}.</strong> ${escapeHtml(l.title)} ${l.video_url ? '<span class="text-[11px] text-blue-800 font-bold">[Video]</span>' : ''}</div>
        <button type="button" onclick="deleteLessonItem('${l.id}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold shrink-0">
          Sil
        </button>
      </div>
    `).join('') : '<div class="text-slate-500">Ders bulunmuyor.</div>';
  }

  if (questionsBox) {
    const qRows = questions || [];
    const answerMap = Object.fromEntries((answerKeys || []).map(k => [k.question_id, k.correct_option]));
    questionsBox.innerHTML = qRows.length ? qRows.map((q, idx) => `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
        <div class="truncate"><strong>S${idx + 1}:</strong> ${escapeHtml(q.question_text)} <span class="font-bold text-emerald-800">(${escapeHtml(answerMap[q.id] || '—')})</span></div>
        <button type="button" onclick="deleteQuizQuestionItem('${q.id}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold shrink-0">
          Sil
        </button>
      </div>
    `).join('') : '<div class="text-slate-500">Soru bulunmuyor.</div>';
  }
}

async function saveEditedCourseItem(e, courseId) {
  e.preventDefault();
  if (!sb || !courseId) return;

  const payload = {
    title: (document.getElementById('ec-title')?.value || '').trim(),
    category: document.getElementById('ec-category')?.value || 'Genel',
    audience_type: document.getElementById('ec-audience')?.value || 'all',
    cover_image_url: (document.getElementById('ec-cover')?.value || '').trim(),
    certificate_type: (document.getElementById('ec-cert-type')?.value || 'Eğitim Sertifikası').trim(),
    cert_image_url: (document.getElementById('ec-cert-img')?.value || '').trim(),
    daily_limit: Number(document.getElementById('ec-daily')?.value || 2),
    passing_score: Number(document.getElementById('ec-pass')?.value || 70),
    max_attempts: Number(document.getElementById('ec-attempts')?.value || 3),
    cert_body_template: (document.getElementById('ec-cert-template')?.value || '').trim(),
    source_materials: (document.getElementById('ec-sources')?.value || '').trim(),
    description: (document.getElementById('ec-desc')?.value || '').trim()
  };

  const { error } = await sb.from('courses').update(payload).eq('id', courseId);
  if (error) {
    showToast('Eğitim güncellenemedi: ' + error.message, true);
    return;
  }

  if (typeof loadCourses === 'function') await loadCourses();
  showToast('Eğitim ve sertifika ayarları güncellendi.');
}

async function deleteCourseItem(courseId) {
  if (!sb || !courseId) return;
  const { error } = await sb.from('courses').delete().eq('id', courseId);
  if (error) {
    showToast('Eğitim silinemedi: ' + error.message, true);
    return;
  }
  selectedManageCourseId = '';
  if (typeof loadCourses === 'function') await loadCourses();
  populateCourseSelects();
  renderAdminManageBox();
  showToast('Eğitim silindi.');
}

async function deleteLessonItem(lessonId) {
  if (!sb || !lessonId) return;
  const { error } = await sb.from('lessons').delete().eq('id', lessonId);
  if (error) {
    showToast('Ders silinemedi: ' + error.message, true);
    return;
  }
  await loadAdminManageDetails();
  showToast('Ders silindi.');
}

async function deleteQuizQuestionItem(questionId) {
  if (!sb || !questionId) return;
  const { error } = await sb.from('quiz_questions').delete().eq('id', questionId);
  if (error) {
    showToast('Soru silinemedi: ' + error.message, true);
    return;
  }
  await loadAdminManageDetails();
  showToast('Sınav sorusu silindi.');
}

// 11. SSS SORU EKLEME / SİLME
function renderAdminFaqBox() {
  const mount = document.getElementById('adm-faq-mount');
  if (!mount) return;

  mount.innerHTML = `
    <div class="space-y-3 text-xs sm:text-sm">
      <form onsubmit="createFaqItem(event)" class="space-y-2.5">
        <input id="nf-question" type="text" required placeholder="Soru metni..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <textarea id="nf-answer" rows="2" required placeholder="Cevap metni..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"></textarea>
        <button type="submit" class="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold">
          SSS Ekle
        </button>
      </form>
      <div id="adm-faq-list" class="space-y-2"></div>
    </div>
  `;

  renderAdminFaqList();
}

function renderAdminFaqList() {
  const listEl = document.getElementById('adm-faq-list');
  if (!listEl) return;

  if (!faqs || !faqs.length) {
    listEl.innerHTML = '<div class="text-slate-500">Henüz SSS eklenmemiş.</div>';
    return;
  }

  listEl.innerHTML = faqs.map(item => `
    <div class="flex items-start justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
      <div>
        <div class="font-bold text-slate-900">${escapeHtml(item.question)}</div>
        <div class="text-slate-600 mt-0.5">${escapeHtml(item.answer)}</div>
      </div>
      <button type="button" onclick="deleteFaqItem('${item.id}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold shrink-0">
        Sil
      </button>
    </div>
  `).join('');
}

async function createFaqItem(e) {
  e.preventDefault();
  if (!sb) return;

  const question = (document.getElementById('nf-question')?.value || '').trim();
  const answer = (document.getElementById('nf-answer')?.value || '').trim();
  if (!question || !answer) return;

  const { error } = await sb.from('faqs').insert([{ question, answer, sort_order: (faqs.length || 0) + 1 }]);
  if (error) {
    showToast('SSS eklenemedi: ' + error.message, true);
    return;
  }

  document.getElementById('nf-question').value = '';
  document.getElementById('nf-answer').value = '';
  if (typeof loadFaqs === 'function') await loadFaqs();
  renderAdminFaqList();
  showToast('SSS eklendi.');
}

async function deleteFaqItem(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('faqs').delete().eq('id', id);
  if (error) {
    showToast('SSS silinemedi: ' + error.message, true);
    return;
  }
  if (typeof loadFaqs === 'function') await loadFaqs();
  renderAdminFaqList();
  showToast('SSS silindi.');
}

// 12. ÖNE ÇIKANLAR İÇERİK EKLEME ALANI
function renderAdminFeaturedBox() {
  const mount = document.getElementById('adm-featured-mount');
  if (!mount) return;

  mount.innerHTML = `
    <div class="space-y-3 text-xs sm:text-sm">
      <form onsubmit="createFeaturedItem(event)" class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <input id="ft-title" type="text" required placeholder="Öne çıkan başlık *" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="ft-badge" type="text" placeholder="Etiket (Örn: Yeni Eğitim)" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="ft-image" type="url" placeholder="Görsel URL (İsteğe bağlı)" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="ft-url" type="url" placeholder="Yönlendirme Linki (İsteğe bağlı)" class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <textarea id="ft-desc" rows="2" placeholder="Kısa açıklama..." class="md:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-300"></textarea>
        <div class="md:col-span-2 flex justify-end">
          <button type="submit" class="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold">
            Öne Çıkan Ekle
          </button>
        </div>
      </form>
      <div id="adm-featured-list" class="space-y-2"></div>
    </div>
  `;

  renderAdminFeaturedList();
}

function renderAdminFeaturedList() {
  const listEl = document.getElementById('adm-featured-list');
  if (!listEl) return;

  if (!featuredItems || !featuredItems.length) {
    listEl.innerHTML = '<div class="text-slate-500">Henüz öne çıkan içerik eklenmemiş.</div>';
    return;
  }

  listEl.innerHTML = featuredItems.map(item => `
    <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
      <div>
        <div class="font-bold text-slate-900">${escapeHtml(item.title)}</div>
        <div class="text-slate-600 text-xs">${escapeHtml(item.description || '')}</div>
      </div>
      <button type="button" onclick="deleteFeaturedItem('${item.id}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold shrink-0">
        Sil
      </button>
    </div>
  `).join('');
}

async function createFeaturedItem(e) {
  e.preventDefault();
  if (!sb) return;

  const payload = {
    title: (document.getElementById('ft-title')?.value || '').trim(),
    badge_text: (document.getElementById('ft-badge')?.value || 'Öne Çıkan').trim(),
    image_url: (document.getElementById('ft-image')?.value || '').trim(),
    target_url: (document.getElementById('ft-url')?.value || '').trim(),
    description: (document.getElementById('ft-desc')?.value || '').trim(),
    sort_order: (featuredItems.length || 0) + 1,
    is_active: true
  };

  const { error } = await sb.from('highlights').insert([payload]);
  if (error) {
    showToast('Öne çıkan içerik eklenemedi: ' + error.message, true);
    return;
  }

  e.target.reset();
  if (typeof loadFeaturedItems === 'function') await loadFeaturedItems();
  renderAdminFeaturedList();
  showToast('Öne çıkan içerik eklendi.');
}

async function deleteFeaturedItem(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('highlights').delete().eq('id', id);
  if (error) {
    showToast('Öne çıkan içerik silinemedi: ' + error.message, true);
    return;
  }
  if (typeof loadFeaturedItems === 'function') await loadFeaturedItems();
  renderAdminFeaturedList();
  showToast('Öne çıkan içerik silindi.');
    }
