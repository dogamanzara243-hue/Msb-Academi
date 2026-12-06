// =========================================================
// 3. KATEGORİLER, KURS KATALOĞU VE DERS / VİDEO SINIFI
// =========================================================

let ytPlayer = null;
let ytApiReady = false;
let ytWatchInterval = null;
let ytMaxWatchedSec = 0;
let ytDurationSec = 0;
let ytLessonCompletedAuto = false;

window.onYouTubeIframeAPIReady = function () {
  ytApiReady = true;
};

async function loadCategoriesAndCourses() {
  if (!sb) {
    courses = [];
    categories = [];
    renderCategoryChips();
    renderCoursesGrid();
    return;
  }

  const [{ data: catData }, { data: courseData }] = await Promise.all([
    sb.from('categories').select('*').order('name', { ascending: true }),
    sb.from('courses').select('*').order('created_at', { ascending: false })
  ]);

  categories = catData || [];
  courses = courseData || [];

  renderCategoryChips();
  renderCoursesGrid();
}

function renderCategoryChips() {
  const box = document.getElementById('category-chips-box');
  const label = document.getElementById('selected-category-label');
  if (!box) return;

  if (label) {
    label.textContent = selectedCategory === 'ALL' ? 'Tüm Kategoriler' : selectedCategory;
  }

  const allBtn = `
    <button type="button" onclick="filterByCategory('ALL')"
      class="px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
        selectedCategory === 'ALL'
          ? 'bg-blue-900 text-white border-blue-900'
          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
      }">
      Tümü (${courses.length})
    </button>
  `;

  const catBtns = categories.map(c => {
    const count = courses.filter(x => x.category === c.name).length;
    const active = selectedCategory === c.name;
    return `
      <button type="button" onclick="filterByCategory('${escapeJs(c.name)}')"
        class="px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
          active
            ? 'bg-blue-900 text-white border-blue-900'
            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
        }">
        ${escapeHtml(c.name)} (${count})
      </button>
    `;
  }).join('');

  box.innerHTML = allBtn + catBtns;
}

function filterByCategory(catName) {
  selectedCategory = catName || 'ALL';
  renderCategoryChips();
  renderCoursesGrid();
}

function renderCoursesGrid() {
  const grid = document.getElementById('courses-grid');
  if (!grid) return;

  const filtered = selectedCategory === 'ALL'
    ? courses
    : courses.filter(c => c.category === selectedCategory);

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="col-span-full bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
        Bu kategoride henüz yayınlanmış eğitim bulunmuyor.
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const docLabel = c.doc_type || 'Eğitim Sertifikası';
    const aud = typeof getAudienceBadgeInfo === 'function'
      ? getAudienceBadgeInfo(c.audience_type)
      : { label: 'Herkese Açık', badgeClass: 'bg-slate-100 text-slate-800' };
    const allowed = typeof canStudentAccessCourse === 'function'
      ? canStudentAccessCourse(c, student)
      : true;

    return `
      <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between">
        <div>
          ${c.cover_image_url
            ? `<img src="${escapeHtml(c.cover_image_url)}" alt="${escapeHtml(c.title)}" class="w-full h-40 object-cover border-b border-slate-100" />`
            : `<div class="w-full h-28 bg-gradient-to-r from-slate-900 to-blue-950 flex items-center justify-center text-amber-300 text-2xl">
                 <i class="fa-solid fa-graduation-cap"></i>
               </div>`
          }
          <div class="p-5 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900 text-[11px] font-bold">
                ${escapeHtml(c.category || 'Genel')}
              </span>
              <span class="px-2.5 py-0.5 rounded-full ${aud.badgeClass} text-[11px] font-bold">
                ${escapeHtml(aud.label)}
              </span>
            </div>
            <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(c.title)}</h3>
            <p class="text-xs text-slate-600 line-clamp-2 leading-relaxed">${escapeHtml(c.description || '')}</p>
            ${!allowed
              ? `<div class="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                   <i class="fa-solid fa-lock mr-1"></i>Mevcut giriş türünüzle erişim kapalı
                 </div>`
              : ''
            }
          </div>
        </div>
        <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold text-slate-600">${escapeHtml(docLabel)}</span>
          <button type="button" onclick="openCourseDetail('${escapeJs(c.id)}')"
            class="px-3.5 py-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
            Eğitime Git
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function openCourseDetail(courseId) {
  const course = courses.find(c => c.id === courseId);
  if (!course) return;

  currentCourse = course;
  currentLessons = [];
  currentLessonIndex = 0;
  currentProgress = null;

  document.getElementById('courses-grid')?.classList.add('hidden');
  document.getElementById('category-filter-bar')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('course-detail-panel')?.classList.remove('hidden');

  if (sb) {
    const { data } = await sb
      .from('lessons')
      .select('*')
      .eq('course_id', course.id)
      .order('lesson_order', { ascending: true });
    currentLessons = data || [];
  }

  await loadCourseProgress();
  renderCourseDetail();
  renderLessonList();
}

function closeCourseDetail() {
  currentCourse = null;
  currentLessons = [];
  currentProgress = null;
  stopVideoTracker();

  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('courses-grid')?.classList.remove('hidden');
}

async function loadCourseProgress() {
  currentProgress = null;
  if (!sb || !student || !currentCourse) return;

  const { data } = await sb
    .from('user_progress')
    .select('*')
    .eq('sicil_no', normalizeSicil(student.sicil_no))
    .eq('course_id', currentCourse.id)
    .maybeSingle();

  currentProgress = data || null;
}

function getCompletedLessonIds() {
  return Array.isArray(currentProgress?.completed_lesson_ids)
    ? currentProgress.completed_lesson_ids
    : [];
}

function getTodayCompletedCount() {
  if (!currentProgress) return 0;
  const today = todayISO();
  if (currentProgress.daily_date !== today) return 0;
  return Number(currentProgress.daily_completed_count || 0);
}

function renderCourseDetail() {
  if (!currentCourse) return;

  const coverEl = document.getElementById('detail-cover-img');
  if (coverEl) {
    if (currentCourse.cover_image_url) {
      coverEl.src = currentCourse.cover_image_url;
      coverEl.alt = currentCourse.title;
      coverEl.classList.remove('hidden');
    } else {
      coverEl.classList.add('hidden');
    }
  }

  const aud = typeof getAudienceBadgeInfo === 'function'
    ? getAudienceBadgeInfo(currentCourse.audience_type)
    : { label: 'Herkese Açık', badgeClass: 'bg-slate-100 text-slate-800' };

  const hasAccess = typeof canStudentAccessCourse === 'function'
    ? canStudentAccessCourse(currentCourse, student)
    : true;
  const restrictionMsg = typeof getCourseRestrictionMessage === 'function'
    ? getCourseRestrictionMessage(currentCourse, student)
    : '';

  const restrictBox = document.getElementById('audience-restriction-warning');
  const restrictText = document.getElementById('audience-restriction-text');
  if (restrictBox && restrictText) {
    if (!hasAccess && restrictionMsg) {
      restrictText.textContent = restrictionMsg;
      restrictBox.classList.remove('hidden');
    } else {
      restrictBox.classList.add('hidden');
    }
  }

  const docType = currentCourse.doc_type || 'Eğitim Sertifikası';
  const dailyLimit = Number(currentCourse.daily_lesson_limit || 2);
  const todayDone = getTodayCompletedCount();
  const doneIds = getCompletedLessonIds();
  const totalLessons = currentLessons.length;

  document.getElementById('detail-category').textContent = currentCourse.category || 'Genel';
  const audBadge = document.getElementById('detail-audience-badge');
  if (audBadge) {
    audBadge.textContent = aud.label;
    audBadge.className = `px-3 py-1 rounded-full ${aud.badgeClass} text-xs font-bold`;
  }
  document.getElementById('detail-subtitle').textContent = docType;
  document.getElementById('detail-title').textContent = currentCourse.title;
  document.getElementById('detail-description').textContent = currentCourse.description || '';

  document.getElementById('detail-category-val').textContent = currentCourse.category || 'Genel';
  document.getElementById('detail-audience-val').textContent = aud.label;
  document.getElementById('detail-doc-type').textContent = docType;
  document.getElementById('detail-daily-limit').textContent = `${dailyLimit} Ders / Gün`;
  document.getElementById('detail-today-count').textContent = `${todayDone} / ${dailyLimit}`;
  document.getElementById('detail-pass-score').textContent = `${currentCourse.pass_score || 70} Puan`;
  document.getElementById('detail-quiz-attempts').textContent = `${currentProgress?.quiz_attempts || 0} / ${currentCourse.max_quiz_attempts || 3}`;
  document.getElementById('detail-validity').textContent = currentCourse.validity_period || '3 Yıl';

  document.getElementById('detail-progress-badge').textContent =
    `${doneIds.length} / ${totalLessons} Ders Tamamlandı`;

  const limitWarn = document.getElementById('daily-limit-warning');
  if (limitWarn) {
    if (student && hasAccess && todayDone >= dailyLimit && doneIds.length < totalLessons) {
      limitWarn.classList.remove('hidden');
    } else {
      limitWarn.classList.add('hidden');
    }
  }

  const startBtn = document.getElementById('btn-start-lesson');
  if (startBtn) {
    startBtn.disabled = Boolean(student && !hasAccess);
    startBtn.classList.toggle('opacity-50', Boolean(student && !hasAccess));
    startBtn.classList.toggle('cursor-not-allowed', Boolean(student && !hasAccess));
  }

  const allLessonsDone = totalLessons > 0 && doneIds.length >= totalLessons;
  const attemptsUsed = Number(currentProgress?.quiz_attempts || 0);
  const maxAttempts = Number(currentCourse.max_quiz_attempts || 3);
  const quizBtn = document.getElementById('btn-open-quiz');
  if (quizBtn) {
    quizBtn.disabled = !student || !hasAccess || !allLessonsDone || attemptsUsed >= maxAttempts;
  }

  const certBtn = document.getElementById('btn-view-cert');
  if (certBtn) {
    if (currentProgress?.passed) {
      certBtn.classList.remove('hidden');
    } else {
      certBtn.classList.add('hidden');
    }
  }
}

function renderLessonList() {
  const listEl = document.getElementById('detail-lessons-list');
  if (!listEl) return;

  if (!currentLessons.length) {
    listEl.innerHTML = '<div class="text-xs text-slate-500">Bu kursa henüz ders eklenmemiş.</div>';
    return;
  }

  const doneIds = getCompletedLessonIds();
  const hasAccess = typeof canStudentAccessCourse === 'function'
    ? canStudentAccessCourse(currentCourse, student)
    : true;

  listEl.innerHTML = currentLessons.map((lesson, idx) => {
    const isDone = doneIds.includes(lesson.id);
    return `
      <div class="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50">
        <div class="min-w-0">
          <div class="text-xs font-bold text-slate-400">Ders ${lesson.lesson_order || idx + 1}</div>
          <div class="font-bold text-sm text-slate-900 truncate">${escapeHtml(lesson.title)}</div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${isDone
            ? '<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">Tamamlandı</span>'
            : '<span class="px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">Bekliyor</span>'
          }
          ${hasAccess
            ? `<button type="button" onclick="openClassroom(${idx})" class="px-3 py-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">Aç</button>`
            : `<button type="button" onclick="showToast('${escapeJs(getCourseRestrictionMessage(currentCourse, student) || 'Bu eğitime erişim yetkiniz yok.')}', true)" class="px-3 py-1.5 rounded-xl bg-slate-300 text-slate-600 text-xs font-bold cursor-not-allowed">Kilitli</button>`
          }
        </div>
      </div>
    `;
  }).join('');
}

function extractYouTubeId(url) {
  if (!url) return '';
  const match = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([A-Za-z0-9_-]{6,})/);
  return match ? match[1] : '';
}

function stopVideoTracker() {
  if (ytWatchInterval) {
    clearInterval(ytWatchInterval);
    ytWatchInterval = null;
  }
}

function openClassroom(lessonIdx = null) {
  if (!currentCourse) return;
  if (!student) {
    openStudentModal();
    return showToast('Derse başlamak için önce giriş yapın.', true);
  }
  if (typeof canStudentAccessCourse === 'function' && !canStudentAccessCourse(currentCourse, student)) {
    return showToast(getCourseRestrictionMessage(currentCourse, student) || 'Bu eğitime giriş yetkiniz yok.', true);
  }
  if (!currentLessons.length) {
    return showToast('Bu kursa henüz ders eklenmemiş.', true);
  }

  const doneIds = getCompletedLessonIds();
  if (typeof lessonIdx === 'number' && lessonIdx >= 0 && lessonIdx < currentLessons.length) {
    currentLessonIndex = lessonIdx;
  } else {
    const firstUndone = currentLessons.findIndex(l => !doneIds.includes(l.id));
    currentLessonIndex = firstUndone >= 0 ? firstUndone : 0;
  }

  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.remove('hidden');

  renderClassroomLesson();
}

function closeClassroom() {
  stopVideoTracker();
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('course-detail-panel')?.classList.remove('hidden');
  renderCourseDetail();
  renderLessonList();
}

function goToAdjacentLesson(delta) {
  const nextIdx = currentLessonIndex + delta;
  if (nextIdx < 0 || nextIdx >= currentLessons.length) return;
  currentLessonIndex = nextIdx;
  renderClassroomLesson();
}

function renderClassroomLesson() {
  stopVideoTracker();
  ytMaxWatchedSec = 0;
  ytDurationSec = 0;
  ytLessonCompletedAuto = false;

  const lesson = currentLessons[currentLessonIndex];
  if (!lesson) return;

  const total = currentLessons.length;
  const doneIds = getCompletedLessonIds();
  const isAlreadyDone = doneIds.includes(lesson.id);
  const dailyLimit = Number(currentCourse.daily_lesson_limit || 2);
  const todayDone = getTodayCompletedCount();
  const quotaReached = !isAlreadyDone && todayDone >= dailyLimit;

  document.getElementById('classroom-lesson-counter').textContent =
    `Ders ${currentLessonIndex + 1} / ${total}`;
  document.getElementById('classroom-quota-info').textContent =
    `Bugünkü Limit: ${todayDone} / ${dailyLimit}`;
  document.getElementById('classroom-lesson-title').textContent = lesson.title;
  document.getElementById('classroom-text-content').textContent = lesson.content || '';

  const prevDisabled = currentLessonIndex <= 0;
  const nextDisabled = currentLessonIndex >= total - 1;
  document.getElementById('btn-prev-lesson').disabled = prevDisabled;
  document.getElementById('btn-next-lesson').disabled = nextDisabled;
  document.getElementById('btn-prev-lesson-bottom').disabled = prevDisabled;
  document.getElementById('btn-next-lesson-bottom').disabled = nextDisabled;

  const completeBtn = document.getElementById('btn-complete-lesson');
  if (completeBtn) {
    if (isAlreadyDone) {
      completeBtn.disabled = true;
      completeBtn.innerHTML = '<i class="fa-solid fa-check-circle mr-1.5"></i>Bu Ders Tamamlandı';
    } else if (quotaReached) {
      completeBtn.disabled = true;
      completeBtn.innerHTML = '<i class="fa-solid fa-clock mr-1.5"></i>Günlük Ders Limiti Doldu';
    } else {
      completeBtn.disabled = false;
      completeBtn.innerHTML = '<i class="fa-solid fa-check-circle mr-1.5"></i>Dersi Tamamlandı Olarak İşaretle';
    }
  }

  const videoBox = document.getElementById('classroom-video-box');
  const ytId = extractYouTubeId(lesson.video_url);
  if (ytId && videoBox) {
    videoBox.classList.remove('hidden');
    document.getElementById('video-watch-status').textContent = 'İleri sarma kapalı';
    initYouTubeTracker(ytId);
  } else if (videoBox) {
    videoBox.classList.add('hidden');
  }
}

function initYouTubeTracker(videoId) {
  const container = document.getElementById('classroom-video-container');
  if (!container) return;

  container.innerHTML = '<div id="yt-player-target" class="w-full h-full"></div>';

  if (!ytApiReady || !window.YT || !window.YT.Player) {
    container.innerHTML = `<iframe class="w-full h-full" src="https://www.youtube.com/embed/${encodeURIComponent(videoId)}" allowfullscreen></iframe>`;
    return;
  }

  ytPlayer = new window.YT.Player('yt-player-target', {
    videoId,
    playerVars: { rel: 0, modestbranding: 1 },
    events: {
      onReady: (ev) => {
        ytDurationSec = ev.target.getDuration() || 0;
      },
      onStateChange: (ev) => {
        if (ev.data === window.YT.PlayerState.PLAYING) {
          ytDurationSec = ev.target.getDuration() || ytDurationSec;
          startWatchInterval(ev.target);
        } else {
          stopVideoTracker();
        }
        if (ev.data === window.YT.PlayerState.ENDED && !ytLessonCompletedAuto) {
          ytLessonCompletedAuto = true;
          completeCurrentLesson(true);
        }
      }
    }
  });
}

function startWatchInterval(player) {
  stopVideoTracker();
  ytWatchInterval = setInterval(() => {
    if (!player || typeof player.getCurrentTime !== 'function') return;
    const cur = player.getCurrentTime();
    if (cur > ytMaxWatchedSec + 2.5) {
      player.seekTo(ytMaxWatchedSec, true);
      document.getElementById('video-watch-status').textContent = 'İleri sarma engellendi';
      return;
    }
    if (cur > ytMaxWatchedSec) {
      ytMaxWatchedSec = cur;
    }
    if (ytDurationSec > 0 && ytMaxWatchedSec >= ytDurationSec - 2 && !ytLessonCompletedAuto) {
      ytLessonCompletedAuto = true;
      completeCurrentLesson(true);
    }
  }, 500);
}

async function completeCurrentLesson(isAuto = false) {
  if (!sb || !student || !currentCourse) return;
  if (typeof canStudentAccessCourse === 'function' && !canStudentAccessCourse(currentCourse, student)) {
    return showToast(getCourseRestrictionMessage(currentCourse, student) || 'Bu eğitime erişim yetkiniz yok.', true);
  }

  const lesson = currentLessons[currentLessonIndex];
  if (!lesson) return;

  const doneIds = getCompletedLessonIds();
  if (doneIds.includes(lesson.id)) return;

  const dailyLimit = Number(currentCourse.daily_lesson_limit || 2);
  const today = todayISO();
  const prevTodayCount = currentProgress?.daily_date === today
    ? Number(currentProgress?.daily_completed_count || 0)
    : 0;

  if (prevTodayCount >= dailyLimit) {
    return showToast('Bugünkü ders tamamlama limitinize ulaştınız.', true);
  }

  const nextDoneIds = Array.from(new Set([...doneIds, lesson.id]));
  const nextTodayCount = prevTodayCount + 1;
  const cleanSicil = normalizeSicil(student.sicil_no);
  const displayName = formatDisplayName(student);

  const payload = {
    sicil_no: cleanSicil,
    full_name: displayName,
    email: student.email || null,
    phone: student.phone || null,
    bio: student.bio || null,
    course_id: currentCourse.id,
    completed_lesson_ids: nextDoneIds,
    daily_date: today,
    daily_completed_count: nextTodayCount,
    started_at: currentProgress?.started_at || new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  const { data, error } = await sb
    .from('user_progress')
    .upsert(payload, { onConflict: 'sicil_no,course_id' })
    .select()
    .maybeSingle();

  if (error) {
    return showToast('Ders ilerlemesi kaydedilemedi: ' + error.message, true);
  }

  currentProgress = data || payload;
  showToast(isAuto ? 'Video tamamlandı, ders kaydedildi!' : 'Ders tamamlandı olarak kaydedildi.');
  renderClassroomLesson();
}
