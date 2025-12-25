/* ========= helpers ========= */
const $ = (s, r=document) => r.querySelector(s);
const clamp = (n,a,b)=>Math.max(a,Math.min(b,n));
const sleep = (ms)=>new Promise(res=>setTimeout(res,ms));

function escapeHtml(str){
  return String(str)
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

/* =========================================================
   0) Procedural paper texture (canvas -> dataURL -> CSS var)
   ========================================================= */
(function makePaperTexture(){
  // a small texture that tiles well
  const c = document.createElement("canvas");
  const size = 320;
  c.width = c.height = size;
  const ctx = c.getContext("2d");

  // base
  ctx.fillStyle = "rgb(252, 245, 234)";
  ctx.fillRect(0,0,size,size);

  // noise (very light)
  const img = ctx.getImageData(0,0,size,size);
  const d = img.data;
  for(let i=0;i<d.length;i+=4){
    const n = (Math.random()*18 - 9); // subtle
    d[i]   = clamp(d[i]   + n, 0, 255);
    d[i+1] = clamp(d[i+1] + n, 0, 255);
    d[i+2] = clamp(d[i+2] + n, 0, 255);
    d[i+3] = 255;
  }
  ctx.putImageData(img,0,0);

  // fiber lines
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 1;
  for(let i=0;i<260;i++){
    const x = Math.random()*size;
    const y = Math.random()*size;
    const len = 20 + Math.random()*120;
    const ang = (Math.random()*Math.PI*2);
    ctx.strokeStyle = `rgba(120, 100, 80, ${0.05 + Math.random()*0.10})`;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x + Math.cos(ang)*len, y + Math.sin(ang)*len);
    ctx.stroke();
  }

  // gentle vignette
  ctx.globalAlpha = 0.16;
  const g = ctx.createRadialGradient(size*0.5,size*0.5,0, size*0.5,size*0.5,size*0.72);
  g.addColorStop(0,"rgba(255,255,255,0)");
  g.addColorStop(1,"rgba(120,90,70,0.18)");
  ctx.fillStyle = g;
  ctx.fillRect(0,0,size,size);

  // set CSS variable
  const url = c.toDataURL("image/png");
  document.documentElement.style.setProperty("--paperTex", `url(${url})`);
})();

/* ========= lights ========= */
(function makeLights(){
  const wire = $("#wire");
  if(!wire) return;
  const colors = ["red","gold","ice","gold","red","ice"];
  const n = 18;
  for(let i=0;i<n;i++){
    const b = document.createElement("div");
    b.className = "bulb " + colors[i % colors.length];
    b.style.left = ((i+0.8)/(n+0.6))*100 + "%";
    b.style.animationDelay = (Math.random()*1.6).toFixed(2) + "s";
    b.style.animationDuration = (1.8 + Math.random()*1.8).toFixed(2) + "s";
    wire.appendChild(b);
  }
})();

/* =========================================================
   1) Depth snow + sparkles + WIND GUST
   ========================================================= */
(function fx(){
  const snow = $("#snow");
  const sp = $("#sparkles");
  if(!snow || !sp) return;

  const sctx = snow.getContext("2d");
  const pctx = sp.getContext("2d");

  let w,h,dpr;
  let layers = [[],[],[]];     // 3 snow layers
  let sparkles = [];
  let wind = 0;                // current wind force
  let windTarget = 0;          // target wind (for smooth changes)

  const layerCfg = [
    {count: 120, r:[0.8,2.2], vy:[0.35,0.95], vx:[-0.18,0.22], a:[0.16,0.55], par: 0.35}, // far
    {count: 92,  r:[1.1,3.0], vy:[0.55,1.35], vx:[-0.22,0.30], a:[0.22,0.75], par: 0.60}, // mid
    {count: 64,  r:[1.8,4.4], vy:[0.85,2.10], vx:[-0.35,0.45], a:[0.30,0.95], par: 0.90}  // near
  ];

  const rand = (a,b)=>Math.random()*(b-a)+a;

  function resize(){
    dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    w = snow.width = sp.width = Math.floor(innerWidth*dpr);
    h = snow.height = sp.height = Math.floor(innerHeight*dpr);
    snow.style.width = sp.style.width = innerWidth+"px";
    snow.style.height = sp.style.height = innerHeight+"px";
  }

  function init(){
    layers = [[],[],[]];
    for(let li=0; li<3; li++){
      const cfg = layerCfg[li];
      const count = Math.min(cfg.count, Math.floor(innerWidth * (li===0?0.24:li===1?0.19:0.14)));
      for(let i=0;i<count;i++){
        layers[li].push({
          x: rand(0,w),
          y: rand(0,h),
          r: rand(cfg.r[0],cfg.r[1]) * dpr,
          vx: rand(cfg.vx[0],cfg.vx[1]) * dpr,
          vy: rand(cfg.vy[0],cfg.vy[1]) * dpr,
          a: rand(cfg.a[0],cfg.a[1]),
          t: rand(0,1000),
          tw: rand(0.004,0.012)
        });
      }
    }
  }

  function burst(x,y,power=1, dir=0){
    const n = Math.floor(22*power);
    for(let i=0;i<n;i++){
      const jitter = rand(-1,1);
      sparkles.push({
        x, y,
        vx: (rand(-1.8,1.8) + dir*rand(0.6,1.6) + jitter*0.2) * dpr * power,
        vy: rand(-2.6,-0.8) * dpr * power,
        g: rand(0.045,0.095) * dpr,
        r: rand(1.0,2.8) * dpr,
        a: rand(0.55,0.95),
        life: rand(26,56)
      });
    }
  }

  function gust(direction=1, strength=2.4){
    // direction: +1 wind to the right, -1 to the left
    windTarget += direction * strength * dpr;
    windTarget = clamp(windTarget, -3.2*dpr, 3.2*dpr);
  }

  function draw(){
    // smooth wind towards target, then slowly decay target
    wind += (windTarget - wind) * 0.06;
    windTarget *= 0.985; // slowly relax gust

    sctx.clearRect(0,0,w,h);

    // haze
    const haze = sctx.createRadialGradient(w*0.5, h*0.1, 0, w*0.5, h*0.1, Math.max(w,h)*0.88);
    haze.addColorStop(0, "rgba(255,255,255,0.05)");
    haze.addColorStop(1, "rgba(255,255,255,0)");
    sctx.fillStyle = haze;
    sctx.fillRect(0,0,w,h);

    for(let li=0; li<3; li++){
      const cfg = layerCfg[li];
      for(const f of layers[li]){
        f.t += 1;
        const swirl = Math.sin(f.t*f.tw) * (0.12 + li*0.08) * dpr;

        // apply wind (parallax per layer)
        const wpush = wind * cfg.par;

        f.x += f.vx + swirl + wpush;
        f.y += f.vy;

        if(f.y - f.r > h){ f.y = -f.r; f.x = rand(0,w); }
        if(f.x - f.r > w) f.x = -f.r;
        if(f.x + f.r < 0) f.x = w + f.r;

        sctx.beginPath();
        sctx.arc(f.x,f.y,f.r,0,Math.PI*2);
        sctx.fillStyle = `rgba(255,255,255,${f.a})`;
        sctx.fill();
      }
    }

    // sparkles
    pctx.clearRect(0,0,w,h);
    for(let i=sparkles.length-1;i>=0;i--){
      const s = sparkles[i];
      // wind nudge sparkles too (small)
      s.vx += wind * 0.0012;

      s.x += s.vx;
      s.y += s.vy;
      s.vy += s.g;
      s.life -= 1;
      s.a *= 0.985;

      pctx.beginPath();
      pctx.arc(s.x,s.y,s.r,0,Math.PI*2);
      pctx.fillStyle = `rgba(255, 223, 160, ${s.a})`;
      pctx.fill();

      if(s.life<=0 || s.a<0.03) sparkles.splice(i,1);
    }

    requestAnimationFrame(draw);
  }

  resize();
  init();
  draw();

  addEventListener("resize", ()=>{ resize(); init(); }, {passive:true});

  // expose
  window.__xmasBurst = (power=1)=>burst(w*0.5, h*0.45, power, 0);
  window.__xmasBurstAt = (x,y,power=1)=>burst(x*dpr,y*dpr,power, 0);
  window.__windGust = (dir=1, strength=2.4)=>gust(dir, strength);

  addEventListener("pointerdown",(e)=>{
    if(e.target.closest("button")) return;
    burst(e.clientX*dpr, e.clientY*dpr, 0.85, 0);
  }, {passive:true});
})();

/* =========================================================
   2) Sound (WebAudio)
   ========================================================= */
const soundToggle = $("#soundToggle");
const soundLabel  = $("#soundLabel");

let audioCtx = null;
let soundOn = (localStorage.getItem("xmas_sound") !== "off");

function ensureAudio(){
  if(!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if(audioCtx.state === "suspended") audioCtx.resume().catch(()=>{});
}
function setSoundUI(){
  soundToggle?.classList.toggle("muted", !soundOn);
  soundToggle?.setAttribute("aria-pressed", String(soundOn));
  if(soundLabel) soundLabel.textContent = `Sound: ${soundOn ? "On" : "Off"}`;
  localStorage.setItem("xmas_sound", soundOn ? "on" : "off");
}
setSoundUI();

function tone({type="sine", freq=440, duration=0.12, gain=0.05, glideTo=null}={}){
  if(!soundOn) return;
  ensureAudio();
  const t0 = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if(glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration);

  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}
function sparkleSound(){
  tone({type:"triangle", freq:660, duration:0.10, gain:0.045, glideTo:820});
  setTimeout(()=>tone({type:"triangle", freq:520, duration:0.12, gain:0.035, glideTo:680}), 24);
  setTimeout(()=>tone({type:"sine", freq:880, duration:0.08, gain:0.03, glideTo:980}), 50);
}
function unwrapSound(){
  tone({type:"sine", freq:520, duration:0.14, gain:0.04, glideTo:320});
  setTimeout(()=>tone({type:"triangle", freq:740, duration:0.09, gain:0.03, glideTo:900}), 90);
}
function pageSound(dir=1){
  // a slightly different chirp depending on direction
  if(dir > 0) tone({type:"triangle", freq:720, duration:0.10, gain:0.03, glideTo:520});
  else tone({type:"triangle", freq:520, duration:0.10, gain:0.03, glideTo:720});
}

soundToggle?.addEventListener("pointerdown",(e)=>{
  e.preventDefault();
  soundOn = !soundOn;
  setSoundUI();
  if(soundOn) sparkleSound();
},{passive:false});

/* =========================================================
   3) Present state machine
   ========================================================= */
const presentBtn = $("#presentBtn");
const hint = $("#hint");
const letter = $("#letter");
const magicBtn = $("#magicBtn");
const resetBtn = $("#resetBtn");

const bookModal = $("#bookModal");
const toast = $("#toast");

let unwrapped = false;
let envelopeOpened = false;

function showToastOnce(){
  if(localStorage.getItem("xmas_toast_shown")==="yes") return;
  localStorage.setItem("xmas_toast_shown","yes");
  toast?.classList.add("show");
  setTimeout(()=>toast?.classList.remove("show"), 2300);
}

async function unwrapPresent(){
  if(unwrapped) return;
  unwrapped = true;
  document.body.classList.add("state-unwrapped");
  hint.textContent = "Tap again to open the envelope ✉️";
  unwrapSound();
  window.__xmasBurst?.(1.1);
  window.__windGust?.(1, 1.2);
  await sleep(420);
  sparkleSound();
}

async function openEnvelope(){
  if(!unwrapped || envelopeOpened) return;
  envelopeOpened = true;
  document.body.classList.add("state-envelope-open");
  hint.textContent = "Now open the letter ✨";
  unwrapSound();
  window.__xmasBurst?.(0.9);
  window.__windGust?.(-1, 1.0);
  await sleep(420);
  document.body.classList.add("state-letter-out");
  sparkleSound();
}

presentBtn?.addEventListener("pointerdown", async (e)=>{
  e.preventDefault();
  if(!unwrapped) return unwrapPresent();
  if(!envelopeOpened) return openEnvelope();
  sparkleSound();
  window.__xmasBurst?.(0.8);
},{passive:false});

letter?.addEventListener("pointerdown",(e)=>{
  e.preventDefault();
  openBook();
},{passive:false});

resetBtn?.addEventListener("pointerdown",(e)=>{
  e.preventDefault();
  closeBook(true);
  unwrapped = false;
  envelopeOpened = false;
  document.body.classList.remove("state-unwrapped","state-envelope-open","state-letter-out","state-book-open");
  hint.textContent = "Tap the present 🎁";
  sparkleSound();
  window.__xmasBurst?.(1.0);
  window.__windGust?.(1, 1.4);
},{passive:false});

magicBtn?.addEventListener("pointerdown",(e)=>{
  e.preventDefault();
  sparkleSound();
  window.__xmasBurst?.(1.7);
  window.__windGust?.(1, 1.0);
},{passive:false});

/* =========================================================
   4) Book open/close
   ========================================================= */
function openBook(){
  if(!bookModal) return;
  bookModal.classList.add("show");
  document.body.style.overflow = "hidden";
  requestAnimationFrame(()=>document.body.classList.add("state-book-open"));
  showToastOnce();
  sparkleSound();
  window.__xmasBurst?.(1.35);
}
function closeBook(skipSound=false){
  if(!bookModal) return;
  document.body.classList.remove("state-book-open");
  if(!skipSound) tone({type:"sine", freq:420, duration:0.14, gain:0.035, glideTo:260});
  setTimeout(()=>bookModal.classList.remove("show"), 200);
}
bookModal?.addEventListener("pointerdown",(e)=>{
  if(e.target === bookModal) closeBook();
});

/* =========================================================
   5) TRUE 3D Page Flip
   - we keep a "spread" visible (left+right)
   - when turning, a single .flip-page rotates in 3D
   - after animation, we swap the real page contents
   ========================================================= */
const leftContent  = $("#leftContent");
const rightContent = $("#rightContent");
const prevBtn = $("#prevBtn");
const nextBtn = $("#nextBtn");
const closeBtn = $("#closeBook");
const pageNumLeft = $("#pageNumLeft");
const pageNumRight = $("#pageNumRight");

const flipPage = $("#flipPage");
const flipFront = $("#flipFront");
const flipBack  = $("#flipBack");
const flipNumFront = $("#flipNumFront");
const flipNumBack  = $("#flipNumBack");

const messages = [
  { title:"Breathe in the peace", text:"If this season feels busy, you’re allowed to slow down. You don’t need to earn rest—rest is part of being human. Take one calm breath… then one more." },
  { title:"You are not behind", text:"Where you are right now is a real place on your journey—not a mistake. Small steps still count. Quiet progress is still progress." },
  { title:"Kindness begins with you", text:"Speak to yourself the way you would speak to someone you love. Gentle words create gentle days—starting from the inside out." },
  { title:"Light travels far", text:"Even a little hope changes the room. Your presence matters more than you realize, and the good you do echoes in ways you may never see." },
  { title:"You’ve made it through so much", text:"You’ve already survived every hard day you’ve faced. That strength is still with you—steady, living, and real." },
  { title:"Let joy be simple", text:"A warm drink. A favorite song. A soft blanket. A message to a friend. Joy doesn’t have to be grand to be true." },
  { title:"You are allowed to begin again", text:"New starts don’t need perfect timing. They need a sincere heart. If you want to try again, that’s not weakness—that’s courage." },
  { title:"You are deeply worthy", text:"Not because you achieved something today—just because you exist. Love and belonging are not prizes. They’re what you deserve." },
  { title:"Peace is a practice", text:"Choose one small thing you can control: your breath, your pace, your boundaries, your next kind action. That’s enough for now." },
  { title:"Merry, gentle, bright", text:"May your holiday be warm in the ways that matter most: safe moments, sincere smiles, and quiet reminders that you are loved." }
];

let index = 0;        // which message is on the RIGHT page
let flipping = false; // lock during animation

function leftPageHtml(){
  return `
    <div class="kicker">Christmas Notes</div>
    <h3>For you, with warmth</h3>
    <p>
      This little book is a pocket of calm—open whenever you want a gentle nudge.
      You’re doing better than you think.
    </p>
    <div class="footer">
      <span class="badge"><span class="snowflake"></span> Cozy thought</span>
      <span>${index+1} / ${messages.length}</span>
    </div>
  `;
}

function messageHtml(i){
  const m = messages[i];
  return `
    <div class="kicker">A bright page</div>
    <h3>${escapeHtml(m.title)}</h3>
    <p>${escapeHtml(m.text)}</p>
    <div class="footer">
      <span class="badge"><span class="snowflake"></span> Keep going</span>
      <span>🎄</span>
    </div>
  `;
}

function renderSpread(){
  if(pageNumLeft) pageNumLeft.textContent = `Page ${index+1}`;
  if(pageNumRight) pageNumRight.textContent = `of ${messages.length}`;

  if(leftContent) leftContent.innerHTML = leftPageHtml();
  if(rightContent) rightContent.innerHTML = messageHtml(index);

  if(prevBtn) prevBtn.disabled = (index === 0);
  if(nextBtn) nextBtn.disabled = (index === messages.length - 1);
}

function sparkLineAlongSpine(dir){
  // a little sparkle “trail” near the spine during flip
  const cx = innerWidth * 0.5;
  const cy = innerHeight * 0.52;
  for(let i=0;i<5;i++){
    setTimeout(()=>{
      window.__xmasBurstAt?.(cx + (dir*12*i), cy - 60 + i*28, 0.55);
    }, i*35);
  }
}

async function flip(dir /* +1 next, -1 prev */){
  if(flipping) return;
  if(dir > 0 && index >= messages.length - 1) return;
  if(dir < 0 && index <= 0) return;

  flipping = true;

  const nextIndex = index + dir;

  // set flip content:
  // front shows current right page, back shows next right page
  flipFront.innerHTML = messageHtml(index);
  flipBack.innerHTML  = messageHtml(nextIndex);

  // numbers on flip
  if(flipNumFront) flipNumFront.textContent = `Page ${index+1}`;
  if(flipNumBack) flipNumBack.textContent  = `Page ${nextIndex+1}`;

  // position flip page and class
  flipPage.classList.remove("prev","next","flipping","on");
  flipPage.classList.add("on", dir > 0 ? "next" : "prev");

  // wind gust + sound + sparkle
  pageSound(dir);
  window.__windGust?.(dir, 2.7);          // strong gust on page turn
  window.__xmasBurst?.(0.65);
  sparkLineAlongSpine(dir);

  // let styles apply
  await sleep(20);
  flipPage.classList.add("flipping");

  // at mid flip, update the real page so it’s ready behind
  await sleep(360);
  index = nextIndex;
  renderSpread();

  // finish flip
  await sleep(420);
  flipPage.classList.remove("on","flipping","prev","next");

  flipping = false;
}

prevBtn?.addEventListener("pointerdown",(e)=>{
  e.preventDefault();
  flip(-1);
},{passive:false});

nextBtn?.addEventListener("pointerdown",(e)=>{
  e.preventDefault();
  flip(+1);
},{passive:false});

closeBtn?.addEventListener("pointerdown",(e)=>{
  e.preventDefault();
  closeBook();
},{passive:false});

/* keyboard */
addEventListener("keydown",(e)=>{
  if(!bookModal?.classList.contains("show")) return;
  if(e.key === "ArrowLeft") flip(-1);
  if(e.key === "ArrowRight") flip(+1);
  if(e.key === "Escape") closeBook();
});

/* swipe */
let swipeX = null;
bookModal?.addEventListener("pointerdown",(e)=>{
  if(e.target.closest("button")) return;
  swipeX = e.clientX;
},{passive:true});

bookModal?.addEventListener("pointerup",(e)=>{
  if(swipeX == null) return;
  const dx = e.clientX - swipeX;
  swipeX = null;
  if(Math.abs(dx) < 45) return;
  if(dx > 0) flip(-1);
  else flip(+1);
},{passive:true});

/* initial */
renderSpread();
