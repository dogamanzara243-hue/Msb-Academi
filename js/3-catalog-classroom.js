// =========================================================
// MSB-ACADEMI | 3. ÖNE ÇIKANLAR, KATALOG & DERS ODASI
// =========================================================

let activeCategoryFilter = 'Tümü';
let ytPlayerInstance = null;
let lastKnownVideoTime = 0;
let videoGuardInterval = null;
let currentLessonVideoCompleted = false;

function canAccessCourse(course) {
  const audience = course?.audience_type || 'all';
  if (audience === 'all') {
    return { allowed: true, reason: '' };
  }
  if (!student || !student.sicil_no) {
    return {
      allowed: false,
      reason: audience === 'civil'
        ? 'Bu eğitim Sivil (T.C.) katılımcılara yöneliktir. Devam etmek için Kullanıcı Girişi yapın.'
        : 'Bu eğitim Kurumsal (Sicil) katılımcılara yöneliktir. Devam etmek için Kullanıcı Girişi yapın.'
    };
  }
  const userType = student.user_type || 'corporate';
  if (audience === 'civil' && userType !== 'civil') {
    return { allowed: false, reason: 'Bu eğitim yalnızca Sivil (T.C.) kullanıcılar içindir.' };
  }
  if (audience === 'corporate' && userType !== 'corporate') {
    return { allowed: false, reason: 'Bu eğitim yalnızca Kurumsal (Sicil) kullanıcılar içindir.' };
  }
  return { allowed: true, reason: '' };
}

function audienceBadgeHtml(audienceType) {
  if (audienceType === 'civil') {
    return '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900">Sivil (T.C.)</span>';
  }
  if (audienceType === 'corporate') {
    return '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-900">Kurumsal (Sicil)</span>';
  }
  return '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800">Herkese Açık</span>';
}

function renderFeaturedSection() {
  const box = document.getElementById('featured-grid');
  if (!box) return;

  if (!featuredItems || !featuredItems.length) {
    box.innerHTML = '<div class="col-span-full text-xs text-slate-500">Henüz öne çıkan içerik eklenmemiş.</div>';
    return;
  }

  box.innerHTML = featuredItems.map(item => `
    <article class="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden flex flex-col justify-between">
      <div>
        ${item.image_url
          ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" class="w-full h-36 object-cover" />`
          : `<div class="w-full h-28 bg-slate-900 text-amber-400 flex items-center justify-center text-2xl"><i class="fa-solid fa-star"></i></div>`
        }
        <div class="p-4 space-y-1.5">
          <div class="text-[11px] font-extrabold uppercase text-amber-700">${escapeHtml(item.badge_text || 'Öne Çıkan')}</div>
          <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(item.title)}</h3>
          <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(item.description || '')}</p>
        </div>
      </div>
      ${item.target_url ? `
        <div class="px-4 pb-4">
          <a href="${escapeHtml(item.target_url)}" target="_blank" rel="noopener"
            class="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:underline">
            İncele <i class="fa-solid fa-arrow-up-right-from-square"></i>
          </a>
        </div>
      ` : ''}
    </article>
  `).join('');
}

function renderCategoryChips() {
  const names = ['Tümü', ...(categories || []).map(c => c.name)];
  const html = names.map(name => {
    const active = activeCategoryFilter === name;
    return `
      <button type="button" onclick="setCategoryFilter('${escapeJs(name)}')"
        class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
          active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
        }">
        ${escapeHtml(name)}
      </button>
    `;
  }).join('');

  const homeBar = document.getElementById('category-filter-bar');
  const tabBar = document.getElementById('courses-tab-category-bar');
  if (homeBar) homeBar.innerHTML = html;
  if (tabBar) tabBar.innerHTML = html;
}

function setCategoryFilter(catName) {
  activeCategoryFilter = catName || 'Tümü';
  renderCategoryChips();
  renderCoursesGrid();
}

function renderCoursesGrid() {
  const homeGrid = document.getElementById('courses-grid');
  const tabGrid = document.getElementById('courses-tab-grid');

  const filtered = (courses || []).filter(c => {
    if (activeCategoryFilter === 'Tümü') return true;
    return (c.category || 'Genel') === activeCategoryFilter;
  });

  if (!filtered.length) {
    const emptyHtml = '<div class="col-span-full text-xs text-slate-500">Bu kategoride henüz eğitim bulunmuyor.</div>';
    if (homeGrid) homeGrid.innerHTML = emptyHtml;
    if (tabGrid) tabGrid.innerHTML = emptyHtml;
    return;
  }

  const cardsHtml = filtered.map(c => {
    const access = canAccessCourse(c);
    return `
      <article class="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm flex flex-col justify-between">
        <div>
          ${c.cover_image_url
            ? `<img src="${escapeHtml(c.cover_image_url)}" alt="${escapeHtml(c.title)}" class="w-full h-40 object-cover" />`
            : `<div class="w-full h-32 bg-gradient-to-r from-slate-900 to-blue-900 text-white flex items-center justify-center text-2xl"><i class="fa-solid fa-graduation-cap"></i></div>`
          }
          <div class="p-4 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">${escapeHtml(c.category || 'Genel')}</span>
              ${audienceBadgeHtml(c.audience_type)}
            </div>
            <h3 class="font-extrabold text-base text-slate-900">${escapeHtml(c.title)}</h3>
            <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(c.description || '')}</p>
          </div>
        </div>
        <div class="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          <span class="text-slate-500 font-semibold">Kota: ${c.daily_lesson_limit || 5}/gün • Baraj: %${c.passing_score || 70}</span>
          <button type="button" onclick="openCourseDetail('${c.id}')"
            class="px-3.5 py-2 rounded-xl ${access.allowed ? 'bg-blue-900 hover:bg-blue-800 text-white' : 'bg-slate-200 text-slate-700'} font-bold">
            ${access.allowed ? 'Eğitime Git' : 'Detay'}
          </button>
        </div>
      </article>
    `;
  }).join('');

  if (homeGrid) homeGrid.innerHTML = cardsHtml;
  if (tabGrid) tabGrid.innerHTML = cardsHtml;
}

async function openCourseDetail(courseId) {
  const course = (courses || []).find(c => c.id === courseId);
  if (!course) return;

  currentCourse = course;
  navigateView('course-detail');
  await selectCourse(courseId);
}

async function selectCourse(courseId) {
  const course = (courses || []).find(c => c.id === courseId);
  if (!course) return;
  currentCourse = course;

  let lessons = [];
  if (sb) {
    const { data } = await sb
      .from('lessons')
      .select('*')
      .eq('course_id', courseId)
      .order('order_no', { ascending: true });
    lessons = data || [];
  }
  currentLessons = lessons;

  let progress = null;
  if (sb && student?.sicil_no) {
    const { data } = await sb
      .from('user_progress')
      .select('*')
      .eq('sicil_no', student.sicil_no)
      .eq('course_id', courseId)
      .maybeSingle();
    progress = data || null;
  }
  currentProgress = progress;

  const completedIds = Array.isArray(progress?.completed_lessons) ? progress.completed_lessons : [];
  const todayKey = todayISO();
  const dailyMap = (progress?.daily_completed && typeof progress.daily_completed === 'object')
    ? progress.daily_completed
    : {};
  const todayDone = Number(dailyMap[todayKey] || 0);
  const dailyLimit = Number(course.daily_lesson_limit || 5);
  const limitReached = todayDone >= dailyLimit;
  const access = canAccessCourse(course);
  const allLessonsDone = lessons.length > 0 && completedIds.length >= lessons.length;

  const container = document.getElementById('course-detail-content');
  if (!container) return;

  const sourceListHtml = course.source_materials
    ? `<div class="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-slate-800 whitespace-pre-line"><strong>Eğitim Kaynakları:</strong>\n${escapeHtml(course.source_materials)}</div>`
    : '';

  const certPreviewImgHtml = course.cert_image_url
    ? `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
         <div class="text-xs font-bold text-slate-700">Sertifika Görseli / Amblemi</div>
         <img src="${escapeHtml(course.cert_image_url)}" alt="Sertifika Görseli" class="max-h-28 rounded-lg object-contain border border-slate-200 bg-white p-1" />
       </div>`
    : '';

  container.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
      <button type="button" onclick="navigateView('home')" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">
        <i class="fa-solid fa-arrow-left mr-1"></i>Ana Sayfaya Dön
      </button>
      <div class="flex items-center gap-2">
        <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">${escapeHtml(course.category || 'Genel')}</span>
        ${audienceBadgeHtml(course.audience_type)}
      </div>
    </div>

    ${course.cover_image_url ? `<img src="${escapeHtml(course.cover_image_url)}" alt="${escapeHtml(course.title)}" class="w-full max-h-64 object-cover rounded-2xl" />` : ''}

    <div class="space-y-2">
      <h2 class="text-2xl font-extrabold text-slate-900">${escapeHtml(course.title)}</h2>
      <p class="text-sm text-slate-600 whitespace-pre-line">${escapeHtml(course.description || '')}</p>
    </div>

    ${!access.allowed ? `
      <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
        ${escapeHtml(access.reason)}
      </div>
    ` : ''}

    ${limitReached ? `
      <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
        Bugünkü ders tamamlama limitinize (${todayDone}/${dailyLimit}) ulaştınız. Kalan dersler yarın açılacaktır.
      </div>
    ` : ''}

    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
        <div class="text-slate-500">Tamamlanan Ders</div>
        <div class="font-extrabold text-base text-slate-900 mt-0.5">${completedIds.length} / ${lessons.length}</div>
      </div>
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
        <div class="text-slate-500">Bugünkü Kota</div>
        <div class="font-extrabold text-base text-slate-900 mt-0.5">${todayDone} / ${dailyLimit}</div>
      </div>
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
        <div class="text-slate-500">Geçme Notu / Hak</div>
        <div class="font-extrabold text-base text-slate-900 mt-0.5">%${course.passing_score || 70} • ${course.max_attempts || 3} Hak</div>
      </div>
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
        <div class="text-slate-500">Belge Türü</div>
        <div class="font-extrabold text-sm text-slate-900 mt-1">${escapeHtml(course.certificate_type || 'Eğitim Sertifikası')}</div>
      </div>
    </div>

    ${sourceListHtml}
    ${certPreviewImgHtml}

    <div class="space-y-2">
      <h3 class="font-extrabold text-sm text-slate-900">Ders Programı</h3>
      ${lessons.length ? lessons.map((ls, idx) => {
        const done = completedIds.includes(ls.id);
        return `
          <div class="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
            <div class="font-bold text-slate-800">${idx + 1}. ${escapeHtml(ls.title)}</div>
            <span class="px-2.5 py-1 rounded-full font-bold ${done ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}">
              ${done ? 'Tamamlandı' : 'Bekliyor'}
            </span>
          </div>
        `;
      }).join('') : '<div class="text-xs text-slate-500">Bu eğitime henüz ders eklenmemiş.</div>'}
    </div>

    <div class="flex flex-wrap items-center gap-3 pt-2">
      <button type="button" onclick="openClassroom(0)" ${(!access.allowed || !lessons.length) ? 'disabled' : ''}
        class="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-40 text-white text-xs sm:text-sm font-bold">
        Derse Başla / Devam Et
      </button>

      ${allLessonsDone && access.allowed ? `
        <button type="button" onclick="openQuizModal('${course.id}')"
          class="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold">
          Değerlendirme Sınavına Gir
        </button>
      ` : ''}

      ${progress?.passed && access.allowed ? `
        <button type="button" onclick="openCourseCertificate('${course.id}')"
          class="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold">
          Belgemi Görüntüle / Yazdır
        </button>
      ` : ''}
    </div>
  `;
}

function clearVideoGuards() {
  if (videoGuardInterval) {
    clearInterval(videoGuardInterval);
    videoGuardInterval = null;
  }
  ytPlayerInstance = null;
  lastKnownVideoTime = 0;
}

function extractYouTubeId(url) {
  if (!url) return '';
  const match = String(url).match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : '';
}

function renderLessonVideoBox(lesson, isAlreadyCompleted) {
  const wrap = document.getElementById('lesson-video-wrap');
  if (!wrap) return;

  clearVideoGuards();
  currentLessonVideoCompleted = Boolean(isAlreadyCompleted);

  const rawUrl = (lesson?.video_url || '').trim();
  if (!rawUrl) {
    currentLessonVideoCompleted = true;
    wrap.innerHTML = '';
    wrap.classList.add('hidden');
    return;
  }

  wrap.classList.remove('hidden');
  const ytId = extractYouTubeId(rawUrl);

  if (ytId) {
    wrap.innerHTML = `
      <div class="space-y-2">
        <div class="flex items-center justify-between text-xs font-bold text-slate-700">
          <span>Ders Videosu (İleri Sarma Kapalı • Video Bitince Tamamlandı Aktif Olur)</span>
          <span id="video-watch-state" class="${currentLessonVideoCompleted ? 'text-emerald-700' : 'text-amber-700'}">
            ${currentLessonVideoCompleted ? 'Video Tamamlandı' : 'Video İzleniyor...'}
          </span>
        </div>
        <div class="relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-200">
          <div id="yt-player-host" class="w-full h-full"></div>
        </div>
        <button type="button" onclick="restartLessonVideo()"
          class="px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100 text-xs font-bold">
          <i class="fa-solid fa-rotate-left mr-1"></i>Videoyu Tekrar İzle
        </button>
      </div>
    `;

    const mountYt = () => {
      if (!window.YT || !window.YT.Player) return;
      ytPlayerInstance = new window.YT.Player('yt-player-host', {
        videoId: ytId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          disablekb: 1
        },
        events: {
          onStateChange: (ev) => {
            if (ev.data === window.YT.PlayerState.PLAYING) {
              lastKnownVideoTime = Number(ytPlayerInstance.getCurrentTime?.() || 0);
              if (!videoGuardInterval) {
                videoGuardInterval = setInterval(() => {
                  if (!ytPlayerInstance || typeof ytPlayerInstance.getCurrentTime !== 'function') return;
                  const nowSec = Number(ytPlayerInstance.getCurrentTime() || 0);
                  if (nowSec > lastKnownVideoTime + 2.2 && !currentLessonVideoCompleted) {
                    ytPlayerInstance.seekTo(lastKnownVideoTime, true);
                    showToast('Ders videolarında ileri sarma kapalıdır.', true);
                  } else {
                    lastKnownVideoTime = nowSec;
                  }
                }, 700);
              }
            } else if (ev.data === window.YT.PlayerState.ENDED) {
              if (videoGuardInterval) {
                clearInterval(videoGuardInterval);
                videoGuardInterval = null;
              }
              currentLessonVideoCompleted = true;
              const stEl = document.getElementById('video-watch-state');
              if (stEl) {
                stEl.textContent = 'Video Tamamlandı';
                stEl.className = 'text-emerald-700';
              }
              updateLessonActionButtons();
              completeCurrentLesson(true);
            }
          }
        }
      });
    };

    if (window.YT && window.YT.Player) {
      mountYt();
    } else {
      window.onYouTubeIframeAPIReady = mountYt;
    }
    return;
  }

  // Doğrudan MP4 / video dosyası için ileri sarma koruması
  wrap.innerHTML = `
    <div class="space-y-2">
      <div class="flex items-center justify-between text-xs font-bold text-slate-700">
        <span>Ders Videosu (İleri Sarma Kapalı • Video Bitince Tamamlandı Aktif Olur)</span>
        <span id="video-watch-state" class="${currentLessonVideoCompleted ? 'text-emerald-700' : 'text-amber-700'}">
          ${currentLessonVideoCompleted ? 'Video Tamamlandı' : 'Video İzleniyor...'}
        </span>
      </div>
      <video id="html5-lesson-video" src="${escapeHtml(rawUrl)}" controls controlsList="nodownload"
        class="w-full max-h-[420px] rounded-2xl bg-slate-950 border border-slate-200"></video>
      <button type="button" onclick="restartLessonVideo()"
        class="px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100 text-xs font-bold">
        <i class="fa-solid fa-rotate-left mr-1"></i>Videoyu Tekrar İzle
      </button>
    </div>
  `;

  const vid = document.getElementById('html5-lesson-video');
  if (vid) {
    vid.addEventListener('timeupdate', () => {
      if (!vid.seeking && !currentLessonVideoCompleted) {
        lastKnownVideoTime = Math.max(lastKnownVideoTime, vid.currentTime);
      }
    });
    vid.addEventListener('seeking', () => {
      if (!currentLessonVideoCompleted && vid.currentTime > lastKnownVideoTime + 1.5) {
        vid.currentTime = lastKnownVideoTime;
        showToast('Ders videolarında ileri sarma kapalıdır.', true);
      }
    });
    vid.addEventListener('ended', () => {
      if (videoGuardInterval) {
        clearInterval(videoGuardInterval);
        videoGuardInterval = null;
      }
      currentLessonVideoCompleted = true;
      const stEl = document.getElementById('video-watch-state');
      if (stEl) {
        stEl.textContent = 'Video Tamamlandı';
        stEl.className = 'text-emerald-700';
      }
      updateLessonActionButtons();
      completeCurrentLesson(true);
    });
  }
}

function restartLessonVideo() {
  // Tekrar oynatma yalnızca oynatma konumunu sıfırlar; tamamlanma kaydına dokunmaz.
  if (ytPlayerInstance && typeof ytPlayerInstance.seekTo === 'function') {
    try {
      ytPlayerInstance.seekTo(0, true);
      ytPlayerInstance.playVideo?.();
      return;
    } catch (error) {
      console.warn('YouTube video yeniden başlatılamadı:', error);
    }
  }

  const vid = document.getElementById('html5-lesson-video');
  if (vid) {
    try {
      vid.currentTime = 0;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => showToast('Videoyu başlatmak için oynat düğmesine dokunun.', true));
      }
    } catch (error) {
      showToast('Video yeniden başlatılamadı. Lütfen tekrar deneyin.', true);
    }
  }
}

function updateLessonActionButtons() {
  const completeBtn = document.getElementById('btn-complete-lesson');
  const prevBtn = document.getElementById('btn-prev-lesson');
  const nextBtn = document.getElementById('btn-next-lesson');

  const completedIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const lesson = currentLessons[currentLessonIndex];
  const alreadyDone = lesson ? completedIds.includes(lesson.id) : false;

  if (prevBtn) prevBtn.disabled = currentLessonIndex <= 0;
  if (nextBtn) nextBtn.disabled = currentLessonIndex >= currentLessons.length - 1;

  if (completeBtn) {
    if (alreadyDone) {
      completeBtn.textContent = 'Ders Tamamlandı';
      completeBtn.disabled = true;
      completeBtn.className = 'px-4 py-2 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-bold cursor-default';
    } else if (currentLessonVideoCompleted) {
      completeBtn.textContent = 'Eğitimi / Dersi Tamamlandı İşaretle';
      completeBtn.disabled = false;
      completeBtn.className = 'px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold';
    } else {
      completeBtn.textContent = 'Video Bitince Aktif Olur';
      completeBtn.disabled = true;
      completeBtn.className = 'px-4 py-2 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold cursor-not-allowed';
    }
  }
}

async function openClassroom(startIndex = 0) {
  if (!student || !student.sicil_no) {
    showToast('Derse başlamak için önce Kullanıcı Girişi yapmalısınız.', true);
    openStudentModal();
    return;
  }

  if (!currentCourse) return;
  const access = canAccessCourse(currentCourse);
  if (!access.allowed) {
    showToast(access.reason, true);
    return;
  }

  if (!currentLessons.length) {
    showToast('Bu kursa henüz ders eklenmemiş.', true);
    return;
  }

  currentLessonIndex = Math.max(0, Math.min(startIndex, currentLessons.length - 1));
  navigateView('classroom');
  renderClassroomLesson();
}

function renderClassroomLesson() {
  const container = document.getElementById('classroom-content');
  if (!container || !currentCourse || !currentLessons.length) return;

  const lesson = currentLessons[currentLessonIndex];
  const completedIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const isDone = completedIds.includes(lesson.id);

  container.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
      <button type="button" onclick="exitClassroom()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">
        <i class="fa-solid fa-arrow-left mr-1"></i>Kursa Dön
      </button>
      <div class="flex items-center gap-2 text-xs">
        <span class="px-3 py-1 rounded-full font-bold bg-blue-50 text-blue-900">
          Ders ${currentLessonIndex + 1} / ${currentLessons.length}
        </span>
        <span class="px-3 py-1 rounded-full font-bold ${isDone ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
          ${isDone ? 'Tamamlandı' : 'Devam Ediyor'}
        </span>
      </div>
    </div>

    <div>
      <div class="text-xs font-bold uppercase text-blue-900">${escapeHtml(currentCourse.title)}</div>
      <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">${escapeHtml(lesson.title)}</h2>
    </div>

    <div id="lesson-video-wrap" class="hidden"></div>

    <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
      ${escapeHtml(lesson.content_text || '')}
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
      <div class="flex items-center gap-2">
        <button type="button" id="btn-prev-lesson" onclick="prevLesson()"
          class="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold">
          <i class="fa-solid fa-chevron-left mr-1"></i>Önceki Ders
        </button>
        <button type="button" id="btn-next-lesson" onclick="nextLesson()"
          class="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold">
          Sonraki Ders<i class="fa-solid fa-chevron-right ml-1"></i>
        </button>
      </div>

      <button type="button" id="btn-complete-lesson" onclick="completeCurrentLesson(false)"
        class="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold">
        Eğitimi / Dersi Tamamlandı İşaretle
      </button>
    </div>
  `;

  renderLessonVideoBox(lesson, isDone);
  updateLessonActionButtons();
}

function prevLesson() {
  if (currentLessonIndex > 0) {
    currentLessonIndex -= 1;
    renderClassroomLesson();
  }
}

function nextLesson() {
  if (currentLessonIndex < currentLessons.length - 1) {
    currentLessonIndex += 1;
    renderClassroomLesson();
  }
}

function exitClassroom() {
  clearVideoGuards();
  navigateView('course-detail');
  if (currentCourse) {
    selectCourse(currentCourse.id);
  }
}

async function completeCurrentLesson(autoTriggered = false) {
  if (!student || !student.sicil_no || !currentCourse) return;
  const lesson = currentLessons[currentLessonIndex];
  if (!lesson) return;

  if (lesson.video_url && !currentLessonVideoCompleted) {
    if (!autoTriggered) {
      showToast('Video bitmeden ders tamamlandı olarak işaretlenemez.', true);
    }
    return;
  }

  const completedIds = Array.isArray(currentProgress?.completed_lessons)
    ? [...currentProgress.completed_lessons]
    : [];

  if (completedIds.includes(lesson.id)) {
    updateLessonActionButtons();
    return;
  }

  const todayKey = todayISO();
  const dailyMap = (currentProgress?.daily_completed && typeof currentProgress.daily_completed === 'object')
    ? { ...currentProgress.daily_completed }
    : {};
  const todayDone = Number(dailyMap[todayKey] || 0);
  const dailyLimit = Number(currentCourse.daily_lesson_limit || 5);

  if (todayDone >= dailyLimit) {
    showToast(`Bugünkü ders tamamlama limitinize (${dailyLimit}) ulaştınız.`, true);
    return;
  }

  completedIds.push(lesson.id);
  dailyMap[todayKey] = todayDone + 1;

  const allDone = currentLessons.length > 0 && completedIds.length >= currentLessons.length;
  const payload = {
    sicil_no: student.sicil_no,
    full_name: student.full_name || '',
    rank: student.rank || '',
    user_type: student.user_type || 'corporate',
    email: student.email || '',
    phone: student.phone || '',
    bio: student.bio || '',
    course_id: currentCourse.id,
    completed_lessons: completedIds,
    daily_completed: dailyMap,
    completed_at: allDone ? new Date().toISOString() : (currentProgress?.completed_at || null),
    updated_at: new Date().toISOString()
  };

  if (sb) {
    const { data, error } = await sb
      .from('user_progress')
      .upsert(payload, { onConflict: 'sicil_no,course_id' })
      .select()
      .maybeSingle();

    if (error) {
      showToast('Ders ilerlemesi kaydedilemedi: ' + error.message, true);
      return;
    }
    currentProgress = data || payload;
  } else {
    currentProgress = payload;
  }

  updateLessonActionButtons();
  showToast(autoTriggered ? 'Video tamamlandı, ders kayda geçti.' : 'Ders tamamlandı olarak kaydedildi.');
  }
