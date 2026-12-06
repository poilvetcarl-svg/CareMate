/* =============================================
   VAXAI, Main JavaScript
   ============================================= */

// ===== STATE =====
let currentStep = 1;
let chatHistory = [];
let chatOpen = true;
let assessmentData = {};

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initCounters();
  initSexToggle();
  initNoneCondition();
  initAgeSlider();
  initScrollAnimations();
  initChatbot();
});

// ===== NAVBAR =====
function initNavbar() {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 60);
  });
}

// ===== ANIMATED COUNTERS =====
function initCounters() {
  const counters = document.querySelectorAll('[data-count]');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });
  counters.forEach(c => observer.observe(c));
}

function animateCounter(el) {
  const target = parseInt(el.dataset.count);
  const duration = 1800;
  const step = target / (duration / 16);
  let current = 0;
  const timer = setInterval(() => {
    current += step;
    if (current >= target) { current = target; clearInterval(timer); }
    el.textContent = Math.floor(current).toLocaleString();
  }, 16);
}

// ===== SCROLL ANIMATIONS =====
function initScrollAnimations() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animate-in');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  document.querySelectorAll('.video-card, .feature-img-card, .how-step').forEach(el => observer.observe(el));
}

// ===== SEX TOGGLE (show/hide pregnancy) =====
function initSexToggle() {
  document.querySelectorAll('input[name="sex"]').forEach(input => {
    input.addEventListener('change', () => {
      const pg = document.getElementById('pregnancyGroup');
      if (pg) pg.style.display = input.value === 'female' ? 'block' : 'none';
    });
  });
}

// ===== AGE SLIDER =====
function initAgeSlider() {
  const slider = document.getElementById('ageSlider');
  if (slider) updateAge(slider.value);
}

function updateAge(val) {
  const display = document.getElementById('ageValue');
  if (display) display.textContent = val;
  const slider = document.getElementById('ageSlider');
  if (slider) {
    const pct = ((val - 18) / (100 - 18)) * 100;
    slider.style.background = `linear-gradient(to right, var(--accent) ${pct}%, rgba(255,255,255,0.1) ${pct}%)`;
  }
}

// ===== NONE / NOT SURE CONDITIONS =====
// "None of the above" clears everything else. "Not sure" can sit alongside known conditions
// (someone may know about diabetes but not the rest), but not alongside "None".
function initNoneCondition() {
  initOtherCondition();
  const noneEl = document.getElementById('noneCondition');
  const unsureEl = document.getElementById('unsureCondition');
  if (!noneEl) return;
  noneEl.addEventListener('change', () => {
    if (noneEl.checked) {
      document.querySelectorAll('input[name="conditions"]').forEach(cb => {
        if (cb !== noneEl) cb.checked = false;
      });
    }
  });
  document.querySelectorAll('input[name="conditions"]').forEach(cb => {
    if (cb !== noneEl) {
      cb.addEventListener('change', () => {
        if (cb.checked && noneEl.checked) noneEl.checked = false;
      });
    }
  });
}

// ===== OTHER CONDITION (free text, recognised on the server) =====
function initOtherCondition() {
  const cb = document.getElementById('otherCondition');
  const box = document.getElementById('otherBox');
  const ta = document.getElementById('otherConditionText');
  const out = document.getElementById('otherResult');
  if (!cb || !box || !ta) return;
  const isId = (document.documentElement.lang || 'en') === 'id';
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sync = () => {
    box.classList.toggle('hidden', !cb.checked);
    if (cb.checked) setTimeout(() => ta.focus(), 50);
  };
  cb.addEventListener('change', sync);
  // "None of the above" unticks Other through the shared handler; hide the box then too
  document.getElementById('noneCondition')?.addEventListener('change', () => setTimeout(sync, 0));

  let timer = null, seq = 0;
  const call = async (text, ai) => {
    const r = await fetch('/api/conditions/parse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ai })
    });
    return r.ok ? r.json() : null;
  };
  const render = (d, pending) => {
    // Tick the matching cards so the person sees it counted
    (d.matched || []).forEach(m => {
      const el = document.querySelector(`input[name="conditions"][value="${m.key}"]`);
      if (el && !el.checked) { el.checked = true; el.dispatchEvent(new Event('change')); }
    });
    const chips = [
      ...(d.matched || []).map(m => `<span>${esc(m.label)}</span>`),
      ...(d.pregnant ? [`<span>${isId ? 'Kehamilan' : 'Pregnancy'}</span>`] : []),
      ...(d.noted || []).map(n => `<span class="n">${esc(isId ? n.name_id : n.name)}</span>`),
    ];
    const parts = [];
    if (chips.length) parts.push(`<div class="or-ok"><b>${isId ? 'Dikenali' : 'Recognised'}</b>${chips.join('')}</div>`);
    if ((d.noted || []).length) parts.push(`<div class="or-note">${isId ? 'Yang berwarna ungu dicatat untuk analisis AI dan dokter Anda.' : 'Purple ones are noted for your AI analysis and your doctor.'}</div>`);
    if ((d.unmatched || []).length) parts.push(pending
      ? `<div class="or-wait">${isId ? 'Mengenali' : 'Identifying'} ${d.unmatched.map(esc).join(', ')}...</div>`
      : `<div class="or-note warn">${isId ? 'Tidak kami kenali:' : 'We could not identify:'} ${d.unmatched.map(esc).join(', ')}. ${isId ? 'Periksa ejaannya, atau biarkan untuk dokter Anda.' : 'Check the spelling, or leave it for your doctor.'}</div>`);
    out.innerHTML = parts.join('');
  };
  ta.addEventListener('input', () => {
    clearTimeout(timer);
    const text = ta.value.trim();
    if (!text) { out.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      const my = ++seq;
      try {
        const quick = await call(text, false);           // instant word list
        if (my !== seq || !quick) return;
        render(quick, quick.unmatched.length > 0);
        if (!quick.unmatched.length) return;
        const full = await call(text, true);             // AI names typos and rarer conditions
        if (my !== seq) return;
        render(full || quick, false);
      } catch (e) { /* keep whatever is shown */ }
    }, 600);
  });
}

// ===== STEP NAVIGATION =====
function goToStep(step) {
  // Validate step 1 before advancing
  if (currentStep === 1 && step > 1) {
    const nameVal = document.getElementById('patientNameInput')?.value.trim();
    if (!nameVal) {
      const inp = document.getElementById('patientNameInput');
      inp.style.borderColor = '#ef4444';
      inp.focus();
      inp.placeholder = 'Please enter your name to continue';
      return;
    }
    const sexSelected = document.querySelector('input[name="sex"]:checked');
    if (!sexSelected) {
      const grp = document.getElementById('sexGroup');
      if (grp) {
        grp.style.outline = '2px solid #ef4444';
        grp.style.borderRadius = '12px';
        grp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const hint = document.getElementById('sexHint');
      if (hint) hint.style.display = 'block';
      return;
    }
    // Clear validation styles
    const grp = document.getElementById('sexGroup');
    if (grp) { grp.style.outline = ''; }
    const hint = document.getElementById('sexHint');
    if (hint) hint.style.display = 'none';
    // Save name to localStorage so consultation can use it
    try { localStorage.setItem('patientName', nameVal); } catch(e) {}
  }

  const current = document.getElementById(`step${currentStep}`);
  const next = document.getElementById(`step${step}`);
  if (!next) return;

  current.classList.add('hidden');
  next.classList.remove('hidden');

  document.querySelectorAll('.step').forEach(s => {
    const n = parseInt(s.dataset.step);
    s.classList.remove('active', 'done');
    if (n === step) s.classList.add('active');
    else if (n < step) s.classList.add('done');
  });

  currentStep = step;
  document.getElementById('assessmentForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ===== TRAVEL TOGGLE =====
function toggleTravel(show) {
  const el = document.getElementById('travelRegions');
  if (el) el.classList.toggle('hidden', !show);
}

// ===== FORM DATA COLLECTION =====
function collectFormData() {
  const age = document.getElementById('ageSlider')?.value || 35;
  const sex = document.querySelector('input[name="sex"]:checked')?.value || 'not_specified';
  const pregnant = document.querySelector('input[name="pregnant"]:checked')?.value || 'no';
  const vaccinated = document.querySelector('input[name="vaccinated_recently"]:checked')?.value || 'no';
  const patient_name = document.getElementById('patientNameInput')?.value.trim() || '';

  const conditions = [];
  const conditions_unsure = !!document.getElementById('unsureCondition')?.checked;
  const conditions_other = document.getElementById('otherCondition')?.checked
    ? (document.getElementById('otherConditionText')?.value || '').trim().slice(0, 300) : '';
  document.querySelectorAll('input[name="conditions"]:checked').forEach(cb => {
    if (!['none', 'unsure', 'other'].includes(cb.value)) conditions.push(cb.value);
  });

  const travelRegions = [];
  document.querySelectorAll('input[name="travel_regions"]:checked').forEach(cb => {
    travelRegions.push(cb.value);
  });

  // Persist name so consultation page picks it up
  if (patient_name) {
    try { localStorage.setItem('patientName', patient_name); } catch(e) {}
  }

  const heightEl = document.getElementById('heightInput'), weightEl = document.getElementById('weightInput');
  const height_cm = heightEl && heightEl.value ? parseFloat(heightEl.value) : null;
  const weight_kg = weightEl && weightEl.value ? parseFloat(weightEl.value) : null;
  const mindVals = [1, 2, 3, 4].map(i => document.querySelector(`input[name="phq${i}"]:checked`));
  const mind_answers = mindVals.every(Boolean) ? mindVals.map(el => parseInt(el.value)) : null;
  return { age: parseInt(age), sex, pregnant, vaccinated_recently: vaccinated, conditions, travel_regions: travelRegions, patient_name, height_cm, weight_kg, conditions_unsure, conditions_other, mind_answers };
}

// ===== SUBMIT ASSESSMENT =====
async function submitAssessment() {
  // Mood check: all four or none
  const answered = [1, 2, 3, 4].filter(i => document.querySelector(`input[name="phq${i}"]:checked`)).length;
  const mindHint = document.getElementById('mindHint');
  if (answered > 0 && answered < 4) {
    if (mindHint) { mindHint.style.display = 'block'; mindHint.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    return;
  }
  if (mindHint) mindHint.style.display = 'none';
  const data = collectFormData();
  assessmentData = data;

  const overlay = document.getElementById('loadingOverlay');
  overlay?.classList.remove('hidden');

  try {
    const res = await fetch('/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();

    overlay?.classList.add('hidden');
    renderResults(result);

  } catch (err) {
    overlay?.classList.add('hidden');
    alert('Error getting recommendations. Please check your connection and try again.');
    console.error(err);
  }
}

// ===== RENDER RESULTS =====
function renderResults(result) {
  const section = document.getElementById('resultsSection');
  if (!section) return;
  section.classList.remove('hidden');
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // AI Summary
  const summaryEl = document.getElementById('aiSummaryText');
  if (summaryEl && result.ai_summary) {
    typeText(summaryEl, result.ai_summary);
  }

  // Risk score
  renderRiskScore(result.risk, result);

  // Vaccines
  renderVaccines(result.vaccines);

  // Preventive screenings / health checks
  renderScreenings(result.screenings || []);
  renderMind(result.mind);
  renderBMI(result.bmi);

  // Vaccine count
  const countEl = document.getElementById('vaccineCount');
  if (countEl) countEl.textContent = result.vaccines.length;

  // Save full assessment to localStorage so consultation can reference it
  const patientName = (assessmentData || {}).patient_name || '';
  const assessmentPayload = {
    risk: result.risk,
    vaccines: result.vaccines.map(v => v.name),
    ai_summary: result.ai_summary,
    form: assessmentData || {},
    patient_name: patientName
  };
  try {
    localStorage.setItem('lastAssessment', JSON.stringify(assessmentPayload));
    if (patientName) localStorage.setItem('patientName', patientName);
  } catch(e) {}

  // Inject "Discuss with a Doctor" section above CTA
  renderDoctorOffer(result);

}

// ===== PREVENTIVE SCREENINGS =====
// ===== CORAL LINE ICONS (results section) =====
const ICON_SVG = {
  mind:   '<path d="M12 4a6 6 0 016 6c0 1.5-.5 2.5-1.2 3.6-.6.9-.8 1.6-.8 2.4v2h-8v-2c0-.8-.2-1.5-.8-2.4C6.5 12.5 6 11.5 6 10a6 6 0 016-6z"/><path d="M10 21h4"/>',
  drop:   '<path d="M12 3s6 6 6 10.5a6 6 0 11-12 0C6 9 12 3 12 3z"/>',
  heart:  '<path d="M12 20S4 15 4 9.5A3.5 3.5 0 0112 7a3.5 3.5 0 018 2.5C20 15 12 20 12 20z"/><path d="M6 12h2l1.5-3 2 5 1.5-2H18"/>',
  stetho: '<path d="M6 3v5a4 4 0 008 0V3"/><path d="M10 14v1a5 5 0 0010 0v-1"/><circle cx="19.5" cy="11" r="2"/>',
  ribbon: '<path d="M10 13l-3 8 3-1.5L12 21l2.5-1.5 3 1.5-3-8"/><path d="M9.5 14C7.5 11.5 7 9.5 7 8a5 5 0 0110 0c0 1.5-.5 3.5-2.5 6"/>',
  lungs:  '<path d="M12 3v8"/><path d="M12 9c0 6-1 9-3.5 9C6 18 5 16 5 13c0-2 .6-3.6 1.6-4.6"/><path d="M12 9c0 6 1 9 3.5 9 2.5 0 3.5-2 3.5-5 0-2-.6-3.6-1.6-4.6"/>',
  vial:   '<path d="M9 3h6M10 3v12a2 2 0 004 0V3"/><path d="M10 9.5h4"/>',
  bone:   '<path d="M8 16a2 2 0 11-1.6-3.2A2 2 0 118 9l1-1 6 6-1 1a2 2 0 11-3.4 1.6A2 2 0 018 16z"/><path d="M16 8a2 2 0 111.6-3.2A2 2 0 1116 1"/>',
  eye:    '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="2.5"/>',
  kidney: '<path d="M14 5c-3 0-5 3-5 7s2 7 5 7c1.7 0 3-1.3 3-3 0-1.2-.6-1.8-.6-2.5S17 9.5 17 8.2C17 6.4 15.7 5 14 5z"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  pulse:  '<path d="M3 12h4l2-5 3 10 2.5-5H21"/>',
};
const SCREENING_ICON = {
  blood_pressure: 'stetho', lipid_panel: 'heart', diabetes_screen: 'drop',
  cervical_cancer: 'ribbon', breast_cancer: 'ribbon', colorectal_cancer: 'ribbon',
  mental_health: 'mind', lung_cancer: 'lungs', hepatitis_screen: 'vial', hiv_screen: 'vial',
  osteoporosis: 'bone', prostate: 'stetho', eye_exam_diabetic: 'eye',
  kidney_function: 'kidney', tb_screen: 'lungs', aaa_screen: 'pulse',
};
function coralSvg(shape) {
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#1A9C93" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON_SVG[shape] || ICON_SVG.shield}</svg>`;
}
function screeningIcon(key) { return coralSvg(SCREENING_ICON[key] || 'pulse'); }

function renderBMI(bmi) {
  document.getElementById('bmiCard')?.remove();
  if (!bmi) return;
  const anchorEl = document.getElementById('screeningsSection') || document.getElementById('resultsSection') || document.querySelector('.results-container');
  if (!anchorEl) return;
  const div = document.createElement('div');
  div.id = 'bmiCard';
  div.style.cssText = 'background:#fff;border:1.5px solid rgba(26,156,147,0.18);border-radius:16px;padding:16px 20px;margin:14px 0;display:flex;align-items:center;gap:14px;flex-wrap:wrap';
  div.innerHTML = '<div style="font-size:26px;font-weight:900;color:' + bmi.color + '">' + bmi.value + '</div>' +
    '<div style="flex:1;min-width:200px"><div style="font-size:14px;font-weight:800">BMI · <span style="color:' + bmi.color + '">' + bmi.category + '</span></div>' +
    '<div style="font-size:12px;color:#6B6873;margin-top:2px">' +
    (bmi.elevated ? 'Asian-population cutoffs. See the weight guide for what actually works.' : 'Asian-population cutoffs. Keep it up!') +
    ' <a href="/weight" style="color:#1A9C93;font-weight:700">Weight & BMI guide →</a></div></div>';
  anchorEl.parentNode.insertBefore(div, anchorEl);
}

function renderScreenings(screenings) {
  document.getElementById('screeningsSection')?.remove();
  if (!screenings.length) return;

  // Top 3 are what the user should actually act on; the rest stays one click away
  const top = screenings.slice(0, 3);
  const rest = screenings.slice(3);

  const isId = (document.documentElement.lang || 'en') === 'id';
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const row = (s) => `
    <div class="hc-row">
      <div class="hc-ico">${screeningIcon(s.key)}</div>
      <div style="min-width:0">
        <div><span class="hc-name">${esc(s.name)}</span><span class="hc-freq">${esc(s.frequency)}</span></div>
        <div class="hc-why">${esc(s.why)}</div>
        ${(s.reasons || []).length ? `<div class="hc-you"><b>${isId ? 'Untuk Anda' : 'For you'}</b><span>${esc(s.reasons.join(' '))}</span></div>` : ''}
      </div>
      <a class="hc-book" href="/clinics?book=${encodeURIComponent('check:' + s.key)}">${isId ? 'Pesan' : 'Book'} →</a>
    </div>`;

  const restHtml = rest.length ? `
    <div id="moreScreenings" style="display:none">${rest.map(s => row(s)).join('')}</div>
    <button onclick="toggleMoreScreenings(this)" style="width:100%;padding:12px;background:#F6F4EF;border:none;border-top:1px solid rgba(26,156,147,0.1);font-size:13px;font-weight:700;color:var(--coral-dark,#147C75);cursor:pointer;font-family:inherit">
      Show ${rest.length} more checks ▾
    </button>` : '';

  const html = `
  <div id="screeningsSection" class="vaccines-section" style="margin-top:32px">
    <h3 class="vaccines-title">
      Health Checks for Your Age
      <span class="vaccines-count">${screenings.length}</span>
    </h3>
    <p style="font-size:13.5px;color:#4A4852;margin:-12px 0 16px">${isId ? `Mulai dengan ${top.length} ini, paling penting untuk profil Anda. Pesan langsung di klinik terdekat.` : `Start with these ${top.length}, they matter most for your profile. Book any of them at a clinic near you.`}</p>
    <div style="border:1px solid #E6E2DA;border-radius:16px;overflow:hidden">
      ${top.map(s => row(s)).join('')}
      ${restHtml}
    </div>
  </div>`;

  const vaccinesSection = document.querySelector('.vaccines-section:not(#screeningsSection)');
  if (vaccinesSection) vaccinesSection.insertAdjacentHTML('afterend', html);
}

// ===== MOOD AND ANXIETY (PHQ-4) =====
function renderMind(mind) {
  document.getElementById('mindSection')?.remove();
  if (!mind) return;
  const isId = (document.documentElement.lang || 'en') === 'id';
  const T = (en, id) => isId ? id : en;
  const sub = (score, pos) => {
    const lvl = score >= 5 ? T('High', 'Tinggi') : pos ? T('Elevated', 'Meningkat') : T('Low', 'Rendah');
    const cls = score >= 5 ? 'hi' : pos ? 'mid' : 'ok';
    return `<span class="mind-lvl ${cls}">${lvl}</span><span class="mind-sc">${score}/6</span>`;
  };
  const levelText = {
    normal: T('Normal range', 'Rentang normal'), mild: T('Mild', 'Ringan'),
    moderate: T('Moderate', 'Sedang'), severe: T('Severe', 'Berat'),
  }[mind.level];
  const what = mind.dep_positive && mind.anx_positive ? T('low mood and anxiety', 'suasana hati rendah dan kecemasan')
    : mind.dep_positive ? T('low mood', 'suasana hati rendah') : T('anxiety', 'kecemasan');

  let msg, tips, support = '';
  if (!mind.positive) {
    msg = T('Your answers do not point to significant low mood or anxiety right now. Keep doing what works for you, and take the check again if things change.',
            'Jawaban Anda tidak menunjukkan suasana hati rendah atau kecemasan yang berarti saat ini. Lanjutkan kebiasaan baik Anda, dan ulangi pemeriksaan ini jika keadaan berubah.');
    tips = [
      [T('Protect your sleep', 'Jaga tidur Anda'), T('Aim for 7 to 9 hours at regular times.', 'Usahakan 7 sampai 9 jam pada jam yang teratur.')],
      [T('Keep moving', 'Tetap bergerak'), T('30 minutes of walking most days helps mood and stress.', 'Jalan kaki 30 menit hampir setiap hari membantu suasana hati dan stres.')],
      [T('Stay connected', 'Tetap terhubung'), T('Regular time with people you trust is protective.', 'Waktu rutin bersama orang yang Anda percaya melindungi kesehatan mental.')],
    ];
  } else {
    msg = T(`Your answers point to ${what} over the last two weeks${mind.total >= 6 ? ', at a level where professional support really helps' : ''}. This is common, it is not a weakness, and it responds well to treatment. The most useful next step is to talk to a psychologist, or to your doctor, who can confirm what is going on and agree a plan with you.`,
            `Jawaban Anda menunjukkan ${what} selama dua minggu terakhir${mind.total >= 6 ? ', pada tingkat di mana dukungan profesional sangat membantu' : ''}. Ini umum, bukan tanda kelemahan, dan dapat ditangani dengan baik. Langkah paling berguna adalah berbicara dengan psikolog atau dokter Anda, yang dapat memastikan kondisinya dan menyusun rencana bersama Anda.`);
    tips = [
      [T('Tell someone you trust', 'Ceritakan pada orang yang Anda percaya'), T('A friend, partner or family member. You do not have to carry this alone.', 'Teman, pasangan, atau keluarga. Anda tidak harus menanggungnya sendiri.')],
      [T('Keep a simple routine', 'Jaga rutinitas sederhana'), T('Regular sleep and meal times, and daylight in the morning.', 'Jam tidur dan makan yang teratur, serta paparan sinar matahari pagi.')],
      [T('Move a little every day', 'Bergerak sedikit setiap hari'), T('Even a 20 minute walk measurably lifts mood.', 'Jalan kaki 20 menit pun terbukti memperbaiki suasana hati.')],
      [T('Go easy on alcohol and caffeine', 'Kurangi alkohol dan kafein'), T('Both make anxiety and sleep worse.', 'Keduanya memperburuk kecemasan dan tidur.')],
      [T('Slow your breathing when worry spikes', 'Atur napas saat cemas memuncak'), T('Breathe in for 4, out for 6, for two minutes.', 'Tarik napas 4 hitungan, buang 6 hitungan, selama dua menit.')],
    ];
    support = `
      <div class="mind-sup-title">${T('Get support', 'Dapatkan dukungan')}</div>
      <div class="mind-sup">
        <a class="mind-opt-card primary" href="/clinics?book=${encodeURIComponent('check:mental_health')}">
          <b>${T('Book a psychologist', 'Pesan psikolog')}</b>
          <span>${T('In person at a hospital or clinic near you. The first session is a conversation, nothing more.', 'Tatap muka di rumah sakit atau klinik terdekat. Sesi pertama hanyalah percakapan.')}</span>
          <em>${T('Book', 'Pesan')} →</em>
        </a>
        <a class="mind-opt-card" href="/teleconsultation">
          <b>${T('Talk it through now', 'Bicarakan sekarang')}</b>
          <span>${T('Chat with the CareMate assistant to prepare questions for your appointment.', 'Mengobrol dengan asisten CareMate untuk menyiapkan pertanyaan untuk janji temu Anda.')}</span>
          <em>${T('Open chat', 'Buka chat')} →</em>
        </a>
        <a class="mind-opt-card" href="tel:119">
          <b>Healing119</b>
          <span>${T('Free Ministry of Health mental health line. Call 119, extension 8.', 'Layanan kesehatan jiwa gratis dari Kemenkes. Telepon 119, ekstensi 8.')}</span>
          <em>${T('Call 119', 'Telepon 119')} →</em>
        </a>
      </div>`;
  }

  const html = `
  <div id="mindSection" class="vaccines-section mind-card" style="margin-top:32px">
    <h3 class="vaccines-title">${T('Mood and Anxiety', 'Suasana Hati dan Kecemasan')}<span class="vaccines-count">PHQ-4</span></h3>
    <div class="mind-body">
      <div class="mind-grid">
        <div class="mind-cell"><div class="mind-lab">${T('Low mood', 'Suasana hati rendah')}</div>${sub(mind.mood, mind.dep_positive)}</div>
        <div class="mind-cell"><div class="mind-lab">${T('Anxiety', 'Kecemasan')}</div>${sub(mind.anxiety, mind.anx_positive)}</div>
        <div class="mind-cell"><div class="mind-lab">${T('Overall', 'Keseluruhan')}</div><span class="mind-lvl ${mind.level === 'normal' ? 'ok' : mind.total >= 6 ? 'hi' : 'mid'}">${levelText}</span><span class="mind-sc">${mind.total}/12</span></div>
      </div>
      <p class="mind-msg">${msg}</p>
      ${support}
      ${mind.positive ? `<div class="mind-full" id="mindFull">
        <div><b>${T('Want a clearer picture before you book?', 'Ingin gambaran yang lebih jelas sebelum memesan?')}</b>
        <span>${T('Take the full PHQ-9 and GAD-7 check: 12 more questions, about 2 minutes. Your answers are not saved.', 'Ikuti pemeriksaan lengkap PHQ-9 dan GAD-7: 12 pertanyaan lagi, sekitar 2 menit. Jawaban Anda tidak disimpan.')}</span></div>
        <button type="button" class="mind-full-btn" onclick="startFullCheck()">${T('Take the full check', 'Ikuti pemeriksaan lengkap')}</button>
      </div>` : ''}
      <div class="mind-sup-title">${T('What you can do this week', 'Yang bisa Anda lakukan minggu ini')}</div>
      <ul class="mind-tips">${tips.map(([h, d]) => `<li><b>${h}</b><span>${d}</span></li>`).join('')}</ul>
      <p class="mind-safety"><b>${T('If you are thinking about harming yourself', 'Jika Anda berpikir untuk menyakiti diri sendiri')}</b>, ${T('call 119 ext. 8 or go to the nearest IGD (emergency room) now.', 'telepon 119 ekst. 8 atau segera ke IGD terdekat.')}
        ${T('This check is a screen, not a diagnosis.', 'Pemeriksaan ini adalah skrining, bukan diagnosis.')}</p>
    </div>
  </div>`;
  // Right under the score card, before the vaccines, so it is seen
  const vax = document.querySelector('.vaccines-section:not(#screeningsSection):not(#mindSection)');
  if (vax) vax.insertAdjacentHTML('beforebegin', html);
}

// Full PHQ-9 + GAD-7 follow-up. The first two items of each are the PHQ-4 answers already given.
const FULL_QS = {
  phq: [
    ['Trouble falling or staying asleep, or sleeping too much', 'Sulit tidur atau tetap tertidur, atau tidur terlalu banyak'],
    ['Feeling tired or having little energy', 'Merasa lelah atau kurang bertenaga'],
    ['Poor appetite or overeating', 'Nafsu makan berkurang atau makan berlebihan'],
    ['Feeling bad about yourself, or that you are a failure or have let yourself or your family down', 'Merasa buruk tentang diri sendiri, merasa gagal, atau telah mengecewakan diri sendiri atau keluarga'],
    ['Trouble concentrating on things, such as reading or watching television', 'Sulit berkonsentrasi, misalnya saat membaca atau menonton televisi'],
    ['Moving or speaking so slowly that other people could have noticed, or the opposite: being so fidgety or restless that you move around a lot more than usual', 'Bergerak atau berbicara sangat lambat sehingga orang lain menyadarinya, atau sebaliknya: sangat gelisah sehingga lebih banyak bergerak dari biasanya'],
    ['Thoughts that you would be better off dead, or of hurting yourself in some way', 'Pikiran bahwa lebih baik Anda mati, atau ingin melukai diri sendiri dengan cara apa pun'],
  ],
  gad: [
    ['Worrying too much about different things', 'Terlalu mengkhawatirkan berbagai hal'],
    ['Trouble relaxing', 'Sulit untuk bersantai'],
    ['Being so restless that it is hard to sit still', 'Sangat gelisah sehingga sulit untuk duduk diam'],
    ['Becoming easily annoyed or irritable', 'Mudah merasa kesal atau tersinggung'],
    ['Feeling afraid as if something awful might happen', 'Merasa takut seolah-olah sesuatu yang buruk akan terjadi'],
  ],
};

function startFullCheck() {
  const box = document.getElementById('mindFull');
  if (!box) return;
  const isId = (document.documentElement.lang || 'en') === 'id';
  const T = (en, id) => isId ? id : en;
  const opts = [['Not at all', 'Tidak sama sekali'], ['Several days', 'Beberapa hari'], ['More than half the days', 'Lebih dari separuh waktu'], ['Nearly every day', 'Hampir setiap hari']];
  let n = 0;
  const q = (name, [en, id]) => `
    <fieldset class="mind-q">
      <legend><span class="mind-n">${++n}</span>${T(en, id)}</legend>
      <div class="mind-opts">${opts.map(([oe, oi], v) => `<label class="mind-opt"><input type="radio" name="${name}" value="${v}" /><span>${T(oe, oi)}</span></label>`).join('')}</div>
    </fieldset>`;
  box.classList.add('open');
  box.innerHTML = `
    <div class="mind-full-head"><b>${T('Over the last 2 weeks, how often have you been bothered by:', 'Selama 2 minggu terakhir, seberapa sering Anda terganggu oleh:')}</b></div>
    <div class="mind-qs">
      ${FULL_QS.phq.map((it, i) => q('fphq' + i, it)).join('')}
      ${FULL_QS.gad.map((it, i) => q('fgad' + i, it)).join('')}
    </div>
    <p class="mind-hint" id="fullHint" style="display:none">${T('Please answer every question.', 'Mohon jawab semua pertanyaan.')}</p>
    <button type="button" class="mind-full-btn" onclick="submitFullCheck()">${T('See my result', 'Lihat hasil saya')}</button>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function submitFullCheck() {
  const pick = name => { const el = document.querySelector(`input[name="${name}"]:checked`); return el ? parseInt(el.value) : null; };
  const extraP = FULL_QS.phq.map((_, i) => pick('fphq' + i));
  const extraG = FULL_QS.gad.map((_, i) => pick('fgad' + i));
  if ([...extraP, ...extraG].some(v => v === null)) { document.getElementById('fullHint').style.display = 'block'; return; }
  const m = (assessmentData && assessmentData.mind_answers) || [0, 0, 0, 0];
  const body = { phq9: [m[2], m[3], ...extraP], gad7: [m[0], m[1], ...extraG] };
  try {
    const res = await fetch('/api/mind/full', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error('bad');
    renderFullResult(await res.json());
  } catch (e) {
    document.getElementById('fullHint').textContent = 'Something went wrong. Please try again.';
    document.getElementById('fullHint').style.display = 'block';
  }
}

function renderFullResult(r) {
  const box = document.getElementById('mindFull');
  if (!box) return;
  const isId = (document.documentElement.lang || 'en') === 'id';
  const T = (en, id) => isId ? id : en;
  const LV = {
    minimal: T('Minimal', 'Minimal'), mild: T('Mild', 'Ringan'), moderate: T('Moderate', 'Sedang'),
    moderately_severe: T('Moderately severe', 'Cukup berat'), severe: T('Severe', 'Berat'),
  };
  const cls = l => l === 'minimal' ? 'ok' : l === 'mild' ? 'mid' : 'hi';
  const advice = r.psychiatrist
    ? T('These scores are in the range where a psychiatrist should be involved, alongside a psychologist. Treatment, sometimes including medication, works well. Please book an appointment this week.',
        'Skor ini berada pada rentang di mana psikiater sebaiknya dilibatkan, bersama psikolog. Pengobatan, terkadang termasuk obat, bekerja dengan baik. Mohon buat janji minggu ini.')
    : r.see_soon
    ? T('These scores suggest you would benefit from seeing a psychologist soon, ideally within the next two weeks. Bring this result with you.',
        'Skor ini menunjukkan Anda akan terbantu dengan menemui psikolog segera, idealnya dalam dua minggu ke depan. Bawa hasil ini bersama Anda.')
    : T('These scores are in the mild range. Talking to a psychologist can still help, and the tips below make a real difference. Take this check again in two weeks.',
        'Skor ini berada pada rentang ringan. Berbicara dengan psikolog tetap dapat membantu, dan tips di bawah membuat perbedaan nyata. Ulangi pemeriksaan ini dalam dua minggu.');
  box.classList.add('open');
  box.innerHTML = `
    <div class="mind-full-head"><b>${T('Your full check result', 'Hasil pemeriksaan lengkap Anda')}</b></div>
    <div class="mind-grid two">
      <div class="mind-cell"><div class="mind-lab">${T('Depression (PHQ-9)', 'Depresi (PHQ-9)')}</div><span class="mind-lvl ${cls(r.phq9_level)}">${LV[r.phq9_level]}</span><span class="mind-sc">${r.phq9}/27</span></div>
      <div class="mind-cell"><div class="mind-lab">${T('Anxiety (GAD-7)', 'Kecemasan (GAD-7)')}</div><span class="mind-lvl ${cls(r.gad7_level)}">${LV[r.gad7_level]}</span><span class="mind-sc">${r.gad7}/21</span></div>
    </div>
    <p class="mind-msg">${advice}</p>
    <a class="hc-book mind-book" href="/clinics?book=${encodeURIComponent('check:mental_health')}">${r.psychiatrist ? T('Find a psychiatrist or psychologist', 'Cari psikiater atau psikolog') : T('Find a psychologist', 'Cari psikolog')} →</a>`;
  if (r.self_harm) showCrisis();
}

// Shown at the top of the mood card when someone reports thoughts of self-harm
function showCrisis() {
  document.getElementById('mindCrisis')?.remove();
  const isId = (document.documentElement.lang || 'en') === 'id';
  const T = (en, id) => isId ? id : en;
  const body = document.querySelector('#mindSection .mind-body');
  if (!body) return;
  body.insertAdjacentHTML('afterbegin', `
    <div class="mind-crisis" id="mindCrisis" role="alert">
      <b>${T('Thank you for telling us. You deserve support right now.', 'Terima kasih sudah memberi tahu kami. Anda layak mendapat dukungan sekarang juga.')}</b>
      <p>${T('You said you have had thoughts of being better off dead or of hurting yourself. These thoughts can pass, and help works. Please talk to someone today, and do not stay alone with this.',
             'Anda mengatakan pernah berpikir lebih baik mati atau ingin melukai diri sendiri. Pikiran ini bisa berlalu, dan bantuan itu nyata. Mohon bicara dengan seseorang hari ini, dan jangan menanggungnya sendirian.')}</p>
      <div class="mind-crisis-actions">
        <a href="tel:119">${T('Call 119, ext. 8 (Healing119)', 'Telepon 119, ekst. 8 (Healing119)')}</a>
        <a href="tel:08001500119">${T('JakCare 0800-1500-119 (Jakarta, free, 24h)', 'JakCare 0800-1500-119 (Jakarta, gratis, 24 jam)')}</a>
        <a href="https://www.google.com/maps/search/IGD+terdekat" target="_blank" rel="noopener">${T('Nearest IGD (emergency room)', 'IGD terdekat')}</a>
      </div>
      <p class="mind-crisis-small">${T('If you are in danger right now, go to the nearest IGD or call 119. You can also tell a family member or friend and ask them to stay with you.',
                                     'Jika Anda dalam bahaya sekarang, segera ke IGD terdekat atau telepon 119. Anda juga bisa memberi tahu keluarga atau teman dan meminta mereka menemani Anda.')}</p>
    </div>`);
  document.getElementById('mindCrisis').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function toggleMoreScreenings(btn) {
  const more = document.getElementById('moreScreenings');
  const open = more.style.display !== 'none';
  more.style.display = open ? 'none' : '';
  btn.innerHTML = open ? `Show ${more.children.length} more checks ▾` : 'Show less ▴';
}

// ===== DOCTOR OFFER (shown after results) =====
function renderDoctorOffer(result) {
  // Remove any existing offer
  document.getElementById('doctorOfferSection')?.remove();

  const vaccineList = result.vaccines.slice(0, 4).map(v => v.name).join(', ');
  const riskLevel   = result.risk.level;

  const html = `
  <div id="doctorOfferSection" style="
    margin: 32px 0;
    background: linear-gradient(135deg, rgba(94,87,184,0.08), rgba(59,130,246,0.05));
    border: 1px solid rgba(94,87,184,0.2);
    border-radius: 20px;
    padding: 28px;
  ">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
      <span style="font-size:22px"><i class="ti ti-microphone" style="color:var(--accent)"></i></span>
      <h3 style="font-size:19px;font-weight:800;color:#1e293b;margin:0">Talk Through Your Results with an AI Assistant</h3>
    </div>
    <p style="font-size:14px;color:#64748b;margin:0 0 22px;line-height:1.6">
      Your AI prevention assistant already knows your <strong>${riskLevel}</strong> profile and
      your ${result.vaccines.length} recommended vaccines.
      Start a live video conversation, no need to repeat yourself. Educational guidance, never a diagnosis.
    </p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${renderOfferDoctorCard(1, 'Budi · AI Assistant', 'Everyday prevention & infections', 'male')}
      ${renderOfferDoctorCard(2, 'Sari · AI Assistant', 'Vaccines & screenings', 'female')}
    </div>
  </div>`;

  const anchor = document.getElementById('screeningsSection') || document.querySelector('.vaccines-section');
  if (anchor) {
    anchor.insertAdjacentHTML('afterend', html);
  }
}

function renderOfferDoctorCard(id, name, specialty, gender) {
  const videoUrl = gender === 'male'
    ? 'https://cdn.replica.tavus.io/39476/8558b349.mp4'
    : 'https://cdn.replica.tavus.io/20310/f5d5455f_normalized.mp4';
  return `
    <div style="
      background:#fff;border:1px solid rgba(94,87,184,0.15);border-radius:16px;
      padding:16px;display:flex;flex-direction:column;gap:12px;
      box-shadow:0 2px 12px rgba(94,87,184,0.06);
    ">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:56px;height:56px;border-radius:50%;overflow:hidden;flex-shrink:0;border:2px solid rgba(94,87,184,0.2)">
          <video autoplay muted loop playsinline style="width:100%;height:100%;object-fit:cover;object-position:top">
            <source src="${videoUrl}" type="video/mp4">
          </video>
        </div>
        <div>
          <div style="font-size:14px;font-weight:700;color:#1e293b">${name}</div>
          <div style="font-size:11px;color:#5E57B8;font-weight:600;margin-top:2px">${specialty}</div>
          <div style="display:flex;align-items:center;gap:4px;margin-top:4px">
            <span style="width:7px;height:7px;border-radius:50%;background:#10b981;display:inline-block"></span>
            <span style="font-size:11px;color:#10b981;font-weight:600">Available Now</span>
          </div>
        </div>
      </div>
      <a href="/consultation/${id}" onclick="saveContextAndGo(event,${id})"
         style="display:block;background:linear-gradient(135deg,#5E57B8,#1A9C93);color:#fff;
                text-align:center;padding:10px 14px;border-radius:10px;text-decoration:none;
                font-size:13px;font-weight:700;transition:opacity .2s"
         onmouseover="this.style.opacity='.88'" onmouseout="this.style.opacity='1'">
        <i class="ti ti-video"></i> Discuss My Results
      </a>
    </div>`;
}

function saveContextAndGo(event, doctorId) {
  // Assessment is already saved, just let the link navigate naturally
  // (localStorage was set in renderResults)
}

// ===== TYPING EFFECT =====
function typeText(el, text, speed = 18) {
  el.textContent = '';
  let i = 0;
  const timer = setInterval(() => {
    el.textContent += text[i];
    i++;
    if (i >= text.length) clearInterval(timer);
  }, speed);
}

// ===== RISK SCORE =====
function renderRiskScore(risk, result) {
  result = result || {};
  // Positive framing: Prevention Score, higher = better protected
  const pScore = risk.prevention_score ?? (100 - risk.percentage);
  const isId = (document.documentElement.lang || 'en') === 'id';
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

  // Same bands as the server: 63+ good, 36+ fair
  const tone = pScore >= 63 ? 'good' : pScore >= 36 ? 'fair' : 'low';
  const T = isId
    ? { good: 'Baik', fair: 'Cukup', low: 'Perlu perhatian' }
    : { good: 'Good', fair: 'Fair', low: 'Needs attention' };
  const card = document.querySelector('.ps-card');
  if (card) card.dataset.tone = tone;
  set('riskBadge', T[tone]);

  // Which factors can change, and how many score points removing them would add (same math as app.py)
  const improvable = [/vaccin/i, /overdue/i, /smoking/i, /obesity/i, /travel/i, /not confirmed/i];
  const factors = (risk.factors || []).map(f => ({ ...f, act: improvable.some(re => re.test(f.factor)) }));
  const raw = factors.reduce((a, f) => a + (f.points || 0), 0);
  const rawFixed = factors.filter(f => !f.act).reduce((a, f) => a + (f.points || 0), 0);
  const pct = n => Math.min(100, Math.floor(n / 18 * 100));
  const gain = Math.max(0, pct(raw) - pct(rawFixed));

  const headline = isId
    ? (tone === 'good' ? (gain ? 'Anda terlindungi dengan baik. Masih ada langkah untuk menaikkan skor.' : 'Anda terlindungi dengan baik.')
      : tone === 'fair' ? 'Perlindungan Anda cukup, dengan beberapa celah.' : 'Beberapa perlindungan penting perlu segera dilengkapi.')
    : (tone === 'good' ? (gain ? 'You are well protected. A few steps would lift your score.' : 'You are well protected.')
      : tone === 'fair' ? 'You are partly protected, with some gaps to close.' : 'Some important protection is missing.');
  set('psHeadline', headline);

  // Header meta
  const ageF = factors.find(f => /^Age\b/i.test(f.factor) && !/\+|chronic/i.test(f.factor));
  set('psProfile', (isId ? 'Dewasa' : 'Adult') + (ageF ? ', ' + ageF.factor.replace(/^Age\s*/i, '') : ''));
  set('psDate', new Date().toLocaleDateString(isId ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));

  // Stats
  const vax = result.vaccines || [], scr = result.screenings || [];
  set('psVax', vax.length);
  set('psScr', scr.length);
  set('psGain', gain ? '+' + gain : '0');

  const scoreEl = document.getElementById('riskScore');
  if (scoreEl) animateNumber(scoreEl, pScore, 1200);

  // Ring: 270 degree arc, circumference of r=52 is 326.7
  const arc = document.getElementById('gaugeArc');
  if (arc) {
    const span = 245;
    arc.style.strokeDasharray = `0 327`;
    setTimeout(() => { arc.style.strokeDasharray = `${Math.max(1, span * pScore / 100)} 327`; }, 200);
  }

  // Findings table: no emoji, no point numbers; impact shown as 1 to 3 bars
  const tbody = document.getElementById('riskFactorsList');
  if (tbody) {
    const rows = [...factors].sort((a, b) => (b.act - a.act) || (b.points - a.points));
    tbody.innerHTML = rows.map(f => {
      const isMood = /^Mood and anxiety/i.test(f.factor);
      const mt = (result && result.mind) ? result.mind.total : 0;
      const lvl = isMood ? (mt >= 9 ? 3 : mt >= 6 ? 2 : 1)
        : f.points >= 4 ? 3 : f.points >= 2 ? 2 : f.points >= 1 ? 1 : 0;
      const bars = [1, 2, 3].map(i => `<i class="${i <= lvl ? 'on' : ''}"></i>`).join('');
      const note = /^Also reported/i.test(f.factor);
      const chip = isMood
        ? `<a class="ps-chip note ps-chip-link" href="#mindSection" onclick="event.preventDefault();document.getElementById('mindSection')?.scrollIntoView({behavior:'smooth',block:'start'})">${isId ? 'Lihat saran' : 'See advice'} ↓</a>`
        : note
        ? `<span class="ps-chip note">${isId ? 'Bahas dengan dokter' : 'Discuss with a doctor'}</span>`
        : f.act
        ? `<span class="ps-chip act">${isId ? 'Bisa ditingkatkan' : 'Can improve'}</span>`
        : `<span class="ps-chip">${isId ? 'Tetap' : 'Fixed'}</span>`;
      return `<tr><td>${esc(f.factor)}</td><td>${chip}</td><td><span class="ps-imp" aria-label="${lvl} of 3">${bars}</span></td></tr>`;
    }).join('') || `<tr><td colspan="3">${isId ? 'Tidak ada faktor risiko utama' : 'No major risk factors'}</td></tr>`;
  }

  // Recommended next: top vaccines, then the top screening
  const recs = document.getElementById('psRecs');
  if (recs) {
    const moodPos = !!(result && result.mind && result.mind.positive);
    const items = [
      ...(moodPos ? [{ name: isId ? 'Bicara dengan psikolog' : 'Talk to a psychologist',
        why: isId ? 'Jawaban Anda tentang suasana hati dan kecemasan menyarankan konsultasi. Lihat saran di bawah.'
                  : 'Your mood and anxiety answers suggest a consultation. See the advice below.' }] : []),
      ...vax.slice(0, moodPos ? 1 : 2).map(v => ({ name: v.name, why: (v.reasons || [])[0] || '' })),
      ...scr.slice(0, 1).map(s => ({ name: s.name, why: (s.reasons || [])[0] || s.frequency || '' })),
    ];
    recs.innerHTML = items.map(it => `<li><b>${esc(it.name)}</b>${it.why ? `<span>${esc(it.why)}</span>` : ''}</li>`).join('')
      || `<li><b>${isId ? 'Tidak ada yang mendesak' : 'Nothing urgent'}</b><span>${isId ? 'Ulangi penilaian setiap tahun.' : 'Reassess once a year.'}</span></li>`;
  }

  set('riskAdvice', risk.advice || '');
}

function animateNumber(el, target, duration) {
  let start = 0;
  const step = target / (duration / 16);
  const timer = setInterval(() => {
    start += step;
    if (start >= target) { start = target; clearInterval(timer); }
    el.textContent = Math.round(start);
  }, 16);
}

// ===== RENDER VACCINES =====
function renderVaccines(vaccines) {
  const grid = document.getElementById('vaccinesGrid');
  if (!grid) return;
  grid.innerHTML = '';

  const priority   = vaccines.filter(v => v.priority === 'high');
  const others     = vaccines.filter(v => v.priority !== 'high');

  function buildRows(list) {
    return list.map((v, i) => {
      const isCondBased   = Object.keys(v.clinical_details || {}).length > 0;
      // Influenza is high priority (PAPDI annual) but label differs from condition-based high-risk vaccines
      const priorityLabel = v.key === 'influenza' ? 'Annual Priority'
        : { high: 'High Risk', routine: 'Routine', recommended: 'Recommended', catch_up: 'Catch-up', travel: 'Travel' }[v.priority] || v.priority;
      const priorityClass = { high: 'vr-badge-high', routine: 'vr-badge-routine', recommended: 'vr-badge-rec', catch_up: 'vr-badge-catchup', travel: 'vr-badge-travel' }[v.priority] || 'vr-badge-rec';

      const primaryReason = isCondBased
        ? v.reasons.find(r => r.toLowerCase().includes('papdi') || r.toLowerCase().includes('due to') || r.toLowerCase().includes('condition')) || v.reasons[0]
        : v.reasons[0] || '';

      // Expanded clinical panel (hidden by default)
      const expandId = `vr-expand-${v.key}-${i}`;

      const clinicalHtml = Object.entries(v.clinical_details || {}).map(([cond, cd]) => {
        const condLabel = cond.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        return `
          <div class="vc-interaction">
            <div class="vc-interaction-label">⇌ HOW YOUR CONDITION AND THIS DISEASE INTERACT</div>
            <div class="vc-interaction-grid">
              <div class="vc-int-col">
                <div class="vc-int-col-header">${condLabel}</div>
                <div class="vc-int-col-text">${cd.condition_causes}</div>
              </div>
              <div class="vc-int-arrow">
                <div class="vc-int-arrow-icon">⇌</div>
                <div class="vc-int-arrow-label">TWO-WAY<br>LINK</div>
              </div>
              <div class="vc-int-col vc-int-col-right">
                <div class="vc-int-col-header">Disease Risk</div>
                <div class="vc-int-col-text">${cd.disease_worsens}</div>
              </div>
            </div>
            <div class="vc-plain-language"><i class="ti ti-message-circle" style="color:var(--accent)"></i> <em>In plain language:</em> ${cd.plain_language}</div>
          </div>
          <div class="vc-risk-block">
            <div class="vc-risk-label"><i class="ti ti-alert-triangle" style="color:var(--accent)"></i> If Not Vaccinated, What's The Risk?</div>
            <div class="vc-risk-text">${cd.if_not_vaccinated}</div>
          </div>
          <div class="vc-why-block">
            <div class="vc-why-label">+ Why Prioritise Now?</div>
            <div class="vc-why-text">${cd.why_now}</div>
          </div>
        `;
      }).join('');

      const reasonsHtml = !isCondBased && v.reasons.length > 0
        ? `<div class="vr-expand-reasons">${v.reasons.map(r => `<div class="vr-reason-item"><i class="ti ti-check" style="color:var(--accent)"></i> ${r}</div>`).join('')}</div>`
        : '';

      const sourcesHtml = v.sources && v.sources.length > 0
        ? `<div class="vc-footer" style="margin-top:12px">${v.sources.map(s => `<span class="source-tag">${s}</span>`).join('')}</div>`
        : '';

      const hasExpand = isCondBased || v.reasons.length > 0;

      return `
        <div class="vr-row" id="vr-row-${v.key}-${i}" style="animation-delay:${i * 0.05}s">
          <div class="vr-row-main" onclick="toggleVrExpand('${expandId}', this)">
            <div class="vr-icon-wrap">${coralSvg('shield')}</div>
            <div class="vr-row-content">
              <div class="vr-name-line">
                <span class="vr-name">${v.name}</span>
                ${isCondBased ? '<span class="vr-cond-badge">Condition-based</span>' : ''}
              </div>
              <div class="vr-subtitle">${primaryReason}</div>
            </div>
            <div class="vr-row-right">
              <span class="vr-badge ${priorityClass}">● ${priorityLabel}</span>
              ${hasExpand ? `<button class="vr-expand-btn" aria-label="Expand">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
              </button>` : ''}
            </div>
          </div>
          <div class="vr-expand-panel" id="${expandId}">
            <div class="vr-expand-inner">
              <div class="vr-schedule-chip"><i class="ti ti-calendar"></i> ${v.schedule}</div>
              ${clinicalHtml}
              ${reasonsHtml}
              ${sourcesHtml}
              <button class="vr-detail-btn" onclick="showVaccineModal(window.__vrVaccineMap['${v.key}'])">Full details →</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Store vaccines for modal access (keyed by vaccine key)
  window.__vrVaccines = vaccines;
  window.__vrVaccineMap = {};
  vaccines.forEach(v => { window.__vrVaccineMap[v.key] = v; });

  if (priority.length > 0) {
    const section = document.createElement('div');
    section.className = 'vr-section';
    section.innerHTML = `
      <div class="vr-section-header vr-section-priority">
        <span class="vr-section-dot vr-dot-priority"></span>
        VACCINES TO PRIORITISE NOW
        <span class="vr-section-count">${priority.length}</span>
      </div>
      <div class="vr-rows">${buildRows(priority)}</div>
    `;
    grid.appendChild(section);
  }

  if (others.length > 0) {
    // Collapsed by default, most people only need to act on the priority list
    const section = document.createElement('div');
    section.className = 'vr-section';
    section.innerHTML = `
      <div class="vr-section-header vr-section-other" style="cursor:pointer;border-radius:10px"
           onclick="toggleOtherVaccines(this)">
        <span class="vr-section-dot vr-dot-other"></span>
        OTHER RECOMMENDED VACCINES
        <span class="vr-section-count">${others.length}</span>
        <svg class="vr-other-arrow" style="margin-left:8px;transition:transform .25s" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M6 9l6 6 6-6"/></svg>
      </div>
      <div class="vr-rows" style="display:none">${buildRows(others)}</div>
    `;
    grid.appendChild(section);
  }
}

function toggleOtherVaccines(header) {
  const rows = header.nextElementSibling;
  const arrow = header.querySelector('.vr-other-arrow');
  const open = rows.style.display !== 'none';
  rows.style.display = open ? 'none' : '';
  header.style.borderRadius = open ? '10px' : '10px 10px 0 0';
  if (arrow) arrow.style.transform = open ? '' : 'rotate(180deg)';
}

function toggleVrExpand(expandId, rowMain) {
  const panel = document.getElementById(expandId);
  if (!panel) return;
  const isOpen = panel.classList.contains('open');
  panel.classList.toggle('open', !isOpen);
  const btn = rowMain.querySelector('.vr-expand-btn');
  if (btn) btn.classList.toggle('rotated', !isOpen);
}

// ===== VACCINE MODAL =====
function showVaccineModal(vaccine) {
  const modal = document.getElementById('vaccineModal');
  const content = document.getElementById('modalContent');
  if (!modal || !content) return;

  const relHtml = Object.keys(vaccine.disease_relations).length > 0
    ? `<div style="margin-top:20px">
        <h4 style="font-size:14px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:12px"><i class="ti ti-alert-triangle" style="color:var(--accent)"></i> Your Condition Connections</h4>
        ${Object.entries(vaccine.disease_relations).map(([cond, explanation]) => `
          <div style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.2);border-radius:12px;padding:14px;margin-bottom:10px">
            <div style="font-size:12px;font-weight:700;color:#f87171;text-transform:uppercase;margin-bottom:6px">${cond.replace(/_/g,' ')}</div>
            <div style="font-size:13px;color:var(--text-secondary);line-height:1.7">${explanation}</div>
          </div>
        `).join('')}
      </div>`
    : '';

  content.innerHTML = `
    <img src="${vaccine.image}" alt="${vaccine.name}" style="width:100%;height:180px;object-fit:cover;border-radius:14px;margin-bottom:20px" onerror="this.style.display='none'" />
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px">
      <div style="width:52px;height:52px;border-radius:14px;background:${vaccine.color}22;display:flex;align-items:center;justify-content:center;font-size:26px;flex-shrink:0">${vaccine.icon}</div>
      <div>
        <h2 style="font-size:22px;font-weight:800">${vaccine.name}</h2>
        <span class="vaccine-priority priority-${vaccine.priority}" style="margin-top:4px;display:inline-block">${vaccine.priority}</span>
      </div>
    </div>
    <p style="font-size:15px;color:var(--text-secondary);line-height:1.7;margin-bottom:16px">${vaccine.description}</p>
    <div style="background:rgba(94,87,184,0.1);border:1px solid rgba(94,87,184,0.2);border-radius:12px;padding:14px;margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;color:#B9B4F0;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px"><i class="ti ti-calendar" style="color:var(--accent)"></i> Schedule</div>
      <div style="font-size:14px">${vaccine.schedule}</div>
    </div>
    <div style="margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:10px">Why it's recommended for you</div>
      ${vaccine.reasons.map(r => `<div style="display:flex;gap:8px;font-size:13px;color:var(--text-secondary);margin-bottom:6px"><span style="color:var(--accent)"><i class="ti ti-check"></i></span>${r}</div>`).join('')}
    </div>
    ${relHtml}
    ${vaccine.sources && vaccine.sources.length > 0 ? `
    <div class="vaccine-sources" style="margin-top:20px">
      <div style="font-size:11px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px"><i class="ti ti-book" style="color:var(--accent)"></i> Sources</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">
        ${vaccine.sources.map(s => `<span class="source-tag">${s}</span>`).join('')}
      </div>
    </div>` : ''}
    <a href="/teleconsultation" target="_blank" class="btn-primary" style="width:100%;justify-content:center;margin-top:16px;display:flex">Book Vaccination Consultation →</a>
  `;

  modal.classList.remove('hidden');
}

function showRelationDetail(vaccineKey, condition) {
  // This is handled by the card click handler for now
}

function closeModal() {
  document.getElementById('vaccineModal')?.classList.add('hidden');
}

// ===== RESET =====
function resetAssessment() {
  document.getElementById('resultsSection')?.classList.add('hidden');
  goToStep(1);
  document.getElementById('assessment')?.scrollIntoView({ behavior: 'smooth' });
}

// ===== SCROLL TO ASSESSMENT =====
function scrollToAssessment() {
  document.getElementById('assessment')?.scrollIntoView({ behavior: 'smooth' });
}

// ===== CHATBOT =====
function initChatbot() {
  const widget = document.getElementById('chatbotWidget');
  if (!widget) return;
  // Start collapsed everywhere, the assistant shouldn't cover page content uninvited
  widget.classList.add('collapsed');
  chatOpen = false;
}

function toggleChat() {
  const widget = document.getElementById('chatbotWidget');
  chatOpen = !chatOpen;
  widget?.classList.toggle('collapsed', !chatOpen);
}

async function sendMessage() {
  const input = document.getElementById('chatInput');
  if (!input) return;
  const msg = input.value.trim();
  if (!msg) return;

  input.value = '';
  input.disabled = true;
  appendMessage('user', msg);
  chatHistory.push({ role: 'user', content: msg });

  const thinking = appendThinking();

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg, history: chatHistory })
    });
    const data = await res.json();
    thinking.remove();

    if (data.error) {
      appendMessage('bot', data.reply, 'error');
    } else {
      appendMessage('bot', data.reply);
      chatHistory.push({ role: 'assistant', content: data.reply });
    }
  } catch {
    thinking.remove();
    appendMessage('bot', 'Connection error, please check your internet and try again.');
  } finally {
    input.disabled = false;
    input.focus();
  }
}

function sendSuggestion(text) {
  const input = document.getElementById('chatInput');
  if (input) { input.value = text; sendMessage(); }
  document.querySelector('.chat-suggestions')?.remove();
}

function appendMessage(role, text, type) {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  const div = document.createElement('div');
  div.className = `chat-message ${role}`;
  const errorStyle = type === 'error' ? 'style="background:rgba(239,68,68,0.1);border-color:rgba(239,68,68,0.3);color:#fca5a5"' : '';
  div.innerHTML = `<div class="chat-bubble" ${errorStyle}>${escapeHtml(text)}</div>`;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function appendThinking() {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-message bot';
  div.innerHTML = '<div class="chat-bubble chat-thinking"><span></span><span></span><span></span></div>';
  container?.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function escapeHtml(text) {
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
}

// ===== VIDEO MODAL (YouTube embed) =====
function openVideoModal(youtubeId, title) {
  const modal = document.getElementById('videoModal');
  const iframe = document.getElementById('videoIframe');
  const titleEl = document.getElementById('videoModalTitle');
  if (!modal || !iframe) return;
  titleEl.textContent = title;
  iframe.src = `https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0&modestbranding=1`;
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeVideoModal() {
  const modal = document.getElementById('videoModal');
  const iframe = document.getElementById('videoIframe');
  if (!modal) return;
  iframe.src = '';
  modal.classList.add('hidden');
  document.body.style.overflow = '';
}

// Keep old name as alias for any remaining calls
function playVideo(card, url) { /* replaced by openVideoModal */ }

// ===== KEYBOARD SHORTCUTS =====
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal();
    closeVideoModal();
    document.getElementById('bookingModal')?.classList.add('hidden');
  }
});
