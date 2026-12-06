// =========================================================
// 6. BAŞVURU / MESAJ KUTUSU, REKLAM, KATILIM TAKİBİ VE PDF ÇİZELGESİ
// =========================================================

let adPlacementMode = 'both';
let latestTrackingRows = [];

async function submitSupportMessage(e) {
  e.preventDefault();
  if (!sb) {
    return showToast('Supabase bağlantısı kurulmamış.', true);
  }

  const senderName = (document.getElementById('contact-name')?.value || '').trim();
  const sicilNo = normalizeSicil(document.getElementById('contact-sicil')?.value || '');
  const rank = (document.getElementById('contact-rank')?.value || '').trim();
  const message = (document.getElementById('contact-message')?.value || '').trim();

  if (!senderName || !message) {
    return showToast('Ad Soyad ve mesaj/başvuru metni zorunludur.', true);
  }

  const payload = {
    sender_name: senderName,
    sicil_no: sicilNo || null,
    rank: rank || null,
    message
  };

  const { error } = await sb.from('support_messages').insert(payload);
  if (error) {
    return showToast('Başvuru/mesaj kaydedilemedi: ' + error.message, true);
  }

  if (typeof notifyTelegram === 'function') {
    await notifyTelegram(
      `📩 Yeni Başvuru / İletişim Mesajı (Msb-Academi)\n• Gönderen: ${senderName}\n• Sicil / T.C.: ${sicilNo || 'Belirtilmedi'}\n• Unvan / Tür: ${rank || 'Belirtilmedi'}\n• Mesaj: ${message}`
    );
  }

  document.getElementById('contact-message').value = '';
  showToast('Başvurunuz/mesajınız iletildi.');

  if (adminUnlocked) {
    await loadSupportMessages();
  }
}

async function loadSupportMessages() {
  const listEl = document.getElementById('admin-messages-list');
  if (!listEl) return;
  if (!sb) {
    listEl.innerHTML = '<div class="text-xs text-amber-700">Supabase bağlantısı bekleniyor.</div>';
    return;
  }

  const { data, error } = await sb
    .from('support_messages')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    listEl.innerHTML = `<div class="text-xs text-red-600">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  listEl.innerHTML = rows.length
    ? rows.map(m => `
        <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong class="text-slate-900">${escapeHtml(m.sender_name)}</strong>
              ${m.sicil_no ? `<span class="ml-2 font-mono text-slate-600">${escapeHtml(m.sicil_no)}</span>` : ''}
              ${m.rank ? `<span class="ml-2 text-slate-500">• ${escapeHtml(m.rank)}</span>` : ''}
            </div>
            <div class="flex items-center gap-3">
              <span class="text-[11px] text-slate-400">${escapeHtml(String(m.created_at || '').slice(0, 16).replace('T', ' '))}</span>
              <button type="button" onclick="deleteSupportMessage('${escapeJs(m.id)}')" class="text-red-600 font-bold hover:underline">Sil</button>
            </div>
          </div>
          <p class="text-slate-700 whitespace-pre-line">${escapeHtml(m.message)}</p>
        </div>`).join('')
    : '<div class="text-xs text-slate-500">Henüz gelen başvuru veya mesaj yok.</div>';
}

async function deleteSupportMessage(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('support_messages').delete().eq('id', id);
  if (error) return showToast('Mesaj silinemedi: ' + error.message, true);
  showToast('Mesaj silindi.');
  await loadSupportMessages();
}

function syncAdLayoutControls() {
  const savedMode = localStorage.getItem('msa_ad_placement_mode') || 'both';
  adPlacementMode = savedMode;
  const sel = document.getElementById('admin-ad-layout-mode');
  if (sel) sel.value = savedMode;
}

async function saveAdLayoutMode() {
  const sel = document.getElementById('admin-ad-layout-mode');
  adPlacementMode = sel?.value || 'both';
  localStorage.setItem('msa_ad_placement_mode', adPlacementMode);
  showToast('Duyuru/reklam yerleşim tercihi kaydedildi.');
  await loadPublicAds();
}

async function loadPublicAds() {
  const topSlot = document.getElementById('public-ads-top');
  const bottomSlot = document.getElementById('public-ads-bottom');
  if (!topSlot && !bottomSlot) return;

  if (!sb) {
    if (topSlot) topSlot.innerHTML = '';
    if (bottomSlot) bottomSlot.innerHTML = '';
    return;
  }

  const { data } = await sb
    .from('ads')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  const activeAds = data || [];
  if (!activeAds.length) {
    if (topSlot) topSlot.innerHTML = '';
    if (bottomSlot) bottomSlot.innerHTML = '';
    return;
  }

  const renderCards = (items) => `
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      ${items.map(ad => `
        <div class="p-3.5 rounded-2xl border border-blue-200/80 bg-blue-50/60 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            ${ad.image_url ? `<img src="${escapeHtml(ad.image_url)}" alt="${escapeHtml(ad.title)}" class="w-14 h-14 rounded-xl object-cover shrink-0" />` : ''}
            <div class="min-w-0">
              <div class="text-[10px] font-bold uppercase tracking-wider text-blue-800">Duyuru / Panosu</div>
              <div class="font-bold text-xs sm:text-sm text-slate-900 truncate">${escapeHtml(ad.title)}</div>
            </div>
          </div>
          ${ad.target_url ? `<a href="${escapeHtml(ad.target_url)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-xl bg-blue-900 text-white text-xs font-bold shrink-0">İncele</a>` : ''}
        </div>`).join('')}
    </div>`;

  const topItems = activeAds.filter(a => (a.placement || 'top') === 'top');
  const bottomItems = activeAds.filter(a => a.placement === 'bottom');

  if (topSlot) {
    topSlot.innerHTML = (adPlacementMode === 'bottom' || !topItems.length) ? '' : renderCards(topItems);
  }
  if (bottomSlot) {
    bottomSlot.innerHTML = (adPlacementMode === 'top' || !bottomItems.length) ? '' : renderCards(bottomItems);
  }
}

async function loadAdsAdmin() {
  const listEl = document.getElementById('admin-ads-list');
  if (!listEl) return;
  if (!sb) return;

  const { data, error } = await sb.from('ads').select('*').order('created_at', { ascending: false });
  if (error) {
    listEl.innerHTML = `<div class="text-xs text-red-600">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  listEl.innerHTML = rows.length
    ? rows.map(a => `
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <strong>${escapeHtml(a.title)}</strong>
            <span class="ml-2 text-slate-500">[${escapeHtml(a.placement || 'top')}]</span>
            <span class="ml-2 font-bold ${a.is_active ? 'text-emerald-700' : 'text-slate-400'}">${a.is_active ? 'Aktif' : 'Pasif'}</span>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="toggleAdActive('${escapeJs(a.id)}', ${!a.is_active})" class="px-2.5 py-1 rounded bg-slate-200 font-bold">
              ${a.is_active ? 'Pasif Yap' : 'Aktif Et'}
            </button>
            <button type="button" onclick="deleteAd('${escapeJs(a.id)}')" class="text-red-600 font-bold hover:underline">Sil</button>
          </div>
        </div>`).join('')
    : '<div class="text-xs text-slate-500">Duyuru/reklam kaydı yok.</div>';
}

async function addAdForAdmin(e) {
  e.preventDefault();
  if (!sb) return showToast('Supabase bağlantısı kurulmamış.', true);

  const title = (document.getElementById('admin-ad-title')?.value || '').trim();
  const imageUrl = (document.getElementById('admin-ad-image')?.value || '').trim();
  const targetUrl = (document.getElementById('admin-ad-url')?.value || '').trim();
  const placement = document.getElementById('admin-ad-placement')?.value || 'top';

  if (!title) return showToast('Duyuru/reklam başlığı zorunludur.', true);

  const { error } = await sb.from('ads').insert({
    title,
    image_url: imageUrl || null,
    target_url: targetUrl || null,
    placement,
    is_active: true
  });

  if (error) return showToast('Kayıt eklenemedi: ' + error.message, true);

  document.getElementById('admin-ad-title').value = '';
  document.getElementById('admin-ad-image').value = '';
  document.getElementById('admin-ad-url').value = '';
  showToast('Duyuru/reklam eklendi.');
  await loadAdsAdmin();
  await loadPublicAds();
}

async function toggleAdActive(id, nextActive) {
  if (!sb || !id) return;
  const { error } = await sb.from('ads').update({ is_active: Boolean(nextActive) }).eq('id', id);
  if (error) return showToast('Durum güncellenemedi: ' + error.message, true);
  await loadAdsAdmin();
  await loadPublicAds();
}

async function deleteAd(id) {
  if (!sb || !id) return;
  const { error } = await sb.from('ads').delete().eq('id', id);
  if (error) return showToast('Kayıt silinemedi: ' + error.message, true);
  await loadAdsAdmin();
  await loadPublicAds();
}

async function loadAdminTracking() {
  const tbody = document.getElementById('admin-tracking-tbody');
  if (!tbody) return;

  if (!sb) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-xs text-amber-700">Supabase bağlantısı bekleniyor.</td></tr>';
    return;
  }

  tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-xs text-slate-500">Katılım kayıtları yükleniyor...</td></tr>';

  const [{ data: progData, error: progErr }, { data: certData, error: certErr }] = await Promise.all([
    sb.from('user_progress').select('*').order('updated_at', { ascending: false }),
    sb.from('certificates').select('*').order('created_at', { ascending: false })
  ]);

  if (progErr || certErr) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-xs text-red-600">${escapeHtml((progErr || certErr).message)}</td></tr>`;
    return;
  }

  const courseMap = new Map(courses.map(c => [String(c.id), c]));
  const certMap = new Map((certData || []).map(cert => [`${normalizeSicil(cert.sicil_no)}__${cert.course_id}`, cert]));

  latestTrackingRows = (progData || []).map(p => {
    const c = courseMap.get(String(p.course_id));
    const cert = certMap.get(`${normalizeSicil(p.sicil_no)}__${p.course_id}`) || null;
    const completedCount = Array.isArray(p.completed_lessons) ? p.completed_lessons.length : 0;

    return {
      sicil_no: p.sicil_no,
      full_name: p.full_name || '',
      rank: p.rank || '',
      course_title: c?.title || cert?.course_title || 'Eğitim',
      completed_count: completedCount,
      quiz_passed: Boolean(p.quiz_passed),
      score: cert?.score ?? null,
      certificate_no: cert?.certificate_no || p.certificate_no || '-'
    };
  });

  if (!latestTrackingRows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-xs text-slate-500">Henüz katılım veya ilerleme kaydı bulunmuyor.</td></tr>';
    return;
  }

  tbody.innerHTML = latestTrackingRows.map(r => `
    <tr class="border-b border-slate-100 hover:bg-slate-50 text-xs">
      <td class="p-3 font-mono font-bold text-slate-800">${escapeHtml(r.sicil_no)}</td>
      <td class="p-3 font-semibold text-slate-900">${escapeHtml([r.rank, r.full_name].filter(Boolean).join(' ') || r.full_name)}</td>
      <td class="p-3 text-slate-700">${escapeHtml(r.course_title)}</td>
      <td class="p-3 text-center font-bold">${r.completed_count}</td>
      <td class="p-3 text-center">
        ${r.quiz_passed
          ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">Başarılı${r.score !== null ? ` (%${r.score})` : ''}</span>`
          : `<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">Devam / Bekliyor</span>`}
      </td>
      <td class="p-3 font-mono text-slate-700">${escapeHtml(r.certificate_no)}</td>
    </tr>`).join('');
}

function printAttendanceReportPdf() {
  if (!latestTrackingRows.length) {
    return showToast('Yazdırılacak katılım/çizelge kaydı bulunmuyor.', true);
  }

  const rowsHtml = latestTrackingRows.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${escapeHtml(r.sicil_no)}</td>
      <td>${escapeHtml([r.rank, r.full_name].filter(Boolean).join(' ') || r.full_name)}</td>
      <td>${escapeHtml(r.course_title)}</td>
      <td style="text-align:center;">${r.completed_count}</td>
      <td style="text-align:center;">${r.quiz_passed ? 'Başarılı' : 'Devam Ediyor'}</td>
      <td>${escapeHtml(r.certificate_no)}</td>
    </tr>`).join('');

  const printWin = window.open('', '_blank', 'width=960,height=700');
  if (!printWin) {
    return showToast('Yazdırma penceresi açılamadı; tarayıcı engelleyicisini kontrol edin.', true);
  }

  printWin.document.write(`<!doctype html>
  <html lang="tr">
  <head>
    <meta charset="utf-8" />
    <title>Msb-Academi Katılım ve Belge Çizelgesi</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
      h1 { font-size: 18px; margin: 0 0 4px; }
      p { font-size: 12px; color: #475569; margin: 0 0 16px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
      th { background: #f1f5f9; font-weight: bold; }
      @media print { button { display: none; } }
    </style>
  </head>
  <body>
    <h1>Msb-Academi — Katılım ve Belge Çizelgesi</h1>
    <p>Düzenlenme Tarihi: ${escapeHtml(todayISO())} • Toplam Kayıt: ${latestTrackingRows.length}</p>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Sicil / T.C. No</th>
          <th>Ad Soyad / Unvan</th>
          <th>Eğitim</th>
          <th style="text-align:center;">Ders</th>
          <th style="text-align:center;">Durum</th>
          <th>Belge No</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <script>window.onload = () => { window.print(); };<\/script>
  </body>
  </html>`);
  printWin.document.close();
}
