// =========================================================
// 6. YÖNETİCİ RAPORLARI: BAŞVURULAR, KATILIM TAKİBİ & PDF ÇİZELGESİ
// =========================================================

let cachedTrackingEnrichedRows = [];

function detectIdentifierType(rawId) {
  const clean = normalizeSicil(rawId || '');
  return /^\d{11}$/.test(clean) ? 'tc' : 'sicil';
}

function formatIdentifierLabel(rawId) {
  const clean = normalizeSicil(rawId || '');
  if (!clean) return '-';
  if (/^\d{11}$/.test(clean)) {
    return `T.C. No: ${clean}`;
  }
  return `Sicil No: ${clean}`;
}

function formatAudienceLabel(audienceType) {
  const type = audienceType || 'all';
  if (type === 'corporate') return 'Kurumsal (Sadece Sicil)';
  if (type === 'civil') return 'Sivil (Sadece T.C.)';
  return 'Herkese Açık (Sicil + T.C.)';
}

function getAudienceMismatchNote(rawId, audienceType) {
  const idType = detectIdentifierType(rawId);
  const type = audienceType || 'all';
  if (type === 'corporate' && idType === 'tc') {
    return 'Sivil T.C. / Kurumsal Uyumsuz';
  }
  if (type === 'civil' && idType === 'sicil') {
    return 'Kurumsal Sicil / Sivil Uyumsuz';
  }
  return '';
}

async function loadSupportMessages() {
  const box = document.getElementById('admin-support-list');
  if (!box) return;
  if (!sb) {
    box.innerHTML = '<div class="text-slate-500">Supabase bağlantısı yok.</div>';
    return;
  }

  const { data, error } = await sb
    .from('support_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    box.innerHTML = `<div class="text-red-600">Başvurular yüklenemedi: ${escapeHtml(error.message)}</div>`;
    return;
  }

  const list = data || [];
  if (!list.length) {
    box.innerHTML = '<div class="text-slate-500">Henüz gelen başvuru veya mesaj bulunmuyor.</div>';
    return;
  }

  box.innerHTML = list.map(m => {
    const cleanId = normalizeSicil(m.sicil_no || '');
    const idBadge = cleanId ? formatIdentifierLabel(cleanId) : 'Kimlik Belirtilmemiş';
    const meta = [
      m.rank,
      idBadge,
      m.bio ? `Birim: ${m.bio}` : null,
      m.email ? `E-posta: ${m.email}` : null,
      m.phone ? `Tel: ${m.phone}` : null
    ].filter(Boolean).join(' • ');

    return `
      <div class="p-3.5 rounded-xl bg-white border border-sky-200 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong class="text-slate-900 text-sm">${escapeHtml(m.sender_name || 'İsimsiz')}</strong>
            <span class="ml-2 px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-bold">${escapeHtml(m.topic || 'Başvuru')}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[11px] text-slate-400">${m.created_at ? new Date(m.created_at).toLocaleString('tr-TR') : ''}</span>
            ${cleanId
              ? `<button type="button" onclick="approveApplicantToAllowlist('${escapeJs(cleanId)}', '${escapeJs(m.sender_name || '')}', '${escapeJs(m.rank || '')}')"
                   class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                   İzin Listesine Ekle
                 </button>`
              : ''
            }
          </div>
        </div>
        ${meta ? `<div class="text-[11px] font-semibold text-slate-600">${escapeHtml(meta)}</div>` : ''}
        <div class="text-slate-800 whitespace-pre-line bg-slate-50 p-2.5 rounded-lg border border-slate-100">${escapeHtml(m.message || '')}</div>
      </div>
    `;
  }).join('');
}

async function approveApplicantToAllowlist(sicilNo, fullName, rank) {
  if (!sb) return;
  const clean = normalizeSicil(sicilNo);
  if (!clean) return;
  const { error } = await sb.from('allowed_students').upsert({
    sicil_no: clean,
    full_name: fullName || null,
    rank: rank || null
  }, { onConflict: 'sicil_no' });

  if (error) return showToast('İzin listesine eklenemedi: ' + error.message, true);
  showToast(`${formatIdentifierLabel(clean)} izin listesine eklendi.`);
  loadAllowedStudents();
}

function populateTrackingCourseFilter() {
  const sel = document.getElementById('adm-track-course-filter');
  if (!sel) return;
  const prev = sel.value || 'ALL';
  const opts = ['<option value="ALL">Tüm Eğitimler</option>'].concat(
    courses.map(c => {
      const aud = formatAudienceLabel(c.audience_type);
      return `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)} (${escapeHtml(aud)})</option>`;
    })
  );
  sel.innerHTML = opts.join('');
  if (Array.from(sel.options).some(o => o.value === prev)) {
    sel.value = prev;
  }
}

function getParticipantStatusInfo(row, courseObj) {
  const doneCount = Array.isArray(row.completed_lesson_ids) ? row.completed_lesson_ids.length : 0;
  const courseLessons = currentLessons && currentCourse?.id === row.course_id
    ? currentLessons.length
    : Number(courseObj?.total_lessons || 0);

  if (row.passed || (courseLessons > 0 && doneCount >= courseLessons && row.quiz_score !== null && row.quiz_score !== undefined)) {
    return {
      key: 'completed',
      label: row.passed ? 'Eğitimi Bitirdi (Belge Hazır)' : 'Dersleri Tamamladı',
      badgeClass: 'bg-emerald-100 text-emerald-900'
    };
  }
  if (doneCount > 1) {
    return {
      key: 'in_progress',
      label: 'Eğitime Devam Ediyor',
      badgeClass: 'bg-amber-100 text-amber-900'
    };
  }
  return {
    key: 'new',
    label: 'Eğitime İlk Defa Başladı',
    badgeClass: 'bg-blue-100 text-blue-900'
  };
}

async function loadAdminTracking() {
  const box = document.getElementById('admin-tracking-box');
  if (!box) return;
  if (!sb) {
    box.innerHTML = '<div class="text-slate-500">Supabase bağlantısı yok.</div>';
    return;
  }

  populateTrackingCourseFilter();

  const [{ data: progData, error: progErr }, { data: certData }, { data: lessonCountsData }] = await Promise.all([
    sb.from('user_progress').select('*').order('updated_at', { ascending: false }),
    sb.from('certificates').select('*'),
    sb.from('lessons').select('course_id')
  ]);

  if (progErr) {
    box.innerHTML = `<div class="text-red-600">Katılım verileri alınamadı: ${escapeHtml(progErr.message)}</div>`;
    return;
  }

  const lessonCountByCourse = {};
  (lessonCountsData || []).forEach(l => {
    lessonCountByCourse[l.course_id] = (lessonCountByCourse[l.course_id] || 0) + 1;
  });

  const courseMap = {};
  courses.forEach(c => {
    courseMap[c.id] = {
      ...c,
      total_lessons: lessonCountByCourse[c.id] || 0
    };
  });

  const certMap = {};
  (certData || []).forEach(cert => {
    certMap[`${normalizeSicil(cert.sicil_no)}__${cert.course_id}`] = cert;
  });

  cachedTrackingEnrichedRows = (progData || []).map(row => {
    const cleanId = normalizeSicil(row.sicil_no);
    const courseObj = courseMap[row.course_id] || {
      id: row.course_id,
      title: row.course_id,
      audience_type: 'all',
      total_lessons: 0
    };
    const cert = certMap[`${cleanId}__${row.course_id}`] || null;
    const statusInfo = getParticipantStatusInfo(row, courseObj);
    const doneCount = Array.isArray(row.completed_lesson_ids) ? row.completed_lesson_ids.length : 0;
    const audienceType = courseObj.audience_type || 'all';
    const audienceLabel = formatAudienceLabel(audienceType);
    const mismatchNote = getAudienceMismatchNote(cleanId, audienceType);

    return {
      ...row,
      sicil_no: cleanId,
      id_type: detectIdentifierType(cleanId),
      id_label: formatIdentifierLabel(cleanId),
      course_id: row.course_id,
      course_title: courseObj.title || row.course_id,
      audience_type: audienceType,
      audience_label: audienceLabel,
      mismatch_note: mismatchNote,
      total_lessons: courseObj.total_lessons || 0,
      done_count: doneCount,
      status_info: statusInfo,
      cert_no: cert?.cert_no || '-'
    };
  });

  onTrackingFilterChange(true);
}

function getFilteredTrackingRows() {
  const searchVal = normalizeSicil(document.getElementById('adm-track-search')?.value || '');
  const courseFilter = document.getElementById('adm-track-course-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('adm-track-status-filter')?.value || 'ALL';

  return cachedTrackingEnrichedRows.filter(item => {
    if (courseFilter !== 'ALL' && item.course_id !== courseFilter) return false;
    if (statusFilter !== 'ALL' && item.status_info.key !== statusFilter) return false;
    if (searchVal) {
      const hay = normalizeSicil([
        item.sicil_no,
        item.full_name,
        item.course_title,
        item.audience_label,
        item.id_label
      ].filter(Boolean).join(' '));
      if (!hay.includes(searchVal)) return false;
    }
    return true;
  });
}

function rebuildBatchSelect(filteredRows) {
  const batchSel = document.getElementById('adm-track-batch-filter');
  if (!batchSel) return;

  const totalBatches = Math.ceil(filteredRows.length / 20);
  const prev = batchSel.value || 'ALL';

  const opts = ['<option value="ALL">Tüm 20\'lik Gruplar</option>'];
  for (let i = 0; i < totalBatches; i++) {
    const start = i * 20 + 1;
    const end = Math.min((i + 1) * 20, filteredRows.length);
    opts.push(`<option value="${i}">${i + 1}. Grup (${start}-${end}. Kişi)</option>`);
  }

  batchSel.innerHTML = opts.join('');
  if (Array.from(batchSel.options).some(o => o.value === prev)) {
    batchSel.value = prev;
  } else {
    batchSel.value = 'ALL';
  }
}

function onTrackingFilterChange(resetBatch = false) {
  const filtered = getFilteredTrackingRows();
  if (resetBatch) {
    const batchSel = document.getElementById('adm-track-batch-filter');
    if (batchSel) batchSel.value = 'ALL';
  }
  rebuildBatchSelect(filtered);
  renderTrackingTableAndSummary();
}

function getActiveBatchRows(filteredRows) {
  const batchVal = document.getElementById('adm-track-batch-filter')?.value || 'ALL';
  if (batchVal === 'ALL') return filteredRows;
  const idx = Number(batchVal);
  if (Number.isNaN(idx) || idx < 0) return filteredRows;
  return filteredRows.slice(idx * 20, (idx + 1) * 20);
}

function renderTrackingTableAndSummary() {
  const box = document.getElementById('admin-tracking-box');
  const summaryEl = document.getElementById('adm-track-filter-summary');
  if (!box) return;

  const filtered = getFilteredTrackingRows();
  const visibleRows = getActiveBatchRows(filtered);

  if (summaryEl) {
    const batchVal = document.getElementById('adm-track-batch-filter')?.value || 'ALL';
    const batchText = batchVal === 'ALL' ? 'Tüm Gruplar' : `${Number(batchVal) + 1}. 20'lik Grup`;
    summaryEl.textContent = `${visibleRows.length} / ${filtered.length} Kayıt (${batchText})`;
  }

  if (!visibleRows.length) {
    box.innerHTML = '<div class="text-slate-500 py-4">Seçili filtrelere uygun katılım kaydı bulunamadı.</div>';
    return;
  }

  box.innerHTML = `
    <table class="w-full text-left border-collapse border border-slate-200 rounded-xl overflow-hidden">
      <thead class="bg-slate-100 text-slate-700 font-bold">
        <tr>
          <th class="p-2.5 border-b border-slate-200">#</th>
          <th class="p-2.5 border-b border-slate-200">Kimlik (T.C. / Sicil)</th>
          <th class="p-2.5 border-b border-slate-200">Ad Soyad</th>
          <th class="p-2.5 border-b border-slate-200">Eğitim & Erişim Türü</th>
          <th class="p-2.5 border-b border-slate-200">Ders İlerlemesi</th>
          <th class="p-2.5 border-b border-slate-200">Katılım Durumu</th>
          <th class="p-2.5 border-b border-slate-200">Sınav / Belge</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100 bg-white">
        ${visibleRows.map((r, i) => {
          const audBadgeClass = r.audience_type === 'corporate'
            ? 'bg-blue-100 text-blue-950'
            : r.audience_type === 'civil'
              ? 'bg-teal-100 text-teal-950'
              : 'bg-slate-100 text-slate-700';
          const idBadgeClass = r.id_type === 'tc'
            ? 'bg-teal-50 text-teal-900 border-teal-200'
            : 'bg-indigo-50 text-indigo-900 border-indigo-200';

          return `
            <tr class="hover:bg-slate-50">
              <td class="p-2.5 font-bold text-slate-500">${i + 1}</td>
              <td class="p-2.5 whitespace-nowrap">
                <span class="px-2 py-0.5 rounded border ${idBadgeClass} font-mono font-bold text-[11px]">
                  ${escapeHtml(r.id_label)}
                </span>
              </td>
              <td class="p-2.5 font-semibold text-slate-900">${escapeHtml(r.full_name || '-')}</td>
              <td class="p-2.5">
                <div class="font-bold text-slate-900">${escapeHtml(r.course_title)}</div>
                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded-full ${audBadgeClass} text-[10px] font-bold">
                    ${escapeHtml(r.audience_label)}
                  </span>
                  ${r.mismatch_note
                    ? `<span class="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">${escapeHtml(r.mismatch_note)}</span>`
                    : ''
                  }
                </div>
              </td>
              <td class="p-2.5 font-bold text-slate-800">${r.done_count} / ${r.total_lessons || '?'} Ders</td>
              <td class="p-2.5">
                <span class="px-2.5 py-1 rounded-full ${r.status_info.badgeClass} font-bold text-[11px]">
                  ${escapeHtml(r.status_info.label)}
                </span>
              </td>
              <td class="p-2.5 text-slate-700">
                <div>Puan: <strong>${r.quiz_score !== null && r.quiz_score !== undefined ? r.quiz_score : '-'}</strong></div>
                <div class="text-[11px] font-mono text-slate-500">${escapeHtml(r.cert_no)}</div>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

function exportTrackingPdf() {
  const filtered = getFilteredTrackingRows();
  if (!filtered.length) {
    return showToast('Seçili filtreye uygun PDF çizelgesi oluşturacak kayıt bulunamadı.', true);
  }

  const courseFilterVal = document.getElementById('adm-track-course-filter')?.value || 'ALL';
  const statusFilterLabel = document.getElementById('adm-track-status-filter')?.selectedOptions?.[0]?.text || 'Tümü';
  const batchFilterVal = document.getElementById('adm-track-batch-filter')?.value || 'ALL';

  const courseTitleLabel = courseFilterVal === 'ALL'
    ? 'Tüm Eğitimler'
    : (courses.find(c => c.id === courseFilterVal)?.title || 'Seçili Eğitim');

  const groups = [];
  if (batchFilterVal === 'ALL') {
    for (let i = 0; i < filtered.length; i += 20) {
      groups.push({
        groupIndex: Math.floor(i / 20) + 1,
        startNum: i + 1,
        endNum: Math.min(i + 20, filtered.length),
        rows: filtered.slice(i, i + 20)
      });
    }
  } else {
    const idx = Number(batchFilterVal);
    const slice = filtered.slice(idx * 20, (idx + 1) * 20);
    groups.push({
      groupIndex: idx + 1,
      startNum: idx * 20 + 1,
      endNum: idx * 20 + slice.length,
      rows: slice
    });
  }

  const printWin = window.open('', '_blank', 'width=1050,height=780');
  if (!printWin) {
    return showToast('Tarayıcı açılır pencereyi engelledi. Lütfen izin verin.', true);
  }

  const pagesHtml = groups.map((g, pageIdx) => `
    <div class="sheet ${pageIdx < groups.length - 1 ? 'page-break' : ''}">
      <div class="header">
        <div>
          <h1>Ms-Academia Katılım ve Belge Takip Çizelgesi</h1>
          <div class="meta">
            <strong>Eğitim:</strong> ${escapeHtml(courseTitleLabel)} &nbsp;|&nbsp;
            <strong>Durum:</strong> ${escapeHtml(statusFilterLabel)} &nbsp;|&nbsp;
            <strong>Grup:</strong> ${g.groupIndex}. Grup (${g.startNum} - ${g.endNum}. Kişi)
          </div>
        </div>
        <div class="right-meta">
          <div><strong>Tarih:</strong> ${new Date().toLocaleDateString('tr-TR')}</div>
          <div><strong>Gruptaki Kişi:</strong> ${g.rows.length} / 20</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:42px;">Sıra</th>
            <th style="width:155px;">Kimlik (T.C. / Sicil)</th>
            <th>Ad Soyad</th>
            <th>Eğitim</th>
            <th style="width:155px;">Erişim Türü</th>
            <th style="width:95px;">Ders</th>
            <th style="width:145px;">Durum</th>
            <th style="width:130px;">Belge No</th>
          </tr>
        </thead>
        <tbody>
          ${g.rows.map((r, rIdx) => `
            <tr>
              <td>${g.startNum + rIdx}</td>
              <td class="mono">${escapeHtml(r.id_label)}</td>
              <td>${escapeHtml(r.full_name || '-')}</td>
              <td>${escapeHtml(r.course_title)}</td>
              <td>${escapeHtml(r.audience_label)}${r.mismatch_note ? ` (${escapeHtml(r.mismatch_note)})` : ''}</td>
              <td>${r.done_count} / ${r.total_lessons || '?'}</td>
              <td>${escapeHtml(r.status_info.label)}</td>
              <td class="mono">${escapeHtml(r.cert_no)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `).join('');

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="tr">
    <head>
      <meta charset="UTF-8" />
      <title>Ms-Academia Katılım Çizelgesi</title>
      <style>
        body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; font-size: 11px; }
        .sheet { max-width: 1020px; margin: 0 auto; }
        .page-break { page-break-after: always; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
        h1 { margin: 0 0 4px 0; font-size: 16px; }
        .meta { font-size: 11px; color: #334155; }
        .right-meta { text-align: right; font-size: 11px; color: #334155; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
        th { background: #f1f5f9; font-weight: 700; }
        .mono { font-family: Consolas, monospace; font-size: 10.5px; }
        @media print {
          body { padding: 0; }
          @page { size: A4 landscape; margin: 10mm; }
        }
      </style>
    </head>
    <body>
      ${pagesHtml}
      <script>
        window.onload = function () {
          setTimeout(function () { window.print(); }, 250);
        };
      <\/script>
    </body>
    </html>
  `);
  printWin.document.close();
    }
