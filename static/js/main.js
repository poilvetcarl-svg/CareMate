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
  document.querySelectorAll('input[name="conditions"]:checked').forEach(cb => {
    if (cb.value !== 'none' && cb.value !== 'unsure') conditions.push(cb.value);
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
  return { age: parseInt(age), sex, pregnant, vaccinated_recently: vaccinated, conditions, travel_regions: travelRegions, patient_name, height_cm, weight_kg, conditions_unsure };
}

// ===== SUBMIT ASSESSMENT =====
async function submitAssessment() {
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

  // Shareable score card + WhatsApp share
  renderShareCard(result);
}

// ===== SHAREABLE PREVENTION SCORE CARD =====
function shareCardStrings() {
  const id = (document.documentElement.lang || 'en') === 'id';
  return {
    title:    id ? 'Bagikan skor Anda' : 'Share your score',
    sub:      id ? 'Ajak orang yang Anda sayangi mengetahui skor mereka juga.' : 'Help someone you care about learn theirs too.',
    myScore:  id ? 'Skor Pencegahan Saya' : 'My Prevention Score',
    tagline:  id ? 'Kamu sudah tahu skormu?' : 'Do you know yours?',
    cta:      id ? '60 detik, gratis · mycaremate.me' : '60 seconds, free · mycaremate.me',
    waBtn:    id ? 'Bagikan di WhatsApp' : 'Share on WhatsApp',
    imgBtn:   id ? 'Bagikan gambar' : 'Share the image',
    dlBtn:    id ? 'Unduh kartu' : 'Download card',
    waText: s => id
      ? `Skor Pencegahan saya ${s}/100 di CareMate. Kamu sudah tahu skormu? 60 detik, gratis: https://mycaremate.me`
      : `My Prevention Score is ${s}/100 on CareMate. Do you know yours? It takes 60 seconds, free: https://mycaremate.me`,
  };
}

function drawScoreCard(score) {
  const S = shareCardStrings();
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1080;
  const x = c.getContext('2d');

  const bg = x.createLinearGradient(0, 0, 1080, 1080);
  bg.addColorStop(0, '#1A9C93'); bg.addColorStop(1, '#F2A07B');
  x.fillStyle = bg; x.fillRect(0, 0, 1080, 1080);

  // inner card
  x.fillStyle = '#F6F4EF';
  x.beginPath(); x.roundRect(70, 70, 940, 940, 48); x.fill();

  x.font = '900 64px "Inter Tight", Arial, sans-serif';
  const wc = x.measureText('Care').width, wm = x.measureText('Mate').width;
  const sx = 540 - (wc + wm) / 2;
  x.textAlign = 'left';
  x.fillStyle = '#16151A'; x.fillText('Care', sx, 195);
  x.fillStyle = '#1A9C93'; x.fillText('Mate', sx + wc, 195);
  x.textAlign = 'center';

  x.fillStyle = '#6B6873';
  x.font = '700 40px "Inter Tight", Arial, sans-serif';
  x.fillText(S.myScore, 540, 300);

  // score ring
  const cx = 540, cy = 560, r = 190;
  x.lineWidth = 42; x.lineCap = 'round';
  x.strokeStyle = 'rgba(26,156,147,0.15)';
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
  const ringColor = score >= 70 ? '#2ED573' : (score >= 45 ? '#F2A07B' : '#E5484D');
  x.strokeStyle = ringColor;
  x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(score, 100) / 100); x.stroke();

  x.fillStyle = '#16151A';
  x.font = '900 190px "Inter Tight", Arial, sans-serif';
  x.fillText(String(score), cx, cy + 55);
  x.fillStyle = '#6B6873';
  x.font = '700 44px "Inter Tight", Arial, sans-serif';
  x.fillText('/100', cx, cy + 125);

  x.fillStyle = '#16151A';
  x.font = '800 52px "Inter Tight", Arial, sans-serif';
  x.fillText(S.tagline, 540, 870);
  x.fillStyle = '#1A9C93';
  x.font = '700 36px "Inter Tight", Arial, sans-serif';
  x.fillText(S.cta, 540, 935);
  return c;
}

function renderShareCard(result) {
  document.getElementById('shareCardSection')?.remove();
  const risk = result.risk || {};
  const score = Math.round(risk.prevention_score ?? (100 - (risk.percentage ?? 50)));
  const S = shareCardStrings();

  const anchor = document.getElementById('doctorOfferSection') ||
                 document.getElementById('screeningsSection') ||
                 document.querySelector('.vaccines-section');
  if (!anchor) return;

  const canvas = drawScoreCard(score);
  const wa = 'https://wa.me/?text=' + encodeURIComponent(S.waText(score));
  const track = name => { try {
    navigator.sendBeacon
      ? navigator.sendBeacon('/api/track', new Blob([JSON.stringify({name})], {type: 'application/json'}))
      : fetch('/api/track', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name}), keepalive: true});
  } catch (e) {} };

  const el = document.createElement('div');
  el.id = 'shareCardSection';
  el.style.cssText = 'margin:32px 0;background:#fff;border:1px solid rgba(26,156,147,0.2);border-radius:20px;padding:26px;text-align:center';
  el.innerHTML = `
    <h3 style="font-size:19px;font-weight:800;color:#1e293b;margin:0 0 4px">${S.title}</h3>
    <p style="font-size:13.5px;color:#64748b;margin:0 0 18px">${S.sub}</p>
    <div id="shareCardPreview" style="max-width:290px;margin:0 auto 18px;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px -16px rgba(22,21,26,.45)"></div>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
      <a href="${wa}" target="_blank" rel="noopener" id="shareWaBtn" style="display:inline-flex;align-items:center;gap:8px;background:#25D366;color:#fff;font-weight:800;font-size:14px;padding:12px 22px;border-radius:12px;text-decoration:none"><i class="ti ti-brand-whatsapp"></i> ${S.waBtn}</a>
      <button id="shareImgBtn" style="display:none;align-items:center;gap:8px;background:#1A9C93;color:#fff;font-weight:800;font-size:14px;padding:12px 22px;border-radius:12px;border:none;cursor:pointer"><i class="ti ti-share"></i> ${S.imgBtn}</button>
      <button id="shareDlBtn" style="display:inline-flex;align-items:center;gap:8px;background:#fff;color:#1A9C93;border:1.5px solid #1A9C93;font-weight:800;font-size:14px;padding:12px 22px;border-radius:12px;cursor:pointer"><i class="ti ti-download"></i> ${S.dlBtn}</button>
    </div>`;
  anchor.insertAdjacentElement('afterend', el);

  canvas.style.cssText = 'width:100%;display:block';
  document.getElementById('shareCardPreview').appendChild(canvas);
  document.getElementById('shareWaBtn').addEventListener('click', () => track('share_wa'));

  canvas.toBlob(blob => {
    if (!blob) return;
    const file = new File([blob], 'my-prevention-score.png', { type: 'image/png' });
    const dl = document.getElementById('shareDlBtn');
    dl.onclick = () => {
      track('share_download');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'my-prevention-score.png'; a.click();
    };
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      const btn = document.getElementById('shareImgBtn');
      btn.style.display = 'inline-flex';
      btn.onclick = () => { track('share_native'); navigator.share({ files: [file], text: S.waText(score) }).catch(() => {}); };
    }
  }, 'image/png');
}

// ===== PREVENTIVE SCREENINGS =====
// ===== CORAL LINE ICONS (results section) =====
const ICON_SVG = {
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
  lung_cancer: 'lungs', hepatitis_screen: 'vial', hiv_screen: 'vial',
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

  const row = (s, highlight) => `
    <div style="display:flex;align-items:flex-start;gap:12px;padding:${highlight ? '14px 16px' : '11px 16px'};border-bottom:1px solid rgba(26,156,147,0.1);background:white">
      <div style="width:36px;height:36px;border-radius:10px;background:#F6F4EF;border:1px solid rgba(26,156,147,0.12);display:flex;align-items:center;justify-content:center;flex-shrink:0">${screeningIcon(s.key)}</div>
      <div style="flex:1;min-width:0">
        <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap">
          <span style="font-size:14px;font-weight:700;color:#16151A">${s.name}</span>
          <span style="font-size:11px;color:#6B6873">${s.frequency}</span>
        </div>
        <div style="font-size:12px;color:#4A4852;line-height:1.5;margin-top:2px">${s.why}</div>
      </div>
    </div>`;

  const restHtml = rest.length ? `
    <div id="moreScreenings" style="display:none">${rest.map(s => row(s, false)).join('')}</div>
    <button onclick="toggleMoreScreenings(this)" style="width:100%;padding:12px;background:#F6F4EF;border:none;border-top:1px solid rgba(26,156,147,0.1);font-size:13px;font-weight:700;color:var(--coral-dark,#147C75);cursor:pointer;font-family:inherit">
      Show ${rest.length} more checks ▾
    </button>` : '';

  const html = `
  <div id="screeningsSection" class="vaccines-section" style="margin-top:32px">
    <h3 class="vaccines-title">
      Health Checks for Your Age
      <span class="vaccines-count">${screenings.length}</span>
    </h3>
    <p style="font-size:13px;color:#4A4852;margin:-12px 0 16px">Start with these ${top.length}, they matter most for your profile.</p>
    <div style="border:1px solid rgba(26,156,147,0.12);border-radius:14px;overflow:hidden">
      ${top.map(s => row(s, true)).join('')}
      ${restHtml}
    </div>
  </div>`;

  const vaccinesSection = document.querySelector('.vaccines-section:not(#screeningsSection)');
  if (vaccinesSection) vaccinesSection.insertAdjacentHTML('afterend', html);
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
      const lvl = f.points >= 4 ? 3 : f.points >= 2 ? 2 : f.points >= 1 ? 1 : 0;
      const bars = [1, 2, 3].map(i => `<i class="${i <= lvl ? 'on' : ''}"></i>`).join('');
      const chip = f.act
        ? `<span class="ps-chip act">${isId ? 'Bisa ditingkatkan' : 'Can improve'}</span>`
        : `<span class="ps-chip">${isId ? 'Tetap' : 'Fixed'}</span>`;
      return `<tr><td>${esc(f.factor)}</td><td>${chip}</td><td><span class="ps-imp" aria-label="${lvl} of 3">${bars}</span></td></tr>`;
    }).join('') || `<tr><td colspan="3">${isId ? 'Tidak ada faktor risiko utama' : 'No major risk factors'}</td></tr>`;
  }

  // Recommended next: top vaccines, then the top screening
  const recs = document.getElementById('psRecs');
  if (recs) {
    const items = [
      ...vax.slice(0, 2).map(v => ({ name: v.name, why: (v.reasons || [])[0] || '' })),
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
