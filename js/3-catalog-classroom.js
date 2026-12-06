// =========================================================
// 3. KATEGORİLER, EĞİTİMLER (SİVİL / KURUMSAL) VE DERS ODASI
// =========================================================

let selectedCategory = 'ALL';
let activeLessonId = null;
let lessonTickTimer = null;
let lessonElapsedSeconds = 0;
let requiredLessonSeconds = 15;
let videoCompletionTriggered = false;

function getAudienceBadgeInfo(audienceType) {
  const type = String(audienceType || 'all').toLowerCase();
  if (type === 'corporate') {
    return {
      label: 'Kurumsal (Sicil)',
      shortTag: 'KURUMSAL',
      badgeClass: 'bg-indigo-100 text-indigo-900 border border-indigo-200'
    };
  }
  if (type === 'civil') {
    return {
      label: 'Sivil (T.C.)',
      shortTag: 'SİVİL',
      badgeClass: 'bg-emerald-100 text-emerald-900 border border-emerald-200'
    };
  }
  return {
    label: 'Herkese Açık',
    shortTag: 'HERKESE AÇIK',
    badgeClass: 'bg-slate-100 text-slate-800 border border-slate-200'
  };
}

function canStudentAccessCourse(course) {
  const type = String(course?.audience_type || 'all').toLowerCase();
  if (type === 'all') {
    return { allowed: true, reason: '' };
  }
  if (!student) {
    return {
      allowed: false,
      reason: type === 'corporate'
        ? 'Bu eğitim yalnızca kurumsal (Sicil No ile giriş yapan) kullanıcılara açıktır.'
        : 'Bu eğitim yalnızca sivil (11 haneli T.C. Kimlik No ile giriş yapan) katılımcılara açıktır.'
    };
  }

  const loginType = student.login_type || (student.is_civil ? 'civil' : 'corporate');
  if (type === 'corporate' && loginType !== 'corporate') {
    return {
      allowed: false,
      reason: 'Bu eğitim yalnızca kurumsal (Sicil No) giriş yapan kullanıcılar içindir. Sivil (T.C.) hesapla açılamaz.'
    };
  }
  if (type === 'civil' && loginType !== 'civil') {
    return {
      allowed: false,
      reason: 'Bu eğitim yalnızca sivil (T.C. Kimlik No) giriş yapan katılımcılar içindir. Kurumsal (Sicil) hesapla açılamaz.'
    };
  }
  return { allowed: true, reason: '' };
}

async function loadCategoriesAndCourses() {
  const grid = document.getElementById('courses-grid');
  if (!sb) {
    courses = [];
    categories = [];
    renderCategoryChips();
    if (grid) {
      grid.innerHTML = `
        <div class="col-span-full bg-amber-50 border border-amber-200 rounded-2xl p-6 text-sm text-amber-950">
          <strong>Supabase bağlantısı bekleniyor:</strong> Eğitimlerin listelenmesi için üstteki <strong>Bağlantı</strong> penceresinden Supabase URL ve anahtarını kaydedin.
        </div>`;
    }
    return;
  }

  const [{ data: catData, error: catErr }, { data: crsData, error: crsErr }] = await Promise.all([
    sb.from('categories').select('*').order('name', { ascending: true }),
    sb.from('courses').select('*').order('created_at', { ascending: false })
  ]);

  if (catErr || crsErr) {
    console.error('Katalog yükleme hatası:', catErr || crsErr);
    if (grid) {
      grid.innerHTML = `
        <div class="col-span-full bg-red-50 border border-red-200 rounded-2xl p-6 text-sm text-red-900">
          Eğitimler yüklenirken hata oluştu: ${escapeHtml((crsErr || catErr).message)}
        </div>`;
    }
    return;
  }

  categories = catData || [];
  courses = crsData || [];

  renderCategoryChips();
  renderCoursesGrid();
}

function renderCategoryChips() {
  const container = document.getElementById('category-chips');
  if (!container) return;

  const names = new Set(['Genel']);
  categories.forEach(c => { if (c.name) names.add(c.name); });
  courses.forEach(c => { if (c.category) names.add(c.category); });

  const allList = ['ALL', ...Array.from(names)];
  container.innerHTML = allList.map(cat => {
    const active = selectedCategory === cat;
    const label = cat === 'ALL' ? 'Tüm Kategoriler' : cat;
    return `
      <button type="button" onclick="selectCategory('${escapeJs(cat)}')"
        class="px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
          active ? 'bg-blue-900 text-white shadow' : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
        }">
        ${escapeHtml(label)}
      </button>`;
  }).join('');
}

function selectCategory(cat) {
  selectedCategory = cat;
  renderCategoryChips();
  renderCoursesGrid();
}

function resetCategoryFilter() {
  selectedCategory = 'ALL';
  renderCategoryChips();
  renderCoursesGrid();
}

function renderCoursesGrid() {
  const grid = document.getElementById('courses-grid');
  if (!grid) return;

  const filtered = selectedCategory === 'ALL'
    ? courses
    : courses.filter(c => (c.category || 'Genel') === selectedCategory);

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="col-span-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <div class="font-bold text-slate-800">Henüz yayınlanmış eğitim bulunmuyor.</div>
        <p class="text-xs text-slate-500">Yönetici Paneli üzerinden yeni eğitim ekleyebilir veya Supabase'deki <code>courses</code> tablosunu kontrol edebilirsiniz.</p>
      </div>`;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const badge = getAudienceBadgeInfo(c.audience_type);
    const access = canStudentAccessCourse(c);
    const cover = c.cover_image_url
      ? `<img src="${escapeHtml(c.cover_image_url)}" alt="${escapeHtml(c.title)}" class="w-full h-40 object-cover rounded-xl mb-3" />`
      : `<div class="w-full h-40 rounded-xl mb-3 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-900 flex items-center justify-center text-white/90 text-3xl">
           <i class="fa-solid fa-graduation-cap"></i>
         </div>`;

    return `
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition flex flex-col justify-between">
        <div>
          ${cover}
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-900">${escapeHtml(c.category || 'Genel')}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.badgeClass}">${escapeHtml(badge.label)}</span>
          </div>
          <h3 class="font-extrabold text-base text-slate-900 line-clamp-2">${escapeHtml(c.title)}</h3>
          <p class="text-xs text-slate-600 mt-1.5 line-clamp-2">${escapeHtml(c.description || '')}</p>
        </div>
        <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold text-slate-500">${escapeHtml(c.doc_type || 'Eğitim Sertifikası')}</span>
          <button type="button" onclick="openCourseDetail('${escapeJs(c.id)}')"
            class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              access.allowed
                ? 'bg-slate-900 hover:bg-slate-800 text-white'
                : 'bg-amber-100 hover:bg-amber-200 text-amber-950'
            }">
            ${access.allowed ? 'Eğitime Git' : 'İncele / Kısıtlı'}
          </button>
        </div>
      </div>`;
  }).join('');
}

async function openCourseDetail(courseId) {
  const course = courses.find(x => String(x.id) === String(courseId));
  if (!course) return;

  currentCourse = course;
  currentProgress = null;

  document.getElementById('courses-grid')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.add('hidden');
  const detailPanel = document.getElementById('course-detail-panel');
  detailPanel?.classList.remove('hidden');

  const badge = getAudienceBadgeInfo(course.audience_type);
  const access = canStudentAccessCourse(course);

  document.getElementById('detail-title').textContent = course.title || '';
  document.getElementById('detail-desc').textContent = course.description || '';
  document.getElementById('detail-category').textContent = course.category || 'Genel';
  document.getElementById('detail-doctype').textContent = course.doc_type || 'Eğitim Sertifikası';
  document.getElementById('detail-limit').textContent = `${course.daily_lesson_limit || 2} Ders / Gün`;
  document.getElementById('detail-pass').textContent = `%${course.pass_score || 70}`;
  document.getElementById('detail-attempts').textContent = `${course.max_quiz_attempts || 3} Hak`;
  document.getElementById('detail-validity').textContent = course.validity_period || '3 Yıl';

  const audEl = document.getElementById('detail-audience');
  if (audEl) {
    audEl.textContent = badge.label;
    audEl.className = `px-2.5 py-0.5 rounded-full text-xs font-bold ${badge.badgeClass}`;
  }

  const coverEl = document.getElementById('detail-cover');
  if (coverEl) {
    if (course.cover_image_url) {
      coverEl.src = course.cover_image_url;
      coverEl.classList.remove('hidden');
    } else {
      coverEl.classList.add('hidden');
    }
  }

  const gateNotice = document.getElementById('audience-gate-notice');
  if (gateNotice) {
    if (!access.allowed) {
      gateNotice.textContent = access.reason;
      gateNotice.classList.remove('hidden');
    } else {
      gateNotice.classList.add('hidden');
    }
  }

  if (sb) {
    const { data: lessons } = await sb
      .from('lessons')
      .select('*')
      .eq('course_id', course.id)
      .order('lesson_order', { ascending: true });
    currentLessons = lessons || [];
  } else {
    currentLessons = [];
  }

  const lessonListEl = document.getElementById('detail-lessons-list');
  if (lessonListEl) {
    lessonListEl.innerHTML = currentLessons.length
      ? currentLessons.map((l, idx) => `
          <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
            <span><strong>${idx + 1}.</strong> ${escapeHtml(l.title)}</span>
            <span class="text-slate-500">${l.video_url ? 'Video + Metin' : 'Ders Metni'}</span>
          </div>`).join('')
      : '<div class="text-xs text-slate-500">Bu eğitime henüz ders eklenmemiş.</div>';
  }

  await refreshCourseProgressState();
}

function backToCoursesCatalog() {
  stopVideoTracker();
  currentCourse = null;
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('courses-grid')?.classList.remove('hidden');
  renderCoursesGrid();
}

async function refreshCourseProgressState() {
  const completedCountEl = document.getElementById('detail-completed-count');
  const todayCountEl = document.getElementById('detail-today-count');
  const limitNoticeEl = document.getElementById('daily-limit-notice');
  const startBtn = document.getElementById('btn-start-classroom');
  const quizBtn = document.getElementById('btn-open-quiz');
  const certBtn = document.getElementById('btn-open-cert');

  if (!currentCourse) return;
  const access = canStudentAccessCourse(currentCourse);

  if (!sb || !student) {
    if (completedCountEl) completedCountEl.textContent = `0 / ${currentLessons.length}`;
    if (todayCountEl) todayCountEl.textContent = `0 / ${currentCourse.daily_lesson_limit || 2}`;
    if (limitNoticeEl) limitNoticeEl.classList.add('hidden');
    if (startBtn) {
      startBtn.disabled = !access.allowed || !currentLessons.length;
      startBtn.classList.toggle('opacity-50', startBtn.disabled);
    }
    if (quizBtn) quizBtn.classList.add('hidden');
    if (certBtn) certBtn.classList.add('hidden');
    return;
  }

  const sicil = normalizeSicil(student.sicil_no);
  const { data: prog } = await sb
    .from('user_progress')
    .select('*')
    .eq('course_id', currentCourse.id)
    .eq('sicil_no', sicil)
    .maybeSingle();

  currentProgress = prog || {
    completed_lessons: [],
    daily_completed_count: 0,
    last_lesson_date: todayISO(),
    quiz_attempts: 0,
    quiz_passed: false,
    certificate_no: null
  };

  const completedArr = Array.isArray(currentProgress.completed_lessons) ? currentProgress.completed_lessons : [];
  const isToday = currentProgress.last_lesson_date === todayISO();
  const todayDone = isToday ? Number(currentProgress.daily_completed_count || 0) : 0;
  const dailyLimit = Number(currentCourse.daily_lesson_limit || 2);
  const limitReached = todayDone >= dailyLimit;

  if (completedCountEl) completedCountEl.textContent = `${completedArr.length} / ${currentLessons.length}`;
  if (todayCountEl) todayCountEl.textContent = `${todayDone} / ${dailyLimit}`;

  if (limitNoticeEl) {
    limitNoticeEl.classList.toggle('hidden', !limitReached);
  }

  if (startBtn) {
    startBtn.disabled = !access.allowed || !currentLessons.length;
    startBtn.classList.toggle('opacity-50', startBtn.disabled);
  }

  const allLessonsDone = currentLessons.length > 0 && currentLessons.every(l => completedArr.includes(l.id));
  if (quizBtn) {
    quizBtn.classList.toggle('hidden', !(access.allowed && allLessonsDone && !currentProgress.quiz_passed));
  }
  if (certBtn) {
    certBtn.classList.toggle('hidden', !currentProgress.quiz_passed);
  }
}

function startClassroom() {
  if (!currentCourse) return;
  const access = canStudentAccessCourse(currentCourse);
  if (!access.allowed) {
    return showToast(access.reason, true);
  }
  if (!student) {
    openStudentLoginModal();
    return showToast('Derse başlamak için önce giriş yapmalısınız.', true);
  }
  if (!currentLessons.length) {
    return showToast('Bu eğitimde henüz ders bulunmuyor.', true);
  }

  const completedArr = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const nextIdx = currentLessons.findIndex(l => !completedArr.includes(l.id));
  currentLessonIndex = nextIdx >= 0 ? nextIdx : 0;

  document.getElementById('course-detail-panel')?.classList.add('hidden');
  document.getElementById('classroom-panel')?.classList.remove('hidden');
  renderCurrentLesson();
}

function exitClassroom() {
  stopVideoTracker();
  document.getElementById('classroom-panel')?.classList.add('hidden');
  document.getElementById('course-detail-panel')?.classList.remove('hidden');
  refreshCourseProgressState();
}

function getEmbedVideoUrl(rawUrl) {
  if (!rawUrl) return null;
  const url = String(rawUrl).trim();
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
  if (ytMatch) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`;
  }
  return url;
}

function isDirectVideoFile(url) {
  return /\.(mp4|webm|ogg)(\?.*)?$/i.test(String(url || '').trim());
}

function stopVideoTracker() {
  if (lessonTickTimer) {
    clearInterval(lessonTickTimer);
    lessonTickTimer = null;
  }
  activeLessonId = null;
  lessonElapsedSeconds = 0;
  videoCompletionTriggered = false;
}

function startLessonTracker(lesson) {
  stopVideoTracker();
  if (!lesson) return;
  activeLessonId = lesson.id;
  lessonElapsedSeconds = 0;
  requiredLessonSeconds = 10;
  videoCompletionTriggered = false;

  const badge = document.getElementById('lesson-timer-badge');
  if (badge) {
    badge.textContent = `İnceleme Süresi: 0 / ${requiredLessonSeconds} sn`;
  }

  lessonTickTimer = setInterval(() => {
    if (!activeLessonId) return;
    lessonElapsedSeconds += 1;
    if (badge) {
      badge.textContent = `İnceleme Süresi: ${Math.min(lessonElapsedSeconds, requiredLessonSeconds)} / ${requiredLessonSeconds} sn`;
    }
    if (!videoCompletionTriggered && lessonElapsedSeconds >= requiredLessonSeconds) {
      videoCompletionTriggered = true;
      completeCurrentLesson(true);
    }
  }, 1000);
}

function renderCurrentLesson() {
  const lesson = currentLessons[currentLessonIndex];
  if (!lesson) return;

  document.getElementById('classroom-course-title').textContent = currentCourse.title || '';
  document.getElementById('lesson-counter').textContent = `Ders ${currentLessonIndex + 1} / ${currentLessons.length}`;
  document.getElementById('lesson-title').textContent = lesson.title || '';
  document.getElementById('lesson-text').textContent = lesson.content || '';

  const videoWrap = document.getElementById('lesson-video-wrap');
  const embedUrl = getEmbedVideoUrl(lesson.video_url);

  if (videoWrap) {
    if (!embedUrl) {
      videoWrap.classList.add('hidden');
      videoWrap.innerHTML = '';
    } else if (isDirectVideoFile(embedUrl)) {
      videoWrap.classList.remove('hidden');
      videoWrap.innerHTML = `
        <video id="lesson-html5-video" src="${escapeHtml(embedUrl)}" controls controlsList="nodownload noplaybackrate" class="w-full max-h-[420px] rounded-xl bg-black"></video>`;
      const vid = document.getElementById('lesson-html5-video');
      let lastAllowedTime = 0;
      vid?.addEventListener('timeupdate', () => {
        if (vid.currentTime > lastAllowedTime + 1.5) {
          vid.currentTime = lastAllowedTime;
        } else {
          lastAllowedTime = vid.currentTime;
        }
      });
      vid?.addEventListener('ended', () => {
        if (!videoCompletionTriggered) {
          videoCompletionTriggered = true;
          completeCurrentLesson(true);
        }
      });
    } else {
      videoWrap.classList.remove('hidden');
      videoWrap.innerHTML = `
        <iframe src="${escapeHtml(embedUrl)}" class="w-full aspect-video rounded-xl border border-slate-200" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }
  }

  const completedArr = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const isDone = completedArr.includes(lesson.id);
  const statusEl = document.getElementById('lesson-status-badge');
  if (statusEl) {
    statusEl.textContent = isDone ? 'Tamamlandı' : 'Devam Ediyor';
    statusEl.className = isDone
      ? 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900'
      : 'px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900';
  }

  document.getElementById('btn-prev-lesson').disabled = currentLessonIndex === 0;
  document.getElementById('btn-next-lesson').disabled = currentLessonIndex >= currentLessons.length - 1;

  startLessonTracker(lesson);
}

function prevLesson() {
  if (currentLessonIndex > 0) {
    currentLessonIndex -= 1;
    renderCurrentLesson();
  }
}

function nextLesson() {
  if (currentLessonIndex < currentLessons.length - 1) {
    currentLessonIndex += 1;
    renderCurrentLesson();
  }
}

async function completeCurrentLesson(auto = false) {
  const lesson = currentLessons[currentLessonIndex];
  if (!lesson || !currentCourse || !student) return;

  const access = canStudentAccessCourse(currentCourse);
  if (!access.allowed) {
    return showToast(access.reason, true);
  }

  const completedArr = Array.isArray(currentProgress?.completed_lessons) ? [...currentProgress.completed_lessons] : [];
  if (completedArr.includes(lesson.id)) {
    if (!auto) showToast('Bu ders zaten tamamlanmış.');
    return;
  }

  const today = todayISO();
  const isToday = currentProgress?.last_lesson_date === today;
  const todayCount = isToday ? Number(currentProgress?.daily_completed_count || 0) : 0;
  const dailyLimit = Number(currentCourse.daily_lesson_limit || 2);

  if (todayCount >= dailyLimit) {
    return showToast('Bugünkü ders tamamlama limitinize ulaştınız. Kalan derslere yarın devam edebilirsiniz.', true);
  }

  completedArr.push(lesson.id);
  const newTodayCount = todayCount + 1;
  const sicil = normalizeSicil(student.sicil_no);

  const payload = {
    sicil_no: sicil,
    full_name: student.full_name || '',
    rank: student.rank || '',
    course_id: currentCourse.id,
    completed_lessons: completedArr,
    daily_completed_count: newTodayCount,
    last_lesson_date: today,
    quiz_attempts: Number(currentProgress?.quiz_attempts || 0),
    quiz_passed: Boolean(currentProgress?.quiz_passed),
    certificate_no: currentProgress?.certificate_no || null
  };

  if (sb) {
    const { data, error } = await sb
      .from('user_progress')
      .upsert(payload, { onConflict: 'sicil_no,course_id' })
      .select()
      .maybeSingle();

    if (error) {
      return showToast('İlerleme kaydedilemedi: ' + error.message, true);
    }
    currentProgress = data || payload;
  } else {
    currentProgress = payload;
  }

  showToast(`"${lesson.title}" tamamlandı (${newTodayCount}/${dailyLimit} günlük kota).`);
  renderCurrentLesson();

  if (currentLessonIndex < currentLessons.length - 1) {
    setTimeout(() => nextLesson(), 900);
  }
      }
