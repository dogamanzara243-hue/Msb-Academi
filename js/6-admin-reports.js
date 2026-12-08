// =========================================================
// MSB-ACADEMI | 6. REKLAM, BAŞVURULAR & 20'ŞERLİ PDF TAKİP
// =========================================================

let trackingAllRows = [];
let trackingCertMap = {};
let trackingFilteredRows = [];
let trackingCurrentBatch = 1;

function initAdminReportsModules() {
  renderAdminAdsBox();
  renderAdminRequestsBox();
  renderAdminTrackingBox();
}

// ---------------------------------------------------------
// 1. REKLAM EKLEME ALANI
// ---------------------------------------------------------
function renderAdminAdsBox() {
  const mount = document.getElementById('adm-ads-mount');
  if (!mount) return;

  mount.innerHTML = `
    <div class="space-y-4 text-xs sm:text-sm">
      <form onsubmit="createAdItem(event)" class="grid grid-cols-1 md:grid-cols-4 gap-2.5">
        <select id="ad-slot" class="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white">
          <option value="top">Üst Alan (Header Altı)</option>
          <option value="middle">Orta Alan (Eğitimler Altı)</option>
          <option value="bottom">Alt Alan (Sayfa Sonu)</option>
        </select>
        <input id="ad-title" type="text" placeholder="Reklam Başlığı"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="ad-image" type="url" required placeholder="Görsel URL *"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <input id="ad-link" type="url" placeholder="Hedef Link (İsteğe bağlı)"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300" />
        <div class="md:col-span-4 flex justify-end">
          <button type="submit" class="px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold">
            Reklam Ekle
          </button>
        </div>
      </form>
      <div id="adm-ads-list" class="space-y-2">Yükleniyor...</div>
    </div>
  `;

  loadAdminAds();
}

async function loadAdminAds() {
  const listEl = document.getElementById('adm-ads-list');
  if (!sb) return;

  const { data, error } = await sb
    .from('ads')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    if (listEl) listEl.innerHTML = `<div class="text-rose-700">${escapeHtml(error.message)}</div>`;
    return;
  }

  adsList = data || [];
  renderPublicAds();

  if (!listEl) return;
  if (!adsList.length) {
    listEl.innerHTML = '<div class="text-slate-500">Kayıtlı reklam bulunmuyor.</div>';
    return;
  }

  const slotNames = { top: 'Üst Alan', middle: 'Orta Alan', bottom: 'Alt Alan' };
  listEl.innerHTML = adsList.map(ad => `
    <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
      <div class="flex items-center gap-3 min-w-0">
        <img src="${escapeHtml(ad.image_url)}" alt="" class="w-16 h-10 object-cover rounded border border-slate-200 bg-white shrink-0" />
        <div class="truncate">
          <div class="font-bold text-slate-900">${escapeHtml(ad.title || 'Reklam')} <span class="text-[11px] px-2 py-0.5 rounded bg-blue-100 text-blue-900">${slotNames[ad.slot] || ad.slot}</span></div>
          <div class="text-[11px] text-slate-500 truncate">${escapeHtml(ad.target_url || ad.image_url)}</div>
        </div>
      </div>
      <button type="button" onclick="deleteAdItem('${ad.id}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold">
        Sil
      </button>
    </div>
  `).join('');
}

async function createAdItem(e) {
  e.preventDefault();
  if (!sb) return;

  const payload = {
    slot: document.getElementById('ad-slot')?.value || 'top',
    title: (document.getElementById('ad-title')?.value || '').trim(),
    image_url: (document.getElementById('ad-image')?.value || '').trim(),
    target_url: (document.getElementById('ad-link')?.value || '').trim(),
    sort_order: (adsList.length || 0) + 1,
    is_active: true
  };

  const { error } = await sb.from('ads').insert([payload]);
  if (error) {
    showToast('Reklam eklenemedi: ' + error.message, true);
    return;
  }

  e.target.reset();
  await loadAdminAds();
  showToast('Reklam eklendi.');
}

async function deleteAdItem(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('ads').delete().eq('id', id);
  if (error) {
    showToast('Reklam silinemedi: ' + error.message, true);
    return;
  }
  await loadAdminAds();
  showToast('Reklam silindi.');
}

function renderPublicAds() {
  ['top', 'middle', 'bottom'].forEach(slot => {
    const el = document.getElementById(`ad-slot-${slot}`);
    if (!el) return;

    const items = (adsList || []).filter(a => a.slot === slot && a.is_active !== false);
    if (!items.length) {
      el.innerHTML = '';
      el.classList.add('hidden');
      return;
    }

    const colsClass = items.length === 1
      ? 'grid-cols-1'
      : items.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-3';

    el.classList.remove('hidden');
    el.innerHTML = `
      <div class="grid ${colsClass} gap-3">
        ${items.map(ad => {
          const img = `<img src="${escapeHtml(ad.image_url)}" alt="${escapeHtml(ad.title || 'Duyuru')}" class="w-full max-h-32 object-cover rounded-2xl border border-slate-200 shadow-sm" />`;
          return ad.target_url
            ? `<a href="${escapeHtml(ad.target_url)}" target="_blank" rel="noopener">${img}</a>`
            : `<div>${img}</div>`;
        }).join('')}
      </div>
    `;
  });
}

// ---------------------------------------------------------
// 3. GELEN KATILIM BAŞVURULARI VE SORULAR
// ---------------------------------------------------------
function renderAdminRequestsBox() {
  const mount = document.getElementById('adm-requests-mount');
  if (!mount) return;

  mount.innerHTML = `
    <div class="space-y-3 text-xs sm:text-sm">
      <div class="flex justify-end">
        <button type="button" onclick="loadSupportMessages()" class="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">
          Başvuruları Yenile
        </button>
      </div>
      <div id="adm-requests-list" class="space-y-2.5">Yükleniyor...</div>
    </div>
  `;

  loadSupportMessages();
}

async function loadSupportMessages() {
  const box = document.getElementById('adm-requests-list');
  if (!box || !sb) return;

  const { data, error } = await sb
    .from('support_messages')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    box.innerHTML = `<div class="text-rose-700">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  if (!rows.length) {
    box.innerHTML = '<div class="text-slate-500">Henüz gelen başvuru veya soru bulunmuyor.</div>';
    return;
  }

  box.innerHTML = rows.map(msg => {
    const status = msg.status || 'Bekliyor';
    const statusLabels = {
      Bekliyor: 'Bekliyor',
      Inceleniyor: 'İnceleniyor',
      Onaylandi: 'Onaylandı',
      Reddedildi: 'Reddedildi',
      Cevaplandi: 'Cevaplandı'
    };
    return `
      <div class="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-extrabold text-slate-900">${escapeHtml(msg.full_name || 'İsimsiz başvuru')}</div>
          <div class="flex items-center gap-2 text-xs">
            <span class="px-2.5 py-0.5 rounded-full font-bold bg-blue-100 text-blue-900">${escapeHtml(msg.topic || 'Genel')}</span>
            <span class="px-2.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-900">${escapeHtml(statusLabels[status] || status)}</span>
          </div>
        </div>
        <div class="text-xs text-slate-600">İletişim: ${escapeHtml(msg.email || '-')} / ${escapeHtml(msg.phone || '-')} • Tarih: ${escapeHtml(formatDateTR(msg.created_at))}</div>
        <div class="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 whitespace-pre-line">${escapeHtml(msg.message)}</div>
        <div class="flex flex-wrap justify-end gap-2">
          <select aria-label="Başvuru durumu" onchange="updateSupportMessageStatus('${msg.id}', this.value)" class="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs">
            <option value="Bekliyor" ${status === 'Bekliyor' ? 'selected' : ''}>Bekliyor</option>
            <option value="Inceleniyor" ${status === 'Inceleniyor' ? 'selected' : ''}>İnceleniyor</option>
            <option value="Onaylandi" ${status === 'Onaylandi' ? 'selected' : ''}>Onaylandı</option>
            <option value="Reddedildi" ${status === 'Reddedildi' ? 'selected' : ''}>Reddedildi</option>
            <option value="Cevaplandi" ${status === 'Cevaplandi' ? 'selected' : ''}>Cevaplandı</option>
          </select>
          <button type="button" onclick="deleteSupportMessage('${msg.id}')" class="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Sil</button>
        </div>
      </div>`;
  }).join('');
}

async function updateSupportMessageStatus(messageId, status) {
  const allowed = ['Bekliyor', 'Inceleniyor', 'Onaylandi', 'Reddedildi', 'Cevaplandi'];
  if (!sb || !messageId || !allowed.includes(status)) return;
  const { error } = await sb.from('support_messages').update({ status }).eq('id', messageId);
  if (error) return showToast('Başvuru durumu güncellenemedi: ' + error.message, true);
  showToast('Başvuru durumu güncellendi.');
  await loadSupportMessages();
}

async function deleteSupportMessage(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('support_messages').delete().eq('id', id);
  if (error) {
    showToast('Başvuru silinemedi: ' + error.message, true);
    return;
  }
  showToast('Başvuru silindi.');
  await loadSupportMessages();
}

// ---------------------------------------------------------
// 6. HANGİ EĞİTİME KİM KATILMIŞ (FİLTRE + 20'ŞERLİ GRUP + PDF)
// ---------------------------------------------------------
function renderAdminTrackingBox() {
  const mount = document.getElementById('adm-tracking-mount');
  if (!mount) return;

  const courseOpts = (courses || []).map(c =>
    `<option value="${c.id}">${escapeHtml(c.title)}</option>`
  ).join('');

  mount.innerHTML = `
    <div class="space-y-4 text-xs sm:text-sm">
      <div class="grid grid-cols-1 md:grid-cols-4 gap-2.5">
        <select id="trk-course-filter" onchange="applyTrackingFilters(1)"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white">
          <option value="ALL">Tüm Eğitimler</option>
          ${courseOpts}
        </select>

        <select id="trk-status-filter" onchange="applyTrackingFilters(1)"
          class="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white">
          <option value="ALL">Tüm Durumlar</option>
          <option value="NEW">Yeni Katılanlar</option>
          <option value="IN_PROGRESS">Devam Edenler</option>
          <option value="COMPLETED">Tamamlayan / Belge Alanlar</option>
        </select>

        <input id="trk-search-input" type="text" oninput="applyTrackingFilters(1)"
          placeholder="T.C. / Sicil veya Ad Soyad ara..."
          class="px-3.5 py-2.5 rounded-xl border border-slate-300" />

        <div class="flex items-center gap-2">
          <button type="button" onclick="loadAdminTracking()"
            class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs">
            Yenile
          </button>
          <button type="button" onclick="exportTrackingPdf()"
            class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs">
            <i class="fa-solid fa-file-pdf mr-1"></i>PDF Çizelge
          </button>
        </div>
      </div>

      <div id="trk-batch-bar" class="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3"></div>

      <div id="trk-table-wrap" class="overflow-x-auto">Yükleniyor...</div>
    </div>
  `;

  loadAdminTracking();
}

async function loadAdminTracking() {
  const wrap = document.getElementById('trk-table-wrap');
  if (!wrap || !sb) return;
  wrap.textContent = 'Yükleniyor…';
  const [enrollments, profiles, completions, attempts, certificates] = await Promise.all([
    sb.from('enrollments').select('*'),
    sb.from('profiles').select('id,full_name,rank,identity_type,identity_last4'),
    sb.from('lesson_completions').select('user_id,course_id,lesson_id,completed_at'),
    sb.from('quiz_attempts').select('user_id,course_id,score,passed,attempt_no,completed_at').order('completed_at', { ascending: false }),
    sb.from('certificates').select('id,user_id,course_id,status,end_date,certificate_no')
  ]);
  const failed = [enrollments, profiles, completions, attempts, certificates].find(x => x.error);
  if (failed) {
    wrap.innerHTML = '<div class="text-rose-700">' + escapeHtml(failed.error.message) + '</div>';
    return;
  }
  const profileMap = Object.fromEntries((profiles.data || []).map(p => [p.id, p]));
  const rowMap = new Map();
  const ensureRow = (userId, courseId, startedAt) => {
    const key = userId + '__' + courseId;
    if (!rowMap.has(key)) {
      const p = profileMap[userId] || {};
      const suffix = p.identity_last4 ? '•••• ' + p.identity_last4 : '';
      rowMap.set(key, {
        id: key, user_id: userId, course_id: courseId,
        full_name: p.full_name || '', rank: p.rank || '',
        sicil_no: (p.identity_type === 'tc' ? 'T.C.' : 'Sicil') + (suffix ? ' ' + suffix : ''),
        started_at: startedAt || null, completed_lessons: [],
        passed: false, last_score: null
      });
    } else if (startedAt && (!rowMap.get(key).started_at || startedAt < rowMap.get(key).started_at)) {
      rowMap.get(key).started_at = startedAt;
    }
    return rowMap.get(key);
  };
  (enrollments.data || []).forEach(x => ensureRow(x.user_id, x.course_id, x.enrolled_at || x.created_at));
  (completions.data || []).forEach(x => {
    const row = ensureRow(x.user_id, x.course_id, x.completed_at);
    if (!row.completed_lessons.includes(x.lesson_id)) row.completed_lessons.push(x.lesson_id);
  });
  (attempts.data || []).forEach(x => {
    const row = ensureRow(x.user_id, x.course_id, x.completed_at);
    if (!row._attemptSeen) {
      row.passed = Boolean(x.passed);
      row.last_score = x.score;
      row.attempt_no = x.attempt_no;
      row._attemptSeen = true;
    }
  });
  trackingAllRows = Array.from(rowMap.values()).map(row => {
    delete row._attemptSeen;
    return row;
  });
  trackingCertMap = {};
  (certificates.data || []).forEach(cert => {
    trackingCertMap[cert.user_id + '__' + cert.course_id] = cert;
  });
  applyTrackingFilters(1);
}

function getParticipantStatusCategory(row) {
  const completedCount = Array.isArray(row.completed_lessons) ? row.completed_lessons.length : 0;
  if (row.passed) return 'COMPLETED';
  if (completedCount === 0) return 'NEW';
  return 'IN_PROGRESS';
}

function applyTrackingFilters(targetBatch = 1) {
  const courseFilter = document.getElementById('trk-course-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('trk-status-filter')?.value || 'ALL';
  const query = (document.getElementById('trk-search-input')?.value || '').trim().toLowerCase();

  trackingFilteredRows = (trackingAllRows || []).filter(row => {
    if (courseFilter !== 'ALL' && row.course_id !== courseFilter) return false;

    const statusCat = getParticipantStatusCategory(row);
    if (statusFilter !== 'ALL' && statusCat !== statusFilter) return false;

    if (query) {
      const hay = `${row.sicil_no || ''} ${row.full_name || ''} ${row.rank || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  const totalBatches = Math.max(1, Math.ceil(trackingFilteredRows.length / PAGE_SIZE_20));
  trackingCurrentBatch = Math.max(1, Math.min(targetBatch, totalBatches));
  renderTrackingBatchTable();
}

function renderTrackingBatchTable() {
  const batchBar = document.getElementById('trk-batch-bar');
  const wrap = document.getElementById('trk-table-wrap');
  if (!batchBar || !wrap) return;

  const total = trackingFilteredRows.length;
  const totalBatches = Math.max(1, Math.ceil(total / PAGE_SIZE_20));
  const startIdx = (trackingCurrentBatch - 1) * PAGE_SIZE_20;
  const pageRows = trackingFilteredRows.slice(startIdx, startIdx + PAGE_SIZE_20);

  let batchButtonsHtml = '';
  for (let b = 1; b <= totalBatches; b += 1) {
    const active = b === trackingCurrentBatch;
    batchButtonsHtml += `
      <button type="button" onclick="applyTrackingFilters(${b})"
        class="px-2.5 py-1 rounded-lg font-bold ${active ? 'bg-blue-900 text-white' : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'}">
        ${b}. 20
      </button>
    `;
  }

  batchBar.innerHTML = `
    <div class="font-bold text-slate-800">
      Toplam Kayıt: ${total} • Gösterilen Grup: ${trackingCurrentBatch}. 20 (${pageRows.length} kişi)
    </div>
    <div class="flex flex-wrap items-center gap-1.5">${batchButtonsHtml}</div>
  `;

  if (!pageRows.length) {
    wrap.innerHTML = '<div class="text-xs text-slate-500 p-3">Filtreye uygun katılımcı kaydı bulunamadı.</div>';
    return;
  }

  const courseTitleMap = {};
  (courses || []).forEach(c => {
    courseTitleMap[c.id] = c.title;
  });

  wrap.innerHTML = `
    <table class="min-w-full border border-slate-200 rounded-xl overflow-hidden text-xs">
      <thead class="bg-slate-100 text-slate-800">
        <tr>
          <th class="p-2.5 text-left">Sıra</th>
          <th class="p-2.5 text-left">Rütbe</th>
          <th class="p-2.5 text-left">İsim Soyisim</th>
          <th class="p-2.5 text-left">T.C. / Sicil</th>
          <th class="p-2.5 text-left">Eğitim</th>
          <th class="p-2.5 text-left">Başlama Tarihi</th>
          <th class="p-2.5 text-left">İlerleme / Durum</th>
          <th class="p-2.5 text-right">İşlem</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-200 bg-white">
        ${pageRows.map((row, idx) => {
          const globalNo = startIdx + idx + 1;
          const completedCount = Array.isArray(row.completed_lessons) ? row.completed_lessons.length : 0;
          const cert = trackingCertMap[`${row.user_id}__${row.course_id}`];
          const statusLabel = row.passed
            ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">Tamamladı (%${row.last_score ?? '-'})</span>`
            : completedCount === 0
              ? '<span class="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 font-bold">Yeni Katılan</span>'
              : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">Devam (${completedCount} ders)</span>`;

          return `
            <tr>
              <td class="p-2.5 font-bold">${globalNo}</td>
              <td class="p-2.5">${escapeHtml(row.rank || '-')}</td>
              <td class="p-2.5 font-bold">${escapeHtml(row.full_name || '-')}</td>
              <td class="p-2.5">${escapeHtml(row.sicil_no)}</td>
              <td class="p-2.5">${escapeHtml(courseTitleMap[row.course_id] || '-')}</td>
              <td class="p-2.5">${escapeHtml(formatDateTR(row.started_at || row.updated_at))}</td>
              <td class="p-2.5">${statusLabel}</td>
              <td class="p-2.5 text-right space-x-1">
                <button type="button" onclick="resetParticipantAttempts('${row.user_id}', '${row.course_id}')"
                  class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold">
                  Hak Sıfırla
                </button>
                ${cert ? `
                  <button type="button" onclick="toggleCertificateValidity('${cert.id}', ${cert.status !== 'valid' || (cert.end_date && cert.end_date < todayISO()) ? 'true' : 'false'})"
                    class="px-2 py-1 rounded-lg ${cert.is_valid === false ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'} font-bold">
                    ${cert.is_valid === false ? 'Belgeyi Aktif Et' : 'Belgeyi İptal Et'}
                  </button>
                ` : ''}
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

async function resetParticipantAttempts(userId, courseId) {
  if (!sb || !userId || !courseId) return;
  const { error } = await sb.from('quiz_attempts').delete()
    .eq('user_id', userId).eq('course_id', courseId);
  if (error) {
    showToast('Sınav hakkı sıfırlanamadı: ' + error.message, true);
    return;
  }
  showToast('Katılımcının sınav hakları sıfırlandı.');
  await loadAdminTracking();
}

async function toggleCertificateValidity(certId, makeValid) {
  if (!sb || !certId) return;
  const { error } = await sb
    .from('certificates')
    .update({ status: makeValid ? 'valid' : 'revoked', revoked_at: makeValid ? null : new Date().toISOString(), revoke_reason: makeValid ? null : 'Yönetici tarafından iptal edildi' })
    .eq('id', certId);

  if (error) {
    showToast('Belge durumu güncellenemedi: ' + error.message, true);
    return;
  }
  showToast(makeValid ? 'Belge tekrar aktif edildi.' : 'Belge iptal edildi.');
  await loadAdminTracking();
}

function exportTrackingPdf() {
  const startIdx = (trackingCurrentBatch - 1) * PAGE_SIZE_20;
  const pageRows = trackingFilteredRows.slice(startIdx, startIdx + PAGE_SIZE_20);

  if (!pageRows.length) {
    showToast('PDF çizelgesi için listelenecek kayıt bulunmuyor.', true);
    return;
  }

  const selectedCourseId = document.getElementById('trk-course-filter')?.value || 'ALL';
  const courseObj = (courses || []).find(c => c.id === selectedCourseId);
  const titleText = courseObj ? courseObj.title : 'Tüm Eğitimler Katılım Çizelgesi';

  const portal = document.getElementById('print-portal');
  if (!portal) return;

  portal.innerHTML = `
    <div class="p-6 space-y-4 text-slate-900">
      <div class="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
        <div>
          <div class="text-xs font-bold uppercase">Msb-Academi • Eğitim Katılım ve İmza Çizelgesi</div>
          <h2 class="text-lg font-extrabold">${escapeHtml(titleText)}</h2>
        </div>
        <div class="text-xs text-right">
          <div><strong>Grup:</strong> ${trackingCurrentBatch}. 20 (${pageRows.length} Kişi)</div>
          <div><strong>Tarih:</strong> ${escapeHtml(todayISO())}</div>
        </div>
      </div>

      <table class="w-full border-collapse border border-slate-800 text-xs">
        <thead>
          <tr class="bg-slate-100">
            <th class="border border-slate-800 p-2 text-center w-12">Sıra No</th>
            <th class="border border-slate-800 p-2 text-left">Rütbe</th>
            <th class="border border-slate-800 p-2 text-left">İsim Soyisim</th>
            <th class="border border-slate-800 p-2 text-left">Sicil / T.C.</th>
            <th class="border border-slate-800 p-2 text-left">Eğitime Başlama Tarihi</th>
            <th class="border border-slate-800 p-2 text-center w-32">İmza</th>
          </tr>
        </thead>
        <tbody>
          ${pageRows.map((row, idx) => `
            <tr>
              <td class="border border-slate-800 p-2 text-center font-bold">${startIdx + idx + 1}</td>
              <td class="border border-slate-800 p-2">${escapeHtml(row.rank || '-')}</td>
              <td class="border border-slate-800 p-2 font-semibold">${escapeHtml(row.full_name || '-')}</td>
              <td class="border border-slate-800 p-2">${escapeHtml(row.sicil_no)}</td>
              <td class="border border-slate-800 p-2">${escapeHtml(formatDateTR(row.started_at || row.updated_at))}</td>
              <td class="border border-slate-800 p-2 h-9"></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  portal.classList.remove('hidden');
  window.print();
  setTimeout(() => {
    portal.innerHTML = '';
    portal.classList.add('hidden');
  }, 400);
              }
