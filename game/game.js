// 盆盆餐厅 · 试玩版（横屏 1280×720 逻辑分辨率，Canvas + HTML 界面）
// 依赖：catSVG（由构建脚本从 art/cats.js 内联进来）
(() => {
  'use strict';
  const W = 1280, H = 720, TS = 40, COLS = W / TS, ROWS = H / TS;
  const SUZHOU = typeof PENPEN_SUZHOU !== 'undefined' && PENPEN_SUZHOU;
  const SUZHOU_PREVIEW = SUZHOU && typeof PENPEN_SUZHOU_PREVIEW !== 'undefined' && PENPEN_SUZHOU_PREVIEW;
  const PREVIEW_SEASON = SUZHOU_PREVIEW && new URLSearchParams(window.location.search).get('season');
  let gardenMode = false;
  let yardMode = false;
  const SUZHOU_RELEASE = 'G102';
  const BASE_SHIFT_SECONDS = 250;
  const DAY_ONE_LIGHT_RATIO = 155 / 230;
  const cv = document.getElementById('game');
  let ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const ui = document.getElementById('ui');
  const $ = (s) => document.querySelector(s);
  let scale = 1;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);

  // T-01（D-005）：界面层不再跟着场景一起缩。界面铺满安全区（手机横屏两侧的空白也能放按钮），
  // 缩放取 uiScale = max(场景缩放, UI_MIN)，所以小屏上字和按钮比场景大一些；UW×UH 是界面层的逻辑尺寸。
  const UI_MIN = 0.72; // 22–24 px 的字在 844×390 上约 15–16 CSS px（主人 D-006：字「还行」，不放特别大）
  let uiScale = 1, UW = W, UH = H, OX = 0, OY = 0, SX = 0, SY = 0, viewTop = 0, viewBottom = H; // SX/SY：等比场景在画布里的居中偏移（CSS px）
  const toUI = (x, y) => ({ x: (OX + x * scale) / uiScale, y: (OY + y * scale) / uiScale }); // 场景坐标 → 界面坐标
  const visualViewport=window.visualViewport;
  function resize() {
    if(visualViewport?.width>0&&visualViewport.height>0&&Math.abs(visualViewport.scale-1)<.01){
      stage.style.setProperty('--visible-width',visualViewport.width+'px');
      stage.style.setProperty('--visible-height',visualViewport.height+'px');
      stage.style.setProperty('--visible-left',visualViewport.offsetLeft+'px');
      stage.style.setProperty('--visible-top',visualViewport.offsetTop+'px');
    }else{
      for(const name of ['width','height','left','top'])stage.style.removeProperty('--visible-'+name);
    }
    const viewport = stage.getBoundingClientRect(), cs = getComputedStyle(document.body);
    const vw = Math.max(1, Math.round(viewport.width)), vh = Math.max(1, Math.round(viewport.height));
    const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0, pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    const aw = Math.max(1, vw - pl - pr), ah = Math.max(1, vh - pt - pb);

    const stageHeight = gardenMode ? LAYOUT.scene.height : H;
    const maxTrim = gardenMode ? 62 : yardMode ? 32 : 0;
    const trim = Math.min(maxTrim, Math.max(0, stageHeight - vh * W / vw));
    viewTop = Math.round(trim * 0.48); viewBottom = stageHeight - (trim - viewTop);
    const pictureH = viewBottom - viewTop;
    scale = Math.min(vw / W, vh / pictureH);
    SX = (vw - W * scale) / 2;
    SY = (vh - pictureH * scale) / 2 - viewTop * scale;
    const bufferWidth = Math.round(viewport.width * dpr), bufferHeight = Math.round(viewport.height * dpr);
    if (cv.width !== bufferWidth) cv.width = bufferWidth;
    if (cv.height !== bufferHeight) cv.height = bufferHeight;
    uiScale = Math.max(scale, UI_MIN); UW = aw / uiScale; UH = ah / uiScale;
    OX = SX - pl; OY = SY - pt;
    Object.assign(ui.style, { left: pl + 'px', top: pt + 'px', width: UW + 'px', height: UH + 'px', transform: 'scale(' + uiScale + ')' });
    const hud=$('#hud-screen');
    hud.classList.toggle('yard-hud-compact',UW<970);
    hud.classList.toggle('yard-hud-narrow',UW<900);
    hud.style.setProperty('--yard-ui-width',UW+'px');
    hud.style.setProperty('--yard-menu-height',Math.max(80,UH-78)+'px');
    $('#play-build').textContent = SUZHOU_RELEASE + ' · 画面 ' + vw + ' × ' + vh;
    placeTeaMenu(); fitPanels();
    document.getElementById('rotate').style.display = vh > vw ? 'flex' : 'none';
  }
  window.addEventListener('resize', resize);
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(stage);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  visualViewport?.addEventListener('resize',resize);
  visualViewport?.addEventListener('scroll',resize);
  document.addEventListener('fullscreenchange', resize);

  // ---------- 声音（点一下后才能播放） ----------
  let actx = null;
  const audioPreferences = { music:true, effects:true };
  try { Object.assign(audioPreferences, JSON.parse(localStorage.getItem('penpen.sound.v1') || '{}')); } catch { /* Keep defaults when storage is unavailable. */ }
  function beep(freq = 660, dur = 0.08, type = 'sine', vol = 0.06) {
    if (!audioPreferences.effects) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* 没声音也不影响 */ }
  }
  const sfx = {
    tap: () => beep(570,.045,'sine',.022),
    bell: () => {beep(1175,.23,'sine',.04);setTimeout(()=>beep(1760,.26,'sine',.025),110);},
    crew: id => {const base={penpen:510,laoda:360,laoer:430,mimi:655,shuai:392}[id]||500;beep(base,.07,'sine',.03);setTimeout(()=>beep(base*1.33,.11,'sine',.029),70);},
    coin: () => {if(!playGameEffect('coin',.52))beep(988,.09,'triangle',.024);},
    bad: () => beep(220, 0.18, 'sawtooth', 0.04),
    ding: () => beep(1175, 0.12, 'triangle'),
    dance: () => {if(!playGameEffect('dance',.51))sfx.bell();},
  };

  const SOUND_LOOPS = new Map(), SOUND_FILES = new Map();
  const EFFECT_FILES={
    coin:'coin_chime_g083.wav',dance:'recruit_dance_g083.wav',pour:'tea_pour_g086.wav',
    chat:'table_chat_g086.wav',eat:'table_eat_g086.wav',step0:'stone_step_0_g086.wav',step1:'stone_step_1_g086.wav',
  };
  const EFFECT_AUDIO=new Map();
  const LOOP_FILES={guzheng:'courtyard_plucks_g083.wav',simmer:'pot_bubbles_g086.wav'};
  function loadGameEffect(key){
    const filename=EFFECT_FILES[key];
    if(!actx||!filename||EFFECT_AUDIO.has(key))return;
    EFFECT_AUDIO.set(key,null);
    fetch('assets/audio/'+filename).then(response=>{
      if(!response.ok)throw new Error('Sound unavailable');
      return response.arrayBuffer();
    }).then(data=>actx.decodeAudioData(data)).then(buffer=>EFFECT_AUDIO.set(key,buffer)).catch(()=>EFFECT_AUDIO.delete(key));
  }
  function playGameEffect(key,level){
    if(!SUZHOU||!soundReady||!audioPreferences.effects||!actx||actx.state!=='running'||document.hidden)return false;
    loadGameEffect(key);
    const buffer=EFFECT_AUDIO.get(key);
    if(!buffer)return false;
    const source=actx.createBufferSource(),gain=actx.createGain();
    source.buffer=buffer;gain.gain.value=level;source.connect(gain).connect(actx.destination);source.start();
    return true;
  }
  let soundReady=false;
  const RECORDS = {
    guzheng:{id:'guzheng',title:'石桥春早',msg:'茶社的原创弹拨曲。'},
    farm:{id:'farm',title:'田畦微风',msg:'农场开张时可播。Cal McEachern 的《A Small Fire Will Do》。'},
    restaurant: { id:'restaurant', title:'茶社午后', msg:'随雪山唱片解锁。钢琴曲《Forget Me Not》，Kistol。' },
    record: { id:'record', title:'雪山来信', msg:'呆猫从雪山牧场寄来的唱片。钢琴曲《A Simple Trifle》，jestar。' },
  };
  const recordEntries = () => [RECORDS.guzheng, RECORDS.farm, ...((save.records || []).includes('record') || (save.cards || []).includes('snowpeak') ? [RECORDS.record,RECORDS.restaurant] : [])];
  function sound(name, level) {
    if (!SOUND_FILES.has(name)) {
      const media=new Audio('assets/audio/'+(LOOP_FILES[name]||name+'.mp3')+'?v='+SUZHOU_RELEASE);
      media.preload='none';
      const node={ media, level };
      if (actx) {
        try {
          const input=actx.createMediaElementSource(media), gain=actx.createGain();
          gain.gain.value=level; input.connect(gain).connect(actx.destination); node.gain=gain.gain;
        } catch { media.volume=level; }
      } else media.volume=level;
      SOUND_FILES.set(name,node);
    }
    return SOUND_FILES.get(name);
  }
  function setSoundLoop(channel, name, level) {
    const old=SOUND_LOOPS.get(channel);
    if (old===name) return;
    if (old) SOUND_FILES.get(old).media.pause();
    SOUND_LOOPS.delete(channel);
    if (!name) return;
    const node=sound(name,level);
    SOUND_LOOPS.set(channel,name);
    node.media.loop=true;
    node.media.play().catch(()=>{ if(SOUND_LOOPS.get(channel)===name)SOUND_LOOPS.delete(channel); });
  }
  function syncSound() {
    if (!SUZHOU || !soundReady) return;
    const running = Boolean(G && !document.hidden && !$('#pause').classList.contains('show') && !$('#audio-panel').classList.contains('show'));
    const shop = running && G.mode==='shop', farm=running && G.mode==='day';
    const busy = shop && !G.paused && !G.over && G.mischief?.who!=='laoda';
    const record = shop && recordEntries().some(r=>r.id===save.record) ? save.record : 'guzheng';
    const farmRecord = farm && recordEntries().some(r=>r.id===save.farmRecord) ? save.farmRecord : 'farm';
    setSoundLoop('music',audioPreferences.music ? farm?farmRecord:shop?record:null : null,0.48);
    setSoundLoop('outdoors',audioPreferences.effects && farm && !G.paused ? 'birds':null,0.58);
    const cooking=busy&&G.kitchen.wares;
    setSoundLoop('simmer',audioPreferences.effects&&cooking&&(cooking.pot?.cur||cooking.steamer?.cur||cooking.clay?.cur)?'simmer':null,.36);
    setSoundLoop('wok',audioPreferences.effects&&cooking&&cooking.wok?.cur?'wok':null,.79);
  }
  function unlockSound() {
    soundReady=true;
    try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); if(actx.state!=='running')actx.resume().catch(()=>{}); } catch {}
    if(SUZHOU&&audioPreferences.effects)Object.keys(EFFECT_FILES).forEach(loadGameEffect);
    syncSound();
  }
  const unlockFromGesture=()=>{if(!soundReady||actx?.state!=='running')unlockSound();};
  for(const event of ['pointerup','click','keydown'])document.addEventListener(event,unlockFromGesture,{capture:true});
  document.addEventListener('visibilitychange',syncSound);
  setInterval(syncSound,320);
  function openSoundPanel() {
    const fields={music:$('#sound-music'),effects:$('#sound-effects')};
    for (const [key, el] of Object.entries(fields)) {
      el.checked=audioPreferences[key];
      el.onchange=()=> { audioPreferences[key]=el.checked; try { localStorage.setItem('penpen.sound.v1',JSON.stringify(audioPreferences)); } catch {} syncSound(); if (key==='effects'&&el.checked)sfx.tap(); };
    }
    $('#sound-records').textContent=G?.mode==='day'?'选择农场音乐':'选择营业音乐';
    show('audio-panel');
  }
  $('#p-audio').onclick=openSoundPanel;
  $('#sound-close').onclick=()=>show('pause');
  $('#sound-records').onclick=()=>openCollection('records','pause');
  // ---------- 图片 ----------
  // GPT 生成的美术（assets/*.webp）；没加载出来的就先用程序画的顶上
  const ART = (typeof ART_MANIFEST !== 'undefined') ? ART_MANIFEST : {};
  const IMGS = {};
  const PAINTED = new WeakSet(); // 水墨绘本角色图（脚底在 0.876 处、朝右）
  const A = (k) => { if (!ART[k]) return null; if (!IMGS[k]) { const i = new Image(); i.src = 'assets/' + k + '.webp'; IMGS[k] = i; if (/^(s_|aju_|g_)/.test(k)) PAINTED.add(i); } return IMGS[k]; };
  const ok = (im) => im && im.complete && im.naturalWidth > 0;
  // 精灵：按底部中心放，给宽度（或高度）缩放
  function spr(k, x, by, w, opt = {}) {
    const im = A(k); if (!ok(im)) return false;
    const m = ART[k], h = opt.h || (w * m.h / m.w), ww = opt.h ? opt.h * m.w / m.h : w;
    ctx.save(); if (opt.alpha != null) ctx.globalAlpha = opt.alpha;
    if (opt.flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(im, -ww / 2, by - h, ww, h); } else ctx.drawImage(im, x - ww / 2, opt.top ? by : by - h, ww, h);
    ctx.restore(); return true;
  }
  const svgImg = (svg) => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); return i; };
  const BIG = { w: 400, h: 440 };
  const SPR = {
    chef: svgImg(catSVG('laoda', 'front', BIG)),
    dancer: svgImg(catSVG('shuai', 'front', BIG)),
    vendor: svgImg(catSVG({ fur: 'white', pattern: 'calico', eye: 'amber', build: 'chonk', collar: 'bandana', outfit: 'apron' }, 'front', BIG)),
    pF: null, pB: null, pBlink: null,
  };
  let ROOM = svgImg(roomSVG2()), CUR_SE = 'spring'; const ROOM_FG = svgImg(roomFgSVG()), TABLE2 = svgImg(tableSVG2(2)), TABLE4 = svgImg(tableSVG2(4));
  const paintURL = (kind,k) => 'assets/suzhou/' + kind + '_' + k + '_g072.webp';
  const paintImage = (kind,k) => { const im=new Image(); im.src=paintURL(kind,k); return im; };
  const DISH_IMG = {};
  const SHALLOW_DISHES=['mapo','mian','chashao','xiajiao','gongbao','dandan','baozai','shuizhu','qingzheng','guihua','dirty','yakmian'];
  if(SUZHOU){
    for(const key of SHALLOW_DISHES){const raster=new Image();raster.src='assets/suzhou/dish_'+key+'_g074.webp';DISH_IMG[key]=raster;}
    DISH_IMG.snack=DISH_IMG.guihua;DISH_IMG.tea=paintImage('dish','tea');
  } else {
    for(const key of ['mapo','mian','chashao','xiajiao','gongbao','dandan','baozai','shuizhu','qingzheng','dirty','tea','snack','water'])DISH_IMG[key]=svgImg(dishSVG(key));
    DISH_IMG.guihua=DISH_IMG.snack;DISH_IMG.yakmian=svgImg(dishSVG('mian'));
  }
  const WARE_IMG = {}; for (const k of ['wok', 'pot', 'steamer', 'clay']) WARE_IMG[k] = svgImg(cookwareSVG(k));
  const ING_IMG = {}; for (const k of ['tofu', 'beef', 'pork', 'chili', 'peanut', 'shrimp', 'egg', 'fish', 'rice', 'tealeaf']) ING_IMG[k] = SUZHOU ? paintImage('ing',k) : svgImg(ingSVG(k));
  const ICON_IMG = {}; const icon = (k) => ICON_IMG[k] || (ICON_IMG[k] = svgImg(iconSVG(k)));
  const FISH_IMG = {}; const fishImg = (k) => FISH_IMG[k] || (FISH_IMG[k] = SUZHOU ? paintImage('fish',k) : svgImg(fishSVG(k)));
  const CROP_IMG = {}; for (const k of ['chili', 'peanut']) { CROP_IMG[k + 1] = SUZHOU ? paintImage('prop',k+'1') : svgImg(cropSVG(k,true)); CROP_IMG[k + 0] = SUZHOU ? paintImage('prop',k+'0') : svgImg(cropSVG(k,false)); }
  const MAP_SPR = !!ART.m_shop;
  let WORLD_IMG = svgImg(worldSVG('spring', MAP_SPR));
  function setSeason(se) {
    if (PREVIEW_SEASON && Object.hasOwn(SEASONS, PREVIEW_SEASON)) se = PREVIEW_SEASON;
    if (se === CUR_SE) return;
    CUR_SE = se; WORLD_IMG = svgImg(worldSVG(se, MAP_SPR)); WORLD_CV = null; ROOM = svgImg(roomSVG2(se));
  }
  const CUST_IMG = {};
  const custImg = (id) => CUST_IMG[id] || (CUST_IMG[id] = svgImg(catSVG(id, 'front', dressedFallback(id))));
  const custBack = {};
  // D-021：水墨绘本客人（每种 4–5 位，站姿排队、坐姿入座）；文件 assets/g_<物种>_<名字>_<stand|sit>.webp
  const GUEST_ART = { neko: ['orange', 'persian', 'calico', 'cow', 'black'], shiba: ['red', 'sesame', 'black_tan', 'cream'], bunny: ['lop', 'agouti', 'point', 'pied'], raccoon: ['gray', 'cinnamon', 'silver', 'dark'], panda: ['broad', 'tall', 'compact', 'elder'], fox: ['red', 'arctic', 'silver', 'fennec'] };
  const GUEST_S = 118; // 客人画多大（原 146，主人嫌大）
  const guestKey = (lk, sit) => { const [t, n] = String(lk).split('#'), v = GUEST_ART[t]; return v ? `g_${t}_${v[(+n || 0) % v.length]}_${sit ? 'sit' : 'stand'}` : null; };
  const GUEST_INK_COLORS = {
    neko: ['#687ca1', '#99a381', '#997e91', '#aa9278', '#b7a077'],
    shiba: ['#648a9a', '#a78a5c', '#8295ac', '#b17a69'],
    bunny: ['#a48a9c', '#8399ab', '#b28675', '#9aa084'],
    raccoon: ['#7d9991', '#b3a083', '#98829d', '#a2ac87'],
    panda: ['#85919f', '#96a27a', '#b49a64', '#9c8296'],
    fox: ['#688c89', '#b5909f', '#8294b1', '#a17f8d'],
  };
  function dressedFallback(id) {
    const [species, variant = '0'] = id.split('#'), color = GUEST_INK_COLORS[species]?.[Number(variant)];
    return SUZHOU && color ? { ...BIG, uniform: color } : BIG;
  }
  const PANDA_EXPRESSIONS=['stand_worry','sit_worry','greet','smile','blink'];
  function guestNativeName(look, pose) {
    const visitor=EASTER_BY_ID[look];
    if(visitor)return ['stand','walk','sit','rear'].includes(pose)?'guest_'+visitor.art+'_'+pose+'_g084':null;
    const key = guestKey(look, false);
    const name=key&&key.replace(/_stand$/,'_dressed_'+pose);
    return look.startsWith('panda')&&name&&PANDA_EXPRESSIONS.includes(pose)?name+'_g101':name;
  }
  const GUEST_FRAMES = new Map();
  function guestFrames(look) {
    if (!GUEST_FRAMES.has(look)) {
      const faces = {};
      const expressions=look.startsWith('panda')?PANDA_EXPRESSIONS:['smile'];
      for (const pose of ['stand','walk','sit','rear',...expressions]) {
        const name = guestNativeName(look, pose);
        if (name) faces[pose] = gardenArt(name,EASTER_BY_ID[look]?'webp':'png');
      }
      GUEST_FRAMES.set(look, faces);
    }
    return GUEST_FRAMES.get(look);
  }
  const guestLook = (c, i) => c.looks?.[i] || c.type.id;
  const guestSeatReady = (c) => c.looks.every((look, i) => {
    const frames = guestFrames(look);
    return ok(frames[c.table.seats[i].front ? 'rear' : 'sit']);
  });
  const custImgBack = (id) => custBack[id] || (custBack[id] = svgImg(catSVG(id, 'back', dressedFallback(id))));
  // D-022：伙计和盆盆换成水墨绘本图；灰盒或没图时仍用旧的 SVG 猫
  const P = (k) => { if (GREY) return null; const i = A(k); return ok(i) ? i : null; };
  const staffImg = (id) => P('s_' + id) || custImg(id);
  const charURL = (id) => (!GREY && ART['s_' + id] ? 'assets/s_' + id + '.webp' : dataURL(catSVG(id, 'front', { w: 120, h: 132 })));
  const LOOK0 = { eye2: 'same', tuft: 'none', pupil: 'normal', brows: '', ...CATS.penpen.look };
  const nv = (v) => (v === undefined || v === null || v === false || v === 0 || v === '0' ? '' : String(v));
  const plainLook = (lk) => Object.keys({ ...LOOK0, ...(lk || {}) }).every((k) => nv((lk || {})[k] ?? LOOK0[k]) === nv(LOOK0[k]));
  
  const penImg = (back, blink) => {
    if (SPR.pPaint && SUZHOU) {
      const pic=penpenSprite(SPR.pLook);
      if(ok(pic))return pic;
      const base=penpenSprite(null);if(ok(base))return base;
    } else if (SPR.pPaint && P('s_penpen')) return P('s_penpen');
    return back ? SPR.pB : blink ? SPR.pBlink : SPR.pF;
  };
  const AJU_AT = { snowpeak: 'snowpeak', aurora: 'snowpeak', karst: 'bamboo', river: 'arcade', huizhou: 'wave', autumn: 'autumn', sakura: 'sakura', hotspring: 'hotspring' };
  // D-030：剧情明信片按路线一定寄到；路上的「随手拍」随机寄（像旅行青蛙），图到了才会出现
  const pcURL = (id, v) => { const k = v ? `snap_${id}_${v}` : `pc_${id}`; return !GREY && ART[k] ? 'assets/' + k + '.webp' : v ? null : dataURL(postcardSVG(id)); };
  const SNAP_MSG = ['随手拍了一张。', '这里的风好舒服。', '走累了，歇一会儿。', '猜猜我在哪儿？', '路边看到的，寄给你们看看。', '又是好天气！', '这个角度你们没见过吧。', '差点没拍到！'];
  const snapsLeft = () => { const got = new Set((save.snaps || []).map((x) => x.id + ':' + x.v)), out = [];
    for (const id of save.cards || []) for (let v = 1; v <= 4; v++) if (ART[`snap_${id}_${v}`] && !got.has(id + ':' + v)) out.push({ id, v }); return out; };
  const snapOf = (m) => { const a = String(m || '').split(':'); return a[0] === 'snap' ? { id: a[1], v: +a[2] } : null; };
  const ajuURL = (id) => { const k = 'aju_' + (AJU_AT[id] || 'wave'); return !GREY && ART[k] ? 'assets/' + k + '.webp' : ''; };

  const PENPEN_FURS=[
    {id:'honey',label:'淡琥珀',color:'#e8c292'},
    {id:'cream',label:'奶白',color:'#ede2c9'},
    {id:'silver_tabby',label:'银灰虎斑',color:'repeating-linear-gradient(145deg,#d2cccb 0 4px,#8b8388 4px 6px,#d2cccb 6px 9px)'},
    {id:'orange_white',label:'橘白',color:'linear-gradient(140deg,#d7a06d 0 39%,#f3e7d1 45% 100%)'},
    {id:'cow',label:'黑白奶牛',color:'linear-gradient(135deg,#565156 0 37%,#f2e6cf 43% 100%)'},
    {id:'calico',label:'三花胖胖',color:'conic-gradient(#e1b786 0 36%,#62575b 36% 64%,#f2e6cf 64% 100%)'},
  ];
  const PENPEN_EYES=[{id:'amber',label:'琥珀',color:'#af743d'},{id:'blue',label:'雾蓝',color:'#6b95ae'},
    {id:'green',label:'青绿',color:'#74974d'},{id:'gold',label:'浅金',color:'#bda052'},
    {id:'odd',label:'蓝绿异瞳',color:'#6b95ae',other:'#74974d'}];
  const PENPEN_APRONS=[
    {id:'rose',label:'桃粉围裙',color:'#d59488'}, {id:'moss',label:'苔绿围裙',color:'#91a37a'},
    {id:'indigo',label:'靛蓝围裙',color:'#6a829c'}, {id:'ginger',label:'姜黄围裙',color:'#c6a15a',day:5},
    {id:'lavender',label:'丁香灰围裙',color:'#a286a5',day:8}, {id:'deepTeal',label:'墨绿围裙',color:'#4e7772',day:11}
  ];
  const PENPEN_BUILDS=[{id:'slim',label:'苗条秀气'},{id:'round',label:'圆润'}];
  const PENPEN_FACES=[{id:'soft',label:'圆脸圆耳'},{id:'pointed',label:'尖脸尖耳'}];
  const PAINT_DEFAULT={fur:'honey',eye:'amber',apron:'rose',build:'slim',ears:'soft'};
  const PENPEN_G078_ANCHORS={
    honey_slim_soft:{eye:[[146,71,5,3.3],[163,70,2.7,3.2]],paw:[167,130],legs:[128,187]},
    honey_slim_point:{eye:[[145,79,4.9,3.1],[160,77,2.6,3]],paw:[161,137],legs:[128,190]},
    honey_round_soft:{eye:[[147,74,5,3.3],[164,74,2.7,3.3]],paw:[169,133],legs:[128,191]},
    honey_round_point:{eye:[[146,77,4.8,3],[162,76,2.8,3.1]],paw:[169,134],legs:[128,190]},
    cream_slim_soft:{eye:[[147,74,4.7,3],[165,73,2.6,3.2]],paw:[168,132],legs:[128,187]},
    cream_slim_point:{eye:[[148,78,4.8,3],[164,77,2.55,3.15]],paw:[164,138],legs:[128,190]},
    cream_round_soft:{eye:[[146,74,4.8,3.2],[164,74,2.6,3.1]],paw:[171,134],legs:[128,191]},
    cream_round_point:{eye:[[146,74,4.8,3],[162,74,2.6,3.1]],paw:[168,137],legs:[128,191]}
  };
  const PENPEN_G080_ANCHORS={
    silver_tabby_slim_soft:{eye:[[150,71.3,4.8,3.6],[167,70.8,2.4,3.4]],paw:[168,128],legs:[128,186]},
    silver_tabby_slim_point:{eye:[[150,79,4.9,3.4],[165.7,78.5,2.4,3.3]],paw:[167,137],legs:[128,188]},
    silver_tabby_round_soft:{eye:[[150,74,5.1,3.7],[167.5,73.8,2.4,3.3]],paw:[175,129],legs:[128,188]},
    silver_tabby_round_point:{eye:[[150,79.2,5,3.4],[167.7,79.1,2.4,3.2]],paw:[172,137],legs:[128,190]},
    orange_white_slim_soft:{eye:[[148,72.3,4.9,3.4],[163.3,72.4,2.4,3.2]],paw:[165,130],legs:[128,186]},
    orange_white_slim_point:{eye:[[146,80,4.7,3.5],[162.4,80,2.3,3.3]],paw:[164,137],legs:[128,189]},
    orange_white_round_soft:{eye:[[147.5,75.5,5.1,3.5],[164.7,75,2.5,3.3]],paw:[172,131],legs:[128,189]},
    orange_white_round_point:{eye:[[146.6,78.7,4.9,3.5],[162.6,78.9,2.3,3.3]],paw:[171,136],legs:[128,190]},
    cow_slim_soft:{eye:[[147.8,71.4,4.9,3.5],[165.3,71.2,2.3,3.3]],paw:[167,132],legs:[128,185]},
    cow_slim_point:{eye:[[149,79.4,5,3.6],[165.5,79.2,2.3,3.2]],paw:[166,135],legs:[128,188]},
    cow_round_soft:{eye:[[150,72.9,4.9,3.6],[167,73.3,2.5,3.2]],paw:[175,129],legs:[128,189]},
    cow_round_point:{eye:[[149.3,79.5,5,3.5],[167.3,79.7,2.4,3.2]],paw:[172,133],legs:[128,191]},
    calico_slim_soft:{eye:[[148.1,71.8,4.7,3.3],[164,71.4,2.2,3.1]],paw:[166,131],legs:[128,186]},
    calico_slim_point:{eye:[[147.3,80.6,4.9,3.5],[162.8,80.9,2.3,3.3]],paw:[163,137],legs:[128,189]},
    calico_round_soft:{eye:[[149.5,73,5,3.5],[164,72.4,2.5,3.3]],paw:[173,131],legs:[128,188]},
    calico_round_point:{eye:[[147.4,80.3,5,3.6],[163.8,79.9,2.5,3.4]],paw:[169,135],legs:[128,190]},
  };
  const PENPEN_STEP_EYES={
    "silver_tabby_slim_soft":[[[146,73.1,4.8,3.6],[163.2,72.5,2.4,3.4]],[[146.9,73.2,4.8,3.6],[161.8,72.5,2.4,3.4]]],
    "silver_tabby_slim_point":[[[147.1,79.1,4.9,3.4],[163.3,78.2,2.4,3.3]],[[149.1,80.3,4.9,3.4],[159.6,80.4,2.4,3.3]]],
    "silver_tabby_round_soft":[[[149.7,73.6,5.1,3.7],[168.6,73.3,2.4,3.3]],[[149.9,73.7,5.1,3.7],[168.9,73.1,2.4,3.3]]],
    "silver_tabby_round_point":[[[147,79.9,5,3.4],[164.9,79.7,2.4,3.2]],[[146.4,81.1,5,3.4],[162.8,80.4,2.4,3.2]]],
    "orange_white_slim_soft":[[[148.1,72.3,4.9,3.4],[165.5,71.9,2.4,3.2]],[[144.8,73.9,4.9,3.4],[162.8,72.9,2.4,3.2]]],
    "orange_white_slim_point":[[[149.1,77.8,4.7,3.5],[165.9,77.7,2.3,3.3]],[[143.8,78.3,4.7,3.5],[158.9,77.3,2.3,3.3]]],
    "orange_white_round_soft":[[[148.7,75.1,5.1,3.5],[167.9,74.9,2.5,3.3]],[[145.4,75.4,5.1,3.5],[164.9,74.3,2.5,3.3]]],
    "orange_white_round_point":[[[147.7,79.9,4.9,3.5],[165.4,80,2.3,3.3]],[[145.4,80.6,4.9,3.5],[162.6,80.1,2.3,3.3]]],
    "cow_slim_soft":[[[145.9,72.7,4.9,3.5],[164.2,72.1,2.3,3.3]],[[147.3,73.2,4.9,3.5],[160.3,74.2,2.3,3.3]]],
    "cow_slim_point":[[[147.8,78.1,5,3.6],[164.7,77.5,2.3,3.2]],[[146.4,78.1,5,3.6],[163.3,77.1,2.3,3.2]]],
    "cow_round_soft":[[[149.4,73.1,4.9,3.6],[168.5,72.1,2.5,3.2]],[[149.1,73.5,4.9,3.6],[162.2,73.9,2.5,3.2]]],
    "cow_round_point":[[[149,78.9,5,3.5],[166.1,78.5,2.4,3.2]],[[146.7,80.4,5,3.5],[167.3,79.4,2.4,3.2]]],
    "calico_slim_soft":[[[150.4,72.5,4.7,3.3],[167.3,71.7,2.2,3.1]],[[147.5,73.2,4.7,3.3],[164,72.1,2.2,3.1]]],
    "calico_slim_point":[[[148.8,78.6,4.9,3.5],[164.7,77.7,2.3,3.3]],[[144.5,80.1,4.9,3.5],[159.2,79.6,2.3,3.3]]],
    "calico_round_soft":[[[148.9,74.4,5,3.5],[166.4,73.8,2.5,3.3]],[[146.8,73.9,5,3.5],[163.3,72.8,2.5,3.3]]],
    "calico_round_point":[[[147,80.6,5,3.6],[165.4,79.5,2.5,3.4]],[[144.1,80.8,5,3.6],[160.4,79.6,2.5,3.4]]]
  };
  const PENPEN_MOTION_TILES={walk:[0,1],walkBack:[2,3],blink:[4],smile:[5],greet:[6],carry:[7,8]};
  const PENPEN_PAINT_CACHE=new Map();
  const paintChoice=(id,list,day)=>list.some(choice=>choice.id===id&&day>=(choice.day||1))?id:list[0].id;
  function penpenStyle(look,day) {
    const p=look?.paint;
    if(!p)return null;
    return {fur:paintChoice(p.fur,PENPEN_FURS,day),eye:paintChoice(p.eye==='olive'?'green':p.eye,PENPEN_EYES,day),
      apron:paintChoice(p.apron,PENPEN_APRONS,day),build:paintChoice(p.build,PENPEN_BUILDS,day),
      ears:paintChoice(p.ears==='fold'?'soft':p.ears,PENPEN_FACES,day)};
  }
  function penpenModel(style=PAINT_DEFAULT) {
    const key=[style.fur,style.build,style.ears==='pointed'?'point':'soft'].join('_');
    const newAnchors=PENPEN_G080_ANCHORS[key];
    return {key,image:gardenArt('penpen_'+(newAnchors?'g080':'g078')+'_'+key,'webp'),anchors:newAnchors||PENPEN_G078_ANCHORS[key]};
  }
  function penpenSprite(style,pose='stand') {
    style ||= PAINT_DEFAULT;
    const {key,image,anchors}=penpenModel(style);
    PAINTED.add(image);
    if(!ok(image)||!anchors){
      const base=gardenArt('s_penpen_empty'+(pose==='stand'?'':'_'+pose));PAINTED.add(base);return base;
    }
    const tiles=PENPEN_MOTION_TILES[pose];
    const motion=tiles&&PENPEN_G080_ANCHORS[key]?gardenArt('penpen_motion_g081_'+key,'webp'):null;
    if(motion&&!ok(motion))return penpenSprite(style);
    const native=ok(motion);
    if(!native)pose=['walk','walkBack','carry'].includes(pose)?'walk':'stand';
    if(pose==='stand'&&style.eye==='amber'&&style.apron==='rose')return image;
    const cacheKey=[key,style.eye,style.apron,pose].join('/');
    if(PENPEN_PAINT_CACHE.has(cacheKey))return PENPEN_PAINT_CACHE.get(cacheKey);
    const cells=native?tiles.length:1;
    const frame=document.createElement('canvas');frame.width=cells*256;frame.height=256;
    const painter=frame.getContext('2d');
    const iris=PENPEN_EYES.find(i=>i.id===style.eye);
    const eyes=style.eye==='amber'?null:[hex(iris.color),hex(iris.other||iris.color)];
    const apron=style.apron==='rose'?null:hex(PENPEN_APRONS.find(o=>o.id===style.apron).color);
    if(native)tiles.forEach((tile,i)=>{
      painter.drawImage(motion,tile*256,0,256,256,i*256,0,256,256);
      const placement=tile<2?PENPEN_STEP_EYES[key][tile]:tile<5?[]:anchors.eye;
      if(eyes||apron)tintPenpenFrame(painter,i,placement,eyes,apron,true);
    });
    else{
      painter.drawImage(image,0,0);
      if(eyes||apron)tintPenpenFrame(painter,0,anchors.eye,eyes,apron,Boolean(PENPEN_G080_ANCHORS[key]));
    }
    const art=!native&&pose==='walk'?penpenWalkFrames(frame,anchors.legs):frame;
    const result=new Image();result.src=art.toDataURL('image/png');PAINTED.add(result);
    if(PENPEN_PAINT_CACHE.size>=40)PENPEN_PAINT_CACHE.delete(PENPEN_PAINT_CACHE.keys().next().value);
    PENPEN_PAINT_CACHE.set(cacheKey,result);return result;
  }
  function tintPenpenFrame(painter,tile,placement,eyes,apron,patterned){
    const pixels=painter.getImageData(tile*256,0,256,256),data=pixels.data;
    for(let y=36;y<210;y++)for(let x=48;x<224;x++){
      const i=(y*256+x)*4;
      if(data[i+3]<20)continue;
      const r=data[i],g=data[i+1],b=data[i+2],light=r*.299+g*.587+b*.114;
      const j=eyes?placement.findIndex(([px,py,rx,ry])=>((x-px)/rx)**2+((y-py)/ry)**2<=1):-1;
      const color=j>=0&&light>46&&light<205&&r-b>10?eyes[j]:
        apron&&y>105&&y<205&&r-g>12&&g-b<25&&r-b>18&&(!patterned||r-g>(g-b)*1.18+6)?apron:null;
      if(!color)continue;
      const tone=color[0]*.299+color[1]*.587+color[2]*.114;
      for(let c=0;c<3;c++)data[i+c]=data[i+c]*.13+(color[c]+(light-tone)*.76)*.87;
    }
    painter.putImageData(pixels,tile*256,0);
  }
  function penpenWalkFrames(frame,[mid,hip]) {
    const sheet=document.createElement('canvas');sheet.width=1024;sheet.height=256;
    const ctx=sheet.getContext('2d');
    for(const [i,stride] of [1,.3,-1,-.3].entries()){
      ctx.save();ctx.translate(i*256,-Math.abs(stride));
      ctx.drawImage(frame,0,0,256,hip,0,0,256,hip);
      for(const [x,width,sign] of [[0,mid,-1],[mid,256-mid,1]]){
        const leg=256-hip,swing=sign*stride;
        ctx.save();ctx.translate(x,hip);ctx.transform(1,0,swing*8/leg,1-Math.max(0,swing)*.17,0,0);
        ctx.drawImage(frame,x,hip,width,leg,0,0,width,leg);ctx.restore();
      }
      ctx.restore();
    }
    return sheet;
  }
  function openPaintedCreator(profile,thenStart,fromCottage){
    const box=$('#creator');
    box.classList.add('painted-creator');
    const legacyLook=profile.legacyLook||(profile.look&&!profile.look.paint&&!plainLook(profile.look)?profile.look:null);
    const aprons=thenStart?PENPEN_APRONS.filter(option=>!option.day):wardrobeAprons(profile.day);
    const options=[['fur','毛色花纹',PENPEN_FURS],['build','体型',PENPEN_BUILDS],['ears','脸型和耳朵',PENPEN_FACES],['eye','眼色',PENPEN_EYES],['apron','围裙',aprons]];
    const look=penpenStyle(profile.look,profile.day)||{...PAINT_DEFAULT};
    const wardrobeLesson=fromCottage&&!save.did.wardrobe;
    let triedApron=false;
    let legacy=Boolean(legacyLook&&!profile.look?.paint);
    const finish=()=>{
      const list=loadSaves();
      const t=list.find(row=>row.id===profile.id)||profile;
      if(legacyLook)t.legacyLook=legacyLook;
      t.look=legacy?legacyLook:{...LOOK0,paint:{...look}};
      t.updated=Date.now();
      if(!list.some(row=>row.id===t.id))list.push(t);
      storeSaves(list);
      if(thenStart){startSave(t.id);return;}
      if(save?.id===t.id){save.look=t.look;save.legacyLook=t.legacyLook;buildPlayerSprites(t.look);did('look');}
      if(fromCottage&&G){did('wardrobe');persist();openCottage();return;}
      if(G&&save?.id===t.id){G.paused=false;show('hud-screen');return;}
      renderSaves();show('title');
    };
    const cancel=()=>{
      if(fromCottage&&G){openCottage();return;}
      if(G&&save?.id===profile.id){G.paused=false;show('hud-screen');return;}
      renderSaves();show('title');
    };
    const render=()=>{
      const scroll=box.querySelector('.cr-right')?.scrollTop||0;
      const selection=penpenModel(look).image;
      if(!legacy&&!selection.complete)selection.addEventListener('load',()=>{if(box.classList.contains('show'))render();},{once:true});
      const picture=legacy?dataURL(catSVG({...LOOK0,...legacyLook},'front',{w:400,h:440})):penpenSprite(look).src;
      box.innerHTML=`<div class="cr-left"><img id="cr-img" src="${picture}" alt="手绘盆盆"><div class="cr-name">${escapeHTML(profile.name)}</div></div>
        <div class="cr-right"><header><h2>${fromCottage?'衣柜':'捏脸'}</h2><button id="cr-cancel" aria-label="返回">‹ 返回</button></header>
        ${wardrobeLesson?'<p id="cr-instruction">试穿一件围裙，再点「换好了」回小屋。</p>':''}
        ${legacyLook?`<button class="pill ${legacy?'on':''}" id="cr-legacy">原来保存的样子</button>`:''}
        ${options.filter(([key])=>thenStart||key!=='fur').map(([key,title,list])=>`<div class="paint-row"><b>${title}</b><div class="paint-options">${list.filter(o=>profile.day>=(o.day||1)).map(o=>{
          const chosen=!legacy&&look[key]===o.id;
          const visual=key==='apron'?`<img alt="" src="${gardenArt('penpen_outfit_'+o.id+(o.day?'_g076':'_g074'),'webp').src}">`:o.color?`<span class="paint-chip" style="--swatch:${o.color}"></span>`:'';
          return `<button type="button" data-k="${key}" data-v="${o.id}" aria-pressed="${chosen}" class="pill">${visual}<span>${o.label}</span></button>`;
        }).join('')}</div></div>`).join('')}
        <button class="go" id="cr-done">${thenStart?'确认造型':'换好了'}</button></div>`;
      box.querySelector('.cr-right').scrollTop=scroll;
      box.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{look[b.dataset.k]=b.dataset.v;legacy=false;if(b.dataset.k==='apron')triedApron=true;sfx.tap();render();});
      box.dataset.wardrobeCue=wardrobeLesson?(triedApron?'confirm':'apron'):'';
      $('#cr-cancel').disabled=wardrobeLesson;
      $('#cr-done').disabled=wardrobeLesson&&!triedApron;
      $('#cr-cancel').onclick=cancel;$('#cr-done').onclick=finish;
      const old=$('#cr-legacy');if(old)old.onclick=()=>{legacy=true;render();};
    };
    render();show('creator');
  }
  function buildPlayerSprites(look) {
    SPR.pLook=SUZHOU?penpenStyle(look,save?.day||1):null;
    if(SPR.pLook){const {key}=penpenModel(SPR.pLook);if(PENPEN_G080_ANCHORS[key])gardenArt('penpen_motion_g081_'+key,'webp');}
    SPR.pPaint = !!SPR.pLook||plainLook(look); // 没捏过的盆盆用画好的图；捏过的保留自己的样子
    SPR.pF = svgImg(catSVG(look, 'front', BIG));
    SPR.pB = svgImg(catSVG(look, 'back', BIG));
    SPR.pBlink = svgImg(catSVG(look, 'front', { ...BIG, blink: true }));
    SPR.pWalk = SUZHOU && !SPR.pPaint ? ['front', 'back'].map((direction) =>
      [1, 0.35, -1, -0.35].map((stride) => svgImg(catSVG(look, direction, { ...BIG, stride })))) : null;
  }

  // ---------- 数据：炊具、食材、菜单 ----------
  // 同一种炊具一次只能做一道菜（排队），不同炊具可以同时开火
  const WARES = {
    wok: { n: '炒锅', x: 62, y: 404 }, pot: { n: '面锅', x: 150, y: 400 },
    steamer: { n: '蒸笼', x: 254, y: 388, up: 'steamer' }, clay: { n: '砂锅', x: 332, y: 388, up: 'clay' },
  };
  const ING = {
    yakbeef:{n:'牦牛肉',src:'雪山牧场',price:19},
    tofu: { n: '豆腐', src: '早市', price: 4 }, beef: { n: '牛肉', src: '早市', price: 6 }, pork: { n: '叉烧肉', src: '早市', price: 6 },
    chili: { n: '辣椒', src: '菜地', price: 5 }, peanut: { n: '花生', src: '菜地', price: 4 },
    shrimp: { n: '鲜虾', src: '池塘', price: 7 }, fish: { n: '鲜鱼', src: '池塘', price: 8 }, egg: { n: '鸡蛋', src: '鸡舍', price: 4 },
    rice: { n: '糯米粉', src: '早市', price: 3 }, tealeaf: { n: '茶叶', src: '茶园', price: 9 },
  };
  // tops：最多两样可选配料 [名字, 默认放不放]
  const DISH = {
    mapo: { n: '麻婆豆腐', tags: ['麻', '辣', '肉'], price: 30, cook: 6, ware: 'wok', ing: 'tofu', tops: [['花椒', 1], ['葱花', 1]] },
    gongbao: { n: '宫保鸡丁', tags: ['辣', '甜', '肉', '花生'], price: 34, cook: 7, ware: 'wok', ing: 'chili', tops: [['花生', 1], ['干辣椒', 1]] },
    mian: { n: '清汤牛肉面', tags: ['面', '肉', '香菜'], price: 28, cook: 6, ware: 'pot', ing: 'beef', tops: [['香菜', 1], ['辣油', 0]] },
    yakmian: { n: '雪山牦牛红烧面', tags: ['面', '肉'], price: 39, cook: 9, ware: 'pot', ing: 'yakbeef', tops: [['葱花', 1], ['辣油', 0]] },
    dandan: { n: '担担面', tags: ['麻', '辣', '面', '花生'], price: 24, cook: 5, ware: 'pot', ing: 'peanut', tops: [['花生碎', 1], ['辣油', 1]] },
    xiajiao: { n: '虾饺', tags: ['海鲜', '清淡'], price: 26, cook: 5, ware: 'steamer', ing: 'shrimp', tops: [['醋', 0]] },
    chashao: { n: '叉烧饭', tags: ['米饭', '肉', '甜'], price: 32, cook: 7, ware: 'clay', ing: 'pork', tops: [['青菜', 1], ['煎蛋', 0]] },
    baozai: { n: '煲仔饭', tags: ['米饭', '肉', '蛋', '清淡'], price: 36, cook: 8, ware: 'clay', ing: 'egg', tops: [['青菜', 1], ['腊肠', 1]] },
    shuizhu: { n: '水煮鱼', tags: ['麻', '辣', '海鲜'], price: 38, cook: 8, ware: 'wok', ing: 'fish', tops: [['花椒', 1], ['香菜', 1]] },
    qingzheng: { n: '清蒸鱼', tags: ['海鲜', '清淡'], price: 36, cook: 7, ware: 'steamer', ing: 'fish', tops: [['葱丝', 1], ['姜丝', 1]] },
    guihua: { n: '桂花糕', tags: ['甜', '清淡'], price: 16, cook: 4, ware: 'steamer', ing: 'rice', tops: [], dessert: true }, // 甜品：饭后加点
  };
  // ---------- 第一周成长节奏：每天只开放一点新东西（之后沿用第 7 天） ----------
  const PROG_ADD = {
    1: { title: '开张啦', tables: [1, 3], ...(SUZHOU?{map:['market','plot'],plots:1,seeds:['peanut','chili'],water:true}:{}), dishes: ['mapo', SUZHOU ? 'dandan' : 'mian'], slots: 2, ings: ['tofu', SUZHOU ? 'peanut' : 'beef'] },
    2: { title: SUZHOU?'第一次收成':'种菜', tables: [2], map: SUZHOU?[]:['market','plot','mirror'], plots: 1, seeds: SUZHOU?[]:['chili'], water: true },
    3: { title:SUZHOU?'收菜 · 新菜':'收菜 · 钓鱼', tables: [4], map:SUZHOU?['mail']:['pond','mail'], plots: 2, seeds: SUZHOU?[]:['peanut'], ings: ['chili', 'peanut'], dishes: ['gongbao'], slots: 3, staff: ['laoer'], dance: true },
    4: { title:SUZHOU?'鲜鱼 · 采茶':'喝茶', plots: 3, map: SUZHOU?['pond','tea','cottage']:['tea'], ings: ['tealeaf'], drinks: ['jasmine'] },
    5: { title: '点心', tables: [5], map: ['coop'], wares: ['steamer'], drinks: ['plum', 'soy'], slots: 4, ings: ['rice', ...(SUZHOU ? ['shrimp'] : [])], dishes: SUZHOU ? ['xiajiao'] : [] },
    6: { title: '田边的咪咪', plots: 4, staff: ['mimi'], drinks: ['puer'], ings: ['pork'] },
    7: { title: '猫猫日报', slots: 5, news: true },
  };
  const TABLE_NUMBERS = Object.values(PROG_ADD).flatMap((entry) => entry.tables || []);
  const tableNumber = (id) => SUZHOU ? TABLE_NUMBERS.indexOf(id) + 1 || id : id;
  const wardrobeOpen=day=>prog(day).map.includes('cottage');
  const wardrobeAprons=day=>wardrobeOpen(day)?PENPEN_APRONS.filter(option=>day>=(option.day||1)):[];
  const PROG_CACHE = {};
  function prog(day = save ? save.day : 1) {
    day = Math.min(7, Math.max(1, day));
    if (PROG_CACHE[day]) return PROG_CACHE[day];
    const p = { tables: [], map: ['door'], plots: 0, seeds: [], dishes: [], drinks: [], staff: [], wares: ['wok', 'pot'], ings: [], slots: 2, water: false, dance: false, news: false };
    for (let d = 1; d <= day; d++) for (const [k, v] of Object.entries(PROG_ADD[d])) p[k] = Array.isArray(v) ? p[k].concat(v) : v;
    return (PROG_CACHE[day] = p);
  }
  const openDay = (key, val) => { for (let d = 1; d <= 7; d++) { const v = PROG_ADD[d][key]; if (Array.isArray(v) ? v.includes(val) : v !== undefined && v >= val) return d; } return 99; };
  const hasWare = (w) => prog().wares.includes(w) || (WARES[w].up && has(WARES[w].up));
  const stockOf = (ing) => (save && save.stock && save.stock[ing]) || 0;
  // 会做的菜：按天学会的 + 呆猫寄来的食谱 + 老大试菜发明的
  const knownDish = (k) => prog().dishes.includes(k) || ((save && save.recipes) || []).includes(k);
  const dishList = () => Object.keys(DISH).filter(knownDish);
  const isNewDish = (k) => openDay('dishes', k) === save.day || (save.recipeDay || {})[k] === save.day;
  function learnRecipe(k) { save.recipes = save.recipes || []; if (save.recipes.includes(k)) return false; save.recipes.push(k); save.recipeDay = save.recipeDay || {}; save.recipeDay[k] = save.day; save.menuNew = true; return true; }
  // 老大试菜：到了那天、有那件炊具，就会冒出一个灵感；选对食材和炊具就发明出来
  const INVENT = {
    shuizhu: { ing: 'fish', ware: 'wok', day: 4, idea: '鱼片下炒锅，浇一勺滚烫的红油……' },
    qingzheng: { ing: 'fish', ware: 'steamer', day: 5, idea: '这么鲜的鱼，放蒸笼里蒸一蒸最好。' },
    guihua: { ing: 'rice', ware: 'steamer', day: 5, idea: '把糯米粉抹匀，蒸成带桂花香的小方糕。' },
    baozai: { ing: 'egg', ware: 'clay', day: 6, idea: '砂锅焖一锅饭，上面卧个蛋。' },
  };
  const ideasNow = () => Object.keys(INVENT).filter(k=>(SUZHOU||k!=='guihua')&&!knownDish(k)&&save.day>=INVENT[k].day&&hasWare(INVENT[k].ware));
  const ideaNow = () => ideasNow()[0];
  const SPD = () => 0.8 + 0.07 * Math.min(3, (save && save.spd) || 0); // 走路速度：一开始慢一点，泡温泉、练广场舞、呆猫寄的钙片会变快
  function speedUp(why, x, y) { save.spd = Math.min(3, (save.spd || 0) + 1); if (G) float(x, y, `${why}，跑得更快了！`, '#3f7a34', 'heart', 2.4); sfx.ding(); }
  const onMenu = (k) => knownDish(k) && hasWare(DISH[k].ware);
  const canCook = (k) => onMenu(k) && stockOf(DISH[k].ing) > 0;
  const dessertsNow = () => Object.keys(DISH).filter((k) => DISH[k].dessert && onMenu(k));
  const menuSlots = () => SUZHOU ? Math.min(prog().slots, 4 - (save.offerDesserts===false ? 0 : dessertsNow().length)) : prog().slots;
  const mains = (list) => list.filter((k) => !DISH[k].dessert);
  const marketIngs=()=>prog().ings.concat(knownDish('yakmian')?['yakbeef']:[]);
  const menuNow = () => {
    const eligible = (k) => DISH[k] && !DISH[k].dessert && onMenu(k);
    const selected = [...new Set(((save && save.menu) || []).filter(eligible))];
    return (selected.length ? selected : Object.keys(DISH).filter(eligible)).slice(0, menuSlots()).concat(SUZHOU && save.offerDesserts===false ? [] : dessertsNow());
  };
  const useStock = (k, n = 1) => { save.stock[DISH[k].ing] = Math.max(0, stockOf(DISH[k].ing) - n); };

  // 顾客：menu = 普通客，直接点菜，配料要求很简单（也常常没要求）；omakase = 随缘客，说个口味让你挑
  const CT = [
    { id: 'shiba', tip: 'fixed', n: '柴犬上班族', kind: 'menu', w: 3, pat: 1.35, eat: 4, water: 0.1, picky: 0.5, sizes: [1, 1, 2, 2, 3],
      add: ['辣油', '干辣椒', '花椒'], no: ['香菜', '葱花'], blurb: '午休只有半小时，永远在看手表。',
      say: { order: '老板，快点！', happy: '好吃！下午开会有劲了！', angry: '太慢了，我走了！', bad: '说了不要的！', water: '先来杯水，渴死了。' } },
    { id: 'bunny', tip: 'candy', n: '兔子小学生', kind: 'menu', w: 2, pat: 1.0, eat: 6, water: 0.4, picky: 0.7, sizes: [1, 2, 2, 3, 4],
      add: ['煎蛋', '醋'], no: ['香菜', '花生', '花生碎', '辣油', '干辣椒', '花椒'], blurb: '放学和同学一起来，挑食但很有礼貌。',
      say: { order: '我想好啦！', happy: '耶！好好吃！', angry: '呜呜，好饿……', bad: '我不吃这个……', water: '可以先给我一杯水吗？' } },
    { id: 'raccoon', tip: 'goods', n: '狸猫阿姨', kind: 'menu', w: 3, pat: 0.95, eat: 7, water: 0.5, picky: 0.4, sizes: [1, 2, 3, 4, 4],
      add: ['煎蛋', '醋', '腊肠'], no: ['香菜'], blurb: '买菜路过，最爱打听今天有没有特价。',
      say: { order: '老板，今天有特价吗？', happy: '划算！下次带姐妹来！', angry: '不吃了不吃了！', bad: '这个我不要的呀！', water: '先倒杯水，走得口干。' } },
    { id: 'neko', tip: 'fishy', n: '猫街坊', kind: 'menu', w: 2.5, pat: 1.1, eat: 6, water: 0.35, picky: 0.5, sizes: [1, 2, 2, 3, 4],
      add: ['醋', '煎蛋'], no: ['辣油', '花椒', '香菜'], blurb: '胖橘、波斯、三花、奶牛……巷子里的猫邻居，一桌各有各的样子。',
      say: { order: '喵，就这个！', happy: '吃饱了，回去晒太阳~', angry: '哼，不等了。', bad: '这个味道不对喵。', water: '先来碗水。' } },
    { id: 'panda', tip: 'generous', n: '熊猫奶奶', kind: 'omakase', w: 1.5, pat: 0.6, eat: 9, water: 0.7, sizes: [1, 1, 2],
      likes: ['清淡', '面', '米饭', '海鲜', '蛋', '甜'], dislikes: ['香菜', '花生'], hates: ['辣', '麻'], blurb: '不着急，你看着做就好。',
      say: { order: '这餐，上你们的特色菜。', happy: '真好吃，跟我做的一样香。', angry: '唉，等不动啦。', bad: '哎呀，奶奶吃不了这个呀。', water: '先给奶奶倒杯温水。' } },
    { id: 'fox', tip: 'perfect', n: '狐狸美食家', kind: 'omakase', w: 1, pat: 1.0, eat: 7, water: 0.2, sizes: [1, 1, 2],
      likes: ['麻', '辣', '海鲜', '花生', '面'], dislikes: ['清淡', '米饭', '香菜'], hates: ['甜'], blurb: '拿着小本子，吃一口记一笔。',
      say: { order: '主厨推荐吧，让我看看你的手艺。', happy: '嗯……可以写进我的美食笔记。', angry: '服务太慢，减分。', bad: '不合格，这个我不吃。', water: '先上一杯水，清清口。' } },
  ];
  const EASTER_GUESTS = [
    {id:'paper-rabbit',art:'rabbit',n:'纸耳兔客',day:5,time:46,budget:58,tip:'fixed',likes:['甜','面','清淡'],hates:[],
      greeting:'我天生就是这副耳朵。',intro:'一只耳朵有笔直的折痕，头巾下藏着一段系绳。',
      story:'他终于解开纸耳朵，说自己是戏班里的跑场演员。下回去看戏，凭票还能坐前排。',reward:'戏班票'},
    {id:'xiezhi',art:'xiezhi',n:'戴斗笠的獬豸',day:7,time:60,budget:65,tip:'generous',likes:['麻','辣','海鲜','清淡'],hates:[],
      greeting:'辣，我替同桌问的。',intro:'斗笠稍微一歪，露出一只藏着的小角。',
      story:'两位的口味各不相同。獬豸把旧渡口的传闻记在手抄册里，留给了盆盆。',reward:'地方异闻册'},
    {id:'qilin',art:'qilin',n:'灯下麒麟',day:8,time:135,budget:62,tip:'generous',likes:['面','肉','清淡'],hates:[],
      greeting:'把热的留给冷的那位。',intro:'灯笼映着鬃毛。他在石阶上等了等怕冷的同伴。',
      story:'热汤面端上来后，两位安安静静地挨近些坐。他留下了一盏巴掌大的灯。',reward:'麒麟小灯'},
  ].map(guest=>({...guest,kind:'menu',pat:.9,eat:7,blurb:guest.intro,say:{happy:'今日叨扰了。',angry:'我们改日再来。',bad:'请再看看这份单。'}}));
  const EASTER_BY_ID=Object.fromEntries(EASTER_GUESTS.map(guest=>[guest.id,guest]));
  // 小费习惯：每种客人不一样，写在笔记里
  const CRITIC={id:'critic',n:'挑剔的美食评论员',kind:'omakase',tip:'perfect',pat:.85,eat:7,sizes:[1],
    likes:['清淡','海鲜','面'],dislikes:[],hates:['辣'],
    say:{order:'……就这儿？',happy:'这火候，倒是准。',angry:'改日再试。',bad:'这道与点的不符。',water:''}};
  const TIP_TXT = { fishy: '照常给小费，开心了还会叼来一条鱼', fixed: '固定给一点点，吃得特别满意翻倍', candy: '零花钱不多，开心了送你一颗糖（人气 +1）', goods: '小费给一半，另一半塞点菜给你', generous: '心情好就多给，最大方', perfect: '每道都合口味才给大红包，不然一分不给' };
  const TAG_WORD = { '清淡': '想吃点清淡的', '米饭': '想吃点米饭', '海鲜': '想吃点海鲜', '蛋': '想吃带蛋的', '甜': '想吃点甜口的', '麻': '想吃麻的', '辣': '想吃辣的', '花生': '想吃点带花生的', '面': '想吃碗面', '肉': '想吃肉' };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pickW = (arr) => { let r = Math.random() * arr.reduce((s, x) => s + x.w, 0); for (const x of arr) { r -= x.w; if (r <= 0) return x; } return arr[0]; };
  // 图鉴记录
  const dexOf = (id) => { save.dex = save.dex || {}; const d = (save.dex[id] = save.dex[id] || { met: 0, likes: [], hates: [], reqs: [] }); d.dislikes ||= [];d.drinks ||= [];return d; };
  const NOTE_TASTE_LABEL = {likes:'喜欢',dislikes:'不太喜欢',hates:'不吃',drinks:'常点'};
  function markNote(id, entries=[], required=false) {
    save.noteNew=id;
    if(!SUZHOU)return;
    const pending=(save.noteUnread||={});
    pending[id]=[...new Set([...(pending[id]||[]),...entries])];
    if(required)(save.requiredGuestNotes||={})[id]=true;
    persist();
  }
  function learn(c, list, tags) {
    const d = dexOf(c.type.id), got = [];
    for (const t of tags) if (!d[list].includes(t)) { d[list].push(t); got.push(t); }
    if(!got.length)return [];
    if(SUZHOU) { markNote(c.type.id,got.map(tag=>NOTE_TASTE_LABEL[list]+tag),c.type.kind==='omakase'&&list!=='drinks');return got; }
    if (got.length) { markNote(c.type.id); const a = anchor(c); float(a.x, a.y - 96, `记进笔记：${c.type.n}${{ likes: '喜欢', dislikes: '不太喜欢', hates: '不吃', drinks: '常点' }[list]}「${got.join('、')}」`, list === 'likes' ? '#3f7a34' : '#a8322a', null, 2.6); }
  }

  // 茶水：除了免费的茶水，客人还会点饮料（在茶水台现泡，不占炊具）
  const DRINKS = {
    water: { n: '茶水', s: '茶水', price: 0, sweet: false, col: '#cfe6f2', cup: 'glass', brew: 0.6, verb: '倒', x: 150, y: 588 },
    // 每种饮品在茶水台有自己的器具、做法和时间
    jasmine: { n: '茉莉花茶', s: '茉莉', leaf: true, price: 8, sweet: false, col: '#e0cf7a', cup: 'tea', brew: 3, verb: '泡', x: 22, y: 586 },
    puer: { n: '普洱', s: '普洱', leaf: true, price: 8, sweet: false, col: '#7a4a2a', cup: 'tea', brew: 4, verb: '冲', x: 54, y: 586 },
    plum: { n: '酸梅汤', s: '酸梅', price: 10, sweet: true, col: '#8a2f2a', cup: 'glass', brew: 1.5, verb: '舀', x: 86, y: 586 },
    soy: { n: '豆浆', s: '豆浆', price: 6, sweet: true, col: '#f3eee0', cup: 'bowl', brew: 1.5, verb: '盛', x: 118, y: 588 },
  };
  const drinkList = () => (prog().water ? ['water'] : []).concat(SUZHOU && save.drinkMenu ? prog().drinks.filter(k=>save.drinkMenu.includes(k)) : prog().drinks);
  function pickDrink(c) {
    if (c.script) return null; // 茶水和饮品合在一起：一位客人最多要一杯
    const can = prog().drinks.filter((k) => !DRINKS[k].leaf || stockOf('tealeaf') > 0); // 没茶叶就不卖茶
    if (can.length && Math.random() < (c.type.kind === 'omakase' ? 0.55 : 0.45)) {
      const sweet = c.type.kind === 'omakase' ? c.type.likes.includes('甜') : Math.random() < 0.4;
      const fit = can.filter((k) => DRINKS[k].sweet === sweet), k = pick(fit.length ? fit : can);
      if (DRINKS[k].leaf) save.stock.tealeaf = stockOf('tealeaf') - 1;
      return k;
    }
    if (prog().water && Math.random() < (c.type.water || 0.3) * (can.length ? 0.6 : 1)) return 'water';
    return null;
  }
  // 给一伙客人里的一位生成点单
  function makeOrder(c) {
    if (SUZHOU) return makeGardenOrder(c);
    const t = c.type, plan = c.script && c.script[c.members.length];
    if (plan && plan.dish) {
      const k = plan.dish; useStock(k);
      const tops = {}; DISH[k].tops.forEach(([n, d]) => { tops[n] = !!d; });
      const req = plan.req || null;
      if (req) { const d = dexOf(t.id), s = (req.t === 'no' ? '不要' : '加') + req.top; if (!d.reqs.includes(s)) { d.reqs.push(s); markNote(t.id); } }
      return { kind: 'menu', dish: k, tops, req, st: 'none', reserved: true, drink: null, dst: null };
    }
    if (plan && plan.want) { const d = dexOf(t.id); if (!d.likes.includes(plan.want)) { d.likes.push(plan.want); markNote(t.id); } return { kind: 'omakase', dish: null, want: plan.want, st: 'none', drink: null, dst: null }; }
    if (t.kind === 'menu') {
      const ok = mains(menuNow()).filter(canCook);
      if (!ok.length) return null;
      const wt = (k) => (trendOf(k) === 'hot' ? 3 : trendOf(k) === 'cold' ? 0.4 : 1)
        * (G.brief && DISH[k].tags.includes(G.brief.tag) ? 1.6 : 1);
      const favorite = c.regular && c.members.length < 2 && ok.includes(REGULAR_DISH);
      let r = Math.random() * ok.reduce((a, k) => a + wt(k), 0), k = ok[0];
      for (const x of ok) { r -= wt(x); if (r <= 0) { k = x; break; } }
      if (favorite) k = REGULAR_DISH;
      useStock(k);
      const tops = {}; DISH[k].tops.forEach(([n, d]) => { tops[n] = !!d; });
      const cand = DISH[k].tops.filter(([n, d]) => (d && t.no.includes(n)) || (!d && t.add.includes(n)));
      const req = cand.length && Math.random() < t.picky * (save.day <= 3 ? 0.3 : 1) ? (([n, d]) => ({ t: d ? 'no' : 'add', top: n }))(pick(cand)) : null;
      if (req) { const d = dexOf(t.id), s = (req.t === 'no' ? '不要' : '加') + req.top; if (!d.reqs.includes(s)) d.reqs.push(s); }
      const dr = pickDrink(c);
      return { kind: 'menu', dish: k, tops, req, st: 'none', reserved: true, drink: dr, dst: dr ? 'none' : null };
    }
    const okDishes = mains(menuNow()).filter((k) => canCook(k) && !DISH[k].tags.some((x) => t.hates.includes(x)));
    const wants = shuffle(t.likes).filter((w) => okDishes.some((k) => DISH[k].tags.includes(w)));
    const hot = save.trend && save.trend.day === save.day && wants.includes(save.trend.hot) && Math.random() < 0.6 ? save.trend.hot : null;
    if (!okDishes.length) return null;
    const want = hot || wants[0] || okDishes.map((k) => DISH[k].tags.find((x) => !t.dislikes.includes(x))).find(Boolean) || DISH[okDishes[0]].tags[0];
    const d = dexOf(t.id); if (!d.likes.includes(want)) { d.likes.push(want); markNote(t.id); } // 说出口的口味直接记进笔记
    const dr = pickDrink(c);
    return { kind: 'omakase', dish: null, want, st: 'none', drink: dr, dst: dr ? 'none' : null };
  }
  const orderLine = (m) => (m.kind === 'menu' ? `${DISH[m.requested || m.dish]?.n || '任选一道'}${m.req ? `，${m.req.t === 'no' ? '不要' : '多加'}${m.req.top}！` : '。'}` : `${TAG_WORD[m.want] || '想吃点' + m.want + '的'}。`)
    + (m.drink ? `再来一杯${DRINKS[m.drink].n}。` : '');

  // ---------- 场景布局：坐标来自 layout.json（构建时内联为 PENPEN_LAYOUT），缺了就用下面的老数值 ----------
  const LAYOUT = typeof PENPEN_LAYOUT !== 'undefined' ? PENPEN_LAYOUT : null;
  const LI = {}; if (LAYOUT) for (const it of LAYOUT.items) LI[it.id] = it;
  const LP = (id, i = 0) => { const it = LI[id]; const s = it && it.stand && it.stand[i]; return s ? { x: s[0], y: s[1] } : null; };
  const LA = (id) => { const it = LI[id]; return it && it.anchor ? { x: it.anchor[0], y: it.anchor[1] } : null; };
  for (const w in WARES) { const a = LA('stove.' + w); if (a) { WARES[w].x = a.x; WARES[w].y = a.y; } }
  // 坐标按 GPT 店内底图换算（源图 1536×1024，裁掉上 60 下 100，缩到 1280×720）
  const K = (y) => SUZHOU ? Math.max(0.85, Math.min(1.04, 0.9 + (y - 380) * 0.0007)) : Math.max(0.7, Math.min(0.95, 0.7 + (y - 380) * 0.0009)); // 远小近大（比以前小两成，好放下更多桌）
  const TW = { 2: 124, 4: 176 };
  // 座位：后排（面朝我们）+ 前排（背对我们），先坐后排
  const SEATS = { 2: [[0, -30, 0], [0, 54, 1]], 4: [[-44, -30, 0], [44, -30, 0], [-44, 54, 1], [44, 54, 1]] };
  // 后排三张、前排两张；第 1 天两张 2 人桌，之后按天加（见 PROG_ADD.tables）
  const TABLES = LAYOUT ? LAYOUT.items.filter((it) => it.kind === 'table').map((it) => ({ id: +it.id.split('.')[1], cx: it.anchor[0], cy: it.anchor[1], size: it.seats, L: it })) : [
    { id: 1, cx: 505, cy: 440, size: 2 }, { id: 2, cx: 545, cy: 628, size: 2 },
    { id: 3, cx: 745, cy: 438, size: 4 }, { id: 4, cx: 815, cy: 628, size: 4 },
    { id: 5, cx: 985, cy: 440, size: 2 },
  ];
  TABLES.forEach((t) => {
    t.k = K(t.cy + 40); const k = t.k, hw = TW[t.size] / 2 * k;
    t.seats = SEATS[t.size].map(([dx, dy, f]) => ({ x: t.cx + dx * k, y: t.cy + dy * k, front: !!f }));
    t.spot = { x: t.cx + hw + 40, y: t.cy + 30 };
    t.chip = { x: t.cx + hw + 10, y: t.cy - 44 * k };
    t.rx = hw + 22; t.ry = 70 * k;
    const L = t.L; if (!L) return; // 用 layout.json 的数值覆盖
    if (SUZHOU && L.scale) t.k = L.scale;
    if (L.seatPos) t.seats = L.seatPos.map(([x, y]) => ({ x, y, front: y > t.cy }));
    if (L.stand) t.spot = { x: L.stand[0][0], y: L.stand[0][1] };
    if (L.chip) t.chip = { x: L.chip[0], y: L.chip[1] };
    if (L.footprint) t.foot = L.footprint;
    if (L.hit) t.hit = L.hit;
  });
  const WIN = ART.room_b ? { x: 262, y: 30, w: 760, h: 234 } : { x: 274.2, y: 32.5, w: 730, h: 198.3 }; // 窗户（品红区）；B 绘本水彩背景的窗洞
  const PASS = { slots: (LI.pass && LI.pass.slots) || [[232, 480], [282, 502], [220, 512], [268, 530], [258, 552]], tag: (LI.pass && LI.pass.label) || [376, 456], spot: LP('pass') || { x: 408, y: 520 } };
  const WATER = { ...(LA('tea') || { x: 206, y: 596 }), spot: LP('tea') || { x: 372, y: 600 } };
  const PASS_POINT = LA('pass') || { x: 260, y: 510 };
  const TEA_POINT = { x: WATER.x, y: WATER.y - 20 };
  const SPIKE = LI.rail && LI.rail.spike ? { x: LI.rail.spike[0], y: LI.rail.spike[1] } : null;
  const TICKET_POINT = SPIKE ? { x: SPIKE.x, y: SPIKE.y - (SUZHOU ? 4 : 30) } : PASS_POINT;
  const SINK = { ...(LA('sink') || { x: 410, y: 370 }), spot: LP('sink') || { x: 414, y: 428 } }; // 洗碗池：左上角，紧挨厨房
  const DOOR = LP('door') || LA('door') || { x: 1162, y: 396 }; // 客人进出走门槛内侧的站位（G-003）
  const ENTRY_STAIRS = SUZHOU ? {x:LAYOUT.scene.guestDoor.stairs[0],y:LAYOUT.scene.guestDoor.stairs[1]} : DOOR;
  const ENTRY_MENU = {x:1167,y:461};
  const HOST_POST = {x:985,y:373};
  const HOST_BELL = {x:957,y:253,stand:{x:973,y:404}};
  const HOST_PATROL=[{x:1006,y:404},{x:1036,y:397},{x:961,y:391}];
  const QSPOTS = SUZHOU
    ? LAYOUT.items.filter((it) => it.kind === 'queue').map((it) => ({ x: it.anchor[0], y: it.anchor[1], approach: LP(it.id), zone: it.zone }))
    : [1, 2, 3, 4].map((i, j) => LA('queue.' + i) || [{ x: 1192, y: 662 }, { x: 1240, y: 606 }, { x: 1192, y: 550 }, { x: 1240, y: 502 }][j]); // 先来的排在最下面，左右错开
  const IDLE = LP('idle.penpen') || { x: 712, y: 526 };
  const TEA = (() => { const a = LA('teacart'); return a ? { cx: a.x, cy: a.y, spot: LP('teacart') } : { cx: 1070, cy: 712, spot: { x: 1070, y: 660 } }; })(); // 茶台放在右前角
  const RACK = LA('menurack') || { x: 1056, y: 166 }; // 窗和门之间那块墙上挂的菜单木牌
  const RACK_HIT = LI.menurack && LI.menurack.hit; // G-006：点按区统一用 layout.json
  const SINK_HIT = (LI.sink && LI.sink.hit) || { x: 360, y: 312, w: 100, h: 88 };
  const SINK2 = SINK.spot;
  // 厨房台子的范围（不能走）
  const KITCHEN_POLY = [[0, 348], [208, 348], [382, 355], [377, 450], [358, 450], [358, 608], [248, 796], [0, 796]];
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const MAXQ = 6, PASS_MAX = 5;
  const LAOER_MAT = { x: 272, y: 307 };
  const STAFF_DEF = {
    laoda: { name: '老大', wage: 12 },
    shuai: { name: '阿福', wage: 8 },
    laoer: { name: '老二', wage: 30, home: SUZHOU ? LAOER_MAT : LP('staff.laoer') || { x: 450, y: 560 }, rest: SUZHOU ? LAOER_MAT : (LI['staff.laoer'] && { x: LI['staff.laoer'].rest[0], y: LI['staff.laoer'].rest[1] }) || { x: 470, y: 690 } },
    mimi: { name: '咪咪', wage: 30, home: LP('staff.mimi') || { x: 960, y: 712 }, rest: (LI['staff.mimi'] && { x: LI['staff.mimi'].rest[0], y: LI['staff.mimi'].rest[1] }) || { x: 1180, y: 700 } },
  };
  const TABLE_PURCHASE={2:{day:2,price:320},4:{day:4,price:540},5:{day:6,price:780}};
  const CREW_TRAINING = Object.values(TABLE_PURCHASE).map(({day},index)=>({day:day+1,cost:[180,300,480][index]}));
  const TRAINABLE_CREW = {laoda:'做菜和洗碗更快',shuai:'带位和走路更快',laoer:'送茶、上菜和收盘更快',mimi:'做农活时往返更快'};
  const trainingLevel = id => Math.min(CREW_TRAINING.length,Math.max(0,save?.crewTraining?.[id]||0));
  const crewPace = id => 1 + trainingLevel(id)*.12;
  const JOBS = [{ id: 'serve', n: '上菜' }, { id: 'drink', n: '上茶水' }, { id: 'bus', n: '收盘子' }, { id: 'farm', n: '农活' }, { id: 'rest', n: '休息' }];
  const DEFAULT_JOBS = { laoer: ['serve', 'drink'], mimi: ['farm'] }; // 咪咪负责外面：菜园、茶园、院子
  const UPGRADES = [
    { id: 'tea', n: '茶台', desc: '客人心情不好时端一杯茶过去，+2 颗心（每杯 ¥2）', day: 4, cost: 80 },
    { id: 'snack', n: '点心柜', desc: '送一碟点心，+3 颗心；客人退菜时也能哄回来（每碟 ¥5）', day: 5, cost: 150 },
    ...(SUZHOU ? [{ id: 'plates', n: '备用碟架', desc: '开店时多 4 只干净盘子，满桌同上菜时更宽裕。', day: 3, cost: 65 }] : []),
    { id: 'clay', n: '砂锅', desc: '新炊具：能做叉烧饭、煲仔饭（要叉烧肉、鸡蛋）', day: 6, cost: 160 },
  ];
  const has = (k) => !!(save && save.upgrades && save.upgrades[k]);
  const staffIds = () => prog().staff.filter(id=>!SUZHOU||id!=='mimi');
  const payrollIds=()=>SUZHOU?['laoda',...(save.day>=2?['shuai']:[]),...prog().staff]:staffIds();
  const jobsOf = (id) => { let j = save && save.jobs && save.jobs[id]; if (typeof j === 'string') j = [j]; if (j) j = [...new Set(j.map((x) => (x === 'water' ? 'drink' : x)))]; return j && j.length ? j : DEFAULT_JOBS[id]; };
  const resting = (id) => jobsOf(id)?.[0] === 'rest';
  const skipping = (id) => !!(save && save.skipDay === save.day && (save.skip || []).includes(id)); // D-001：欠薪的伙计这一天不来上班，在院子里晒太阳

  // 寻路（店里、白天大地图各一张网格）
  function makeGrid(cols, rows, isBlocked, tile = TS) {
    const b = [];
    for (let r = 0; r < rows; r++) { b.push([]); for (let c = 0; c < cols; c++) b[r].push(isBlocked(c * tile + tile / 2, r * tile + tile / 2)); }
    return { cols, rows, b, tile };
  }
  let SHOP_GRID = null;
  // 墙、台体、洗碗池、茶车（茶车买了才挡路，G-003）；开店时按存档重算
  const wallsNow = () => LAYOUT.items.filter((it) => it.footprint && it.kind !== 'table'
    && (!it.season || it.season === CUR_SE)
    && (!it.needs || it.needs.some((k) => { try { return has(k); } catch (e) { return false; } }))).map((it) => it.footprint);
  const buildShopGrid = (tables) => {
    const WALLS = LAYOUT ? wallsNow() : null;
    if (SUZHOU) {
      const tile = 20;
      const obstacles = WALLS.concat(tables.map((t) => t.foot));
      const walkArea = LAYOUT.scene.walkArea;
      const margin = LAYOUT.scene.footClearance;
      const samples = [[0, 0], [-margin, 0], [margin, 0], [0, -margin], [0, margin],
        [-margin, -margin], [-margin, margin], [margin, -margin], [margin, margin]];
      const blocked=(x,y)=>samples.some(([dx,dy])=>{
        const px=x+dx,py=y+dy;
        const outsideJamb=px>=970&&py<doorLine(px)&&(px<1007||px>1147);
        return outsideJamb||!inPoly(px,py,walkArea)||obstacles.some(p=>inPoly(px,py,p));
      });
      SHOP_GRID = makeGrid(W / tile, H / tile, blocked, tile);
      SHOP_GRID.blocked = blocked;
      return SHOP_GRID;
    }
    return (SHOP_GRID = WALLS ? makeGrid(COLS, ROWS, (x, y) => WALLS.some((P) => inPoly(x, y, P)) || tables.some((t) => (t.foot ? inPoly(x, y, t.foot) : ((x - t.cx) / t.rx) ** 2 + ((y - t.cy - 12) / t.ry) ** 2 < 1)))
    : makeGrid(COLS, ROWS, (x, y) => y < 340 || inPoly(x, y, KITCHEN_POLY) || x < 380 && y < 460
    || tables.some((t) => ((x - t.cx) / t.rx) ** 2 + ((y - t.cy - 12) / t.ry) ** 2 < 1)
    || (x > 1188 && y > 350 && y < 492) || ((() => { try { return has('tea') || has('snack'); } catch (e) { return false; } })() && Math.abs(x - TEA.cx) < 66 && y > TEA.cy - 50 && y < TEA.cy + 10) || (Math.abs(x - RACK.x) < 60 && y > RACK.y - 30 && y < RACK.y + 8) || (Math.abs(x - SINK.x) < 36 && y > SINK.y - 40 && y < SINK.y + 12))); };
  buildShopGrid(TABLES);
  const TEA_HIT = LI.teacart && LI.teacart.hit;
  const qCard = (c) => {
    const spot = SUZHOU && QSPOTS[c.qi];
    if (spot?.zone === 'outside' && c.y < doorLine(c.x)) return { x: c.x + 28, y: c.y - 42, w: 53, h: 35 };
    if (spot) return { x: c.x + (c.x > 1162 ? -115 : 55), y: c.y - 73, w: 58, h: 40 };
    return { x: c.x - 118, y: c.y - 95, w: 68, h: 50 };
  }; // 排队人数牌（左上）
  const qBody = (c) => ({ x: c.x - 51, y: c.y - (SUZHOU ? 116 : 100), w: 102, h: SUZHOU ? 123 : 120 }); // 排队这组人的身子
  const inRect = (x, y, r, pad = 0) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
  const DOCK = { x: 1400, y: 960, w: 150, h: 60 };
  const cubP = (a, b, c, d, t) => ({ x: a[0] * (1 - t) ** 3 + 3 * b[0] * t * (1 - t) ** 2 + 3 * c[0] * t * t * (1 - t) + d[0] * t ** 3, y: a[1] * (1 - t) ** 3 + 3 * b[1] * t * (1 - t) ** 2 + 3 * c[1] * t * t * (1 - t) + d[1] * t ** 3 });
  const STREAM = []; for (const sg of [[[1930, 230], [1880, 380], [1990, 520], [1925, 630]], [[1925, 630], [1880, 720], [1900, 820], [1880, 900]]]) for (let t = 0; t <= 1; t += 0.04) STREAM.push(cubP(...sg, t));
  const BRIDGE = { x: 1876, y: 596, w: 100, h: 64 };
  const WORLD_GRID = makeGrid(Math.ceil(WORLD_W / TS), Math.ceil(WORLD_H / TS), (x, y) => {
    const M = WMAP;
    if (inRect(x, y, M.shop) || inRect(x, y, { x: M.market.x, y: M.market.y + 60, w: M.market.w, h: 110 }) || inRect(x, y, { x: M.coop.x, y: M.coop.y + 40, w: M.coop.w, h: M.coop.h - 40 })) return true;
    if (M.farm.plots.some(([px, py]) => Math.abs(x - px) < M.farm.pw / 2 && Math.abs(y - py) < M.farm.ph / 2)) return true;
    if (((x - M.pond.cx) / (M.pond.rx + 10)) ** 2 + ((y - M.pond.cy) / (M.pond.ry + 10)) ** 2 < 1 && !inRect(x, y, DOCK)) return true;
    if (STREAM.some((p) => Math.hypot(p.x - x, p.y - y) < 26) && !inRect(x, y, BRIDGE)) return true;
    if (((x - 2200) / 150) ** 2 + ((y - 262) / 56) ** 2 < 1) return true;
    return y < 240;
  });
  // 走不到的记一笔（灰盒和测试会读 G.unreach），画面上冒一句「走不过去」，同一处 3 秒内只提示一次
  function noWay(who, to) {
    if (!G) return;
    const u = (G.unreach = G.unreach || []), x = Math.round(to.x), y = Math.round(to.y), last = u[u.length - 1];
    if (last && last.who === who && last.x === x && last.y === y && G.t - last.t < 3) return;
    u.push({ who, x, y, t: Math.round(G.t * 10) / 10, mode: G.mode });
    if (typeof float === 'function') float(x, y - 40, '走不过去', '#a8322a');
  }
  // 座位在桌子占地里面：入座先走到桌边（店员站位），再坐下；离座先回到桌边，再去门口
  function viaTable(c, t, end, sitting) {
    if (!t || !t.spot) return findPath(c, end) || (noWay('客人', end), sitting ? null : []);
    if (sitting) { const p = findPath(c, t.spot); if (!p) { noWay('客人', t.spot); return null; } return p.concat([end]); } // 坐不过去：交给调用方放回排队
    const p = findPath(t.spot, end); if (p) return [t.spot].concat(p);
    const q = findPath(c, end); if (q) return q;
    noWay('客人', end); return []; // 哪儿都走不出去：原地离开，不卡住客流
  }
  function findPath(from, to, grid = SHOP_GRID) {
    const { cols: C, rows: R, b: blocked, tile } = grid;
    const cell = (p) => ({ c: Math.max(0, Math.min(C - 1, Math.floor(p.x / tile))), r: Math.max(0, Math.min(R - 1, Math.floor(p.y / tile))) });
    const s = cell(from), g = cell(to);
    if (grid === YARD_GRID && (grid.b[g.r][g.c] || grid.blocked(to.x, to.y))) return null;
    const shop = SUZHOU && grid === SHOP_GRID;
    const center = (c, r) => ({ x: (c + 0.5) * tile, y: (r + 0.5) * tile });
    const clear = (a,b) => (!shop||crossesGuestDoor(a,b)) && [.25,.5,.75,1].every(p=>!grid.blocked(a.x+(b.x-a.x)*p,a.y+(b.y-a.y)*p));
    if (shop && s.c === g.c && s.r === g.r) return clear(from, to) ? [to] : null;
    if (grid === SHOP_GRID && (grid.b[g.r][g.c] || (grid.blocked && grid.blocked(to.x, to.y)))) return null; // 店里的终点不能在墙里、桌子里（座位另走桌边中转，G-003）
    const key = (c, r) => r * C + c;
    const open = [{ c: s.c, r: s.r, g: 0, f: 0 }], came = new Map(), gs = new Map([[key(s.c, s.r), 0]]);
    const closed = new Set();
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      const cur = open.splice(bi, 1)[0]; const ck = key(cur.c, cur.r);
      if (closed.has(ck)) continue; closed.add(ck);
      if (cur.c === g.c && cur.r === g.r) {
        const pts=[to];
        let k=ck;
        if(!shop&&grid!==YARD_GRID&&came.has(k))pts.unshift(center(k%C,Math.floor(k/C)));
        while(came.has(k)){
          k=came.get(k);
          if(k!==key(s.c,s.r))pts.unshift(center(k%C,Math.floor(k/C)));
        }
        return pts;
      }
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
        if (!dc && !dr) continue;
        const nc = cur.c + dc, nr = cur.r + dr;
        if (nc < 0 || nr < 0 || nc >= C || nr >= R) continue;
        const goal = nc === g.c && nr === g.r;
        if (blocked[nr][nc] && !goal) continue;
        if (dc && dr && (blocked[cur.r][nc] || blocked[nr][cur.c])) continue;
        if (shop || grid === YARD_GRID) {
          const a = cur.c === s.c && cur.r === s.r ? from : center(cur.c, cur.r);
          const b = goal ? to : center(nc, nr);
          if (!clear(a, b)) continue;
        }
        const ng = cur.g + (dc && dr ? 1.414 : 1);
        const nk = key(nc, nr);
        if (ng < (gs.get(nk) ?? Infinity)) { gs.set(nk, ng); came.set(nk, ck); open.push({ c: nc, r: nr, g: ng, f: ng + Math.hypot(nc - g.c, nr - g.r) }); }
      }
    }
    return null; // 走不到：调用方自己决定取消还是兜底（T-05）
  }

  // ---------- 存档 ----------
  const GREY = typeof PENPEN_GREYBOX !== 'undefined' && PENPEN_GREYBOX; // 灰盒入口（greybox.html）
  const SAVE_KEY = SUZHOU_PREVIEW ? 'penpen.suzhou.preview.v1' : GREY ? 'penpen.greybox.v1' : 'penpen.saves.v1'; // 灰盒用自己的存档，碰不到正式版
  const loadSaves = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || []; } catch (e) { return []; } };
  const storeSaves = (list) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(list)); } catch (e) { toast('存档没保存成功（浏览器不允许）'); } };
  let save = null; // 当前存档
  const SAVE_NAME = '盆盆';
  const saveCreated = s => s.created || s.updated || 0;
  const newestSaveFirst = (a,b) => saveCreated(b)-saveCreated(a);
  const SAVE_TIME = new Intl.DateTimeFormat('zh-CN',{
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
  });
  const START_STOCK = { tofu: 8, beef: 8, pork: 0, chili: 0, peanut: 0, shrimp: 0, fish: 0, egg: 0, rice: 0 };
  function fixSave(s) { // 老存档补字段
    s.name = SAVE_NAME;
    s.stock = { ...START_STOCK, ...(s.stock || {}) };
    if (SUZHOU && !s.gardenMenuV2) {
      if(s.cards?.includes('snowpeak'))s.stock.yakbeef=Math.max(s.stock.yakbeef||0,3);
      if (s.day <= 3) s.stock.peanut=Math.max(s.stock.peanut,6);
      if (s.menu) s.menu=[...new Set(s.menu.map(key=>key==='mian'?'dandan':key))];
      if (s.ck?.menu) s.ck.menu=[...new Set(s.ck.menu.map(key=>key==='mian'?'dandan':key))];
      if (s.ck?.stock && s.day <= 3) s.ck.stock.peanut=Math.max(s.ck.stock.peanut||0,6);
      if (s.recipes) s.recipes=[...new Set(s.recipes.map(key=>key==='mian'?'yakmian':key).concat(s.cards?.includes('snowpeak')?['yakmian']:[]))];
      if(s.record==='restaurant')delete s.record;
      s.gardenMenuV2=true;
    }
    // 菜地：每块 3×3 九格，每格种一颗种子（老存档：原来种着的算前三格）
    s.farm = (s.farm || []).concat([{}, {}, {}, {}]).slice(0, 4).map((f) => (f.cells ? f : { cells: Array.from({ length: 9 }, (_, j) => ((f.st === 'grow' || (!f.st && f.crop)) && j < 3 ? { k: f.crop, ready: f.ready || 1 } : null)) }));
    if(SUZHOU&&!s.sowingRulesV2){
      if(s.energyDay===s.day){
        for(const plot of s.farm)if(plot.cells.some(cell=>cell?.ready===s.day+1))plot.sownEnergyDay=s.day;
      }
      s.sowingRulesV2=true;
    }
    s.seeds = s.seeds || {}; s.did = s.did || {}; s.recipes = s.recipes || []; s.recipeDay = s.recipeDay || {}; s.history = s.history || [];
    s.decor = { tables: {}, linen: '', flowers: '', curtain: '', bench: false, qilinLamp: false, wallLeft: 'bamboo', wallRight: 'canal', ...(s.decor || {}) };
    s.decor.tables||={};s.decor.ownedTables||={};s.decorOwned||={};
    if(SUZHOU&&!s.furnishV2){
      if(s.day>1||s.history.length){for(const id of prog(s.day).tables)if(!OPENING_TABLES.includes(id))s.decor.ownedTables[id]=true;}
      for(const key of ['linen','curtain','flowers','wallLeft','wallRight','bench'])if(s.decor[key]&&(key!=='wallLeft'||s.decor[key]!=='bamboo')&&(key!=='wallRight'||s.decor[key]!=='canal'))(s.decorOwned[key]||=[]).push(String(s.decor[key]));
      s.furnishV2=true;
    }
    s.album ||= { clock: 'game', notes: {}, placements: {} };
    s.album.notes ||= {};
    s.album.placements ||= {};
    if (!s.farmLesson) s.farmLesson = s.day < 3 ? (s.did.plant ? 'wait' : s.did.seed ? 'plant' : 'seed')
      : (s.did.harvest && !s.did.fish && s.day === 3 ? 'fish' : 'done');

    if(SUZHOU&&!s.noteUnread)s.noteUnread=s.noteNew?{[s.noteNew]:[]}:{}; 
    if(SUZHOU&&!s.requiredGuestNotes){
      const rare=CT.filter(type=>type.kind==='omakase'&&Object.hasOwn(s.noteUnread,type.id));
      s.requiredGuestNotes=Object.fromEntries(rare.map(type=>[type.id,true]));
    }
    if(SUZHOU&&s.guestLesson)delete s.guestLesson;
    s.dex = s.dex || {}; s.dishDex = s.dishDex || {}; s.fishDex = s.fishDex || {};
    if(SUZHOU&&!s.specialties){
      s.specialties={};
      for(const id of Object.keys(FISH_POST))if(s.fishDex[id]?.n)s.specialties['fish:'+id]=1;
      for(const id of s.recipes)if(INVENT[id])s.specialties['dish:'+id]=1;
      if(s.signature?.dish&&DISH[s.signature.dish])s.specialties['dish:'+s.signature.dish]=1;
    }
    if (s.farmLesson === 'plant' && s.farmLessonSown == null) {
      s.farmLessonSown = Math.min(3, s.farm[0].cells.filter((item) => item?.k === 'chili').length);
      s.seeds.chili = Math.max(s.seeds.chili || 0, 3 - s.farmLessonSown);
    }
    return s;
  }

  // ---------- 游戏状态 ----------
  let G = null, TEA_IMG = null;
  const ENERGY = SUZHOU ? 8 : 10;

  const BRIEFS = [
    { tag: '面', text: '沿河散步的客人想吃碗面。备些担担面，留意花生存量。' },
    { tag: '辣', text: '集日爱吃辣的客人多。留意麻婆豆腐和炒锅是否忙得过来。' },
    { tag: '海鲜', text: '江边游人想吃鲜味。鱼塘有鱼的话，可以留给蒸笼。' },
  ];
  function criticParty(){
    const dishes=mains(menuNow()).filter(canCook);
    const fixed=dishes.find(key=>DISH[key].price<=39)||dishes[0];
    const second=dishes.find(key=>key!==fixed&&DISH[key].price+DISH[fixed].price<=84)||fixed;
    const role=key=>gardenTags(key,{}).find(tag=>CRITIC.likes.includes(tag))||'清淡';
    return {type:'critic',size:1,plan:[{dish:fixed},{want:role(second)}]};
  }
  function openCriticStation(){
    if(!G||G.mode!=='day'||!save.invite)return;
    G.paused=true;show('critic-station');
    const done=Boolean(save.criticReview?.passed),planned=save.criticDay&&save.criticDay>=save.day;
    $('#critic-station-note').textContent=done?save.criticReview.comment:planned?'评论员已约好，第 '+save.criticDay+' 天到店。':'请评论员来尝一尝，才可开分店。';
    const button=$('#critic-book');button.textContent=done?'查看分店邀请':planned?'取消预约':'约明天试菜';
    button.onclick=()=>{
      if(done){toast('樱花之国分店已解锁。新地图准备中。',3200);return;}
      if(planned)delete save.criticDay;else save.criticDay=save.day+1;
      persist();openCriticStation();
    };
    $('#critic-back').onclick=()=>{G.paused=false;show('hud-screen');};
  }
  const REGULAR_DISH = SUZHOU ? 'dandan' : 'mian';
  const regularDue = () => SUZHOU && save.regular && !save.regular.flower && save.day >= save.regular.due;
  function briefNow() {
    if (!SUZHOU || save.day <= 1) return null;
    const available = BRIEFS.filter((b) => dishList().some((k) => onMenu(k) && DISH[k].tags.includes(b.tag)));
    return available[(save.day - 2) % available.length] || null;
  }
  const tableHeld = (t) => G.visit?.table === t.id &&
    (!G.visit.spawned || inLine(G.visit.spawned)) && (!t.reserved || !t.reserved.regular);
  const waitingComfort = (c) => (save.decor.bench ? 0.9 : 1)
    * (save.regular?.flower && save.decor.flowers === 'gift' && QSPOTS[c.qi]?.zone === 'outside' ? 0.86 : 1);
  function dailyNote() {
    const brief = briefNow(), lines = [];
    if (brief) lines.push(brief.text);
    if (regularDue()) lines.push('狸猫阿姨带姐妹来，共四位，想点两份担担面。');
    return lines.join(' ');
  }
  const SEAT_UPGRADE_PRICE=240;
  const OPENING_TABLES=[1,3];
  function tableSetup(decor = save.decor) {
    return TABLES.filter(t=>SUZHOU?OPENING_TABLES.includes(t.id)||decor.ownedTables?.[t.id]:prog().tables.includes(t.id)).map((t) => {
      const state = { ...t, cust: null, dirty: false, reserved: null, busClaim: null };
      const size=decor.tables[t.id]||t.size;
      if(!SUZHOU||size===t.size)return state;
      if(size===4){
        const back=t.seats.find(o=>!o.front), front=t.seats.find(o=>o.front);
        const seats=[back,front].flatMap(seat=>[-1,1].map(side=>({x:t.cx+side*39*t.k,y:seat.y,front:seat.front})));
        const spread=(x)=>t.cx+(x-t.cx)*1.23;
        return {...state,size,seats,rx:TW[4]*t.k/2+22,
          foot:t.foot.map(([x,y])=>[spread(x),y]),hit:{...t.hit,x:spread(t.hit.x),w:t.hit.w*1.23}};
      }
      const center = (p) => t.cx + (p - t.cx) * 0.7;
      return { ...state, size: 2, rx: TW[2] * t.k / 2 + 22,
        seats: SEATS[2].map(([dx, dy, front], i) => ({ x: t.cx + (i ? -27 : 26) * t.k, y: t.cy + dy * t.k * 0.62, front: !!front })),
        foot: t.foot.map(([x, y]) => [center(x), y]),
        hit: { ...t.hit, x: center(t.hit.x), w: t.hit.w * 0.7 },
      };
    });
  }
  const seatCount = tables => tables.reduce((total,table)=>total+table.size,0);
  const shiftSeconds = tables => SUZHOU ? BASE_SHIFT_SECONDS+(seatCount(tables)-6)*10 : 150;
  const shiftElapsed = () => G.t - G.tutorialTime;
  const washTutorial = () => Boolean(G.training && !save.did.wash);
  const shiftOnHold = () => Boolean(G.training);
  const startingPlates = (tables) => (SUZHOU ? Math.max(4,Math.ceil(seatCount(tables)*.54)) : 4+seatCount(tables)) + (has('plates') ? 4 : 0);
  function newDay() {
    if(SUZHOU){yardDaily();if(save.day>=4&&!dishList().some(k=>DISH[k].ing==='fish'))learnRecipe('shuizhu');}
    const tables = tableSetup();
    G = {
      mode: 'day', t: 0, tutorialTime: 0, spawnT: 2, paused: false, over: false, soldOut: false,
      coins: 0, tips: 0, served: 0, angry: 0, rep: 0, wrong: 0,
      customers: [], floats: [], nextId: 1,
      tables, shiftLength: shiftSeconds(tables),
      plates: { clean: startingPlates(tables), dirty: 0, washT: 0 }, kitchen: { wares: Object.fromEntries(Object.keys(WARES).map((w) => [w, { q: [], cur: null }])), pass: [], drinkQ: [], drinkCur: null, drinkReady: [], rail: [] },
      waiter: { x: IDLE.x, y: IDLE.y, path: [], hands: [], queue: [], tickets: [], face: 1, back: false, blinkT: 2 },
      staff: staffIds().filter((id) => !jobsOf(id).includes('farm') && !skipping(id)).map((id) => ({ id, x: STAFF_DEF[id].home.x, y: STAFF_DEF[id].home.y, path: [], hands: [], task: null, face: 1, back: false })),
      danceCD: 0, selected: null, orderOpen: null, dancer: null, greeter: { ...HOST_POST, path:[], face:1 },
      D: { ...(YARD ? yardPoint(YARD.spawn) : { x: WMAP.shop.door.x, y: WMAP.shop.door.y + 30 }), path: [], face: 1, back: false, task: null, energy: save.energyDay === save.day && save.energy != null ? Math.min(ENERGY,save.energy) : ENERGY, fish: 0, cam: { x: 360, y: 300 }, manual: false },
    };
    if (SUZHOU) {
      for (const id of Object.keys(IDLE_BEATS)) gardenArt('s_' + id + '_idle');
      for (const id of ['kitchen_g068','s_penpen_empty','s_penpen_empty_idle','s_penpen_empty_walk','wall_bamboo_g067','wall_canal','order_spike']) gardenArt(id);
      for (const prop of ['serving_tray_g074','tea_set_g076','prop_water_g076','fishing_float_g076']) gardenArt(prop,'webp');
    }
    TEA_IMG = (has('tea') || has('snack')) ? svgImg(teaCartSVG(has('tea'), has('snack'))) : null;
    setSeason(seasonOf(save.day)); G.parts = []; rollTrend();
    // 安排了农活的店员：一早去摘茶、收熟了的菜
    const firstMorning = save.morningDay !== save.day; save.morningDay = save.day; // T-03：早上的农活、茶叶、来信一天只发一次
    if (firstMorning) save.farmLog = [];
    if (firstMorning) for (const id of staffIds()) if (jobsOf(id).includes('farm') && !skipping(id)) {
      const got = [];
      if (spotOpen('tea')) { save.stock.tealeaf = stockOf('tealeaf') + 3; got.push('茶叶×3'); }
      save.farm.forEach((f, i) => { if (plotReady(i)) { const g = harvestPlot(i); for (const k in g) got.push(`${ING[k].n}×${g[k]}`); } });
      let re = 0; // 收完顺手补种：家里有哪样种子就种哪样
      save.farm.forEach((f, i) => { if (!plotOpen(i)) return; f.cells.forEach((c, j) => { const k = prog().seeds.filter((x) => save.seeds[x] > 0).sort((a, b) => save.seeds[b] - save.seeds[a])[0]; if (!c && k) { save.seeds[k]--; f.cells[j] = { k, ready: save.day + 1 }; re++; } }); });
      if (re) got.push(`补种 ${re} 格`);
      if (got.length) save.farmLog.push({ id, got });
    }
    if(firstMorning)deliverTravelMail();
    updateFarmLesson();
    setMode('day');
  }
  function setMode(m) {
    G.mode = m;
    if (YARD) {
      syncFishingPanel();
      if (m === 'day') gardenArt('yard_' + CUR_SE, 'jpg');
      setYardMenu(false);
    }
    if (SUZHOU && (gardenMode !== (m === 'shop') || yardMode !== (m === 'day'))) {
      gardenMode = m === 'shop'; yardMode = m === 'day'; resize();
    }
    $('#hud-screen').classList.toggle('mode-day', m === 'day');
    $('#hud-screen').classList.toggle('mode-shop', m === 'shop');
    $('#hud-screen').classList.toggle('suzhou', SUZHOU);
  }
  function openShop() {
    if (!G || G.mode !== 'day') return;
    if (YARD && requiredFarmLesson() && save.ck?.day !== save.day) { toast(needsEnergyLesson()?ENERGY_GUIDE.msg:teachingFarm().msg, 2900); return; }
    if (!SUZHOU && save.day === 1) { save.menu = ['mapo', REGULAR_DISH]; save.menuDay = 1; }
    if (save.menuDay !== save.day) {
      if(SUZHOU)toast('先点右上角「今日菜单」，确认今天的食单。',2400);
      else openMenuPick(true);
      return;
    }
    if(G.D.mimiTask){toast('咪咪正在收最后一篮，稍等一下。');return;}
    if(YARD)cancelShuaiVisit();
    if(hostOnDuty()&&!G.hostAssigned&&!G.resuming){
      openHostChoice(()=>{G.hostAssigned=true;closeActivity();openShop();},closeActivity);
      return;
    }
    if (staffIds().length && G.staffDay !== save.day) { G.staffDay = save.day; openStaff(true); return; } // 开店前先安排店员
    if (!(save.ck && save.ck.day === save.day)) save.ck = JSON.parse(JSON.stringify({ day: save.day, stock: save.stock, seeds: save.seeds, coins: save.coins, menu: save.menu, menuDay: save.menuDay, drinkMenu:save.drinkMenu, offerDesserts:save.offerDesserts, farm: save.farm, energy: G.D.energy })); // T-03：开店那一刻的存档点
    G.brief = briefNow();
    if(SUZHOU){
      G.napTimes=save.day===1?[[48,63],[116,139]]:[[33,50],[94,116],...(Math.random()<.58?[[153,175]]:[])];
      G.nextCrewBreak=0;G.snackAt=save.day>=3?rand(63,80):Infinity;
      G.hostOutAt=hostOnDuty()?rand(43,63):Infinity;
    }
    if(SUZHOU&&save.criticDay===save.day){
      G.critic??={};
      if(!G.critic.intro&&!G.resuming){
        G.critic.intro=true;G.paused=true;show('critic-intro');return;
      }
    }
    if (regularDue() && G.tables.some(t=>t.size===4)) G.visit = { look: save.regular.look, table: save.prep?.day === save.day ? save.prep.table : null };
    buildShopGrid(G.tables);G.shiftLength=shiftSeconds(G.tables);setMode('shop');G.t=0;G.tutorialTime=0;G.spawnT=G.critic?12:3;
    G.script=!SUZHOU&&save.day===1?[...DAY1]:null;
    G.training=SUZHOU&&save.day===1&&!save.did.openingTraining?firstDayTraining():null;
    G.omaAt=save.day<=3&&(!SUZHOU||save.day>1)?rand(50,90):null;persist();did('open');hud();
  }

  // ---------- 白天：大地图 ----------
  const HOT = [ // 地图上能点的地方
    { id: 'door', r: { x: 930, y: 480, w: 140, h: 180 }, spot: () => WMAP.shop.door },
    { id: 'market', r: { x: 200, y: 290, w: 340, h: 230 }, spot: () => WMAP.market.spot },
    ...WMAP.farm.plots.map(([x, y], i) => ({ id: 'plot', i, r: { x: x - 85, y: y - 70, w: 170, h: 130 }, spot: () => ({ x, y: y + 82 }) })),
    { id: 'coop', r: { x: 2040, y: 300, w: 240, h: 230 }, spot: () => WMAP.coop.spot },
    { id: 'pond', r: { x: 1380, y: 880, w: 720, h: 330 }, spot: () => ({ x: 1520, y: 992 }) },
    { id: 'mail', r: { x: 1290, y: 570, w: 56, h: 120 }, spot: () => ({ x: 1317, y: 720 }) },
    { id: 'plaza', r: { x: 410, y: 900, w: 300, h: 200 }, spot: () => ({ x: 560, y: 1110 }) },
    { id: 'mirror', r: { x: 726, y: 540, w: 88, h: 120 }, spot: () => ({ x: 770, y: 700 }) },
    { id: 'tea', r: { x: 1060, y: 890, w: 230, h: 140 }, spot: () => ({ x: 1170, y: 1060 }) },
    { id: 'onsen', r: { x: 2050, y: 200, w: 300, h: 120 }, spot: () => ({ x: 2200, y: 340 }) },
  ];

  const YARD = SUZHOU ? LAYOUT.yard : null;
  const yardPoint = ([x, y]) => ({ x: x * W / YARD.source[0], y: y * H / YARD.source[1] });
  const YARD_PLACES = YARD ? YARD.sites.map((site) => {
    const [x, y, w, h] = site.hit;
    const p = yardPoint([x, y]), end = yardPoint([x + w, y + h]), stand = yardPoint(site.stand);
    return { id: site.id, i: site.i, name: site.name, sign: yardPoint(site.sign),
      r: { x: p.x, y: p.y, w: end.x - p.x, h: end.y - p.y }, spot: () => stand };
  }) : HOT;
  const yardPlace = (id, plot = 0) => YARD_PLACES.find((h) => h.id === id && (id !== 'plot' || h.i === plot));
  const YARD_GRID = YARD ? (() => {
    const tile = 12;
    const segments = YARD.lanes.flatMap((lane) => lane.points.slice(1).map((p, i) => ({
      a: yardPoint(lane.points[i]), b: yardPoint(p), width: lane.width * W / YARD.source[0],
    })));
    const clear = (x, y) => segments.some(({ a, b, width }) => {
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx ** 2 + dy ** 2)));
      return (x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2 <= width ** 2;
    }) || YARD_PLACES.some((h) => Math.hypot(x - h.spot().x, y - h.spot().y) < 16);
    const grid = makeGrid(Math.ceil(W / tile), Math.ceil(H / tile), (x, y) => !clear(x, y), tile);
    grid.blocked = (x, y) => !clear(x, y);
    return grid;
  })() : null;
  const plotOpen = (i) => i < prog().plots;
  const cellRipe = (c) => !!c && c.ready <= save.day;
  const plotReady = (i) => plotOpen(i) && save.farm[i].cells.some(cellRipe);
  const plotEmpty = (i) => plotOpen(i) && save.farm[i].cells.some((c) => !c);
  const plotSowingPaid = i => save.farm[i].sownEnergyDay === save.day;
  function harvestPlot(i) { // 收这块地里熟了的格子，返回 {辣椒: 5}
    const got = {}; save.farm[i].cells = save.farm[i].cells.map((c) => { if (!cellRipe(c)) return c; got[c.k] = (got[c.k] || 0) + 1; return null; });
    for (const k in got) save.stock[k] = stockOf(k) + got[k];
    return got;
  }
  const seedBuyable = () => prog().seeds.find((k) => mktLeft(k + '_seed') >= 3 && save.coins >= SEED_PRICE[k] * 3);
  const spotOpen = id => SUZHOU&&id==='pond' ? dishList().some(k=>DISH[k].ing==='fish') : ['door','plaza','onsen'].includes(id)||prog().map.includes(id);
  const did = (k) => { save.did[k] = (save.did[k] || 0) + 1; };


  const FARM_LESSON = {
    'menu-one':{title:'选择今日菜单',msg:'点「今日菜单」。先选要卖的菜，再看每道菜需要什么。'},
    'menu-two':{title:'先定食单',msg:'先选今天的菜，再查看两道菜各需要什么食材。'},
    'market-two':{site:'market',title:'对着食单买菜',msg:'种子买好了。接着看库存、还差多少和固定特价。'},
    seed:{site:'market',title:'去早市买种子',msg:'担担面要用花生。先去种子摊买花生种子。'},
    'market-intro':{site:'market',title:'去菜摊补货',msg:'看看豆腐和花生的库存，再把今天要用的食材买好。'},
    plant:{site:'plot',title:'把种子种下去',msg:'到第一畦播种。这一畦今天只用 1 点体力，花生明早成熟。'},
    harvest: { site: 'plot', title: '收昨天种的菜', msg: '先到第一畦收菜，收获会进储藏室。' },
    'seed-shop': {site:'market',title:'补一包种子',msg:'去早市的种子摊，买一包辣椒种子。'},
    replant: {site:'plot',title:'把空畦补种',msg:'点辣椒种子，再点一格空地。'},
    'menu-three': {title:'看看新菜用什么',msg:'食单添了宫保鸡丁，点开看看要用的食材。'},
    'harvest-three': {site:'plot',title:'先收菜',msg:'把成熟的菜收进储藏室，再看还差什么。'},
    'shop-three': {site:'market',title:'按缺口补货',msg:'去早市对照库存，缺多少就买多少。'},
    fish: { site: 'pond', title: '为新菜备鱼', msg: '新食谱用鲜鱼。去木钓台学抛竿和收线。' },
    plan: { title: '定今天的菜单', msg: '先选菜，再用收获和鱼获对照库存。' },
    buy: { site: 'market', title: '学逛早市', msg: '去菜摊对照储藏和菜单，再看看固定特价。' },
  };
  const farmPhase=()=>SUZHOU?save.farmLesson:'done';
  const teachingFarm = () => FARM_LESSON[farmPhase()];
  const requiredFarmLesson = () => save.day===1&&teachingFarm();
  const menuFarmPhase=()=>['menu-one','menu-two','menu-three','plan'].includes(farmPhase());
  const MENU_GUIDE={key:'daily-menu-guide',title:'备料前先看菜单',action:'menu'};
  const TABLE_DECOR_GUIDE={key:'decor-guide',title:'添一张新桌',msg:'点右上角「装修」，先试摆新桌、看看要花多少。',action:'decorate'};
  function needsTableGuide(){
    if(save.did.decorTable||Object.values(save.decor.ownedTables).some(Boolean))return false;
    const offer=Object.values(TABLE_PURCHASE).find(option=>option.day<=save.day);
    return Boolean(offer&&(!save.did.decorTablePreview||save.coins>=offer.price));
  }
  const needsEnergyLesson = () => ['plant','replant'].includes(farmPhase())&&!save.did.energyTrain;
  const ENERGY_GUIDE = {key:'energy-guide',msg:'点左上角体力条，看看有哪些农活会用体力。',action:'energy'};
  const firstMarketClosed=()=>SUZHOU&&save.day===1&&(save.did.dayOneMarketDone||['plant','wait'].includes(farmPhase()));
  function setFarmPhase(next) {
    save.farmLesson = next;
    persist();
  }
  function updateFarmLesson() {
    if (!YARD) return;
    if(save.day===1&&farmPhase()==='seed'&&!save.did.dayOneMenu)setFarmPhase('menu-one');
    if(save.day===2){
      if(!save.did.dayTwoMenu&&['wait','pond-wait','harvest'].includes(farmPhase()))setFarmPhase('menu-two');
      if(farmPhase()==='harvest'&&!plotReady(0))setFarmPhase('seed-shop');
    }
    if(save.day===3){
      if(!save.prepThreeDone&&!['menu-three','harvest-three','shop-three'].includes(farmPhase()))setFarmPhase('menu-three');
      if(farmPhase()==='harvest-three'&&!save.farm.some((_,i)=>plotReady(i)))setFarmPhase('shop-three');
    }
    if(save.day>=4&&!save.did.fish&&spotOpen('pond')&&['done','wait','pond-wait','plan','buy','harvest','seed-shop','replant','menu-three','harvest-three','shop-three'].includes(farmPhase()))setFarmPhase('fish');
    if(farmPhase()==='buy'&&save.did.marketDiscount&&!Object.keys(farmShortages()).length)setFarmPhase('done');
  }
  function farmGate(h) {
    const lesson = requiredFarmLesson();
    if(h.id==='market'&&firstMarketClosed()){toast('今天的采购练习已完成，明早再来。',1900);return true;}
    if(h.id==='door'&&lesson){toast(menuFarmPhase()?'先点右上角「今日菜单」。':needsEnergyLesson()?ENERGY_GUIDE.msg:lesson.msg,2400);return true;}
    if (!lesson || !['door','market','plot','pond','coop','tea'].includes(h.id)) return false;
    if(needsEnergyLesson()&&h.id==='plot')return true;
    if (h.id === lesson.site && (h.id !== 'plot' || h.i === 0 || farmPhase()==='harvest-three'&&plotReady(h.i))) return false;
    sfx.bad();return true;
  }
  function yardGoal() {
    const phase = farmPhase(), step = teachingFarm();
    if(needsEnergyLesson())return ENERGY_GUIDE;
    if(step){const bed=phase==='harvest-three'?save.farm.findIndex((_,i)=>plotReady(i)):0;return {...step,key:phase,action:menuFarmPhase()?'menu':null,place:step.site?yardPlace(step.site,Math.max(0,bed)):null};}
    if(save.day===1)return save.menuDay!==save.day?MENU_GUIDE:{key:'open-one',title:'准备开张',msg:'种子已种下。准备好了，点餐厅门口或右上角「开店营业」。',action:'open'};
    const betweenLessons=phase==='wait'||phase==='pond-wait';
    if(betweenLessons&&needsTableGuide())return TABLE_DECOR_GUIDE;
    if(betweenLessons&&!save.did.energy)return ENERGY_GUIDE;
    if(phase==='pond-wait')return {key:phase,title:'收成入库',msg:'收成已入库。备料齐了，点餐厅门口开店。',place:yardPlace('door')};
    if (phase === 'wait') return { key: phase, title: '播种完成', msg: '辣椒明早成熟。准备好了，点餐厅门口开店。', place: yardPlace('door') };
    if(save.mail&&!save.did.letterLesson)return {key:'letter-guide',title:'第一封来信',msg:'点邮筒，拆开呆猫寄来的信。',place:yardPlace('mail')};
    if(shuaiYardOpen()&&!save.did.shuaiYardGuide&&G.D.energy>0)return {key:'shuai-yard-guide',title:'去石桌坐坐',msg:'点阿福，选一起喝茶或包饺子。小聚用 1 点体力。',action:'visit'};
    if(save.day>=2){
      const tutorials=[['cottage','cottageDecor','小屋开门了','走到小屋。试一次衣柜，再换一张地毯。'],['tea','tea','第一杯茶','先到茶铺采茶叶，开业时选择出售的茶。'],['coop','egg','鸡舍开张','去鸡舍收当天的蛋，煲仔饭能用上。']];
      const next=tutorials.find(([id,flag])=>spotOpen(id)&&!save.did[flag]);
      if(next)return {key:next[0]+'-guide',title:next[2],msg:next[3],place:yardPlace(next[0])};
    }
    if(needsTableGuide())return TABLE_DECOR_GUIDE;
    if(save.day>=2&&(!save.did.menuPortions||save.menuDay!==save.day))return MENU_GUIDE;
    if (save.day >= 2) return { key: 'free', title: '今日备料', msg:'右上角「今日菜单」可以随时查看份数。备料齐了，点餐厅门口开店。', place: yardPlace('door') };
    return null;
  }
  function dayTap(p) {
    if(YARD&&$('#hud-screen').classList.contains('yard-more-open'))setYardMenu(false);
    if(YARD&&!G.D.fishing){
      const shuai=G.D.companions?.shuai;
      if(shuai&&Math.abs(p.x-shuai.x)<26&&p.y>shuai.y-68&&p.y<shuai.y+10){openShuaiYard();return;}
      cancelShuaiVisit();
    }
    if (YARD && !requiredFarmLesson() && !G.D.fishing && tapCrew(p,'day')) return;
    const D = G.D;
    const h = YARD_PLACES.find((h) => inRect(p.x, p.y, h.r));
    if (D.fish > 0) return;
    if (D.fishing) {
      if (h?.id === 'pond') { if (D.fishing.stage !== 'cast') useFishingRod(); return; }
      if (D.fishing.stage !== 'ready') return;
      D.fishing=null; syncFishingPanel();
    }
    if (h && (!spotOpen(h.id) || (h.id === 'plot' && !plotOpen(h.i)))) { // 还没开放：只冒一句「第几天开」
      if(YARD&&['pond','coop','cottage'].includes(h.id)){
        const name={pond:'鱼池',coop:'鸡舍',cottage:'小屋'}[h.id];
        toast(h.id==='pond'?'学会一道鲜鱼菜后，鱼塘就能使用。':name+'暂未开放。第 '+openDay('map',h.id)+' 天开放。');
      }
      if(YARD&&h.id==='plot')toast('这畦暂时不能种。');
      if(!YARD){const d=h.id==='plot'?openDay('plots',h.i+1):openDay('map',h.id);float(p.x,p.y-30,`第 ${d} 天开放`,'#8a6a50');}
      return;
    }
    if (h && farmGate(h)) return;

    if (h) { walkToYard(h); return; }
    const grid = YARD_GRID || WORLD_GRID;
    if (YARD && grid.blocked(p.x, p.y)) return;
    D.task = null; D.path = findPath(D, p, grid) || []; D.manual = false; D.camGoal = null;
  }
  function walkToYard(h) {
    const D = G.D, sp = h.spot();
    if(YARD)cancelShuaiVisit();
    D.task = h; D.path = findPath(D, sp, YARD_GRID || WORLD_GRID) || (noWay('盆盆', sp), (D.task = null), []);
    D.manual = false; D.camGoal = null; sfx.tap();
  }
  const spend = () => { if (G.D.energy <= 0) { toast('今天累了，没体力了；去开店吧'); return false; } G.D.energy--; save.energy = G.D.energy; save.energyDay = save.day; return true; }; // T-03：体力记进存档，重开不回满
  function gain(ing, n, x, y) { save.stock[ing] = stockOf(ing) + n; float(x, y, `${ING[ing].n} +${n}`, '#3f7a34'); sfx.ding(); }

  const SHUAI_BENCH=[338,755], PENPEN_BENCH=[188,765];
  const SHUAI_TRADES={
    'lotus-shrimp':{name:'船头荷叶虾',venue:'河埠小摊',dish:'xiajiao',price:12},
    'river-fish':{name:'渔家姜葱鱼',venue:'渡口渔家',dish:'qingzheng',price:14},
    'hill-cake':{name:'山道桂花糕',venue:'山道茶摊',dish:'guihua',price:9},
  };
  const SHUAI_HOBBIES={
    chess:{label:'在石桌摆棋',at:()=>yardPoint(SHUAI_BENCH)},
    dumpling:{label:'在石桌包饺子',at:()=>yardPoint(SHUAI_BENCH)},
    dance:{label:'在院子里练舞',at:()=>yardPlace('plaza').spot()},
    fish:{label:'在钓台钓鱼',at:()=>yardPlace('pond').spot()},
    harvest:{label:'在菜畦摘菜',at:()=>yardPlace('plot',save.farm.findIndex((_,i)=>plotReady(i)))?.spot()},
    trade:{label:'去外村的小摊看看',at:()=>yardPoint([1399,266])},
  };
  const shuaiYardOpen=()=>Boolean(YARD&&save.day>=3);
  const hobbyMorning=()=>yardDaily().shuai??={mood:0,collected:false,first:null};
  const MIMI_ENERGY = 4;
  const FISH_LIMIT = 4;
  const mimiOpen = () => SUZHOU && prog().staff.includes('mimi') && !skipping('mimi');
  function yardDaily() {
    if(save.yardDaily?.day!==save.day) save.yardDaily={day:save.day,fish:0,mimi:4,mimiFish:0};
    return save.yardDaily;
  }
  function nextShuaiHobby(actor){
    const daily=hobbyMorning();
    const available=['chess','dumpling','dance'];
    if(!daily.collected&&!teachingFarm()){
      if(spotOpen('pond')&&!G.D.fishing)available.push('fish');
      if(save.farm.some((_,i)=>plotReady(i)))available.push('harvest');
      if(save.day>=5&&Object.values(SHUAI_TRADES).some(item=>save.coins>=48+item.price))available.push('trade');
    }
    const first=!actor.hobby;
    const choices=available.filter(id=>id!==(actor.hobby||save.shuaiLastActivity));
    const id=first&&(daily.first||save.day===3&&'chess')||pick(choices.length?choices:available);
    if(!daily.first){daily.first=id;save.shuaiLastActivity=id;persist();}
    actor.hobby=id;actor.tradeReturn=false;
    actor.hobbyWait=0;
    actor.hobbyTarget=SHUAI_HOBBIES[id].at()||yardPoint(SHUAI_BENCH);
    actor.path=findPath(actor,actor.hobbyTarget,YARD_GRID)||[];
    if(!actor.path.length&&Math.hypot(actor.x-actor.hobbyTarget.x,actor.y-actor.hobbyTarget.y)>22){
      actor.hobby='chess';actor.hobbyTarget=yardPoint(SHUAI_BENCH);
      actor.path=findPath(actor,actor.hobbyTarget,YARD_GRID)||[];
    }
  }
  function finishShuaiHobby(actor){
    const daily=hobbyMorning(),id=actor.hobby;
    if(daily.collected||teachingFarm()||!['harvest','fish','trade'].includes(id))return;
    daily.collected=true;
    if(id==='fish'){
      const got=catchFish();
      toast('阿福带回'+got.species.n+'。',2700);
    }else if(id==='harvest'){
      const i=save.farm.findIndex((_,n)=>plotReady(n)&&Math.hypot(actor.x-yardPlace('plot',n).spot().x,actor.y-yardPlace('plot',n).spot().y)<28);
      if(i>=0){
        const got=harvestPlot(i);
        toast('阿福摘了'+Object.entries(got).map(([key,n])=>ING[key].n+' × '+n).join('、')+'。',2600);
      }
    }else{
      const offers=Object.entries(SHUAI_TRADES).filter(([,item])=>save.coins>=48+item.price);
      if(offers.length){
        const [key,item]=pick(offers);
        save.coins-=item.price;packSpecialty('yard:'+key);
        toast('阿福从'+item.venue+'买回'+item.name+'，花了 ¥'+item.price+'。可随回信寄出。',3800);
      }
    }
    persist();
  }
  function updateYardShuai(D,dt){
    if(!shuaiYardOpen())return;
    const actor=D.companions.shuai||={...yardPoint(SHUAI_BENCH),face:-1,path:[],hobby:null};
    const daily=hobbyMorning(),pace=(daily.mood?118:101)*crewPace('shuai');
    const visit=D.shuaiVisit;
    if(visit){
      actor.roaming=actor.path.length>0;
      if(!moveAlong(actor,pace,dt)||!visit.arrived)return;
      actor.roaming=false;
      if(!visit.started){
        if(!spend()){cancelShuaiVisit();return;}
        visit.started=true;
        if(!save.did.shuaiActivity)did('shuaiActivity');
        persist();
      }
      visit.t+=dt;
      if(visit.t<2.6)return;
      D.shuaiVisit=null;
      actor.hobbyWait=0;actor.completedHobby=false;
      actor.hobbyTarget=yardPoint(SHUAI_BENCH);
      actor.hobby=visit.kind==='tea'?'chess':'dumpling';
      if(!daily.mood){
        daily.mood=1;float(actor.x,actor.y-63,'心情 +1','#a35962','heart',1.8);sfx.crew('shuai');
        if((save.spd||0)<3){
          save.shuaiPractice=(save.shuaiPractice||0)+1;
          if(save.shuaiPractice>=2){save.shuaiPractice=0;speedUp('跟阿福练了身手',D.x,D.y-87);}
          else toast('盆盆身手练习 1 / 2。',1800);
        }
        persist();
      }
      return;
    }
    if(!actor.hobby)nextShuaiHobby(actor);
    actor.roaming=actor.path.length>0;
    if(!moveAlong(actor,pace,dt))return;
    actor.roaming=false;
    actor.hobbyWait+=dt;
    if(actor.hobby==='trade'&&actor.hobbyWait>=4&&!actor.tradeReturn){
      actor.tradeReturn=true;
      actor.path=findPath(actor,yardPoint(SHUAI_BENCH),YARD_GRID)||[];
      actor.hobbyWait=0;
      return;
    }
    if(actor.hobbyWait>=3&&!actor.completedHobby&&!(actor.hobby==='trade'&&!actor.tradeReturn)){
      actor.completedHobby=true;finishShuaiHobby(actor);
    }
    const duration=daily.mood?13:19;
    if(actor.hobbyWait>=duration){
      actor.completedHobby=false;nextShuaiHobby(actor);
    }
  }
  function cancelShuaiVisit(){
    const D=G.D,actor=D.companions?.shuai;
    if(!D.shuaiVisit)return;
    D.shuaiVisit=null;
    if(actor){actor.hobby='chess';actor.path=findPath(actor,yardPoint(SHUAI_BENCH),YARD_GRID)||[];actor.hobbyWait=0;}
  }
  function startShuaiVisit(kind){
    if(!shuaiYardOpen()||G.mode!=='day')return;
    if(G.D.energy<=0){toast('今天体力用完了，明早再来找阿福。');return;}
    const D=G.D,actor=D.companions?.shuai,bench=yardPoint(SHUAI_BENCH),seat=yardPoint(PENPEN_BENCH);
    const a=actor&&findPath(actor,bench,YARD_GRID),p=findPath(D,seat,YARD_GRID);
    if(!a||!p){toast('从石板路绕到石桌。');return;}
    actor.path=a;D.path=p;D.task=null;D.manual=false;D.camGoal=null;
    D.shuaiVisit={kind,t:0,arrived:p.length===0};
    closeActivity();sfx.tap();
  }
  function openShuaiYard(){
    if(!shuaiYardOpen()||G.mode!=='day'||G.D.fishing)return;
    const actor=G.D.companions?.shuai,activity=SHUAI_HOBBIES[actor?.hobby];
    const tired=G.D.energy<=0;
    $('#shuai-yard-close').disabled=false;
    $('#shuai-tea').disabled=tired;$('#shuai-dumpling').disabled=tired;
    if(!save.did.shuaiYardGuide&&!tired){did('shuaiYardGuide');persist();}
    $('#shuai-yard-state').textContent=activity?'阿福'+activity.label+'。':'阿福在石桌等你。';
    $('#shuai-yard-mood').textContent=tired?'今天体力用完了，明早再来小聚。':hobbyMorning().mood?'今天已经陪过他。再小聚一次用 1 点体力。':'小聚用 1 点体力。今天第一次小聚，阿福心情 +1。';
    $('#shuai-practice').textContent=(save.spd||0)>=3?'盆盆的身手已练满。':'每天第一次小聚会一起练身手。进度 '+(save.shuaiPractice||0)+' / 2。';
    G.paused=true;show('shuai-yard');sfx.crew('shuai');
  }
  $('#shuai-tea').onclick=()=>startShuaiVisit('tea');
  $('#shuai-dumpling').onclick=()=>startShuaiVisit('dumpling');
  $('#shuai-yard-close').onclick=closeActivity;
  $('#b-shuai').onclick=openShuaiYard;
  function openMimi(){
    if(!mimiOpen()||G.mode!=='day')return;
    G.paused=true; show('mimi-chores');did('mimiGuide');persist();
    const daily=yardDaily(), i=save.farm.findIndex((f,index)=>plotOpen(index)&&f.cells.some(cellRipe));
    const plant=save.farm.findIndex((f,index)=>plotOpen(index)&&f.cells.includes(null));
    const seed=prog().seeds.find(key=>save.seeds[key]>0);
    $('#mimi-energy').value=daily.mimi;
    $('#mimi-state').textContent='咪咪体力 '+daily.mimi+' / '+MIMI_ENERGY+' · 垂钓 '+daily.mimiFish+' / 2';
    $('#mimi-close').onclick=closeActivity;
    const tasks=[['plant','种植',plant<0||!seed,()=>{const cells=save.farm[plant].cells;let n=0;for(let j=0;j<cells.length&&n<3&&save.seeds[seed]>0;j++)if(!cells[j]){cells[j]={k:seed,ready:save.day+1};save.seeds[seed]--;n++;}toast('咪咪种好了 '+n+' 格'+ING[seed].n);},'plot',plant],
      ['basket','收成',i<0,()=>{const got=harvestPlot(i);toast('咪咪收到了 '+Object.entries(got).map(([key,n])=>ING[key].n+' × '+n).join('、'));},'plot',i],
      ['fishing','垂钓',!spotOpen('pond')||daily.mimiFish>=2,()=>{daily.mimiFish++;const got=catchFish();toast('咪咪钓到了'+got.species.n);},'pond']];
    $('#mimi-options').replaceChildren(...tasks.map(([symbol,label,locked,deliver,place,n])=>{
      const b=document.createElement('button');b.innerHTML=(symbol==='fishing'?uiIcon(gardenArt('fishing_float_g076','webp').src):drawnIcon(symbol))+' '+label;b.disabled=locked||!daily.mimi||Boolean(G.D.mimiTask);
      b.onclick=()=>{
        const at=yardPlace(place,n||0)?.spot();
        const actor=G.D.companions?.mimi;
        const path=actor&&at?findPath(actor,at,YARD_GRID):null;
        did('mimiTask');
        const complete=()=>{daily.mimi--;deliver();persist();};
        if(path?.length){leaveStroll(actor);actor.path=path;G.D.mimiTask=complete;}
        else complete();
        closeActivity();sfx.crew('mimi');
      };return b;
    }));
    $('#mimi-close').disabled=!save.did.mimiTask&&Boolean($('#mimi-options button:not(:disabled)'));
  }
  function closeActivity(){ G.paused=false;show('hud-screen'); }
  function openCottage(){
    if(G?.mode!=='day'||!wardrobeOpen(save.day))return;
    G.paused=true;show('cottage-room');did('cottage');persist();
    const room = save.cottage ||= {};
    $('#cottage-wardrobe-img').src=gardenArt('cottage_wardrobe','webp').src;
    $('#cottage-preview').dataset.style=room.style||'bamboo';
    $('#cottage-preview').querySelector('span').textContent=({bamboo:'竹垫',jute:'编织毯',plum:'梅花毯'})[room.style]||'竹垫';
    $('#cottage-step').textContent=!save.did.wardrobe?'1 / 2 点木衣柜试穿围裙，确认后回小屋。':!save.did.cottageDecor?'2 / 2 给衣柜前换一张地毯。试试编织毯。':'衣柜可以换造型，地毯可以随时替换。';
    $('#cottage-wardrobe').onclick=()=>openCreator(save,false,true);
    $('#cottage-close').disabled=!save.did.cottageDecor;
    $('#cottage-close').onclick=closeActivity;
    $('#cottage-styles').querySelectorAll('[data-style]').forEach(b=>{
      b.setAttribute('aria-pressed',String((room.style||'bamboo')===b.dataset.style));
      b.disabled=!save.did.wardrobe||!save.did.cottageDecor&&b.dataset.style==='bamboo';
      b.onclick=()=>{if(room.style===b.dataset.style||!room.style&&b.dataset.style==='bamboo')return;room.style=b.dataset.style;if(save.did.wardrobe)did('cottageDecor');persist();sfx.tap();openCottage();};
    });
  }
  function farmEnergyJobs(){
    if(G?.mode!=='day')return [];
    const jobs=[],hasEnergy=G.D.energy>0;
    if(hasEnergy&&save.farm.some((_,i)=>plotReady(i)))jobs.push('收菜');
    if(prog().seeds.some(key=>save.seeds[key]>0)
      &&save.farm.some((_,i)=>plotEmpty(i)&&(hasEnergy||SUZHOU&&plotSowingPaid(i))))jobs.push(hasEnergy?'播种':'给今天种过的菜畦补种');
    if(hasEnergy&&spotOpen('pond')&&yardDaily().fish<FISH_LIMIT)jobs.push('钓鱼');
    if(hasEnergy&&spotOpen('tea')&&save.teaDay!==save.day)jobs.push('采茶');
    if(hasEnergy&&spotOpen('coop')&&save.coopDay!==save.day)jobs.push('收鸡蛋');
    return jobs;
  }
  function farmOpeningQuestion(){
    const jobs=farmEnergyJobs();
    if(!G.D.energy)return '今天的体力已用完。'+(jobs.length?'还可以'+jobs.join('、')+'。':'')+'现在开门营业吗？';
    return '体力还剩 '+G.D.energy+' 点。'+(jobs.length?'开店前还可以'+jobs.join('、')+'，也可以现在开门。':'今天可做的农活暂告一段落，可以开门营业。');
  }
  function requestOpenShop(){
    if(G?.mode!=='day'||G.paused||$('#ask').classList.contains('show'))return;
    const lesson=YARD&&requiredFarmLesson();
    if(lesson&&save.ck?.day!==save.day){
      toast(menuFarmPhase()?'先点右上角「今日菜单」。':needsEnergyLesson()?ENERGY_GUIDE.msg:lesson.msg,2400);
      return;
    }
    if(SUZHOU&&save.menuDay!==save.day){toast('先点右上角「今日菜单」，确认今天的食单。',2400);return;}
    ask(farmOpeningQuestion(),'开店').then(ok=>{if(ok)openShop();});
  }
  function openEnergy(){
    if(!G||G.mode!=='day')return;
    if(needsEnergyLesson())did('energyTrain');
    did('energy');persist();
    G.paused=true;show('energy-guide');
    const jobs=farmEnergyJobs();
    $('#energy-jobs').textContent=jobs.length?'今天还能 '+jobs.join('、')+'。':G.D.energy?'有剩余体力，今天可做的农活暂告一段落。':'今天的体力用完了，可以开店。';
    const day=yardDaily();
    $('#energy-info').textContent='盆盆体力 '+G.D.energy+' / '+ENERGY+' · 今早垂钓 '+day.fish+' / '+FISH_LIMIT+(mimiOpen()?' · 咪咪体力 '+day.mimi+' / '+MIMI_ENERGY:'');
    $('#energy-close').onclick=closeActivity;
  }
  function dayArrive(h) {
    const D = G.D;
    if (h.id === 'door') { requestOpenShop(); return; }
    if (h.id === 'market') { openMarket(); did('market'); return; }
    if (h.id === 'cottage') { openCottage(); return; }
    if (h.id === 'tea') {
      if (save.teaDay === save.day) { float(h.sign?.x ?? 1170, h.sign?.y ?? 900, '明天再来摘', '#8a6a50'); return; }
      const first=SUZHOU&&!save.did.teaMenu;
      const pickTea=()=>{
        if(!spend())return;
        save.teaDay=save.day;gain('tealeaf',4,h.sign?.x??1170,h.sign?.y??940);did('tea');persist();
        if(first){G.D.teaFirstPending=true;openMenuPick();}
      };
      if(first){ask('采茶用 1 点体力。采好后先把茉莉花茶加到今天的茶单。','采茶',true).then(ok=>{if(ok)pickTea();});}
      else pickTea();
      return;
    }
    if (h.id === 'mirror') { G.paused = true; openCreator(save, false); did('mirror'); return; }
    if (h.id === 'plot') {
      if (plotOpen(h.i)) openPlot(h.i);
      return;
    }
    if (h.id === 'coop') {
      if (save.coopDay === save.day) { float(h.sign?.x ?? 2160, h.sign?.y ?? 400, '明天再来', '#8a6a50'); return; }
      const first=SUZHOU&&!save.did.eggPantry;
      const collect=()=>{
        if(!spend())return;
        save.coopDay=save.day;gain('egg',3,h.sign?.x??2160,h.sign?.y??420);did('egg');persist();
        if(first)openPantry(true);
      };
      if(first){ask('收鸡蛋用 1 点体力。收好后去储藏室看看。','收鸡蛋',true).then(ok=>{if(ok)collect();});}
      else collect();
      return;
    }
    if (h.id === 'pond') {
      if (YARD) { G.D.fishing = { stage: 'ready', t: 0 }; G.D.face = 1; syncFishingPanel(); return; }
      if (!spend()) return;
      D.fish = 2.2; D.face = 1;
      if (farmPhase() === 'fish') toast('浮漂动了就收线。');
      return;
    }
    if (h.id === 'mail') { if (save.mail) { openMail(); did('mail'); } else float(h.sign?.x ?? 1317, h.sign?.y ?? 520, '今天没有信', '#8a6a50'); return; }
    if (h.id === 'onsen') { if (!save.soaked) { save.soaked = true; speedUp('泡了个温泉', 2200, 220); } else float(2200, 200, '店员休息时来泡温泉', '#3f6680'); return; }
    if (h.id === 'plaza') { const [x, y] = [h.sign?.x ?? 560, h.sign?.y ?? 900]; if (!save.danced && save.day >= 3) { save.danced = true; speedUp('跟着阿福练了练广场舞', x, y); persist(); } else float(x, y - 20, '院子里坐一会儿', '#775b47'); return; }
  }
  function updateDay(dt) {
    const D = G.D;
    if (D.fishing) {
      const fish = D.fishing;
      fish.t += dt;
      if (fish.stage === 'cast' && fish.t >= fish.wait) { fish.stage = 'bite'; fish.t = 0; sfx.tap(); syncFishingPanel(); }
    } else if (D.fish > 0) { D.fish -= dt; if (D.fish <= 0) { D.fish = 0; if (farmPhase() === 'fish') openFishLesson(); else catchFish(); } }
    else if(D.path.length&&moveAlong(D,340*SPD(),dt)){
      if(D.shuaiVisit)D.shuaiVisit.arrived=true;
      if(D.task){const h=D.task;D.task=null;dayArrive(h);}
    }
    if (YARD) {
      D.companions ||= {};
      updateYardShuai(D,dt);
      for (const [id, park, stops] of [['laoer',YARD.staff,['door','market']],['mimi',YARD.helper,['plot','pond']]]) {
        if (id==='mimi'?!mimiOpen():!staffIds().includes(id)) continue;
        const actor = D.companions[id] ||= { ...yardPoint(park), path:[], face:1 };
        if (id==='mimi'&&D.mimiTask){
          actor.roaming=true;if(moveAlong(actor,120*crewPace('mimi'),dt)){const task=D.mimiTask;D.mimiTask=null;actor.roaming=false;task();}continue;
        }
        const points = [yardPoint(park),...stops.map(key=>yardPlace(key).spot())].map(p=>[p.x,p.y]);
        stroll(actor,points,dt,62,YARD_GRID);
      }
      G.floats = G.floats.filter((f) => (f.t += dt) < (f.life || 1.6));return;
    }
    const tx = Math.max(0, Math.min(WORLD_W - W, D.x - W / 2)), ty = Math.max(0, Math.min(WORLD_H - H, D.y - H * 0.74));
    if (D.camGoal) { // 引导要指的地方不在画面里：镜头慢慢移过去
      D.cam.x += (D.camGoal.x - D.cam.x) * Math.min(1, dt * 3); D.cam.y += (D.camGoal.y - D.cam.y) * Math.min(1, dt * 3);
      if (Math.hypot(D.camGoal.x - D.cam.x, D.camGoal.y - D.cam.y) < 4) D.camGoal = null;
    } else if (!D.manual) { D.cam.x += (tx - D.cam.x) * Math.min(1, dt * 4); D.cam.y += (ty - D.cam.y) * Math.min(1, dt * 4); }
    G.floats = G.floats.filter((f) => (f.t += dt) < (f.life || 1.6));
    // 季节飘落物：春花瓣、秋叶、冬雪
    const se = CUR_SE;
    if (se !== 'summer' && G.parts.length < 40 && Math.random() < dt * 8) G.parts.push({ x: D.cam.x + Math.random() * (W + 200) - 100, y: D.cam.y - 20, vx: rand(-20, 30), vy: rand(30, 60), r: rand(0, 6), t: 0 });
    G.parts.forEach((q) => { q.t += dt; q.x += (q.vx + Math.sin(q.t * 2 + q.r) * 20) * dt; q.y += q.vy * dt; });
    G.parts = G.parts.filter((q) => q.y < D.cam.y + H + 30);
  }
  function deliverTravelMail(){
    if(save.mail||!spotOpen('mail')||save.day<(save.mailDay||3))return;
    const next=POSTCARDS.find(post=>!save.cards?.includes(post.id));
    const photos=snapsLeft();
    if(photos.length&&(!next||Math.random()<.25)){
      const photo=pick(photos);save.mail=`snap:${photo.id}:${photo.v}`;
    }else if(next)save.mail=next.id;
    if(save.mail)save.mailArrivedDay=save.day;
  }
  function scheduleNextLetter(){
    save.mail=null;delete save.mailArrivedDay;
    save.mailDay=save.day+pick([2,3,4,5]);
  }
  function openMail() {
    const sn = snapOf(save.mail);
    if (sn) { // 随手拍：一张照片 + 一句话，有时顺手寄点小东西
      const pc = POSTCARDS.find((p) => p.id === sn.id); if (!pc) { save.mail = null; return; }
      if (!save.snapGift || save.snapGift.k !== save.mail) { const r = Math.random(); save.snapGift = { k: save.mail, msg: SNAP_MSG[Math.floor(Math.random() * SNAP_MSG.length)], coins: r < 0.25 ? 5 + Math.floor(Math.random() * 4) * 5 : 0, ing: r >= 0.25 && r < 0.4 && pc.gift.ing ? pc.gift.ing : null }; }
      const g = save.snapGift; G.paused = true;
      if(SUZHOU){
        const gift=g.coins?'还夹了 ¥'+g.coins:g.ing?'还夹了两份'+ING[g.ing].n:'';
        renderLetterBook({id:'snap:'+sn.id+':'+sn.v,title:'路上的一张照片',from:pc.from,msg:g.msg,src:pcURL(sn.id,sn.v)},gift,true);return;
      }
      $('#mail-body').innerHTML = `<img class="pcard snap" alt="${pc.n}" src="${pcURL(sn.id, sn.v)}"><div class="pmsg"><b>呆猫寄来一张照片 · ${pc.from}</b><p>「${g.msg}」</p>${g.coins ? `<p class="gift">还夹着：存款 +¥${g.coins}</p>` : g.ing ? `<p class="gift">还夹着：${ING[g.ing].n} +2</p>` : ''}</div>`;
      show('mail');return;
    }
    const pc = POSTCARDS.find((p) => p.id === save.mail); if (!pc) return;
    G.paused = true;
    const gift = pc.gift.calcium ? '一瓶钙片（盆盆跑得更快）' : pc.gift.coins ? `存款 +¥${pc.gift.coins}` : `${ING[pc.gift.ing].n} +${pc.gift.n}`;
    const linenGift=SUZHOU&&DECOR_CATALOG.linen.find(o=>o.letter===pc.id);
    const textile=linenGift?'<p class="gift">夹了一块桌布《'+linenGift.n+'》，已收进装修目录。</p>':'';
    const wallGift = pc.id === 'huizhou' ? '<p class="gift">随信附画《白墙黛瓦》，收进艺术品仓库。</p>' : pc.id === 'snowpeak' && SUZHOU ? '<p class="gift">随信还寄来唱片《雪山来信》和一张旅行照片。</p>' : '';
    const rec = (pc.recipes || []).map((k) => `<div class="prec"><img alt="" src="${dishURL(k)}"><b>${DISH[k].n}</b><small>新食谱</small></div>`).join('');
    if(SUZHOU){
      renderLetterBook({id:'card:'+pc.id,title:pc.n,from:pc.from,msg:pc.msg,src:pcURL(pc.id)},'<p>夹带 '+gift+'</p>'+rec+wallGift+textile,true);return;
    }
    $('#mail-body').innerHTML = `<img class="pcard" alt="${pc.n}" src="${pcURL(pc.id)}"><div class="pmsg">${ajuURL(pc.id) && !(ART['pc_' + pc.id] && !GREY) ? `<img class="aju" alt="呆猫" src="${ajuURL(pc.id)}">` : ''}<b>呆猫从「${pc.from}」寄来：${pc.n}</b><p>「${pc.msg}」</p>${rec ? `<div class="precs">${rec}</div>` : ''}<p class="gift">还寄来：${gift}</p>${wallGift}${textile}${pc.invite ? '<p class="invite">呆猫邀请盆盆去樱花之国开分店！（下一版开放）</p>' : ''}</div>`;
    show('mail');
  }
  $('#mail-ok').addEventListener('click', () => {
    const sn = snapOf(save.mail);
    if (sn) { const g = save.snapGift || {},received=save.mailArrivedDay||save.day; noteReceived('snap:' + sn.id + ':' + sn.v, g.msg, false, received); if (g.coins) save.coins += g.coins; if (g.ing) save.stock[g.ing] = stockOf(g.ing) + 2;
      save.snaps = (save.snaps || []).concat({ id: sn.id, v: sn.v, day: received }); scheduleNextLetter();save.snapGift = null; persist(); sfx.coin(); G.paused = false; show('hud-screen'); return; }
    const pc = POSTCARDS.find((p) => p.id === save.mail);
    const lesson=SUZHOU&&pc&&!save.did.letterLesson;
    if(lesson){did('letterLesson');persist();}
    if (pc) {
      if (pc.gift.calcium) speedUp('吃了呆猫寄的钙片', G.D.x, G.D.y - 120); else if (pc.gift.coins) save.coins += pc.gift.coins; else save.stock[pc.gift.ing] = stockOf(pc.gift.ing) + pc.gift.n;
      (pc.recipes || []).forEach(learnRecipe); if (pc.invite) save.invite = pc.invite;
      const received=save.mailArrivedDay||save.day;
      noteReceived('card:' + pc.id,undefined,false,received);
      save.cards = (save.cards || []).concat(pc.id);
      if (SUZHOU && pc.id==='snowpeak') {
        save.records ||= []; if (!save.records.includes('record')) save.records.push('record');
        const v=[1,2,3,4].find(n=>pcURL(pc.id,n));
        if (v && !(save.snaps||[]).some(o=>o.id===pc.id&&o.v===v)) {
          (save.snaps ||= []).push({id:pc.id,v,day:received});noteReceived('snap:'+pc.id+':'+v,'雪山早晨，刚好看到白云从山腰经过。',true,received);
        }
        toast('唱片已收进唱片柜。旅行照片可到相簿翻看。',4200);
      }
      scheduleNextLetter();persist(); sfx.coin();
      if(lesson){openLetterArchive('hud-screen','card:'+pc.id);return;}
    }
    G.paused = false; show('hud-screen');
  });

  function openFishLesson() {
    G.paused = true; sfx.tap(); show('fish-lesson');
  }
  $('#fish-reel').onclick = () => {
    if (G?.mode !== 'day' || farmPhase() !== 'fish') return;
    catchFish(true); setFarmPhase('buy'); updateFarmLesson();
    G.paused = false; show('hud-screen');
  };
  function syncFishingPanel() {
    const fish = G?.D.fishing, panel = $('#yard-fishing');
    panel.hidden = G?.mode !== 'day' || !fish;
    if (panel.hidden) return;
    $('#yard-fish-text').textContent = {
      ready: '点抛竿，或点水里的浮标位置。', cast: '正在等鱼咬钩。', bite: '咬钩了！现在点收线。',
    }[fish.stage];
    panel.dataset.stage = fish.stage;
    $('#yard-fish-action').textContent = { ready: '抛竿', cast: '等浮漂', bite: '收线' }[fish.stage];
    $('#yard-fish-action').disabled = fish.stage === 'cast';
  }
  function useFishingRod() {
    const fish = G?.D.fishing;
    if (!fish || G.mode !== 'day' || G.paused) return;
    if (fish.stage === 'ready') {
      if (SUZHOU && yardDaily().fish>=FISH_LIMIT) {toast('盆盆今天已钓了四次');return;}
      if (G.D.energy <= 0 && farmPhase() !== 'fish') { toast('今天的体力用完了，明早再来。'); return; }
      fish.stage = 'cast'; fish.t = 0; fish.wait = rand(1.45, 2.5); sfx.tap(); syncFishingPanel(); return;
    }
    if (fish.stage === 'cast') { toast('浮漂还没动，再等等。'); return; }
    const lesson = farmPhase() === 'fish';
    if ((G.D.energy > 0 || !lesson) && !spend()) return;
    G.D.fishing = null;
    if(SUZHOU)yardDaily().fish++;
    const caught = catchFish(lesson);
    if(lesson)setFarmPhase(SUZHOU?'done':'plan');
    G.D.catchNote = {f:caught.species,cm:caught.cm,until:G.ambientTime + 9};
    syncFishingPanel();
  }
  $('#yard-fish-action').onclick = useFishingRod;
  $('#yard-fish-book').onclick=()=>{if(G?.D)G.D.catchNote=null;openDex('fish');};
  $('#yard-catch-ok').onclick=()=>{if(G?.D)G.D.catchNote=null;};
  $('#yard-fish-close').onclick = () => {
    if (!G) return;
    G.D.fishing = null; syncFishingPanel();
  };
  function catchFish(lesson = false) {
    if(SUZHOU&&!lesson&&save.day>=6&&!save.pondToken&&(yardDaily().fish+yardDaily().mimiFish>=4||Math.random()<.13)){
      save.pondToken={day:save.day};toast('鱼钩带起一块系着旧结绳的木牌。收进了艺术品仓库。',4800);
    }
    const se = CUR_SE, pool = FISH.filter((f) => f.se.includes(se));
    const f = (lesson && pool.find((f) => f.ing === 'fish')) || pickW(pool), cm = Math.round(rand(f.size[0], f.size[1]));
    const rec = (save.fishDex[f.id] = save.fishDex[f.id] || { n: 0, max: 0 }), first = !rec.n;
    rec.n++; rec.max = Math.max(rec.max, cm);
    const point = YARD ? yardPlace('pond').sign : { x: 1600, y: 900 };
    const { x, y } = point;
    if (f.ing) { const n = f.ing === 'shrimp' ? 2 : 1; save.stock[f.ing] = stockOf(f.ing) + n; }
    if (f.coins) save.coins += f.coins;
    if (f.luck) save.luckDay = save.day;
    if(SUZHOU&&FISH_POST[f.id])packSpecialty('fish:'+f.id);
    float(x, y, `钓到${f.n} ${cm}cm${f.ing ? ` · ${ING[f.ing].n}+${f.ing === 'shrimp' ? 2 : 1}` : f.coins ? ` · 卖了¥${f.coins}` : ' · 放生了'}`, '#3f6680', { fish: f.id }, 2.2);
    did('fish'); persist();
    if(SUZHOU&&FISH_POST[f.id])setTimeout(()=>toast(FISH_POST[f.id]+'已收好，回信时可以寄给呆猫。',3000),300);
    else if(first)setTimeout(()=>toast(`新的鱼：${f.n}！记进笔记啦`),300);
    sfx.ding();
    return { species:f, cm };
  }
  // 今日菜单：开店前先选；没食材的地方在地图上高亮

  const PREP_SERVINGS_PER_DISH=3;
  function farmMarketTargets() {
    const needed = {};
    for (const k of menuNow()) {
      const ing = DISH[k].ing;
      if (marketIngs().includes(ing)) needed[ing] = (needed[ing] || 0) + PREP_SERVINGS_PER_DISH;
    }
    return needed;
  }
  function farmShortages() {
    return Object.fromEntries(Object.entries(farmMarketTargets()).filter(([k, n]) => stockOf(k) < n)
      .map(([k, n]) => [k, n - stockOf(k)]));
  }
  const needIngs = () => { const n = {}; for (const k of menuNow()) { const ing = DISH[k].ing; if (stockOf(ing) < 6) n[ing] = true; } return n; };
  function openMenuPick(thenOpen) {
    if (!G) return;
    const reviewOnly=SUZHOU&&requiredFarmLesson()&&!menuFarmPhase();
    if(reviewOnly&&save.menuDay!==save.day){toast(teachingFarm().msg,2200);return;}
    G.paused = true;
    const confirmingOpening = !SUZHOU&&thenOpen===true&&G.mode==='day';
    const newRecipeLesson=SUZHOU&&farmPhase()==='menu-three'&&!save.did.gongbaoIngredients;
    const earlyPhase=SUZHOU&&farmPhase()==='menu-one'?'menu-one':null;
    const lookedAt=new Set();let inspectDish=null,inspectStep=null;
    const earlyDishes=earlyPhase?dishList().filter(k=>!DISH[k].dessert&&onMenu(k)).slice(0,2):[];
    $('#menu').classList.toggle('course-menu',Boolean(earlyPhase));
    $('#menu').classList.toggle('yard-menu-panel',SUZHOU);
    $('#menu').classList.toggle('menu-readonly',Boolean(reviewOnly));
    $('#menu-back').hidden=!SUZHOU||reviewOnly;
    $('#menu-back').onclick=closeActivity;
    $('#menu-ok').textContent=reviewOnly?'返回院子':SUZHOU?'确认菜单':confirmingOpening?'确认菜单并营业':'定好了';
    const pick = new Set(earlyPhase?[]:mains(menuNow()));
    const sizes = G.tables.filter((t) => t.size === 4);
    const res = $('#menu-reserve');
    res.hidden = reviewOnly||!regularDue()||!sizes.length;
    const selector = res.querySelector('select');
    selector.innerHTML = '<option value="">营业中自由安排</option>' + sizes.map((t) => '<option value="'+t.id+'">留四人桌 '+tableNumber(t.id)+'</option>').join('');
    if (save.prep?.day === save.day) selector.value = save.prep.table || '';
    else if (regularDue() && sizes.length > 1) selector.value = sizes[sizes.length - 1].id;
    for (const k of dishList()) if (!reviewOnly&&!earlyPhase && isNewDish(k) && pick.size < menuSlots() && onMenu(k) && !DISH[k].dessert) pick.add(k); // 新菜先帮你放上
    const box = $('#menu-list');
    const drinkPick=new Set(save.drinkMenu??prog().drinks); let offer=save.offerDesserts!==false;
    const teaLesson=Boolean(!reviewOnly&&G.D.teaFirstPending&&!save.did.teaMenu);
    if(teaLesson)drinkPick.delete('jasmine');
    const maxMains=()=>SUZHOU ? Math.min(prog().slots,4-(offer?dessertsNow().length:0)) : menuSlots();
    const inspect=$('#menu-inspect');
    const inspectStock=$('#menu-inspect-stock'),inspectServings=$('#menu-inspect-servings');
    inspectStock.onclick=()=>{if(inspectStep!=='stock')return;inspectStep='servings';sfx.tap();render();};
    inspectServings.onclick=()=>{
      if(!inspectDish||inspectStep!=='servings')return;
      lookedAt.add(inspectDish);
      if(newRecipeLesson&&!save.did.gongbaoIngredients){did('gongbaoIngredients');persist();}
      inspectDish=null;inspectStep=null;sfx.tap();render();
    };
    const render = () => {
      const offers=$('#menu-offers');
      offers.hidden=reviewOnly||Boolean(earlyPhase)||!SUZHOU||!prog().water&&!dessertsNow().length;
      offers.replaceChildren();
      const chip=(label,name,active,fn)=>{const b=document.createElement('button');b.type='button';b.className='pill '+(active?'on':'');b.textContent=label;b.dataset.offer=name;b.onclick=()=>{fn();render();};offers.append(b);return b;};
      if(!offers.hidden){const header=document.createElement('b');header.textContent='茶饮与点心';offers.append(header);}
      if(!offers.hidden&&prog().water)chip('茶水 · 免费','water',true,()=>{}).disabled=true;
      if(!offers.hidden)for(const key of prog().drinks){const d=DRINKS[key],sold=d.leaf&&!stockOf('tealeaf');const b=chip(d.n+' · ¥'+d.price,key,drinkPick.has(key),()=>drinkPick.has(key)?drinkPick.delete(key):drinkPick.add(key));if(sold)b.classList.add('sold');}
      if(!offers.hidden&&dessertsNow().length){const key=dessertsNow()[0],b=chip(DISH[key].n+' · ¥'+DISH[key].price,key,offer,()=>{offer=!offer;while(pick.size>maxMains())pick.delete([...pick].at(-1));});if(!stockOf(DISH[key].ing))b.classList.add('sold');}
      box.innerHTML = dishList().filter(k=>!DISH[k].dessert&&(!SUZHOU||onMenu(k))).map((k) => {
        const d = DISH[k], ok = onMenu(k), st = stockOf(d.ing), nw = isNewDish(k), tr = trendOf(k);
        const enabled=ok&&!reviewOnly&&!inspectDish&&(!earlyPhase||!lookedAt.has(k));
        return `<button class="mcard ${pick.has(k) ? 'on' : ''}" data-k="${k}" ${enabled ? '' : 'disabled'}>${nw ? '<i class="newb">新</i>' : ''}${tr ? `<i class="trb ${tr}">${tr === 'hot' ? '流行' : '冷门'}</i>` : ''}${d.dessert ? '<i class="desb">甜品</i>' : ''}<img alt="" src="${dishURL(k)}"><b class="${SUZHOU&&!st?'sold':''}">${d.n}</b><span class="dt">${d.tags.map((t) => tagTiny(t)).join('')}</span>
          <span class="need ${st < PREP_SERVINGS_PER_DISH ? 'low' : ''}"><img alt="" src="${ingURL(d.ing)}">${ING[d.ing].n} · 库存 ${st} 份</span>${SUZHOU?`<strong class="menu-yield ${st?'':'sold'}">${st?'可做 '+st+' 份':'食材用完了'}</strong>`:''}<small>${ok ? `${WARES[d.ware].n} · ¥${d.price}` : `要先买${WARES[d.ware].n}`}</small></button>`;
      }).join('');
      const stations={},ingredients={};
      const selected=SUZHOU&&offer&&!earlyPhase?[...pick,...dessertsNow()]:[...pick];
      for(const k of selected){
        const {ware,ing}=DISH[k];
        stations[ware]=(stations[ware]||0)+1;
        (ingredients[ing]||=[]).push(DISH[k].n);
      }
      const shared=Object.entries(ingredients).filter(([,dishes])=>dishes.length>1);
      const total=Object.keys(ingredients).reduce((count,ing)=>count+stockOf(ing),0);
      const low=Object.entries(ingredients).filter(([ing,dishes])=>stockOf(ing)<PREP_SERVINGS_PER_DISH*dishes.length)
        .map(([ing,dishes])=>ING[ing].n+'还差 '+(PREP_SERVINGS_PER_DISH*dishes.length-stockOf(ing))+' 份');
      const stillReading=Boolean(earlyPhase&&lookedAt.size<earlyDishes.length);
      $('#menu-ok').disabled=Boolean(!reviewOnly&&(stillReading||earlyPhase&&inspectDish));
      const plan=$('#menu-plan');
      const summary=$('#menu-stock-summary');
      summary.hidden=!SUZHOU||!selected.length||Boolean(inspectDish);
      summary.textContent=!summary.hidden?`食材最多够做 ${total} 份${shared.length?' · '+shared.map(([ing,dishes])=>dishes.join('和')+'共用'+ING[ing].n+'，合计 '+stockOf(ing)+' 份').join('；'):''}`:'';
      plan.textContent=[dailyNote(),Object.values(stations).some(n=>n>1)&&'同一炊具一次做一道。',
        low.length&&'按每道备 '+PREP_SERVINGS_PER_DISH+' 份算，'+low.join('、')+'。',
        regularDue()&&!pick.has(REGULAR_DISH)&&'菜单上还没有担担面。'].filter(Boolean).join(' ');
      inspect.hidden=!inspectDish;
      if(inspectDish){
        const dish=DISH[inspectDish],count=stockOf(dish.ing),inStock=inspectStep==='stock';
        $('#menu-inspect-name').textContent=dish.n;
        inspectStock.textContent=ING[dish.ing].n+'库存 '+count+' 份';
        inspectServings.textContent='库存可做 '+count+' 份';
        inspectStock.disabled=!inStock;inspectServings.disabled=inStock;
        inspectStock.classList.toggle('lesson-focus',inStock);inspectServings.classList.toggle('lesson-focus',!inStock);
        plan.textContent=inStock?'点库存，看储藏室里还剩多少。':'每做 1 份用 1 份'+ING[dish.ing].n+'。点「库存可做」，核对今天能出多少份。';
      }else if(earlyPhase)plan.textContent=stillReading?'点一道菜，把它加进今日菜单，再核对库存和份数。':'两道菜都核对过了。看一眼总份数，再确认菜单。';
      else if(newRecipeLesson&&!save.did.gongbaoIngredients)plan.textContent='想了解新菜时，可以点宫保鸡丁看看食材。';
      else if(teaLesson)plan.textContent=drinkPick.has('jasmine')?'茉莉花茶已加入茶单。':'点「茉莉花茶」加进茶单。';
      $('#menu-count').textContent=`已选 ${pick.size} / ${maxMains()} 道主菜`;
      box.querySelectorAll('.mcard').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.k;
        if(earlyPhase||newRecipeLesson&&!save.did.gongbaoIngredients&&k==='gongbao'){
          if(earlyPhase||pick.size<maxMains())pick.add(k);
          inspectDish=k;inspectStep='stock';sfx.tap();render();return;
        }
        if (pick.has(k)) pick.delete(k); else if (pick.size < maxMains()) pick.add(k); else { toast(`今天最多上 ${maxMains()} 道菜`); return; }
        sfx.tap(); render();
      }));
    };
    render();
    $('#menu-ok').onclick = () => {
      if(reviewOnly){closeActivity();return;}
      if(earlyPhase&&(inspectDish||lookedAt.size<earlyDishes.length))return;
      if (!mains([...pick]).length) { toast('至少选一道主菜'); return; }
      if (SUZHOU && !earlyPhase && ![...pick].some(canCook)) { toast('至少备好一道主菜的食材'); return; }
      save.menu = [...pick]; save.menuDay = save.day;
      did('menu');save.menuNew=false;
      if(SUZHOU&&lookedAt.size&&!save.did.menuPortions)did('menuPortions');
      if(SUZHOU){save.offerDesserts=offer;save.drinkMenu=[...drinkPick];}
      save.prep = { day: save.day, table: res.hidden ? null : Number(selector.value) || null };
      if(earlyPhase==='menu-one'){did('dayOneMenu');setFarmPhase('seed');}
      if(farmPhase()==='menu-two'){did('dayTwoMenu');setFarmPhase(plotReady(0)?'harvest':'seed-shop');}
      if(teaLesson){if(drinkPick.has('jasmine'))did('teaMenu');delete G.D.teaFirstPending;}
      if (farmPhase() === 'plan') { setFarmPhase('buy'); updateFarmLesson(); }
      if(farmPhase()==='menu-three')setFarmPhase(save.farm.some((_,i)=>plotReady(i))?'harvest-three':'shop-three');
      persist();
      G.paused = false; show('hud-screen');
      if (confirmingOpening) openShop();
    };
    show('menu');
  }
  // 早市（妈妈特价：每天一样东西半价）
  const SEED_PRICE = { chili: 1, peanut: 1 }; // 一颗种子种一格，收一个
  // 猫猫日报：第 7 天起每天一个流行口味、一个冷门口味
  const TREND_TAGS = ['辣', '麻', '甜', '面', '海鲜', '清淡', '肉', '米饭', '花生'];
  function rollTrend() {
    if (!prog().news) { save.trend = null; return; }
    if (save.trend && save.trend.day === save.day) return;
    const tags = TREND_TAGS.filter((t) => dishList().some((k) => !DISH[k].dessert && DISH[k].tags.includes(t)));
    const hot = tags[(save.day * 5 + 1) % tags.length], rest = tags.filter((t) => t !== hot);
    save.trend = { day: save.day, hot, cold: rest[(save.day * 3) % rest.length] };
  }
  const trendOf = (k) => { const tr = save && save.trend; if (!tr || tr.day !== save.day || !DISH[k]) return null; return DISH[k].tags.includes(tr.hot) ? 'hot' : DISH[k].tags.includes(tr.cold) ? 'cold' : null; };
  const MARKET_DISCOUNT_ITEM='tofu';
  const special = () => { if(SUZHOU)return MARKET_DISCOUNT_ITEM;const ks=marketIngs();return ks[(save.day*7+3)%ks.length]; };
  const dayHash = (k) => { let x = save.day * 131 + [...k].reduce((a, c) => a * 31 + c.charCodeAt(0), 7); x = Math.imul(x ^ (x >>> 13), 1274126177); return Math.abs(x ^ (x >>> 16)) % 1000; };
  const priceRate = (k) => [0.8, 0.9, 1, 1, 1.1, 1.3][dayHash(k) % 6]; // 每天价钱有涨有跌
  const marketBase=k=>Math.max(1,Math.round(ING[k].price*(SUZHOU?1.5:1)));
  const priceOf=k=>k===special()?Math.ceil(ING[k].price/2):Math.max(1,Math.round(marketBase(k)*(SUZHOU&&save.day===1&&k==='peanut'?1.17:priceRate(k))));
  const marketOrder=(a,b)=>Number(priceOf(b)<marketBase(b))-Number(priceOf(a)<marketBase(a));
  function mktLeft(k) { // 每样今天只有这么多
    if (!save.mkt || save.mkt.day !== save.day) save.mkt = { day: save.day, left: {} };
    if (save.mkt.left[k] == null) save.mkt.left[k] = k.endsWith('_seed') ? 12 + dayHash(k) % 10 : 8 + dayHash(k) % 9;
    return save.mkt.left[k];
  }
  function openMarket() {
    if(SUZHOU){
      if(firstMarketClosed()){toast('今天的采购练习已完成，明早再来。',1900);return;}
      if(save.day===1&&['seed','market-intro'].includes(farmPhase())){openFirstDayMarket();return;}
      openGardenMarket();return;
    }
    G.paused = true;
    const sp = special();
    const box = $('#market-list');
    const phase = farmPhase(), shortages = phase === 'buy' ? farmShortages() : {};
    $('#market-lesson').hidden = !['seed','buy'].includes(phase);
    $('#market-lesson').textContent = phase === 'seed' ? '教学券抵掉第一包的价钱。每颗种一格，明早成熟。' : '清单已扣除储藏室里的存量。';
    const canSeed = phase !== 'buy', canBuy = phase !== 'seed';
    box.innerHTML = (canSeed ? prog().seeds : []).map((k) => { const p = SEED_PRICE[k], nw = openDay('seeds', k) === save.day;
      const left = mktLeft(k + '_seed');
      if (phase === 'seed') return '<div class="mrow seed"><img alt="" src="' + ingURL(k) + '"><div><b>' + ING[k].n + '种子</b><small>种下后，下一天收成</small></div><button class="buy1" data-k="' + k + '" data-seed="1" data-n="3">领 3 颗</button></div>';
      return `<div class="mrow seed"><img alt="" src="${ingURL(k)}"><div><b>${ING[k].n}种子</b>${nw ? '<span class="tag-new">新</span>' : ''}<small>一颗种一格，明天收　·　有 ${save.seeds[k] || 0} 颗　·　<em class="left">今天还剩 ${left}</em></small></div>
        <span class="mp">¥${p}</span><button class="buy1" data-k="${k}" data-seed="1" data-n="3" ${save.coins >= p * 3 && left >= 3 ? '' : 'disabled'}>买 3</button><button class="buy1" data-k="${k}" data-seed="1" data-n="9" ${save.coins >= p * 9 && left >= 9 ? '' : 'disabled'}>买 9</button></div>`; }).join('')
    + (canBuy ? marketIngs().filter((k) => phase !== 'buy' || shortages[k]) : []).map((k) => {
      const p = priceOf(k), pending = Math.min(shortages[k] || 0, Math.floor(save.coins / priceOf(k)), mktLeft(k)), uses = Object.keys(DISH).filter((d) => DISH[d].ing === k && (SUZHOU ? onMenu(d) : knownDish(d))).map((d) => DISH[d].n).join('、') || (k==='tealeaf'?'泡茶':'');
      const nd = phase === 'buy' ? shortages[k] : needIngs()[k];
      const left = mktLeft(k), r = priceRate(k), trend = k === sp ? '' : r < 1 ? '<span class="tag-dn">今天便宜</span>' : r > 1 ? '<span class="tag-up">今天贵</span>' : '';

      if (phase === 'buy') return '<div class="mrow nd"><img alt="" src="' + ingURL(k) + '"><div><b>' + ING[k].n + '</b><small>已有 ' + stockOf(k) + ' 份 · 还差 ' + nd + ' 份</small></div>'
        + '<span class="mp">¥' + p + '</span><button class="buy1" data-k="' + k + '" data-n="' + pending + '" ' + (pending ? '' : 'disabled') + '>补 ' + pending + ' 份</button></div>';
      return `<div class="mrow ${k === sp ? 'sp' : ''} ${nd ? 'nd' : ''} ${left ? '' : 'out'}"><img alt="" src="${ingURL(k)}"><div><b>${ING[k].n}</b>${k === sp ? '<span class="tag-sp">妈妈特价 半价</span>' : trend}${nd ? '<span class="tag-nd">菜单要用</span>' : ''}<small>${uses?'做 '+uses+'　·　':''}家里有 ${stockOf(k)}　·　<em class="left">${left ? `今天还剩 ${left}` : '卖完了'}</em></small></div>
        <span class="mp">¥${p}${p !== ING[k].price ? `<s>¥${ING[k].price}</s>` : ''}</span><button class="buy1" data-k="${k}" data-n="1" ${save.coins >= p && left >= 1 ? '' : 'disabled'}>买 1</button><button class="buy1" data-k="${k}" data-n="5" ${save.coins >= p * 5 && left >= 5 ? '' : 'disabled'}>买 5</button></div>`;
    }).join('');
    $('#market-coins').textContent = `存款 ¥ ${save.coins}`;
    box.querySelectorAll('.buy1').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, n = +b.dataset.n, seed = !!b.dataset.seed;
      if (farmPhase() === 'seed' && seed) {
        save.seeds[k] = (save.seeds[k] || 0) + n; save.farmLessonSown = 0; did('seed'); setFarmPhase('plant'); sfx.coin();
        G.paused = false; show('hud-screen'); toast(teachingFarm().msg, 2600); return;
      }
      const cost = (seed ? SEED_PRICE[k] : priceOf(k)) * n;
      const lk = seed ? k + '_seed' : k; if (save.coins < cost || mktLeft(lk) < n) return;
      save.mkt.left[lk] -= n; save.coins -= cost; if (seed) { save.seeds[k] = (save.seeds[k] || 0) + n; did('seed'); } else { save.stock[k] = stockOf(k) + n; did('buy'); } persist(); sfx.coin(); openMarket();
    }));
    $('#market-ok').textContent = phase === 'buy' ? (Object.keys(shortages).length ? '先用现有食材' : '备齐了') : '买好了';
    show('market');
  }

  function openFirstDayMarket(){
    G.paused=true;
    const seed='peanut',seedCount=3,seedCost=seedCount*SEED_PRICE[seed];
    const step=farmPhase()==='seed'?0:save.dayOneMarketStep||1;
    const seeds=step<2,discount=step===2||step===3;
    const focus=discount?'tofu':'peanut';
    const copy=[
      '担担面用花生。买齐 3 颗花生种子，回去能种三格。',
      '种子买齐了。点「菜摊」，再买麻婆豆腐和担担面要用的食材。',
      '豆腐今天打折，排在菜摊前面。先点「家里有」，看看库存。',
      '划掉的是平常售价。点「买 1 份」，把特价豆腐收进储藏室。',
      '还要给担担面备花生，点花生这一行。',
      '点花生的「家里有」。今天它比平常贵，早市价格每天会浮动。',
      '点「买 1 份」备花生。买齐就回去播种，明早再逛早市。'
    ];
    const advance=()=>{
      save.dayOneMarketStep=step+1;
      if(step===0)setFarmPhase('market-intro');else persist();
      openFirstDayMarket();
    };
    const box=$('#market-list'),tabs=$('#market-tabs');
    box.dataset.lesson='day-one';box.dataset.locked='true';
    $('#market-coins').textContent='存款 ¥'+save.coins;
    const tip=$('#market-lesson');tip.hidden=false;tip.textContent=(step+1)+' / 7 · '+copy[step];
    $('#market-next').hidden=true;$('#market-ok').hidden=true;
    tabs.hidden=step===0;
    tabs.innerHTML=`<button type="button" aria-pressed="${seeds}" disabled>种子摊</button><button type="button" data-stall="food" aria-pressed="${!seeds}" ${step===1?'data-first-market':'disabled'}>菜摊</button>`;
    if(step===1)tabs.querySelector('[data-first-market]').onclick=()=>{sfx.tap();advance();};
    if(seeds){
      const left=mktLeft(seed+'_seed'),finished=step===1;
      box.innerHTML=`<div class="mrow seed ${finished?'':'lesson-row'}"><img alt="" src="${ingURL(seed)}"><div><b>花生种子</b><small>手上 ${save.seeds[seed]||0} 颗 · 摊上 ${left} 颗</small></div><span class="mp">¥${SEED_PRICE[seed]}/颗</span><button type="button" class="buy1" data-seed="1" ${finished?'disabled':'data-first-market'}>${finished?'已买齐':'买齐 3 颗 · ¥'+seedCost}</button></div>`;
      if(!finished)box.querySelector('[data-first-market]').onclick=()=>{
        if(save.coins<seedCost||left<seedCount){toast('存款或种子数量不足。');return;}
        save.coins-=seedCost;save.mkt.left[seed+'_seed']-=seedCount;save.seeds[seed]=(save.seeds[seed]||0)+seedCount;
        save.dayOneSeed=seed;save.farmLessonSown=0;did('seed');sfx.coin();advance();
      };
    }else{
      const rows=[...new Set(marketIngs())].sort((a,b)=>marketOrder(a,b)||Number(b===special())-Number(a===special()));
      box.innerHTML=rows.map(key=>{
        const price=priceOf(key),base=marketBase(key),left=mktLeft(key),active=key===focus;
        const read=active&&(step===2||step===5),choose=active&&step===4,buy=active&&(step===3||step===6);
        const tags=price<base?'<span class="tag-sp">今日折扣</span>':price>base?'<span class="tag-up">今日偏贵</span>':'';
        const count='家里有 '+stockOf(key)+' 份';
        const name=choose?`<button type="button" class="lesson-focus" data-first-market>${ING[key].n}</button>`:`<b>${ING[key].n}</b>`;
        const own=read?`<button type="button" class="market-stock lesson-focus" data-first-market>${count}</button>`:`<b class="market-stock">${count}</b>`;
        const sale=mains(menuNow()).filter(k=>DISH[k].ing===key).map(k=>DISH[k].n).join('、');
        return `<div class="mrow ${active?'lesson-row':''} ${price<base?'sp':''}" data-food="${key}"><img alt="" src="${ingURL(key)}"><div>${name}${tags}<small>${own} · 摊上 ${left} 份${sale?' · 做 '+sale:''}</small></div><span class="mp">¥${price}${price<base?'<s>¥'+base+'</s>':''}</span><button type="button" class="buy1" ${buy?'data-first-market':'disabled'}>买 1 份</button></div>`;
      }).join('');
      box.querySelector('[data-first-market]').onclick=()=>{
        if(step!==3&&step!==6){sfx.tap();advance();return;}
        const price=priceOf(focus);
        if(save.coins<price||!mktLeft(focus)){toast('存款或摊上库存不足。');return;}
        save.coins-=price;save.mkt.left[focus]--;save.stock[focus]=stockOf(focus)+1;
        did('buy');sfx.coin();
        if(step===3){did('marketDiscount');advance();return;}
        for(const flag of ['marketStock','marketPlan','marketOrdinary','dayOneMarketDone'])did(flag);
        delete save.dayOneMarketStep;setFarmPhase('plant');closeActivity();
      };
    }
    show('market');fitPanels();
    const active=box.querySelector('.lesson-row');
    box.scrollTop=active?active.offsetTop-box.offsetTop:0;
  }

  function marketBuyButton(key,count,left,price,{seed=false,enabled=true,label='买 '+count}={}){
    const available=enabled&&count>0&&left>=count&&save.coins>=count*price;
    return `<button type="button" class="buy1" data-k="${key}" data-n="${count}" ${seed?'data-seed="1"':''} ${available?'':'disabled'}>${label}</button>`;
  }
  function gardenFoodPurchases(key,left,price,missing,enabled=true){
    const amount=Math.min(missing,left,Math.floor(save.coins/price));
    const bulk=amount>1?amount:5;
    return marketBuyButton(key,1,left,price,{enabled})+
      marketBuyButton(key,bulk,left,price,{enabled,label:amount>1?'补 '+amount:'买 5'});
  }
  function openGardenMarket(section) {
    const phase=farmPhase(),seedLesson=phase==='seed-shop',stockLesson=phase==='shop-three';
    const practice=phase==='market-two';
    const tour=[
      {key:'marketStock',tab:'food',title:'1 / 3 看库存',body:'「家里有」是储藏室存量，「摊上」是今天还能买的数量。',next:'看哪道菜要用'},
      {key:'marketPlan',tab:'food',title:'2 / 3 对照菜单',body:'看每样食材能做哪道菜。「还差」已扣掉家中存量，别的食材也可以买来备用。',next:'看固定特价'},
      {key:'marketDiscount',tab:'food',title:'3 / 3 认折扣',body:'划线是普通价格。豆腐是这里的固定特价。',next:'开始采购'},
    ];
    const step=!seedLesson&&!stockLesson&&save.day>=3?tour.find(item=>!save.did[item.key]):null;
    const tab=section||(seedLesson?'seeds':step?.tab||'food');
    const modes=[['seeds','种子摊'],['food','菜摊']];
    const short=farmShortages(),goals=farmMarketTargets(),deal=special();
    const marketPrice=priceOf;
    G.paused=true;
    $('#toast').classList.remove('show');
    const tabs=$('#market-tabs');
    tabs.hidden=false;
    tabs.replaceChildren(...modes.map(([k,name])=>{
      const button=document.createElement('button');button.textContent=name;button.dataset.stall=k;
      button.setAttribute('aria-pressed',String(k===tab));button.disabled=seedLesson&&k!=='seeds';
      button.onclick=()=>openGardenMarket(k);return button;
    }));
    const lesson=$('#market-lesson'),next=$('#market-next');
    lesson.hidden=false;
    lesson.innerHTML=step&&tab===step.tab?`<b>${step.title}</b> ${step.body}`:tab==='seeds'?'<b>种子摊</b> 看手上还有几颗，按空地数量买种。'
      :'按菜单补货。固定特价和其他食材在同一栏。';
    next.hidden=!practice&&(!step||tab!==step.tab);next.textContent=practice?'练习看库存':step?.next||'';
    next.onclick=()=>{if(practice)openSecondDayMarket();else if(step){did(step.key);persist();openGardenMarket();}};
    $('#market-coins').textContent='存款 ¥'+save.coins;
    const seedLine=k=>{
      const left=mktLeft(k+'_seed'), cost=SEED_PRICE[k];
      const available=Math.min(left,Math.floor(save.coins/cost));
      const small=available>0&&available<3?available:3;
      return `<div class="mrow seed ${seedLesson?'lesson-row':''}"><img alt="" src="${ingURL(k)}"><div><b>${ING[k].n}种子</b><small>手上 ${save.seeds[k]||0} 颗 · 摊上 ${left} 颗</small></div>
        <span class="mp">¥${cost}/颗</span>${marketBuyButton(k,small,left,cost,{seed:true})}${marketBuyButton(k,9,left,cost,{seed:true})}</div>`;
    };
    const foodLine=k=>{
      const p=marketPrice(k),left=mktLeft(k),wanted=goals[k]||0,missing=short[k]||0;
      const recipes=menuNow().filter(d=>DISH[d].ing===k).map(d=>DISH[d].n);
      const standard=marketBase(k);
      const low=missing?` <b class="market-short">还差 ${missing} 份</b>`:'';
      return `<div class="mrow ${k===deal?'sp':''} ${!left?'out':''}"><img alt="" src="${ingURL(k)}"><div><b>${ING[k].n}</b>${p<standard?'<span class="tag-sp">'+(k===deal?'固定特价':'今日折扣')+'</span>':p>standard?'<span class="tag-up">今日偏贵</span>':''}
        <small><b class="market-stock">家里有 ${stockOf(k)} 份</b> · 摊上 ${left} 份${low}</small><small class="market-recipe">${recipes.length?'今日做 '+recipes.join('、')+(wanted?' · 备 '+wanted+' 份':''):k==='tealeaf'?'可泡茶':'今天菜单没用到 · 可备用'}</small></div>
        <span class="mp">¥${p}${p<standard?`<s>¥${standard}</s>`:''}</span>${gardenFoodPurchases(k,left,p,missing)}</div>`;
    };
    const foods=[...new Set(marketIngs())].sort((a,b)=>marketOrder(a,b)||Number(Boolean(short[b]))-Number(Boolean(short[a])));
    const box=$('#market-list');
    box.dataset.lesson=step&&tab===step.tab?step.key:'';
    box.dataset.locked=String(seedLesson);
    box.innerHTML=tab==='seeds'?(seedLesson?['chili']:prog().seeds).map(seedLine).join(''):foods.map(foodLine).join('');
    box.querySelectorAll('.buy1').forEach(choice=>choice.onclick=()=>{
      const {k}=choice.dataset,seed=Boolean(choice.dataset.seed),stockKey=seed?k+'_seed':k;
      const n=Number(choice.dataset.n);
      if(!n)return;
      const cost=(seed?SEED_PRICE[k]:priceOf(k))*n;
      if(save.coins<cost||mktLeft(stockKey)<n)return;
      save.mkt.left[stockKey]-=n;save.coins-=cost;
      if(seed){save.seeds[k]=(save.seeds[k]||0)+n;did('seed');}
      else{save.stock[k]=stockOf(k)+n;did('buy');}
      sfx.coin();
      if(seedLesson&&seed){did('buySeedLesson');setFarmPhase('market-two');openGardenMarket();return;}
      persist();openGardenMarket(tab);
    });
    $('#market-ok').textContent=stockLesson||phase==='buy'?'备料完毕':'离开早市';
    $('#market-ok').disabled=false;
    $('#market-ok').hidden=false;
    $('#market-ok').onclick=stockLesson?()=>{save.prepThreeDone=true;setFarmPhase('done');closeActivity();}:null;
    show('market');
  }

  function openSecondDayMarket(){
    G.paused=true;
    const step=save.marketTwoStep||0,deal=special(),short=farmShortages();
    const supplies=[...new Set(mains(menuNow()).map(key=>DISH[key].ing))].filter(key=>marketIngs().includes(key)&&key!==deal);
    const normal=supplies.find(key=>short[key]>0)||supplies[0]||'peanut';
    const target=step===2||step===3?deal:normal;
    const missing=short[target]||0,price=priceOf(target),left=mktLeft(target);
    const ordinary=marketBase(target);
    const recipes=mains(menuNow()).filter(key=>DISH[key].ing===target).map(key=>DISH[key].n);
    const instructions=[
      '点「家里有」，这里数的是储藏室里的食材。刚收的菜也会记进去。',
      '点「还差」。早市按今天选的菜算缺口；数字是零就可以先用库存。',
      '点豆腐的「固定特价」。划掉的是平时价格。',
      '点一个数量按钮，买一些特价豆腐。',
      missing?'看摊上余量，点一个数量按钮补货。':'点一个数量按钮，买些备用食材。',
    ];
    $('#market-coins').textContent='存款 ¥'+save.coins;
    $('#market-tabs').hidden=true;$('#market-next').hidden=true;
    const leavePractice=$('#market-ok');leavePractice.hidden=false;leavePractice.disabled=false;
    leavePractice.textContent='返回菜摊';leavePractice.onclick=()=>openGardenMarket('food');
    const tip=$('#market-lesson');tip.hidden=false;tip.textContent=(step+1)+' / 5 · '+instructions[step];
    const box=$('#market-list');
    box.dataset.lesson='day-two';box.dataset.locked='true';
    const status=(key,label,isTarget)=>isTarget
      ? `<button type="button" class="${key} lesson-focus" data-market-read>${label}</button>`
      : `<b class="${key}">${label}</b>`;
    box.innerHTML=`<div class="mrow lesson-row ${target===deal?'sp':''}"><img alt="" src="${ingURL(target)}"><div><b>${ING[target].n}</b>${target===deal?status('tag-sp','固定特价',step===2):''}
      <small>${status('market-stock','家里有 '+stockOf(target)+' 份',step===0)} · 摊上 ${left} 份 ${status('market-short','还差 '+missing+' 份',step===1)}</small>
      <small class="market-recipe">今日做 ${recipes.join('、')||'备用'}</small></div>
      <span class="mp">¥${price}${target===deal?'<s>¥'+ordinary+'</s>':''}</span>
      ${gardenFoodPurchases(target,left,price,missing,step>=3)}</div>`+
      [...new Set(marketIngs())].filter(key=>key!==target).map(key=>`<div class="mrow ${key===deal?'sp':''}"><img alt="" src="${ingURL(key)}"><div><b>${ING[key].n}</b>${key===deal?'<span class="tag-sp">固定特价</span>':''}<small>家里有 ${stockOf(key)} 份 · 摊上 ${mktLeft(key)} 份</small></div><span class="mp">¥${priceOf(key)}</span>${gardenFoodPurchases(key,mktLeft(key),priceOf(key),short[key]||0,false)}</div>`).join('');
    const advance=()=>{save.marketTwoStep=step+1;persist();openSecondDayMarket();};
    const field=box.querySelector('[data-market-read]');
    if(field)field.onclick=()=>{sfx.tap();advance();};
    for(const button of box.querySelectorAll('.buy1:not(:disabled)'))button.onclick=()=>{
      const quantity=Number(button.dataset.n);
      if(quantity>mktLeft(target)||save.coins<quantity*price)return;
      save.coins-=price*quantity;
      save.mkt.left[target]-=quantity;
      save.stock[target]=stockOf(target)+quantity;
      did('buy');sfx.coin();
      if(step===3){advance();return;}
      delete save.marketTwoStep;save.farmLessonReplanted=0;setFarmPhase('replant');closeActivity();
    };
    show('market');fitPanels();
  }

  function openPantry(teachEgg=false) {
    if (!G) return; G.paused = true;
    const lesson=teachEgg===true&&!save.did.eggPantry;
    $('#pantry-lesson').hidden=!lesson;
    $('#pantry-ok').disabled=lesson;
    $('#pantry-list').innerHTML = Object.keys(ING).filter((k) => stockOf(k) > 0 || (Object.keys(DISH).some((d) => DISH[d].ing === k && knownDish(d)) || (k === 'tealeaf' && prog().drinks.length))).map((k) => {
      const ds = Object.keys(DISH).filter((d) => DISH[d].ing === k && (!SUZHOU || onMenu(d)));
      return `<div class="prow ${stockOf(k) ? '' : 'zero'} ${needIngs()[k] ? 'nd' : ''}"><img alt="" src="${ingURL(k)}"><b>${ING[k].n}</b>${lesson&&k==='egg'?`<button type="button" id="pantry-egg-count" class="cnt">× ${stockOf(k)}</button>`:`<span class="cnt">× ${stockOf(k)}</span>`}<small>${ING[k].src}${ds.length ? ' · 做 '+ds.map((d) => DISH[d].n + (onMenu(d) ? '' : `（要${WARES[DISH[d].ware].n}）`)).join('、') : ''}</small></div>`;
    }).join('');
    if(lesson)$('#pantry-egg-count').onclick=()=>{did('eggPantry');persist();sfx.tap();openPantry();};
    show('pantry');fitPanels();
  }

  // ---------- 顾客（一桌一伙人，1–4 位，每人各点各的） ----------
  // 普通版首日脚本。苏州只在开张练习安排教学客人。
  const DAY1 = [
    { type: 'shiba', size: 1, plan: [{ dish: 'mapo' }], when: 'start', arrival: 2.5 },
    { type: 'raccoon', size: 2, plan: [{ dish: REGULAR_DISH, req: { t: 'no', top: SUZHOU ? '辣油' : '香菜' } }, { dish: 'mapo' }], when: 'prevFed', arrival: 23 },
    { type: 'bunny', size: 1, plan: [{dish:REGULAR_DISH,...(SUZHOU?{req:{t:'no',top:'辣油'}}:{})}], when: 'prevFed', arrival: 47 },
    { type: 'panda', size: 1, plan: [{ want: '面' }], when: 'empty', arrival: 75 },
  ];
  function firstDayTraining(){
    const parties=[];
    if(G.tables.some(table=>table.size>=4))parties.push({type:'bunny',size:4});
    if(!save.did.chefGuide)parties.push({type:'panda',size:1});
    return {parties,nextAt:G.t+2.5,extraPlates:0};
  }
  function updateOpeningTraining(){
    const training=G.training;
    if(G.t<training.nextAt)return;
    if(washTutorial()){
      if(!canSettleShift())return;
      const available=mains(menuNow()).filter(canCook);
      const dish=available.includes('mapo')?'mapo':available[0];
      if(dish){
        const type=pickW(CT.filter(guest=>guest.kind==='menu'&&GUEST_BUDGETS[guest.id][1]>=DISH[dish].price));
        if(spawnCustomer({type:type.id,size:1,plan:[{dish}]}))training.nextAt=G.t+2.5;
      }else if(G.plates.clean>0){
        G.plates.clean--;G.plates.dirty++;
        toast('水池里有一只练习用的盘子。点水池洗干净。',3200);
      }
      return;
    }
    const party=training.parties[0];
    if(party){
      const plan=party.type==='bunny'?earlyFamilyPlan():anyCookable()?[{}]:null;
      const guest=plan&&spawnCustomer({...party,plan});
      if(guest&&party.type==='bunny')training.rabbitTable=guest;
      if(guest&&party.type==='panda'&&training.rabbitTable&&training.rabbitTable.state!=='leaving'){
        training.pandaTable=guest;
        training.extraPlates=Math.max(0,5-startingPlates(G.tables));
        G.plates.clean+=training.extraPlates;
      }
      if(!plan||guest){
        training.parties.shift();
        training.nextAt=G.t+5;
      }
      return;
    }
    if(!canSettleShift())return;
    G.plates.clean-=training.extraPlates;
    G.training=null;G.spawnT=3;did('openingTraining');persist();
    toast('开张练习完成，正式营业。',2200);
  }
  function earlyFamilyPlan(){
    const available=mains(menuNow()).filter(canCook);
    const stock=Object.fromEntries(available.map(k=>[DISH[k].ing,stockOf(DISH[k].ing)]));
    const choices=[];
    for(let i=0;i<4;i++){
      const prefer=i%2===0?'mapo':REGULAR_DISH;
      const dish=available.includes(prefer)&&stock[DISH[prefer].ing]>0?prefer:available.find(k=>stock[DISH[k].ing]>0);
      if(!dish)return null;
      choices.push({dish,...(dish===REGULAR_DISH?{req:{t:'no',top:'辣油'}}:{})});
      stock[DISH[dish].ing]--;
    }
    return choices;
  }
  function scriptSpawn() {
    const sc = G.script; if (!sc.length) return;
    const nx = sc[0], last = G.lastScripted, since = G.t - (G.lastSpawnT || 0);
    const ok = nx.when === 'start' ? G.t > 1.5
      : nx.when === 'prevFed' ? since > 6 && (!last || !G.customers.includes(last) || ['waitFood', 'eating', 'bill', 'linger', 'leaving'].includes(last.state))
        : since > 3 && G.customers.length === 0;
    if (!ok) return;
    const customer = spawnCustomer(nx);
    if (customer) { sc.shift(); G.lastScripted = customer; G.lastSpawnT = G.t; }
  }
  function chooseType() {
    if (G.omaAt != null && G.t >= G.omaAt) { G.omaAt = null; return pickW(CT.filter((t) => t.kind === 'omakase')); }
    return pickW(save.day <= 3 ? CT.filter((t) => t.kind === 'menu') : CT);
  }
  const inLine = (c) => ['queue', 'enter', 'called'].includes(c.state);
  const canCall = c => c?.state==='enter'||c?.state==='queue';
  const approachingCounter = c => c.state==='approach'||c.state==='checkingMenu';
  function blockedPartySizes(){
    const counts=new Map();
    if(G.partyStreak)counts.set(G.partyStreak.size,G.partyStreak.count);
    const lastWaiting=G.customers.filter(inLine).slice(-2);
    if(lastWaiting.length===2&&lastWaiting[0].size===lastWaiting[1].size)counts.set(lastWaiting[0].size,2);
    // 还在看食单的客人可能离开，所以不能靠他们来打断候位的同人数连串。
    for(const guest of G.customers.filter(approachingCounter))counts.set(guest.size,(counts.get(guest.size)||0)+1);
    return new Set([...counts].filter(([,count])=>count>=2).map(([size])=>size));
  }
  const SEATED = ['toSeat', 'thirsty', 'reading', 'ordering', 'ordering-open', 'waitFood', 'eating', 'bill', 'linger'];
  const seated = (c) => c.table && SEATED.includes(c.state);
  function spawnCustomer(sc) {
    if (G.customers.filter(c=>inLine(c)||approachingCounter(c)).length >= QSPOTS.length) return null;
    const blockedSizes=SUZHOU&&!G.training?blockedPartySizes():null;
    if(sc&&blockedSizes?.has(sc.size))return null;
    const type = sc ? sc.type==='critic'?CRITIC:EASTER_BY_ID[sc.type]||CT.find((t) => t.id === sc.type) : chooseType();
    let size=sc?sc.size:pick(type.sizes);
    if(!sc&&SUZHOU){
      const capacity=Math.max(...G.tables.map(t=>t.size));
      const family=capacity>=4&&type.kind==='menu'&&G.t>22&&!G.customers.some(c=>c.size===4&&(inLine(c)||c.state==='approach'||c.state==='checkingMenu'));
      if(family&&(!G.largePartySeen||Math.random()<(G.burstGuests>0?.45:.28)))size=4;
      else if(size>=4&&!family)size=pick(type.sizes.filter(n=>n<4));
      size=Math.min(size,capacity);
      if(blockedSizes?.has(size)){
        const alternatives=type.sizes.filter(n=>!blockedSizes.has(n)&&n<=capacity&&(n<4||family));
        if(!alternatives.length)return null;
        size=pick(alternatives);
      }
    }else if(!sc&&save.day<=3)size=Math.min(size,2);
    const start=SUZHOU?ENTRY_STAIRS:DOOR;
    const budgets=Array.from({length:size},()=>type.budget??(type===CRITIC?84:sc?.plan||sc?.regular?44:Math.round(rand(...GUEST_BUDGETS[type.id]))));
    const c = { id: G.nextId++, type, size, state: 'enter', x: start.x, y: start.y, path: [], hearts: 5, timer: 0, table: null, script: sc ? sc.plan : null,
      budget:Math.min(...budgets),budgets,members: [], say: '', sayT: 0, bob: Math.random() * 6, upset: false, watered: false, wantsWater: false,
      looks: Array.from({ length: size }, () => { const n = (GUEST_ART[type.id] || CUSTOMER_VARIANTS[type.id] || [0]).length; return n > 1 ? `${type.id}#${Math.floor(Math.random() * n)}` : type.id; }) };
    if(type===CRITIC)c.critic=true;
    if(sc?.easter){c.easter=sc.easter;c.looks[0]=type.id;if(size===2)c.looks[1]='neko#2';}
    if (sc?.regular) { c.regular = true; c.looks[0] = G.visit.look || c.looks[0]; }
    if (SUZHOU&&!c.critic) c.looks.forEach(guestFrames);
    dexOf(type.id).met++;
    G.customers.push(c);
    if(SUZHOU){
      c.state='approach';c.path=findPath(c,ENTRY_MENU);
      if(!c.path){G.customers.pop();noWay('食单前',ENTRY_MENU);return null;}
      return c;
    }
    if (!wouldEat(c)) { c.state='browse';c.timer=3.2;return c; }
    layoutQueue();
    if (c.regular) { c.say = '我带姐妹来啦。'; c.sayT = 4; }
    return c;
  }
  function finishEntrance(c) {
    if(!wouldEat(c)){
      const offered=mains(menuNow()).filter(canCook);
      const over=offered.length>0&&offered.every(key=>DISH[key].price>c.budget);
      const soldOut=shiftElapsed()>=G.shiftLength-14?pick(['今天赶不上啦。','改天我早点来。']):'主菜卖完了，改天来。';
      sayGuest(c,!offered.length?soldOut:over?'今天想省一点。':'没有想吃的菜。','talk',2.7);
      c.state='browse';c.timer=2;return;
    }
    if(hostOnDuty()&&save.seatMode==='manual'&&!hostBusy()&&!G.dancer&&G.t>=(G.greetAgain||0)){
      G.greetSince=G.t;G.greetAgain=G.t+rand(10,16);
      G.greetMotion=pick(['fan','bow','step']);
      c.welcomeUntil=Math.max(c.welcomeUntil||0,G.t+(hobbyMorning().mood?9:6));
    }
    if(!G.training){
      if(c.size===4)G.largePartySeen=true;
      G.partyStreak={size:c.size,count:G.partyStreak?.size===c.size?G.partyStreak.count+1:1};
    }
    c.state='enter';layoutQueue();
    if(c.easter){
      const history=(save.easterVisits||={})[c.type.id]||={};
      if(!history.met){
        history.met=save.day;c.easter.introUntil=G.t+8;markNote(c.type.id);
      }
    }
    if(c.regular)sayGuest(c,'我带姐妹来啦。','greet',4);
  }
  function wouldEat(c) { // 今天的菜单里有没有这桌能吃的（只看，不占食材）
    if (c.script) return true;
    if (c.easter) return c.easter.dishes.every(canCook);
    if (SUZHOU) return gardenChoices(c).length > 0;
    const ok = mains(menuNow()).filter(canCook);
    return c.type.kind === 'menu' ? ok.length > 0 : ok.some((k) => !DISH[k].tags.some((x) => c.type.hates.includes(x)));
  }
  const HOT_SOUPS=['mian','yakmian'];
  function easterParty(){
    if(G.easterToday||G.burstGuests>0||shiftElapsed()>G.shiftLength-49)return null;
    const main=mains(menuNow()).filter(canCook);
    const clean=main.find(k=>DISH[k].tags.includes('清淡')||k==='mian');
    const soup=HOT_SOUPS.find(k=>main.includes(k)&&stockOf(DISH[k].ing)>=2);
    const atNight=guestChatTime()==='night';
    for(const guest of EASTER_GUESTS){
      if(save.day<guest.day||G.t<guest.time)continue;
      const previous=save.easterVisits?.[guest.id];
      if(previous?.met&&(save.day-previous.met<2||previous.reward&&Math.random()>.08))continue;
      let dishes=null;
      if(guest.id==='paper-rabbit'&&main.length&&menuNow().includes('guihua')&&canCook('guihua'))dishes=[clean||main[0]];
      if(guest.id==='xiezhi'&&main.includes('shuizhu')&&clean)dishes=['shuizhu',clean];
      if(guest.id==='qilin'&&atNight&&(save.rep||0)>=8&&soup)dishes=[soup,soup];
      if(dishes)return {type:guest.id,size:dishes.length,easter:{dishes}};
    }
    return null;
  }
  function finishEasterVisit(c,good){
    const story=save.easterVisits?.[c.type.id];
    if(!good||!story||story.reward)return false;
    if(c.type.id==='paper-rabbit'&&!c.members.some(m=>m.dish==='guihua'&&m.st==='served'&&m.good))return false;
    story.reward=save.day;markNote(c.type.id);
    toast(c.type.id==='qilin'?'收到麒麟小灯，可以在装修里摆放。':'收到'+c.type.reward+'，已记进笔记。',3400);
    return true;
  }
  function layoutQueue() { // 候位也按格子找路（G-004：门站位到候位 4 的直线会穿门侧墙）
    G.customers.filter(inLine).forEach((c, i) => {
      const spot = QSPOTS[i];
      if (c.qi === i) return;
      c.qi = i; c.path = findPath(c, spot) || (noWay('客人', QSPOTS[i]), []);
    });
  }
  function sayGuest(c,text,style='talk',duration=2.6){ c.say=SUZHOU?Array.from(text||'').slice(0,15).join(''):text;c.sayT=duration;c.sayLength=duration;c.sayStyle=style; }
  function speak(c, key) { sayGuest(c,c.type.say[key],key); }
  const GUEST_CHAT = [
    {id:'D01',species:'shiba',states:['thirsty','reading'],time:'day',lines:['午休还剩一口。','我的尾巴比表还急。']},
    {id:'D02',species:'shiba',states:['bill','linger'],time:'day',lines:['今天的会有救了。','快走，老板还没吃呢。']},
    {id:'D03',species:'bunny',state:'eating',when:c=>c.size>1&&c.members.some(m=>m.st==='served'&&m.dish&&gardenTags(m.servedDish||m.dish,m.tops||{}).includes('辣')),lines:['你耳朵都辣直了。','这口我先吹三下。']},
    {id:'D04',species:'bunny',state:'ordering',when:c=>c.followup&&c.members.some(m=>m.dessert&&m.st==='none'),lines:['还能用零花钱买一口吗？','这块糕能对半分吗？']},
    {id:'D05',species:'raccoon',state:'eating',when:c=>c.members.some(m=>m.good),lines:['这味儿，得带姐妹来。','听我的，下次还坐这桌。']},
    {id:'D06',species:'raccoon',states:['bill','linger'],when:c=>c.size>1,lines:['再聊一句就走。','谁说刚刚那句算一句？']},
    {id:'D07',species:'neko',states:['thirsty','reading'],time:'day',lines:['这桌晒了半个太阳。','尾巴替我占一下座。']},
    {id:'D08',species:'neko',states:['eating','bill','linger'],time:'dusk',when:c=>c.watered,lines:['太阳落下去前，再坐一会儿。','喝完啦，别叫醒我。']},
    {id:'D09',species:'panda',states:['eating','bill','linger'],when:c=>c.members.some(m=>m.good),lines:['分寸正好。','这一口，有余味。']},
    {id:'D10',species:'fox',state:'eating',when:c=>c.members.some(m=>m.good),lines:['这口味值半页纸。','先吃，字一会儿补。']},
    {id:'D11',species:'fox',state:'ordering',when:c=>c.followup,lines:['再来一道，我换页记。','下一口也想记下来。']},
    {id:'D12',state:'eating',when:c=>c.size>1&&c.members.some(m=>m.dessert&&m.st==='served'),lines:['你那块比我的胖。','我只尝一口，真的。']},
    {id:'D14',state:'linger',time:'night',when:()=>gardenLight().night>=.45,lines:['灯笼亮了，再坐一会儿。','吃完这一口才回家。']}
  ];
  function guestChatTime(){
    const {dusk,night}=gardenLight();
    return night>.06?'night':dusk>.25?'dusk':'day';
  }
  function guestChatLine(c,time){
    const seen=G.chatSeen;
    return pick(GUEST_CHAT.filter(row=>(row.states?.includes(c.state)||row.state===c.state)&&(!row.species||row.species===c.type.id)
      &&(!row.time||row.time===time)&&(!row.when||row.when(c))&&!seen?.has(row.id)));
  }
  function updateGuestChat(){
    const time=guestChatTime();
    for(const c of G.customers){
      const chat=c.chatter;
      if(chat&&(chat.until<=G.t||!chat.states.includes(c.state)||chat.time&&chat.time!==time))c.chatter=null;
    }
    if(G.orderOpen||G.reviewTaste||G.t<(G.nextChatterAt??5)
      ||G.customers.some(c=>c.chatter||c.state==='called'||c.state==='browse'||c.easter?.introUntil>G.t&&inLine(c)))return;
    for(const c of G.customers){
      if(c.easter||!seated(c)||c.upset||c.sayT>0&&['bad','bill'].includes(c.sayStyle)||G.t<(c.chatAgain||0))continue;
      const row=guestChatLine(c,time);
      if(!row)continue;
      c.chatter={id:row.id,text:pick(row.lines),states:row.states||[row.state],time:row.time,until:G.t+3.4};
      c.chatAgain=G.t+rand(16,21);G.nextChatterAt=G.t+rand(6,9);
      return;
    }
  }
  function updateTableAudio(){
    if(!soundReady||!audioPreferences.effects||G.t<(G.tableAudioAt||0))return;
    const speaker=G.customers.find(c=>seated(c)&&c.chatter?.shown&&!c.chatter.voiced&&c.chatter.until>G.t+.4&&G.t>=(c.tableAudioAt||0));
    const diner=speaker||G.customers.find(c=>seated(c)&&['eating','linger'].includes(c.state)&&G.t>=(c.tableAudioAt||0));
    if(!diner)return;
    const voice=Boolean(speaker)||diner.state==='linger';
    const played=playGameEffect(voice?'chat':'eat',voice?.45:.40);
    diner.tableAudioAt=G.t+(played?rand(4.5,7.5):.45);
    if(!played)return;
    if(speaker)speaker.chatter.voiced=true;
    G.tableAudioAt=G.t+1.7;
  }
  function addHeart(c, n = 1) { c.hearts = Math.min(5, c.hearts + n); }
  function leave(c, angry) {
    const fromT = c.table && seated(c) && c.state !== 'toSeat' ? c.table : null; // 坐着走的：先回桌边
    // 还没下单就走：预留的食材退回库存
    for (const m of c.members) if (m.reserved && m.st === 'none') save.stock[DISH[m.dish].ing] = stockOf(DISH[m.dish].ing) + 1;
    if (c.table) { // 桌上吃过的盘子都留下，等着收（包括生气走掉的、加过甜品的）
      const t = c.table, used = servedPlates(c);
      if (t.cust === c) t.cust = null; c.table = null; if (used) t.dirty = (+t.dirty || 0) + used;
    }
    const k = G.kitchen;
    for (const w of Object.values(k.wares)) { w.q = w.q.filter((o) => o.cust !== c); if (w.cur && w.cur.cust === c) w.cur = null; }
    const gone = k.pass.filter((o) => o.cust === c).length; if (gone) { k.pass = k.pass.filter((o) => o.cust !== c); G.plates.dirty += gone; } // 出菜台上的菜撤下：盘子算脏盘
    k.drinkQ = k.drinkQ.filter((o) => o.cust !== c); k.drinkReady = k.drinkReady.filter((o) => o.cust !== c); if (k.drinkCur && k.drinkCur.cust === c) k.drinkCur = null;
    const w = G.waiter;
    w.tickets = w.tickets.filter((t) => t.c !== c);
    G.plates.dirty += w.hands.filter((h) => h.cust === c && h.kind === 'dish').length; // 盆盆手上的菜撤下：盘子算脏盘
    w.hands = w.hands.filter((h) => h.cust !== c);
    if (G.selected === c) G.selected = null;
    for (const t of G.tables) if (t.reserved === c) t.reserved = null;
    if (w.busyAct && w.busyAct.cust === c) { w.busyAct = null; w.path = []; }
    w.queue = w.queue.filter((a) => a.cust !== c);
    c.state = 'leaving'; c.path = viaTable(c, fromT, SUZHOU?ENTRY_STAIRS:DOOR, false);
    if (angry) { G.angry++; G.rep--; speak(c, 'angry'); sfx.bad(); }
    layoutQueue();
  }
  // 心情下降速度（每秒掉几颗心）
  const SINK_DROP_TIME = 0.65;
  const sinkDiscard = (h) => ['plate', 'water', 'tea', 'snack'].includes(h.kind);
  const matchesDish=(h,o)=>h.kind==='dish'&&h.cust===o.cust&&h.mi===o.mi&&h.dish===o.dish;
  const onDiscardTray=(h,items)=>h.kind==='dish'&&items.some(o=>h.cust===o.cust);
  const selectedForDiscard=(h,items)=>items.some(o=>matchesDish(h,o));
  const DRAIN = { queue: 1 / 32, called: 1 / 32, thirsty: 1 / 20, ordering: 1 / 22, waitFood: 1 / 26, bill: 1 / 18 };
  function startOrdering(c) {
    for (let i = c.members.length; i < (c.critic?2:c.size); i++) c.members.push(makeOrder(c));
    c.members = c.members.filter(Boolean);
    if (!c.members.length) { c.say = '没有想吃的……下次再来。'; c.sayT = 2.4; const t = c.table; leave(c, false); if (t) t.dirty = 0; return; }
    c.state = 'ordering'; speak(c, 'order'); if(!SUZHOU)sfx.ding();
  }
  function giveWater(c) {
    c.watered=true;addHeart(c,1);did('water');
    if(SUZHOU)G.penpenSmileUntil=G.ambientTime+1.12;
    if(!SUZHOU){const a=anchor(c);float(a.x,a.y-20,'喝了茶水','#4a7fb5');}
    if (c.state === 'thirsty') { c.state = 'reading'; c.timer = SUZHOU ? 4 : 2; }
  }

  // ---------- 盆盆的动作 ----------
  function enqueue(act) {
    const w = G.waiter;
    if (w.queue.length >= MAXQ) { toast(`盆盆一口气最多记 ${MAXQ} 件事，先等一等`); return false; }
    w.queue.push(act); G.idle=0; sfx.tap(); return true;
  }
  function clearGuestSelection() {
    const guest=G.selected;G.selected=null;
    if(!SUZHOU||!guest)return;
    const w=G.waiter,step=w.queue.find(a=>a.kind==='greet'&&a.cust===guest);
    if(!step)return;
    w.queue=w.queue.filter(a=>a!==step);
    if(w.busyAct===step){w.busyAct=null;w.path=[];}
  }
  function queueApproach(c) {
    return SUZHOU && QSPOTS[c.qi]?.approach || { x: c.x + 56, y: c.y + 6 };
  }
  function guestNearGuide(guide,guest){return Math.hypot(guide.x-guest.x,guide.y-guest.y)<74;}
  function targetSpot(act) {
    if (act.kind === 'table') return act.table.spot;
    if (act.kind === 'seat') return act.phase === 1 ? queueApproach(act.cust) : act.table.spot;
    if (act.kind==='greet')return queueApproach(act.cust);
    if (act.kind === 'give') return act.cust.table ? act.cust.table.spot : queueApproach(act.cust);
    if (act.kind === 'tea' || act.kind === 'snack') return SUZHOU && act.kind === 'tea' ? WATER.spot : TEA.spot;
    if (act.kind === 'pass') return PASS.spot;
    if (['water', 'dump', 'pour'].includes(act.kind)) return WATER.spot;
    if (act.kind === 'sink'||act.kind==='discard') return SINK.spot;
    if (act.kind === 'call-host') return HOST_BELL.stand;
    if (act.kind === 'walk') return act.to;
    return IDLE;
  }
  const COMFORT = { tea: { hearts: 2, cost: 2 }, snack: { hearts: 3, cost: 5 } };
  function giveComfort(c) {
    const w = G.waiter;
    const i = w.hands.findIndex((h) => h.kind === 'tea' || h.kind === 'snack');
    if (i < 0 || !c || c.state === 'leaving') return false;
    const it = w.hands.splice(i, 1)[0];
    addHeart(c, COMFORT[it.kind].hearts);
    if (it.kind === 'snack' && c.upset) { c.upset = false; speak(c, 'happy'); }
    const a = anchor(c);
    float(a.x, a.y - 20, it.kind === 'tea' ? '喝了茶' : '吃了点心', '#c0506a'); sfx.ding();
    return true;
  }
  const full = () => G.waiter.hands.length >= 2;
  function readyMeals() {
    const groups = new Map();
    for (const dish of G.kitchen.pass) {
      if (!dish.cust.table || dish.cust.state === 'leaving') continue;
      if (!groups.has(dish.cust)) groups.set(dish.cust, []);
      groups.get(dish.cust).push(dish);
    }
    return [...groups].flatMap(([c, dishes]) => {
      if(c.members.some(m=>m.st==='none'))return [];
      const waiting = c.members.filter((m) => m.st === 'cook').length;
      return waiting && dishes.length === waiting ? [dishes] : [];
    });
  }
  function pickUpMeal(dishes) {
    const pass = G.kitchen.pass;
    for (const dish of dishes) pass.splice(pass.indexOf(dish), 1);
    return dishes.map((dish) => ({ kind: 'dish', ...dish }));
  }
  const sameTops = (a = {}, b = {}) => Object.keys({ ...a, ...b }).every((k) => !!a[k] === !!b[k]);
  // 端给了点同样东西的另一桌：把原来给这位的那份（还在锅里 / 出菜台 / 谁手上）改给原主人
  function swapOwner(h, c2, mi2) {
    const c1 = h.cust, mi1 = h.mi;
    const pools = [G.kitchen.pass, G.waiter.hands, ...Object.values(G.kitchen.wares).flatMap((wr) => [wr.q, wr.cur ? [wr.cur] : []]), ...G.staff.flatMap((sf) => [sf.hands, sf.task && sf.task.o ? [sf.task.o] : [], sf.brew ? [sf.brew.o] : []])];
    for (const pool of pools) for (const o of pool) if (o !== h && o.cust === c2 && o.mi === mi2 && (h.kind === 'drink' ? o.drink === h.drink : o.dish === h.dish)) { o.cust = c1; o.mi = mi1; o.table = c1.table ? c1.table.id : o.table; }
    if (h.kind === 'drink') { c1.members[mi1].dClaim = c2.members[mi2].dClaim; c2.members[mi2].dClaim = 'w'; }
    h.cust = c2; h.mi = mi2; h.table = c2.table.id;
  }
  // 还没做的饮品单：已经下单、没人在泡
  const drinkWants = () => { const out = []; for (const c of G.customers) if (c.table && c.state !== 'leaving') c.members.forEach((m, i) => { if (m.drink && m.dst === 'make' && !m.dClaim) out.push({ c, m, mi: i, drink: m.drink, table: c.table.id }); }); return out; };
  const servedPlates=c=>c.members.filter(m=>m.st==='served'&&!m.noPlate).length+(c.extraPlates||0);
  const comfortItem=h=>h.kind==='tea'||h.kind==='snack';
  const foodFor=(h,c)=>(h.kind==='dish'||h.kind==='drink')&&h.cust===c;
  const queuedWaterFor=(c,t,state)=>c&&!c.watered&&!c.waterClaim&&!state.watered.has(c)
    &&(c.state==='thirsty'||c.state==='toSeat'||t.reserved===c);
  function tableService(t,state) {
    const c=t.cust||t.reserved;
    if(state.cleared.has(t))return null;
    if(state.paid.has(t)||!c)return state.hands.length<2&&(t.dirty||c&&servedPlates(c))?'bus':null;
    if(state.hands.some(h=>foodFor(h,c)))return 'serve';
    if(state.hands.some(h=>h.kind==='dish'))return c.state==='waitFood'?'serve':null;
    if(!c.declineGift&&['waitFood','eating','bill'].includes(c.state)&&c.members.some(m=>m.declined)&&state.hands.some(comfortItem))return 'comfort';
    if (c.state==='bill')return 'pay';
    if(state.hands.some(h=>h.kind==='water')&&queuedWaterFor(c,t,state))return 'water';
    if((['ordering','reading'].includes(c.state)||state.watered.has(c))&&!state.ordered.has(c))return 'order';
    if(state.hands.some(comfortItem)&&!['eating','linger'].includes(c.state)&&(c.hearts<4.5||c.upset))return 'comfort';
    return null;
  }
  function pendingService() {
    const w=G.waiter;
    const f={hands:w.hands.slice(),dirty:Math.max(0,G.plates.dirty-(w.wash?.n||0)),tickets:Boolean(w.tickets.length),
      paid:new Set(),cleared:new Set(),watered:new Set(),ordered:new Set(),drinks:new Set()};
    const take=predicate=>{
      const i=f.hands.findIndex(predicate);
      if(i>=0)f.hands.splice(i,1);
    };
    const rinse=()=>{
      if(f.hands.some(sinkDiscard)){
        for(const h of f.hands)if(h.kind==='plate')f.dirty+=h.n||1;
        f.hands=f.hands.filter(h=>!sinkDiscard(h));
      }else if(!f.hands.length)f.dirty=Math.max(0,f.dirty-4);
    };
    if(w.brew?.o&&w.brew.o.cust.state!=='leaving')f.hands.push(w.brew.o);
    const forecastDiscard=items=>{
      const chosen=f.hands.filter(h=>selectedForDiscard(h,items));
      f.dirty+=chosen.length;
      f.hands=f.hands.filter(h=>!onDiscardTray(h,chosen));
    };
    if(w.sinkDrop!==undefined){
      if(w.sinkDropAct?.kind==='discard')forecastDiscard(w.sinkDropAct.dishes);
      else rinse();
    }
    const drinks=drinkWants().sort((a,b)=>a.c.id-b.c.id);
    for(const act of w.queue){
      if(['water','tea','snack'].includes(act.kind)){
        if(f.hands.length<2)f.hands.push({kind:act.kind});
      }else if(act.kind==='dump')take(h=>h.kind==='water');
      else if(act.kind==='give')take(comfortItem);
      else if(act.kind==='pour'){
        const next=drinks.find(o=>o.drink===act.drink&&!f.drinks.has(o.m));
        if(next&&f.hands.length<2){f.drinks.add(next.m);f.hands.push({kind:'drink',cust:next.c});}
      }else if(act.kind==='pass'){
        if(act.step==='ticket')f.tickets=false;
        else if(act.step==='return')f.hands=f.hands.filter(h=>!selectedForDiscard(h,act.dishes));
        else if(act.step==='pickup'&&!f.hands.length){
          const meal=readyMeals().find(dishes=>dishes.includes(act.order));
          if(meal)f.hands.push(...meal.map(dish=>({...dish,kind:'dish'})));
        }
      }else if(act.kind==='sink')rinse();
      else if(act.kind==='discard')forecastDiscard(act.dishes);
      else if(act.kind==='table'){
        const t=act.table,c=act.guest||t.cust||t.reserved,service=act.service||tableService(t,f);
        if(service==='water'){take(h=>h.kind==='water');f.watered.add(c);}
        else if(service==='serve'){
          const matching=f.hands.some(h=>foodFor(h,c));
          f.hands=f.hands.filter(h=>matching?!foodFor(h,c):h.kind!=='dish');
        }else if(service==='order'){f.ordered.add(c);f.tickets=true;}
        else if(service==='pay')f.paid.add(t);
        else if(service==='bus'){f.cleared.add(t);f.hands.push({kind:'plate',n:t.dirty||(c?servedPlates(c):0)});}
        else if(service==='comfort')take(comfortItem);
      }
    }
    return f;
  }
  function doAction(act) {
    const w = G.waiter;
    if (act.kind === 'call-host') {
      if (G.greeter.outing) {
        w.face=1;w.waveAt=G.t;sfx.bell();returnHost();
      }
      return;
    }
    if(act.kind==='greet'){
      if(G.selected===act.cust&&act.cust.state==='queue')G.manualSeatUntil=G.t+11;
      return;
    }
    if (act.kind === 'seat') { // 第二段：把客人领到桌边
      const c = act.cust, t = act.table;
      t.reserved = null;
      if (c.state !== 'following') return;
      const seatPath = viaTable(c, t, t.seats[0], true);
      if (!seatPath) { c.state = 'queue'; layoutQueue(); return; } // 坐不过去：放掉桌子，回去排队
      t.cust = c; c.table = t; c.state = 'toSeat'; c.path = seatPath; addHeart(c); sfx.tap(); did('seat');
      return;
    }
    if (act.kind === 'tea' || act.kind === 'snack') {
      if (full()) return;
      const cf = COMFORT[act.kind];
      w.hands.push({ kind: act.kind }); G.coins -= cf.cost; float(TEA.cx, TEA.cy - 120, `-¥${cf.cost}`, '#8a6a50');
      if(act.kind==='tea'&&SUZHOU)playGameEffect('pour',.55);else sfx.tap();
      return;
    }
    if(act.kind==='water'){
      if(full())return;
      w.hands.push({kind:'water'});
      playGameEffect('pour',.55);
      return;
    }
    if (act.kind === 'dump') { const wi = w.hands.findIndex((h) => h.kind === 'water'); if (wi >= 0) { w.hands.splice(wi, 1); float(WATER.x, WATER.y - 40, '把水倒掉了', '#4a7fb5'); sfx.tap(); } return; }
    if (act.kind === 'pour') { // 泡一杯客人点的饮品：站在茶水台等几秒
      if (full()) return;
      const o = drinkWants().filter((x) => x.drink === act.drink).sort((a, b) => a.c.id - b.c.id)[0];
      if (!o) return;
      o.m.dClaim = 'w'; w.brew = { drink: o.drink, t: 0, need: DRINKS[o.drink].brew, o: { kind: 'drink', drink: o.drink, table: o.table, cust: o.c, mi: o.mi } };
      if(DRINKS[o.drink].leaf)playGameEffect('pour',.55);
      return;
    }
    if (act.kind === 'give') { giveComfort(act.cust); return; }
    if(act.kind==='discard'){
      discardPreparedDishes(act.dishes);
      return;
    }
    if (act.kind === 'pass') {
      if(act.step==='return'){
        const returned=w.hands.filter(h=>selectedForDiscard(h,act.dishes));
        w.hands=w.hands.filter(h=>!returned.includes(h));
        G.kitchen.pass.push(...returned);
        if(returned.length)sfx.tap();
        return;
      }
      if (SUZHOU && act.step === 'pickup') {
        const meal = readyMeals().find((dishes) => dishes.includes(act.order) && !dishes.some((dish) => dish.claim));
        if (meal && !w.hands.length) { w.hands.push(...pickUpMeal(meal)); sfx.tap(); did('pick'); }
        return;
      }
      // 先把单子交给老大，菜才开始做。
      if (w.tickets.length) {
        for (const tk of w.tickets) { if (tk.c.state === 'leaving') continue; tk.items.forEach((o) => G.kitchen.wares[DISH[o.dish].ware].q.push(o)); const r = G.kitchen.rail; if (!r.includes(tk.c)) r.push(tk.c); tk.c.railDone = 0; }
        if (SUZHOU && SPIKE) float(SPIKE.x - 10, SPIKE.y - 52, '已插单', '#775541', null, 1.05);
        else float(PASS.spot.x - 60, PASS.spot.y - 90, `单子挂上去了（${w.tickets.length} 张）`, '#8a5a10', 'order');
        w.tickets = []; sfx.ding(); did('pass');
      }
      if (SUZHOU) return;
      let got = 0;
      const wanted = w.queue.filter((a) => a.kind === 'table' && a.table.cust).map((a) => a.table.cust);
      const order = G.kitchen.pass.filter((o) => !o.claim).sort((a, b) => (wanted.includes(b.cust) ? 1 : 0) - (wanted.includes(a.cust) ? 1 : 0));
      for (const o of order) { if (w.hands.length >= 2) break; G.kitchen.pass.splice(G.kitchen.pass.indexOf(o), 1); w.hands.push({ kind: 'dish', ...o }); got++; }
      if (got) { sfx.tap(); did('pick'); }
      return;
    }
    if (act.kind === 'sink') { // 收碗处：脏盘子放下，多余的水、茶、点心也可以倒掉
      const junk = sinkDiscard;
      const n = w.hands.filter(junk).length, plates = w.hands.reduce((a, h) => a + (h.kind === 'plate' ? h.n || 1 : 0), 0); // 一摞几个盘子就算几个（以前一摞只算 1 个）
      w.hands = w.hands.filter((h) => !junk(h));
      if (plates) {
        G.plates.dirty += plates;
        if (SUZHOU && !save.did.wash && !G.washLessonUntil) {
          G.washLessonUntil = G.t + 12;
          if(save.day>1)toast('再点水池洗盘。老大有空也会帮忙。端菜时也能在这里倒掉错菜。',4200);
        }
      }
      if (n) { sfx.tap(); float(SINK.x + 20, SINK.y - 70, plates ? '放进洗碗池' : '倒掉了', '#4a7fb5'); if (plates) did('sink'); }
      else if (G.plates.dirty > 0 && !w.hands.length) G.waiter.wash = { t: 0, n: Math.min(4, G.plates.dirty) };
      return;
    }
    if (act.kind === 'table') {
      const t = act.table, c = t.cust;
      if((act.service==='bus'&&c)||(act.service!=='bus'&&act.guest&&act.guest!==c))return;
      if(act.service==='comfort'){
        if(giveComfort(c)&&c.members.some(m=>m.declined))c.declineGift=true;
        return;
      }
      if(act.service==='water'){
        const cup=w.hands.findIndex(h=>h.kind==='water');
        if(c&&!c.watered&&cup>=0){w.hands.splice(cup,1);giveWater(c);}
        return;
      }
      if (c && c.state !== 'leaving') {
        const mine = w.hands.filter((h) => (h.kind === 'dish' || h.kind === 'drink') && h.cust === c);
        if (mine.length) {
          for (const h of mine) {
            w.hands.splice(w.hands.indexOf(h), 1);
            if (h.kind === 'drink') serveDrink(c, h); else serve(c, h);
          }
          return;
        }
        if (SUZHOU && c.state==='bill'&&!w.hands.some(h=>h.kind==='dish')) { pay(c); return; }
        if (SUZHOU && w.hands.some((h) => h.kind === 'dish')) {
          if (c.state === 'waitFood' && serveWrongTable(c,w)) return;
          toast('这桌还没有要上的菜。托盘上的桌号是原订单。'); return;
        }
        const other = w.hands.filter((h) => (h.kind === 'dish' || h.kind === 'drink') && h.cust !== c);
        if (other.length && c.members.some((m) => m.st === 'cook' || m.dst === 'make')) {
          for (const h of other) { // 这桌也点了一样的：直接给这桌，原来那桌的那份顺延
            const mi = h.kind === 'dish' ? c.members.findIndex((m) => m.st === 'cook' && m.dish === h.dish && sameTops(m.tops, h.tops)) : c.members.findIndex((m) => m.dst === 'make' && m.drink === h.drink);
            if (mi >= 0) { swapOwner(h, c, mi); w.hands.splice(w.hands.indexOf(h), 1); h.kind === 'drink' ? serveDrink(c, h) : serve(c, h); return; }
          }
          const a = anchor(c); speak(c, 'bad'); float(a.x, a.y - 20, '这不是我点的', '#d0453a', 'cross'); c.hearts = Math.max(0.5, c.hearts - 1); sfx.bad(); G.wrong++; return;
        }
        const wi = w.hands.findIndex((h) => h.kind === 'water');
        if (wi >= 0 && c.state === 'thirsty') { w.hands.splice(wi, 1); giveWater(c); return; }
        if (c.state === 'ordering' || c.state === 'reading') { if (c.state === 'reading') startOrdering(c); if (c.state === 'ordering') { openOrder(c); did('order'); } return; }
        if (!['eating', 'linger', 'bill'].includes(c.state) && (c.hearts < 4.5 || c.upset) && giveComfort(c)) return;
        if (wi >= 0 && !c.watered && !['bill', 'linger'].includes(c.state)) { w.hands.splice(wi, 1); giveWater(c); return; }
        if (c.state === 'bill') { pay(c); return; }
        return; // 这会儿没事可做：直接换下一件
      }
      if (!c && t.dirty) {
        if (full()) return;
        w.hands.push({ kind: 'plate', n: t.dirty }); t.dirty = 0; t.busClaim = null; sfx.tap(); did('bus'); return;
      }
    }
  }
  function discardPreparedDishes(choices){
    const w=G.waiter;
    const discarded=w.hands.filter(h=>selectedForDiscard(h,choices));
    if(!discarded.length)return;
    w.hands=w.hands.filter(h=>!discarded.includes(h));
    G.plates.dirty+=discarded.length;
    const affected=new Set();
    for(const h of discarded){
      const c=h.cust,m=c.members[h.mi];
      if(!c.table||c.state==='leaving'||m?.st!=='cook')continue;
      Object.assign(m,{st:'none',dish:null,tops:{},reserved:false});
      c.state='ordering';c.recovery=true;delete c.orderDraft;
      affected.add(c);
    }
    const returned=w.hands.filter(h=>h.kind==='dish'&&affected.has(h.cust));
    if(returned.length)w.queue.unshift({kind:'pass',step:'return',dishes:returned});
    did('discardDish');persist();sfx.tap();
    float(SINK.x,SINK.y-64,'已倒掉 '+discarded.length+' 份','#966247');
    if(affected.size)toast('点原桌补单。重做要重新用食材。',2800);
  }
  function serveWrongTable(c,waiter){
    const incoming=waiter.hands.filter(h=>h.kind==='dish'&&h.cust!==c&&h.cust?.members[h.mi]?.st==='cook');
    if(!incoming.length)return false;
    for(const h of incoming){
      waiter.hands.splice(waiter.hands.indexOf(h),1);
      G.plates.dirty++;
      const party=h.cust,m=party.members[h.mi];
      m.requested??=h.dish;
      queueRecovery(party,m);
    }
    sayGuest(c,'上错桌了！','bad',2.3);sfx.bad();return true;
  }
  function queueRecovery(c,m){
    c.hearts=Math.max(0,c.hearts-1);G.wrong++;c.upset=true;c.recovery=true;
    delete c.orderDraft;
    Object.assign(m,{st:'none',dish:null,tops:{},good:false,hadUnpaid:true});
    c.state='ordering';
  }
  function serve(c, o) {
    const m = c.members[o.mi], d = DISH[o.dish], a = anchor(c);
    if(SUZHOU&&m)G.lastServedDish=o.dish;
    if (!m || m.st !== 'cook' || c.state === 'leaving') { G.plates.dirty++; return; } // 菜已离手但用不上：盘子算脏盘
    const refuse = (why) => {
      speak(c, 'bad'); sfx.bad(); float(a.x, a.y - 20, why, '#d0453a');
      m.unpaid = true;
      c.hearts = Math.max(0.6, c.hearts - 2); c.upset = true; G.rep--; G.wrong++;
    };
    if (SUZHOU) { if (!serveGardenTaste(c,m,o)) return; }
    else if (m.dessert) { m.good = true; float(a.x, a.y - 20, '甜甜的～', '#c0506a', 'heart', 1.6); }
    else if (m.kind === 'menu') {
      if (m.req && m.req.t === 'no' && o.tops[m.req.top]) { // 放了不要的配料：老大马上重做一份
        refuse(`说了不要${m.req.top}！`);
        const fix = { ...o, tops: { ...o.tops, [m.req.top]: false }, claim: null };
        G.kitchen.wares[d.ware].q.push(fix);
        toast(has('snack') ? '老大重新做一份；可以送点心哄一哄' : '老大重新做一份');
        G.plates.dirty++; return; // 退回的那盘算脏盘，重做的出锅再领新盘
      }
      m.good = !m.req || (m.req.t === 'add' ? !!o.tops[m.req.top] : true);
      if (!m.good) { m.unpaid = true; G.wrong++; c.hearts -= 1; float(a.x, a.y - 20, `没加${m.req.top}……`, '#b06a3a'); }
    } else {
      const hate = d.tags.filter((t) => c.type.hates.includes(t));
      if (hate.length) {
        refuse(`不吃${hate[0]}！要换一道`); learn(c, 'hates', hate);
        m.st = 'none'; m.dish = null; c.state = 'ordering';
        G.plates.dirty++; return; // 退回的那盘算脏盘
      }
      const likes = d.tags.filter((t) => c.type.likes.includes(t)), dis = d.tags.filter((t) => c.type.dislikes.includes(t));
      m.good = d.tags.includes(m.want); m.likeN = likes.length; m.disN = dis.length;
      // 像夜雀食堂一样：每个喜欢的口味冒一颗爱心，不喜欢的冒一个皱眉
      let k = 0;
      if (m.good) float(a.x, a.y - 20, '正合我意！', '#c0506a', 'heart', 1.8);
      else { m.unpaid = true; G.wrong++; c.hearts -= 0.5; float(a.x, a.y - 20, '这份口味不对，不收钱', '#a23e35', 'cross', 1.8); }
      for (const t of likes) { k++; const kk = k; setTimeout(() => G && float(a.x - 70 + kk * 46, a.y - 52, `喜欢${t}`, '#c0506a', t, 1.6), kk * 260); }
      for (const t of dis) { k++; const kk = k; c.hearts -= 0.5; setTimeout(() => G && float(a.x - 70 + kk * 46, a.y - 52, `不太喜欢${t}`, '#a8322a', t, 1.6), kk * 260); }
      learn(c, 'likes', likes); learn(c, 'dislikes', dis);
    }
    m.st = 'served'; if(!SUZHOU)addHeart(c, 0.5); sfx.ding(); did('serve');
    if(SUZHOU)rememberReplyDish(o.dish);
    if (SUZHOU && !G.signatureServed && m.good && save.signature?.day === save.day && save.signature.dish === o.dish) {
      G.signatureServed = true; addHeart(c, 0.5);
      float(a.x, a.y - 48, '今日招牌', '#a15b55', 'heart', 2);
    }
    if (trendOf(o.dish) === 'hot') { m.hot = true; addHeart(c, 1); setTimeout(() => G && float(a.x + 60, a.y - 70, '今日时兴', '#b04a3c', 'heart', 1.6), 500); }
    else if (trendOf(o.dish) === 'cold') c.hearts -= 0.5;
    save.dishDex[o.dish] = (save.dishDex[o.dish] || 0) + 1;
    if(c.members.every(x=>x.st==='served')){
      c.state='eating';c.timer=(c.type.eat+c.size)*(SUZHOU?2:1);
      if(SUZHOU&&c.table)rememberGuestPicture(c.table);
    }
  }
  function serveDrink(c, o) {
    const m = c.members[o.mi]; if (!m || m.dst !== 'make' || c.state === 'leaving') return;
    m.dst = 'served';
    if (SUZHOU && m.wishDrink !== o.drink) { m.freeDrink = true; float(anchor(c).x, anchor(c).y-26, '这杯和点的不一样', '#9b473c', 'cross'); }
    else {
      addHeart(c,.5);
      if(SUZHOU&&m.wishDrink===o.drink&&DRINKS[o.drink].price)learn(c,'drinks',[DRINKS[o.drink].n]);
    }
    did('drink');
    const a = anchor(c); float(a.x, a.y - 20, DRINKS[o.drink].n, '#4a7fb5', 'water', 1.4); sfx.ding();
  }
  function pay(c) {
    if(SUZHOU&&c.table){
      const last=c.members.find(m=>m.st==='served'&&DISH[m.dish]);
      if(last)save.lastServedDish=last.dish;
    }
    if(SUZHOU&&c.type.kind==='omakase'){
      const note=dexOf(c.type.id);
      note.meals=(note.meals||0)+1;
      for(const [kind,tags] of Object.entries(c.tasteNotes||{}))learn(c,kind,tags);
      delete c.tasteNotes;
    }
    let price = 0, bonus = 0, allGood = true;
    for (const m of c.members) {
      if (m.dst === 'served' && !m.freeDrink) price += DRINKS[m.drink].price;
      const p = DISH[m.dish]?.price || 0;
      price += (m.unpaid || m.st !== 'served' ? 0 : p) + (m.prevPaid || 0);
      if (!m.good || m.unpaid) { allGood = false; continue; }
      bonus += m.kind === 'menu' ? p * (m.req ? 0.25 : 0.1) : SUZHOU ? p * (m.taste==='favorite'?.30:.14) : p * Math.max(0, 0.25 + 0.12 * Math.max(0, (m.likeN || 1) - 1) - 0.1 * (m.disN || 0));
    }
    const base = c.upset ? 0 : Math.round(c.hearts * 1.5 * c.size + bonus), happy = !c.upset && c.hearts >= 3;
    let tip = base, gift = null, candy = false;
    if (c.type.tip === 'fixed') tip = c.upset ? 0 : 3 * c.members.length * (c.hearts >= 4 ? 2 : 1);
    else if (c.type.tip === 'candy') { tip = 0; candy = happy; }
    else if (c.type.tip === 'goods') { tip = Math.round(base / 2); const pool = marketIngs().filter((k) => k !== 'tealeaf'); if (happy && pool.length) { gift = pick(pool); save.stock[gift] = stockOf(gift) + c.members.length; } }
    else if (c.type.tip === 'fishy') { if (happy && Math.random() < 0.5) { gift = 'fish'; save.stock.fish = stockOf('fish') + 1; } }
    else if (c.type.tip === 'generous') tip = happy ? Math.round(base * 1.5) : base;
    else if (c.type.tip === 'perfect') tip = allGood && !c.upset ? Math.round(base * 2.5) : 0;
    if (SUZHOU) tip = Math.min(8,Math.round(tip * .3));
    if (candy) G.rep++;
    const hotN = c.members.filter((m) => m.hot).length; if (hotN) tip += Math.round(tip * hotN / c.members.length); // 流行菜小费翻倍
    if (SUZHOU) tip=Math.min(tip,10);
    if (allGood && !c.upset) G.rep++;
    G.coins += price + tip; G.tips += tip; G.served += c.members.filter(m=>!m.declined||m.prevPaid).length;
    const a = anchor(c);
    float(a.x + 40, a.y, `+¥${price + tip}`, '#c98a12', 'bill');
    if (tip > 0) setTimeout(() => G && float(a.x + 40, a.y - 36, `小费 ¥${tip}`, '#c0506a', 'heart'), 300);
    if (candy) setTimeout(() => G && float(a.x + 40, a.y - 72, '送你一颗糖 · 人气+1', '#c0506a', 'heart', 1.6), 700);
    if (gift) setTimeout(() => G && float(a.x + 40, a.y - 72, gift === 'fish' && c.type.tip === 'fishy' ? '叼来一条鱼！' : `塞给你 ${ING[gift].n}×${c.members.length}`, '#3f7a34', null, 1.6), 700);
    if (c.type.tip === 'perfect' && !tip && !c.upset) setTimeout(() => G && float(a.x + 40, a.y - 72, '没有全合口味，不给小费', '#8a6a50', null, 1.6), 700);
    if (c.members.some(m=>m.hadUnpaid||m.unpaid&&!m.declined)) sayGuest(c,'上错的菜没算钱。','bill',2.5);
    else if(c.members.some(m=>m.declined))sayGuest(c,'这位没点的菜没算钱。','bill',2.5);
    else speak(c, 'happy');
    sfx.coin(); did('pay');
    if(c.easter&&finishEasterVisit(c,allGood&&!c.upset)){
      c.state='linger';c.timer=Math.max(4,c.timer||0);return;
    }
    if(c.critic&&G.critic){
      G.critic.satisfied=allGood&&!c.upset&&c.hearts>=3&&c.members.length>=2&&c.members.every(m=>!m.wishDrink||m.dst==='served'&&m.drink===m.wishDrink);
      G.critic.comment=G.critic.satisfied?'这火候，倒是准。':c.upset?'火候勉强。':'……还行。';
    }
    if (SUZHOU && c.regular) {
      const favorites = c.members.filter((m) => m.dish === REGULAR_DISH && m.good).length;
      G.visit.gift = happy && favorites >= 2;
      c.say = G.visit.gift ? '姐妹们也爱这碗面。\n这盆花送你！' : '下次再来吃碗面。';
      c.sayT = 5.2; c.state = 'linger'; c.timer = 5.2; return;
    }
    if (SUZHOU && !save.regular && !G.invitedRegular && c.type.id === 'raccoon' && happy && allGood) {
      G.invitedRegular = { due: Math.max(3, save.day + 1), look: c.looks[0] };
      if (save.day > 1) { c.say = '改天带三位姐妹来吃面。'; c.sayT = 4.6; c.state = 'linger'; c.timer = 4.6; return; }
    }
    if (Math.random() < (c.size > 1 ? 0.6 : 0.25)) { c.state = 'linger'; c.timer = c.size > 1 ? rand(4, 7) : rand(2, 4); return; } // 一伙人吃饱了聊会儿天；一个人偶尔坐一会
    finishLeave(c);
  }
  function finishLeave(c) { leave(c, false); } // 盘子数在 leave 里按实际上过的菜算

  // ---------- 点单面板：普通客勾一两样配料，随缘客挑一道菜 ----------
  const dataURL = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const URLS = {};
  const dishURL = (k) => SUZHOU && DISH_IMG[k] ? DISH_IMG[k].src : URLS['d' + k] || (URLS['d' + k] = dataURL(dishSVG(k === 'guihua' ? 'snack' : k)));
  const ingURL = (k) => k==='yakbeef'?ingURL('beef'):SUZHOU && ING_IMG[k] ? ING_IMG[k].src : URLS['i' + k] || (URLS['i' + k] = dataURL(ingSVG(k)));
  const iconURL = (k) => URLS['ic' + k] || (URLS['ic' + k] = dataURL(iconSVG(k)));
  const uiIcon = (src, alt='') => `<img class="ui-icon" src="${src}" alt="${alt}" draggable="false">`;
  const drawnIcon = (key,alt) => uiIcon(iconURL(key),alt);
  $('#b-letters').innerHTML=drawnIcon('letter');
  $('#b-host-call').innerHTML=drawnIcon('bell')+'<span>叫阿福</span>';
  $('#rotate .phone').innerHTML=drawnIcon('phone');
  const tagChip = (t, cls = '') => `<span class="chip ${cls}"><img alt="" src="${iconURL(t)}">${t}</span>`;
  const tagTiny = (t, cls = '') => `<span class="tg ${cls}"><img alt="" src="${iconURL(t)}">${t}</span>`;
  const custURL = (id) => SUZHOU && guestNativeName(id,'stand') ? guestFrames(id).stand.src : URLS['c' + id] || (URLS['c' + id] = dataURL(catSVG(id, 'front', { w: 120, h: 132 })));

  const FISH_POST = {guiyu:'鳜鱼干',xie:'秋蟹风味罐',jinli:'锦鲤手绘小笺'};
  function specialtyOf(id) {
    const [kind,key]=id.split(':');
    if(kind==='fish'&&FISH_POST[key])return {id,name:FISH_POST[key],src:fishImg(key).src};
    if(kind==='dish'&&DISH[key])return {id,name:DISH[key].n,src:dishURL(key)};
    if(kind==='yard'&&SHUAI_TRADES[key])return {id,name:SHUAI_TRADES[key].name,src:dishURL(SHUAI_TRADES[key].dish)};
    return null;
  }
  function packSpecialty(id) {
    const stock=save.specialties||(save.specialties={});
    stock[id]=(stock[id]||0)+1;
  }
  const GUEST_BUDGETS = { shiba: [28, 43], bunny: [30, 36], raccoon: [24, 38], neko: [29, 46], panda: [27, 43], fox: [40, 60] };
  const GUEST_TASTES={shiba:{likes:['辣','肉'],dislikes:['香菜']},bunny:{likes:['甜','面','蛋'],dislikes:['辣','麻']},raccoon:{likes:['蛋','米饭','面'],dislikes:['香菜']},neko:{likes:['海鲜','肉','清淡'],dislikes:['麻','香菜']}};
  const gardenTaste=type=>GUEST_TASTES[type.id]||type;
  function requestToppingIcon(req){
    if(req.t!=='no')return '';
    const key={'辣油':'chili','干辣椒':'chili','花生':'peanut','花生碎':'peanut'}[req.top];
    const src=key?ingURL(key):iconURL(req.top);
    return `<span class="topping-exclusion" aria-hidden="true"><img alt="" src="${src}"></span>`;
  }
  const TOP_TASTES = {'花椒':['麻'],'辣油':['辣'],'干辣椒':['辣'],'花生':['花生'],'花生碎':['花生'],'香菜':['香菜'],'煎蛋':['蛋']};
  const GUEST_FAVORITES = {panda:['mian','xiajiao','qingzheng'],fox:['gongbao','shuizhu']};
  function gardenTags(key,tops) {
    const attached=DISH[key].tops.map(([item])=>[item,key==='dandan'&&item==='辣油'?['辣','麻']:TOP_TASTES[item]||[]]);
    const tastes=new Set(DISH[key].tags.filter(tag=>!attached.some(([,changes])=>changes.includes(tag))));
    for(const [item,changes] of attached) if(tops[item]) for(const tag of changes)tastes.add(tag);
    if(tastes.has('辣')||tastes.has('麻'))tastes.delete('清淡');
    return [...tastes];
  }
  function gardenTasteRating(type,m,key,tops) {
    const taste=gardenTaste(type), tags=gardenTags(key,tops);
    const hates=tags.filter(tag=>taste.hates?.includes(tag)),likes=tags.filter(tag=>taste.likes?.includes(tag)),dislikes=tags.filter(tag=>taste.dislikes?.includes(tag));
    const missed=m.want&&!tags.includes(m.want);
    const missedRecipe=m.requested&&m.requested!==key;
    const missedTopping=m.req&&(m.req.t==='add')!==Boolean(tops[m.req.top]);
    const agreed=m.agreedTops&&m.requested===key&&sameTops(m.agreedTops,tops);
    const missing=!agreed&&DISH[key].tops.some(([top])=>{
      if(tops[top]||m.req?.t==='no'&&m.req.top===top)return false;
      if(type.kind!=='omakase'||m.requested)return true;
      const withTop=gardenTags(key,{...tops,[top]:true});
      return !withTop.some(tag=>!tags.includes(tag)&&(taste.hates?.includes(tag)||taste.dislikes?.includes(tag)));
    });
    if(type.kind!=='omakase'){
      const rating=missedRecipe||missedTopping?'reject':missing?'missing':missed?'meh':'fit';
      return {rating,hates:[],likes,dislikes:[],missedTopping};
    }
    const fallback=type.id==='panda'&&key==='dandan';
    const favorite=GUEST_FAVORITES[type.id]?.includes(key)||likes.length>=2;
    const rating=(!m.requested||type!==CRITIC)&&hates.length||missedRecipe||missedTopping?'reject':missing?'missing':missed||dislikes.length?'meh':fallback?'okay':favorite?'favorite':likes.length||m.requested?'fit':'okay';
    return {rating,hates,likes,dislikes,missedTopping};
  }
  const gardenChoices = (c, dessert = false, budget=c.budget) => menuNow().filter(key => Boolean(DISH[key].dessert) === dessert && canCook(key)
    && DISH[key].price <= (budget ?? Infinity)
    && !gardenTags(key, {}).some(tag => gardenTaste(c.type).hates?.includes(tag)));
  function makeGardenOrder(c) {
    if(c.easter){
      const requested=c.easter.dishes[c.members.length],budget=c.budget;
      if(!requested||!canCook(requested))return null;
      const keepMild=requested!=='shuizhu',hot=DISH[requested].tops.find(([top])=>TOP_TASTES[top]?.includes('辣'));
      const req=keepMild&&hot?{t:'no',top:hot[0]}:null;
      return {budget,kind:'menu',requested,want:null,req,wishDrink:null,dish:null,drink:null,st:'none',dst:null,tops:{}};
    }
    const type=c.type, taste=gardenTaste(type), index=c.members.length, plan=c.script?.[index];
    const allowance=c.budgets?.[index]??c.budget, choices=gardenChoices(c,false,allowance);
    const preferred=choices.filter(key=>DISH[key].tags.some(tag=>taste.likes?.includes(tag)));
    if (!plan && !choices.length) return null;
    const houseSpecial=save.day<=2&&['shiba','raccoon','neko'].includes(type.id)&&choices.includes('mapo')&&Math.random()<.72;
    const requested=plan?.dish||(!plan&&type.kind==='menu'?(c.regular&&choices.includes(REGULAR_DISH)?REGULAR_DISH:houseSpecial?'mapo':pick(preferred.length?preferred:choices)):null);
    const opt = requested && DISH[requested].tops.find(([name,on]) => on ? type.no?.includes(name) : type.add?.includes(name));
    const req = plan?.req || (!plan && opt && Math.random() < type.picky ? {t:opt[1] ? 'no' : 'add',top:opt[0]} : null);
    const want = type.id==='panda'?null:plan?.want || (requested ? null : type.id === 'panda' && choices.some(key=>DISH[key].tags.includes('面')) ? '面'
      : shuffle(type.likes || []).find(tag => choices.some(key => DISH[key].tags.includes(tag))) || DISH[choices[0]].tags[0]);
    if (req) {
      const notes = dexOf(type.id).reqs, line = (req.t === 'no' ? '不要' : '加') + req.top;
      if (!notes.includes(line)) { notes.push(line); markNote(type.id,[line]); }
    }
    if (want) learn(c, 'likes', [want]);
    if(type.id==='panda'){learn(c,'likes',['清淡']);learn(c,'hates',['辣']);}
    const remaining = allowance - (requested ? DISH[requested].price : Math.min(...choices.map(key => DISH[key].price)));
    const cups = drinkList().filter(key => key !== 'water' && DRINKS[key].price <= remaining && (!DRINKS[key].leaf || stockOf('tealeaf') > 0));
    const wishDrink=plan||!cups.length||Math.random()>=.46?null:pick(cups);
    return {budget:allowance,kind:requested?'menu':'omakase',requested,want,req,wishDrink,dish:null,drink:null,st:'none',dst:null,tops:{}};
  }
  function gardenFollowup(c) {
    c.dessertDone = true;
    G.followups ||= 0;
    if (!c.easter&&(G.followups >= 4 || G.followups > 0 && Math.random() > .36)) return false;
    const eligible=c.members.filter(item=>item.st==='served'&&!item.unpaid&&item.dst!=='make');
    const options=eligible.map(m=>({m,desserts:gardenChoices(c,true,m.budget??c.budget),mains:gardenChoices(c,false,m.budget??c.budget)}));
    const next=options.find(option=>option.desserts.length)||options.find(option=>option.mains.length);
    if(!next)return false;
    const {m,desserts,mains:mainChoices}=next,choices=desserts.length?desserts:mainChoices;
    m.prevPaid = (m.prevPaid || 0) + DISH[m.dish].price + (m.dst === 'served' && !m.freeDrink ? DRINKS[m.drink].price : 0);
    c.extraPlates = (c.extraPlates || 0) + 1;
    const want = desserts.length ? '甜' : (choices.some(key=>DISH[key].tags.includes('面')) ? '面' : DISH[choices[0]].tags[0]);
    Object.assign(m,{dish:null,requested:null,want,req:null,agreedTops:null,tops:{},drink:null,wishDrink:null,dst:null,st:'none',kind:'omakase',
      reserved:false,dessert:Boolean(desserts.length),unpaid:false,freeDrink:false,dClaim:null,servedDish:null,good:false});
    G.followups++; c.state='ordering'; c.followup=true;
    sayGuest(c, desserts.length ? '再来一点甜的吧。' : '还能再来一点吗？' + (TAG_WORD[want] || ''),'followup',3.4);
    sfx.ding();
    return true;
  }
  const GARDEN_TASTE_FEEDBACK = {
    favorite:['很满意',1.1,'#ad505f'],fit:['合口味',.65,'#ad505f'],okay:['普通',.15,'#8d6836'],meh:['不太合口',-.35,'#9f5748'],missing:['少了配料',-.65,'#9f5748'],
  };
  function serveGardenTaste(c, m, o) {
    const at=anchor(c),{rating,hates,likes,dislikes,missedTopping}=gardenTasteRating(c.type,m,o.dish,o.tops);
    const panda=c.type.id==='panda';
    const facts=[...learn(c,'hates',hates).map(tag=>'不吃'+tag)];
    if(rating!=='reject'){
      if(panda){
        facts.push(...learn(c,'likes',likes).map(tag=>'喜欢'+tag));
        facts.push(...learn(c,'dislikes',dislikes).map(tag=>'不太爱吃'+tag));
      }else if(c.type.kind==='omakase'){
        const pending=c.tasteNotes||={};
        for(const [kind,tags] of Object.entries({likes,dislikes}))pending[kind]=[...new Set([...(pending[kind]||[]),...tags])];
      }else{learn(c,'likes',likes);learn(c,'dislikes',dislikes);}
    }
    if(panda){
      const text=hates.length?'我不吃'+hates[0]+'。':dislikes.length?'我不太爱吃'+dislikes[0]+'。':facts[0]?facts[0]+'。':'';
      if(text)c.tasteCallout={text,until:G.t+4.4};
      if(facts.length){
        const review=G.reviewTaste||={id:c.type.id,c,openAt:G.t+1.5,facts:[]};
        review.facts=[...new Set([...review.facts,...facts])];
      }
    }
    m.taste=rating;
    if (rating==='reject') {
      queueRecovery(c,m);
      sayGuest(c, hates.length ? '这个口味我吃不了。' : missedTopping ? (m.req.t==='no'?'说了不要':'少了')+m.req.top+'。' : '这道菜和我点的不一样。','bad',3.5);
      float(at.x,at.y-22,'错菜免单','#a23e35','cross',2.2);sfx.bad();
      G.plates.dirty++;
      return false;
    }
    m.likeN=likes.length;m.disN=dislikes.length;
    m.good=rating==='favorite'||rating==='fit';
    const [name,hearts,color]=GARDEN_TASTE_FEEDBACK[rating];
    if(rating==='okay'||rating==='meh')sayGuest(c,rating==='okay'?'这道也可以。':'这道不太合口。','talk',2.4);
    float(at.x,at.y-22,name,color,m.good?'heart':null,1.7);
    addHeart(c,hearts);
    return true;
  }
  function substituteProblem(type,member,dish,tops){
    if(Boolean(DISH[dish].dessert)!==Boolean(DISH[member.requested].dessert))return '这位客人想换同类菜。';
    const tags=gardenTags(dish,tops),taste=gardenTaste(type),req=member.req;
    const avoids=tags.find(tag=>taste.hates?.includes(tag)||taste.dislikes?.includes(tag));
    if(avoids)return '这位客人不太想吃带「'+avoids+'」的菜。';
    if(req?.t==='no'&&(tops[req.top]||TOP_TASTES[req.top]?.some(tag=>tags.includes(tag))))return '这位客人仍然不想要'+req.top+'。';
    return '';
  }
  function openGardenOrder(c) {
    const panel = $('#order'), pend = c.members.map((m,i)=>[m,i]).filter(([m])=>m.st==='none');
    if (!pend.length) { G.orderOpen=null; c.state='waitFood'; return; }
    const form=c.orderDraft??={selections:new Map(),drafts:Array.from({length:c.members.length},()=>null),focus:pend[0][1]};
    const {selections,drafts}=form;
    for(const [m,i] of pend)drafts[i]??={dish:null,tops:{},drink:m.dst==='served'||m.dst==='make'?m.drink:null};
    let focus=form.focus;
    const tutorial=c.type.id==='panda'&&!save.did.chefGuide;
    const step=()=>tutorial?(c.chefStep||0):4;
    const priceOfDraft=draft=>(DISH[draft?.dish]?.price||0)+(DRINKS[draft?.drink]?.price||0);
    const available=(key,index)=>stockOf(key)-[...selections].filter(([i,dish])=>i!==index&&DISH[dish].ing===key).length;
    const choices=menuNow();
    const originalUnavailable=(m,i)=>m.requested&&(!choices.includes(m.requested)||available(DISH[m.requested].ing,i)<=0||DISH[m.requested].price>(m.budget??c.budget));
    const isSwap=(m,i)=>!c.critic&&!c.easter&&m.kind==='menu'&&drafts[i].dish&&drafts[i].dish!==m.requested&&originalUnavailable(m,i);
    const swapProblem=(m,i)=>isSwap(m,i)?substituteProblem(c.type,m,drafts[i].dish,drafts[i].tops):'';
    const ready=([m,i])=>{
      const draft=drafts[i];
      return draft.skip||Boolean(draft.dish&&available(DISH[draft.dish].ing,i)>0&&!swapProblem(m,i));
    };
    const renderOrder = () => {
      const scroll=panel.querySelector('.garden-order-body')?.scrollTop||0;
      const m=c.members[focus],draft=drafts[focus],d=DISH[draft.dish],budget=m.budget??c.budget;
      const request = m.requested ? DISH[m.requested].n : c.type.id==='panda'?'这餐，上你们的特色菜。':TAG_WORD[m.want] || '请主厨推荐。';
      const requestImage = m.requested ? dishURL(m.requested) : m.want ? iconURL(m.want) : '';
      const teaCount = drafts.filter((drink,i)=>i!==focus&&drink&&DRINKS[drink.drink]?.leaf&&c.members[i].dst!=='make'&&c.members[i].dst!=='served').length;
      const preserveDrink = m.dst === 'served' || m.dst === 'make';
      const reserve=c.critic?drafts.reduce((sum,item,i)=>sum+(i===focus?0:priceOfDraft(item)),0):0;
      const eligible=key=>available(DISH[key].ing,focus)>0;
      const inStock=choices.filter(eligible);
      const mealBudget=budget-reserve-(DRINKS[draft.drink]?.price||0);
      const canOrder=inStock.some(key=>DISH[key].price<=budget-reserve);
      const swap=isSwap(m,focus), problem=swapProblem(m,focus), perGuest=c.members.length>1;
      const declineLabel=perGuest?(draft.skip?'恢复点单':'这位不点'):c.followup?'结束加单':'无法接单';
      const issue=draft.skip?'这位不点这份，其他客人照常下单。':!inStock.length?'这位客人能点的菜已经售罄。':!inStock.some(key=>DISH[key].price<=mealBudget)||d&&d.price>mealBudget
        ?'这份点单超过了客人的预算。':problem||(!d&&originalUnavailable(m,focus)?DISH[m.requested].n+'今天供应不了。':'');
      const swapNote=swap&&!problem&&!issue?'客人同意换成'+d.n+'。':'';
      const firstIssue=Boolean(issue&&!draft.skip&&!save.did.orderUnavailable);
      if(firstIssue)form.sawUnavailable=true;
      const issueGuide=firstIssue?(canOrder?'可以换有库存、合口味又合预算的菜。实在接不了，点「'+declineLabel+'」。':'接不了这份时，点「'+declineLabel+'」。'):'';
      const cupChoices=[...new Set([null,...drinkList().filter(k=>k!=='water'),...(m.wishDrink?[m.wishDrink]:[])])];
      const mark=dexOf(c.type.id);
      const activeTags=d?gardenTags(draft.dish,draft.tops):[];
      const shownTaste=tag=>mark.hates.includes(tag)?'bad':mark.dislikes.includes(tag)?'meh':mark.likes.includes(tag)?'good':'';
      const special=c.type.kind==='omakase',coaching=special&&save.day===1&&!save.did.omaGuide;
      const badgeGroup=(label,tags,style)=>tags.length?`<span class="order-taste-group ${style}"><small>${label}</small>${tags.map(tag=>tagTiny(tag,style)).join('')}</span>`:'';
      const badges=special?badgeGroup('喜欢',mark.likes,'good')+badgeGroup('不太喜欢',mark.dislikes,'meh')+badgeGroup('忌口',mark.hates,'bad')
        : '';
      const lesson=tutorial?['先看熊猫奶奶的口味笔记。','根据她的喜好，自己挑一道菜。','配料默认齐全。按笔记调整，再确认。','核对这桌点单，再送出去。'][step()]
        :!save.did.go?'先看客人报的菜，再自己选菜和配料。':'';
      const noteButton=special?`<button class="pill chef-note" data-note="1" ${tutorial&&step()!==0?'disabled':''}>口味笔记</button>`:'';
      panel.style.setProperty('--n',1);
      panel.style.scale='';panel.classList.add('garden-order','show');
      panel.innerHTML = `<button class="oclose" aria-label="稍后点单"></button><div class="ohead"><b>${tableNumber(c.table.id)} 号桌 · ${c.recovery ? '补单' : c.followup ? '续单' : special ? '主厨推荐' : '点单'}</b><span>${c.type.id==='panda'?'<em class="guest-seal">国宝</em> ':''}${c.type.n}${' · 此客最多 ¥'+budget}</span>${noteButton}</div>
        <div class="order-tabs">${pend.map((item)=>`<button data-person="${item[1]}" data-ready="${ready(item)}" class="pill ${item[1]===focus?'on':''}">第 ${item[1]+1} 位${drafts[item[1]].skip?' · 不点':ready(item)?drawnIcon('tick','已选'):''}</button>`).join('')}</div>
        <div class="garden-request"><div class="request-meal">${requestImage?`<img src="${requestImage}" alt="">`:''}<span><small>${special&&!m.requested?'口味线索':'客人想吃'}</small><strong>${request}</strong></span></div>${m.req?`<b class="request-${m.req.t}">${m.req.t==='no'?'不放':'加'}${m.req.top}</b>${requestToppingIcon(m.req)}`:''}
        <b class="request-drink">${m.wishDrink?`<img src="${gardenCupArt(m.wishDrink).src}" alt="">${DRINKS[m.wishDrink].n}`:`<img src="${gardenCupArt('water').src}" alt="">${c.watered?'已上茶水':'免费茶水'}`}</b>${badges}</div>
        <div class="garden-order-body"><div class="dlist">${choices.map(key=>`<button class="dcard ${draft.dish===key?'on':''}" data-dish="${key}" ${eligible(key)&&(!tutorial||step()>=1)?'':'disabled'}><img class="di" alt="" src="${dishURL(key)}"><span class="dn"><span ${eligible(key)?'':'class="sold"'}>${DISH[key].n} · ¥${DISH[key].price}</span>${!eligible(key)?' <small>已售罄</small>':DISH[key].price>mealBudget?' <small>超预算</small>':''}</span><span class="dt">${DISH[key].tags.map(t=>tagTiny(t,special?shownTaste(t):'')).join('')}</span></button>`).join('')||'<span>今天没准备这类菜。</span>'}</div>
        ${d?.tops.length?`<div class="garden-tops"><span class="topping-caption">默认全放</span>${d.tops.map(([top])=>{
          const included=draft.tops[top];
          return `<button type="button" class="tp topping-toggle ${included?'on':''}" aria-pressed="${!!included}" ${tutorial&&step()!==2?'disabled':''} data-top="${top}" data-add="${included?0:1}">${top}<small>${included?'去掉':'加回'}</small></button>`;
        }).join('')}</div>`:''}
        ${d?.tops.length?`<div class="garden-actual-taste"><span>这份口味</span>${activeTags.map(tag=>tagTiny(tag,special?shownTaste(tag):'')).join('')}</div>`:''}
        ${cupChoices.length>1||preserveDrink?`<div class="garden-cups">${preserveDrink?'<span>饮品已交给茶水台</span>':cupChoices.map(key=>`<button class="pill ${draft.drink===key?'on':''}" data-cup="${key||'none'}" ${tutorial&&step()<3||key&&(DRINKS[key].leaf&&stockOf('tealeaf')<=teaCount)?'disabled':''}>${key?DRINKS[key].n+(key==='water'?' · 免费':' · ¥'+DRINKS[key].price):'只喝茶水'}</button>`).join('')}</div>`:''}
        </div>${issue?`<p class="omakase-lesson order-issue" role="status">${issue}${issueGuide}</p>`:swapNote?`<p class="omakase-lesson" role="status">${swapNote}</p>`:lesson?`<p class="omakase-lesson">${lesson}</p>`:c.recovery&&m.requested&&!stockOf(DISH[m.requested].ing)?`<p class="omakase-lesson">缺 ${ING[DISH[m.requested].ing].n}，这份还没补好。</p>`:''}<div class="garden-actions">${tutorial&&step()===0?'':`<button class="pill order-abandon" ${firstIssue&&!canOrder&&!reserve?'data-decline-cue':''}>${declineLabel}</button>`}${tutorial&&step()===2?`<button class="go confirm-toppings">确认配料</button>`:`<button class="go" ${pend.every(ready)&&(!tutorial||step()===3)?'':'disabled'}>送出本桌点单</button>`}</div>`;
      const body=panel.querySelector('.garden-order-body');body.scrollTop=scroll;
      const close = () => { G.orderOpen=null; panel.classList.remove('show','garden-order'); };
      panel.querySelector('.oclose').onclick=()=>{close();c.state='ordering';sfx.tap();};
      const note=panel.querySelector('[data-note]');
      if(note)note.onclick=()=>{close();c.state='ordering';G.noteOrder={c,id:c.type.id,chefGuide:tutorial};openDex(guestNoteTab(c.type.id));};
      panel.querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>{focus=form.focus=Number(b.dataset.person);sfx.tap();renderOrder();});
      panel.querySelectorAll('[data-dish]').forEach(b=>b.onclick=()=>{
        if(b.disabled||draft.dish===b.dataset.dish)return;
        draft.skip=false;draft.dish=b.dataset.dish;draft.tops=Object.fromEntries(DISH[draft.dish].tops.map(([name])=>[name,true]));if(tutorial)c.chefStep=2;selections.set(focus,draft.dish);
        sfx.tap();renderOrder();});
      panel.querySelectorAll('[data-top]').forEach(b=>b.onclick=()=>{draft.tops[b.dataset.top]=b.dataset.add==='1';sfx.tap();renderOrder();});
      panel.querySelectorAll('[data-cup]').forEach(b=>b.onclick=()=>{draft.drink=b.dataset.cup==='none'?null:b.dataset.cup;sfx.tap();renderOrder();});
      const decline=(message,tone)=>{
        close();
        if(!c.members.some(member=>member.st!=='none'||member.prevPaid)){
          sayGuest(c,message,tone,2.3);leave(c,false);return;
        }
        for(const [member] of pend)Object.assign(member,{st:'served',unpaid:true,noPlate:true,declined:true});
        c.state=c.members.every(member=>member.st==='served')?'bill':'waitFood';
        sayGuest(c,message,tone,2.3);
      };
      const abandon=panel.querySelector('.order-abandon');
      if(abandon)abandon.onclick=()=>{
        if(perGuest){
          draft.skip=!draft.skip;draft.dish=null;draft.tops={};draft.drink=null;selections.delete(focus);
          renderOrder();return;
        }
        if(save.did.orderUnavailable){decline('那我改天再来。','closing');return;}
        const game=G;game.paused=true;
        ask('缺食材或超过客人预算时，可以换菜，也可以婉拒。这桌要婉拒吗？','婉拒本桌').then(ok=>{
          if(G!==game)return;
          game.paused=false;did('orderUnavailable');persist();
          if(ok)decline('那我改天再来。','closing');else renderOrder();
        });
      };
      panel.querySelector('.go').onclick=()=>{
        if(tutorial&&step()===2){c.chefStep=3;renderOrder();return;}
        if (!pend.every(ready)||tutorial&&step()!==3) return;
        const meals=pend.filter(([,i])=>!drafts[i].skip);
        if(!meals.length){if(form.sawUnavailable&&!save.did.orderUnavailable){did('orderUnavailable');persist();}decline('那我改天再来。','closing');return;}
        const overBudget=meals.find(([member,i])=>priceOfDraft(drafts[i])>(member.budget??c.budget));
        const tooExpensive=c.critic?drafts.reduce((sum,draft)=>sum+priceOfDraft(draft),0)>c.budget:overBudget;
        if(tooExpensive){
          if(!c.critic)focus=form.focus=overBudget[1];
          sfx.bad();renderOrder();return;
        }
        const approvedSwaps=new Set(meals.filter(([m,i])=>isSwap(m,i)).map(([,i])=>i));
        for (const [member,i] of pend) {
          const next=drafts[i], ordered=member.dst==='served'||member.dst==='make';
          if(next.skip){Object.assign(member,{st:'served',unpaid:true,noPlate:true,declined:true});continue;}
          if(approvedSwaps.has(i)){member.requested=next.dish;member.req=null;member.agreedTops={...next.tops};}
          else if(!member.agreedTops||!sameTops(member.agreedTops,next.tops))member.agreedTops=null;
          useStock(next.dish);
          if (!ordered && DRINKS[next.drink]?.leaf) save.stock.tealeaf=stockOf('tealeaf')-1;
          Object.assign(member,next,{dst:ordered?member.dst:next.drink?'none':null});
        }
        sendTicket(c,meals);if(meals.length<pend.length)addHeart(c,-.7);
        delete c.orderDraft;if(tutorial){did('chefGuide');persist();}did('go');if(pend.some(([item])=>item.req))did('req');if(pend.some(([item])=>item.kind==='omakase')){did('oma');if(coaching)did('omaGuide');}
        if(form.sawUnavailable&&!save.did.orderUnavailable){did('orderUnavailable');persist();}
        close();c.recovery=false;
        if(!G.training&&!G.closing&&!G.soldOut&&!anyCookable())sellOutShop();
      };
    };
    renderOrder();
  }
  function openOrder(c) {
    const firstPanda=SUZHOU&&c.type.id==='panda'&&!save.did.chefGuide;
    if(SUZHOU&&!firstPanda&&save.requiredGuestNotes?.[c.type.id]&&c.members.some(m=>m.st==='none')){
      G.noteOrder={c,id:c.type.id};
      openDex(guestNoteTab(c.type.id));
      return;
    }
    G.orderOpen = c; c.state = 'ordering-open';
    if (SUZHOU) { openGardenOrder(c); return; }
    const panel = $('#order');
    const pend = c.members.map((m, i) => [m, i]).filter(([m]) => m.st === 'none');
    const dx = dexOf(c.type.id);
    // 一位客人一列，最多 4 列，整桌一屏放下；要求用醒目的牌子标出来
    const reqTag = (m) => m.req ? `<div class="req ${m.req.t}"><img alt="" src="${iconURL(m.req.t === 'no' ? 'cross' : 'heart')}"><b>${m.req.t === 'no' ? '不要' : '多加'}${m.req.top}</b></div>` : '<div class="req none">没有特别要求</div>';
    const drinkTag = (m) => m.drink ? `<div class="drk"><span class="cupdot" style="background:${DRINKS[m.drink].col}"></span>饮品：<b>${DRINKS[m.drink].n}</b> <small>¥${DRINKS[m.drink].price} · 茶水台${DRINKS[m.drink].verb}${DRINKS[m.drink].brew}秒</small></div>` : '<div class="drk none">不要饮品</div>';
    const cols = pend.map(([m, i]) => {
      const head = `<div class="ohd"><img class="av" alt="" src="${custURL((c.looks && c.looks[0]) || c.type.id)}"></div>`;
      if (m.kind === 'menu') {
        const tops = DISH[m.dish].tops.map(([n]) => `<button class="tp ${m.tops[n] ? 'on' : ''} ${m.req && m.req.top === n ? 'must' : ''}" data-i="${i}" data-t="${n}">${n}</button>`).join('');
        return `<div class="ocol">${head}<div class="od"><img alt="" src="${dishURL(m.dish)}"><b>${DISH[m.dish].n}</b></div>${reqTag(m)}<div class="tops">${tops}</div>${drinkTag(m)}</div>`;
      }
      const unk = (list, known) => list.filter((x) => !known.includes(x)).length;
      const kl = c.type.likes.filter((x) => dx.likes.includes(x)), kd = c.type.dislikes.filter((x) => dx.dislikes.includes(x)), kh = c.type.hates.filter((x) => dx.hates.includes(x));
      const row = (lab, all, known, cls) => `<span class="prow2"><span class="plab">${lab}</span>${known.map((x) => tagTiny(x, cls)).join('')}${unk(all, known) ? `<span class="tg unk">？×${unk(all, known)}</span>` : ''}</span>`;
      const cards = mains(menuNow()).map((k) => {
        const d = DISH[k], left = stockOf(d.ing);
        const tg = d.tags.map((t) => `<img class="${t === m.want ? 'want' : kl.includes(t) ? 'good' : kh.includes(t) ? 'bad' : kd.includes(t) ? 'meh' : ''}" alt="${t}" title="${t}" src="${iconURL(t)}">`).join('');
        return `<button class="dcard ${m.dish === k ? 'on' : ''}" data-i="${i}" data-k="${k}" ${left ? '' : 'disabled'}><img class="di" alt="" src="${dishURL(k)}"><span class="dn">${d.n}</span><span class="dt">${tg}</span></button>`;
      }).join('');
      return `<div class="ocol oma"><div class="ohd">${head.replace(/^<div class="ohd">|<\/div>$/g, '')}<div class="req want"><img alt="" src="${iconURL(m.want)}"><b>想吃${m.want}</b></div></div><div class="pref">${row('喜欢', c.type.likes, kl, 'good')}${row('不吃', c.type.hates, kh, 'bad')}${kd.length ? row('不太喜欢', c.type.dislikes, kd, 'meh') : ''}</div><div class="dlist">${cards}</div>${drinkTag(m)}</div>`;
    }).join('');
    panel.style.setProperty('--n', pend.length);
    panel.innerHTML = `<button class="oclose" aria-label="等一下再点"></button><div class="ohead"><b>${tableNumber(c.table.id)} 号桌 · ${c.type.n}${c.size > 1 ? ` 一行 ${c.size} 位` : ''}</b><span>「${c.upset ? '上一道不行，换一道吧。' : c.type.say.order}」　${c.type.kind === 'omakase' ? '随缘客：按口味挑菜（绿=喜欢 红=不吃）' : '点菜客：照红色 / 绿色的要求点配料'}</span></div>
      <div class="ocols">${cols}</div><button class="go"></button>`;
    const go = panel.querySelector('.go');
    panel.querySelector('.oclose').addEventListener('click', () => { G.orderOpen = null; panel.classList.remove('show'); if (c.state === 'ordering-open') c.state = 'ordering'; sfx.tap(); });
    const refresh = () => {
      const left = pend.filter(([m]) => !m.dish).length;
      go.disabled = left > 0; go.textContent = left ? `还有 ${left} 位没选菜` : `下单（${pend.length} 道）`;
    };
    panel.querySelectorAll('.tp').forEach((b) => b.addEventListener('click', () => {
      const m = c.members[+b.dataset.i], n = b.dataset.t; m.tops[n] = !m.tops[n]; b.classList.toggle('on', m.tops[n]); sfx.tap();
    }));
    // 同一桌可以点一样的，也可以不一样；只看库存够不够（同桌已选的会占用份数）
    const chosen = (k, i) => pend.filter(([m, j]) => j !== i && m.kind === 'omakase' && m.dish && DISH[m.dish].ing === DISH[k].ing).length;
    const sync = () => panel.querySelectorAll('.dcard').forEach((x) => { x.disabled = x.classList.contains('on') ? false : stockOf(DISH[x.dataset.k].ing) - chosen(x.dataset.k, +x.dataset.i) <= 0; });
    panel.querySelectorAll('.dcard').forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.i;
      c.members[i].dish = b.dataset.k; sfx.tap();
      panel.querySelectorAll(`.dcard[data-i="${i}"]`).forEach((x) => x.classList.toggle('on', x === b)); sync(); refresh();
    }));
    sync();
    go.addEventListener('click', () => {
      if (pend.some(([m]) => !m.dish)) return;
      sendTicket(c, pend); did('go'); if (pend.some(([m]) => m.req)) did('req'); if (pend.some(([m]) => m.kind === 'omakase')) did('oma');
      G.orderOpen = null; panel.classList.remove('show');
    });
    refresh(); panel.classList.add('show');
  }

  function sendTicket(c, pend) {
    const ticket = { c, items: [], drinks: [] };
    for (const [m, i] of pend) {
      if (!SUZHOU && m.kind === 'omakase' && !m.dessert) { useStock(m.dish); m.tops = {}; DISH[m.dish].tops.forEach(([n, d]) => { m.tops[n] = !!d; }); }
      m.st = 'cook'; m.reserved = false;
      ticket.items.push({ table: c.table.id, dish: m.dish, tops: { ...m.tops }, cust: c, mi: i, cook: DISH[m.dish].cook });
      if (m.drink && m.dst === 'none') { m.dst = 'make'; ticket.drinks.push({ table: c.table.id, drink: m.drink, cust: c, mi: i }); }
    }
    const w = G.waiter; w.tickets.push(ticket); // 单子拿在手上，点挂单柱交给厨师。
    c.state = 'waitFood'; addHeart(c, 0.5); sfx.ding();
  }
  // 吃完有的客人再加一份甜品（第 5 天解锁桂花糕）
  function dessertAsk(c) {
    if (c.dessertDone || c.script || c.upset || c.hearts < 3.45 || save.day < (SUZHOU?2:3) || !SUZHOU&&G.t > G.shiftLength - 35) return false;
    if (SUZHOU) {
      if(c.easter&&(c.type.id!=='paper-rabbit'||save.easterVisits?.['paper-rabbit']?.reward||!menuNow().includes('guihua')||!canCook('guihua')))return false;
      return gardenFollowup(c);
    }
    c.dessertDone = true;
    G.followups ||= 0;
    const dislikes=c.type.hates||[], likes=c.type.likes||[];
    const options=menuNow().filter(k=>canCook(k)&&!DISH[k].tags.some(t=>dislikes.includes(t)));
    if (!options.length || G.followups >= 3 || G.followups > 0 && Math.random() > 0.25) return false;
    const m = c.members.find(item=>item.st==='served'&&!item.unpaid);
    if (!m) return false;
    const preferred = options.find(k=>DISH[k].dessert) || options.find(k=>k!==m.dish&&DISH[k].tags.some(t=>likes.includes(t))) || options[0];
    const dessert = Boolean(DISH[preferred].dessert);
    m.prevPaid = (m.prevPaid || 0) + (m.unpaid ? 0 : DISH[m.dish].price);
    c.extraPlates = (c.extraPlates || 0) + 1;
    Object.assign(m,{dish:preferred,st:'none',kind:'menu',tops:Object.fromEntries(DISH[preferred].tops),req:null,reserved:true,dessert,unpaid:false,servedDish:null,good:false});
    useStock(preferred); G.followups++; c.state='ordering'; c.followup=true;
    sayGuest(c,'再来一份'+DISH[preferred].n+'吧。','followup',3.4);sfx.ding();
    return true;
  }
  // ---------- 输入 ----------
  function toLogical(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - SX) / scale, y: (e.clientY - r.top - SY) / scale };
  }
  let drag = null;
  cv.addEventListener('pointerdown', (e) => {
    if (!G || G.paused || G.orderOpen || G.over || G.reviewTaste) return;
    G.idle = 0;
    if (G.teaOpen) { closeTea(); return; }
    const p = toLogical(e);
    if (SUZHOU && (p.x < 0 || p.x > W || p.y < viewTop || p.y > viewBottom)) return;
    if (G.mode === 'day' && YARD) { dayTap(p); return; }
    if (G.mode === 'day') { G.idle = 0; drag = { x: p.x, y: p.y, cx: G.D.cam.x, cy: G.D.cam.y, moved: false }; return; }
    shopTap(p);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || !G || G.mode !== 'day') return;
    const p = toLogical(e), dx = p.x - drag.x, dy = p.y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 14) return;
    drag.moved = true; G.D.manual = true; G.D.camGoal = null;
    G.D.cam.x = Math.max(0, Math.min(WORLD_W - W, drag.cx - dx)); G.D.cam.y = Math.max(0, Math.min(WORLD_H - H, drag.cy - dy));
  });
  const endDrag = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved && G && G.mode === 'day' && !G.paused) { const p = toLogical(e); dayTap({ x: p.x + G.D.cam.x, y: p.y + G.D.cam.y }); }
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', () => { drag = null; });
  // 点茶壶：还没解锁饮品时直接拿水（拿着没人要的水就倒掉）；解锁后展开一排饮品选
  function teaTap() {
    if(SUZHOU){
      const forecast=pendingService();
      const waiting=G.tables.filter(t=>queuedWaterFor(t.cust||t.reserved,t,forecast)).length;
      const cups=forecast.hands.filter(h=>h.kind==='water').length;
      if(waiting>cups&&forecast.hands.length<2){enqueue({kind:'water'});return;}
      if(cups&&!waiting){enqueue({kind:'dump'});return;}
      if(drinkWants().length||has('tea')){openTeaMenu();return;}
      sfx.tap();return;
    }
    if (!prog().drinks.length) { // 只有茶水：点茶壶直接倒
      if (drinkWants().some((o) => o.drink === 'water')) enqueue({ kind: 'pour', drink: 'water' }); else toast('现在没人要水');
      return;
    }
    openTeaMenu();
  }
  function placeTeaMenu() { // 茶水选单的小尖角指着茶水台（场景坐标换成界面坐标）
    const box = document.getElementById('teamenu'); if (!box) return;
    const tip = toUI(WATER.x - 12, WATER.y - 56); // 跟着茶水台走
    box.style.left = Math.max(8, tip.x - 170) + 'px'; box.style.top = 'auto'; box.style.bottom = Math.max(8, UH - tip.y + 14) + 'px';
  }
  function fitPanels() { // 弹窗比屏幕高/宽时整体缩小放进来（不滚动）
    document.querySelectorAll('#ui .modal.show:not(.yard-menu-panel) > *, #plot > *, #choose > *, #order:not(.garden-order)').forEach((el) => {
      if (!el.offsetWidth) return;
      const f = Math.min(1, (UH - 16) / el.offsetHeight, (UW - 16) / el.offsetWidth);
      el.style.scale = f < 0.999 ? String(f) : '';
    });
  }
  setInterval(fitPanels, 250);
  function openTeaMenu() {
    const box=$('#teamenu'),forecast=SUZHOU?pendingService():null,opts=[];
    const wants=drinkWants().filter(o=>!forecast?.drinks.has(o.m));
    for(const k of drinkList().filter(key=>!SUZHOU||key!=='water'))opts.push({ k, n: DRINKS[k].n, who: wants.filter((o) => o.drink === k).map((o) => o.c), sec: `${DRINKS[k].verb} ${DRINKS[k].brew} 秒` });
    if (SUZHOU && has('tea')) opts.push({ k: 'comfort-tea', n: '安抚茶', who: [], sec: '每杯 ¥2', free: true });
    box.innerHTML = opts.map((o) => `<button class="topt ${o.who.length ? 'want' : ''}" data-k="${o.k}" ${o.free || o.who.length ? '' : 'disabled'}><img alt="" src="${o.k === 'dump' ? iconURL('cross') : cupURL(o.k === 'comfort-tea' ? 'jasmine' : o.k)}"><b>${o.n}</b><small>${o.who.length ? o.who.map((c) => `<span class="tno">${c.table ? tableNumber(c.table.id) : ''}</span><img class="fc" alt="" src="${custURL(c.type.id)}">`).join('') : o.free ? '' : '没人点'}</small>${o.sec ? `<em>${o.sec}</em>` : ''}</button>`).join('');
    box.querySelectorAll('.topt').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); const k = b.dataset.k;
      if(SUZHOU&&pendingService().hands.length>=2){toast('先安排把手上的东西送过去。');closeTea();return;}
      enqueue(k === 'comfort-tea' ? { kind: 'tea' } : { kind: 'pour', drink: k }); closeTea();
    }));
    box.classList.add('show'); G.teaOpen = true; sfx.tap();
  }
  function closeTea() { $('#teamenu').classList.remove('show'); if (G) G.teaOpen = false; }
  function tapCrew(p,mode) {
    const list=mode==='shop'?[['penpen',G.waiter],...G.staff.map(a=>[a.id,a]),['laoda',{x:G.gardenChefX??LA('chef').x,y:LA('chef').y}],...(hostOnDuty()&&!G.dancer&&G.greeter.outing?.phase!=='away'?[['shuai',G.greeter]]:[])]:[['penpen',G.D],...Object.entries(G.D.companions||{})];
    const hit=list.find(([,a])=>Math.abs(p.x-a.x)<24 && a.y-p.y>24 && a.y-p.y<93);
    if(!hit)return false;
    const [id,a]=hit; G.crewTaps ||= {};G.crewTaps[id]=(G.ambientTime||0)+1.55;
    float(a.x,a.y-100,'','#b27251','heart',1.0);sfx.crew(id);
    if(id==='mimi'&&mode==='day')openMimi();
    return true;
  }
  function tryGuestTap(p){
    const line=G.customers.filter(inLine);
    const badgeGuest=line.find(c=>inRect(p.x,p.y,qCard(c)));
    const c=badgeGuest||line.filter(c=>inRect(p.x,p.y,qBody(c)))
      .sort((a,b)=>Math.hypot(p.x-a.x,p.y-a.y+40)-Math.hypot(p.x-b.x,p.y-b.y+40))[0];
    if(!c)return false;
    if((!SUZHOU||!badgeGuest&&G.selected===c&&(c.hearts<4.5||c.upset))&&(SUZHOU?pendingService():G.waiter).hands.some(comfortItem))enqueue({kind:'give',cust:c});
    else if(c.state==='called'){if(!SUZHOU)toast('盆盆马上来领位');}
    else if(!SUZHOU){G.selected=G.selected===c?null:c;sfx.tap();}
    else if(canCall(c)){
      const selected=G.selected===c;
      clearGuestSelection();
      if(!selected){
        G.selected=c;G.manualSeatUntil=G.t+11;c.greetedAt=G.t;
        if(G.waiter.queue.length<MAXQ)enqueue({kind:'greet',cust:c});else sfx.tap();
      }else sfx.tap();
    }
    return true;
  }
  function assignGardenSeat(c,table){
    if(table.cust||table.reserved||table.dirty){toast('这桌还没空，选另一张桌。');return;}
    if(tableHeld(table)&&!c.regular){toast('这张桌留给狸猫阿姨和三位姐妹');return;}
    if(c.size>table.size){toast('这张桌坐不下 '+c.size+' 位。');return;}
    const job={kind:'seat',cust:c,table,phase:1};
    const greet=G.waiter.queue.find(action=>action.kind==='greet'&&action.cust===c);
    if(greet){Object.assign(greet,job);G.idle=0;sfx.tap();}
    else if(!enqueue(job))return;
    G.selected=null;c.state='called';c.calledAt=G.t;table.reserved=c;c.say='来啦～';c.sayT=1.5;
  }
  function openDiscardDishes(dishes){
    if(G.waiter.queue.length>=MAXQ){toast('盆盆手上还有几件事，等一下再倒菜。');return;}
    const panel=$('#discard-dishes'),list=$('#discard-list'),confirm=$('#discard-confirm');
    list.innerHTML=dishes.map((h,i)=>`<label class="discard-choice"><input type="checkbox" data-dish-index="${i}"><img alt="" src="${dishURL(h.dish)}"><span><b>${DISH[h.dish].n}</b><small>${tableNumber(h.table??h.cust.table?.id)} 号桌 · 第 ${h.mi+1} 位</small></span></label>`).join('');
    const selected=()=>[...list.querySelectorAll('input:checked')].map(input=>dishes[Number(input.dataset.dishIndex)]);
    confirm.disabled=true;
    list.onchange=()=>{confirm.disabled=!selected().length;};
    $('#discard-cancel').onclick=closeActivity;
    confirm.onclick=()=>{
      const chosen=selected();
      if(chosen.length&&enqueue({kind:'discard',dishes:chosen}))closeActivity();
    };
    G.paused=true;show('discard-dishes');fitPanels();
  }
  function shopTap(p) {
    const w = G.waiter;
    if (w.manualPath?.length) {
      w.manualPath=null;
      if(w.busyAct)w.path=findPath(w,targetSpot(w.busyAct))||w.path;
    }
    const prank = G.mischief;
    if (prank && !prank.caught && inRect(p.x, p.y, mischiefHit(prank))) {
      prank.caught = G.t;
      clearGuestSelection();sfx.ding();
      return;
    }
    if(SUZHOU&&canCall(G.selected)){
      const table=G.tables.find(t=>inRect(p.x,p.y,t.hit));
      if(table){assignGardenSeat(G.selected,table);return;}
    }
    if(tryGuestTap(p))return;
    if (SUZHOU && !G.selected && !inRect(p.x,p.y,SINK_HIT) && tapCrew(p,G.mode)) return;
    if (SUZHOU && !G.selected) {
      const side = ['left', 'right'].find((key) => inRect(p.x, p.y, LAYOUT.scene.wallArt[key]));
      if (side) {
        const id = save.decor[side === 'left' ? 'wallLeft' : 'wallRight'];
        if (id?.startsWith('snap:')) openTravelAlbum('hud-screen',id);
        else if (id) openCollection(id.startsWith('card:')?'post':'art','hud-screen',id);
        return;
      }
      if (inRect(p.x, p.y, RACK_HIT)) { openRack(); return; }
    }
    if (inRect(p.x, p.y, SINK_HIT)) {
      if (!SUZHOU) { enqueue({ kind: 'sink' }); return; }
      G.sinkInfoUntil = G.t + 2.2;
      const forecast=pendingService();
      const dishes=forecast.hands.filter(h=>h.kind==='dish');
      if(dishes.length)openDiscardDishes(dishes);
      else if(forecast.hands.some(sinkDiscard)||forecast.dirty>0&&!forecast.hands.length)enqueue({kind:'sink'});
      else sfx.tap();
      return;
    }
    if (!G.selected && (RACK_HIT ? inRect(p.x, p.y, RACK_HIT) : Math.abs(p.x - RACK.x) < 40 && p.y > RACK.y - 10 && p.y < RACK.y + 175)) { openRack(); return; }
    const tappedRequest = SUZHOU && G.tables.find(t=>{
      const box=hasTableRequest(t.cust)&&tableRequestBox(t);
      return box&&inRect(p.x,p.y,box);
    });
    if(tappedRequest&&canCall(G.selected)){assignGardenSeat(G.selected,tappedRequest);return;}
    for (const t of tappedRequest ? [tappedRequest] : G.tables) {
      if (tappedRequest || (t.hit ? inRect(p.x, p.y, t.hit) : p.x > t.cx - t.rx - 10 && p.x < t.chip.x + 90 && p.y > t.cy - 120 * t.k && p.y < t.cy + 96 * t.k)) {
        if (!SUZHOU && G.selected && (t.cust || t.dirty || t.reserved)) clearGuestSelection(); // 点到有人的桌：当作对这桌做事
        if (!SUZHOU && G.selected) {
          const c = G.selected;
          if (tableHeld(t) && !c.regular) { toast('这张桌留给狸猫阿姨和三位姐妹'); return; }
          if (c.size > t.size) { toast(`这是 ${t.size} 人桌，坐不下 ${c.size} 位`); return; }
          const job={kind:'seat',cust:c,table:t,phase:1};
          if(!enqueue(job))return;
          G.selected = null; c.state = 'called'; c.calledAt = G.t; t.reserved = c; c.say = '来啦～'; c.sayT = 1.5;
          return;
        }
        if(!SUZHOU)enqueue({kind:'table',table:t});
        else{
          const forecast=pendingService(),service=tableService(t,forecast);
          if(service)enqueue({kind:'table',table:t,service,guest:t.cust||t.reserved,afterGuest:service==='bus'&&forecast.paid.has(t)?t.cust:null});
        }
        return;
      }
    }
    const teaDist = Math.hypot(p.x - TEA_POINT.x, p.y - TEA_POINT.y);
    const inTea = LI.tea?.hit ? inRect(p.x, p.y, LI.tea.hit) : teaDist < (ART_B() ? 32 : 50);
    const inSpike = SPIKE && LI.rail.hit && inRect(p.x, p.y, LI.rail.hit);
    const inPass = LI.pass?.hit ? inRect(p.x, p.y, LI.pass.hit) : inPoly(p.x, p.y, [[222, 420], [380, 420], [262, 590], [120, 590]]);
    const spikeDist = Math.hypot(p.x - TICKET_POINT.x, p.y - TICKET_POINT.y);
    if (SUZHOU && inPass) {
      const ready = readyMeals();
      let choice = null, nearest = 30;
      for (const [i, meal] of ready.entries()) {
        const order = meal[0];
        if (meal.some((dish) => dish.claim) || w.queue.some((a) => meal.includes(a.order))) continue;
        const [x, y] = PASS.slots[i];
        const d = Math.hypot(p.x - x, p.y - y + 4);
        if (d < nearest) { choice = order; nearest = d; }
      }
      if (choice && (!inSpike || nearest < spikeDist)) {
        if (pendingService().hands.length) toast('先安排把手上的东西送过去。');
        else enqueue({ kind: 'pass', step: 'pickup', order: choice });
        return;
      }
    }
    if (inSpike && (!inTea || spikeDist < teaDist)) {
      if (!SUZHOU || pendingService().tickets) enqueue({ kind: 'pass', step: 'ticket' });
      return;
    }
    if (inTea) { teaTap(); return; }
    if (inPass && !SUZHOU) { enqueue({ kind: 'pass' }); return; }
    if (TEA_HIT ? inRect(p.x, p.y, TEA_HIT) : p.x > TEA.cx - 85 && p.x < TEA.cx + 85 && p.y > TEA.cy - 120 && p.y < TEA.cy + 20) {
      const want = SUZHOU ? 'snack' : p.x < TEA.cx ? 'tea' : 'snack';
      const kind = has(want) ? want : has('tea') ? 'tea' : has('snack') ? 'snack' : null;
      if (!kind) { toast('茶台还没开，每天结算时可以在「店铺升级」里买'); return; }
      enqueue({ kind }); return;
    }
    if(Math.abs(p.x-w.x)<30&&p.y>w.y-95&&p.y<w.y-10&&w.queue.length){
      w.queue=w.queue.filter(a=>a.kind==='pass'&&a.step==='return');
      if(!w.queue.includes(w.busyAct)){w.busyAct=null;w.path=[];}
      toast(w.queue.length?'其余菜先放回出餐台。':'已清空动作');return;
    }
    if (G.selected) { clearGuestSelection(); return; }
    if (SUZHOU && p.x > 14 && p.x < W-14 && p.y > 294 && p.y < LAYOUT.scene.height-16 && !SHOP_GRID.blocked(p.x,p.y)) {
      const path = findPath(w,p);
      if (!path) return;
      leaveStroll(w); w.manualPath=path; w.walkCue={...p,at:G.t}; sfx.tap();
    }
  }

  // ---------- 店员（老二、咪咪）按安排的工作自己干活 ----------
  function staffThink(sf) {
    const def = STAFF_DEF[sf.id];
    if (sf.blockT > G.t) return; // 回不了家：歇两秒再想
    if (sf.hands.length) return carryRetry(sf); // 手上还拿着东西：先把它送到
    sf.skip = sf.skip || new Map();
    const skipped = (obj) => (sf.skip.get(obj) || 0) > G.t; // 刚才走不到的那一单，3 秒内先跳过，去看别的单
    const go = (task, to) => {
      const pth = findPath(sf, to);
      if (!pth) { // 走不到：放掉认领，这一单先跳过
        noWay(STAFF_DEF[sf.id].name, to); sf.task = null; sf.path = [];
        sf.skip.set(task.o ? (task.kind === 'brewDrink' ? task.o.cust.members[task.o.mi] : task.o) : task.c || task.t || task, G.t + 3);
        if (task.o && task.o.claim === sf.id) task.o.claim = null;
        for (const order of task.meal || []) if (order.claim === sf.id) order.claim = null;
        if (task.kind === 'brewDrink' && task.o.cust.members[task.o.mi]) task.o.cust.members[task.o.mi].dClaim = null;
        if (task.c && task.c.waterClaim === sf.id) task.c.waterClaim = null;
        if (task.t && task.t.busClaim === sf.id) task.t.busClaim = null;
        return;
      }
      sf.task = task; sf.path = pth;
    };
    for (const job of resting(sf.id) ? [] : jobsOf(sf.id)) { // 按安排的顺序，先干第一件
      if (job === 'serve') {
        const meal = SUZHOU ? readyMeals().find((dishes) => dishes.every((d) => !d.claim && !skipped(d))) : null;
        const o = SUZHOU ? meal?.[0] : G.kitchen.pass.find((d) => !d.claim && d.cust.table && d.cust.state !== 'leaving' && !skipped(d));
        if (o) {
          for (const dish of meal || [o]) dish.claim = sf.id;
          return go({ kind: 'pickDish', o, meal }, { x: PASS.spot.x - 10, y: PASS.spot.y + 30 });
        }
      } else if(job==='drink'){
        if(SUZHOU){
          const manual=G.waiter.queue.filter(a=>a.kind==='table'&&a.service==='water');
          const c=G.customers.find(guest=>guest.table&&guest.state==='thirsty'&&!guest.watered&&!guest.waterClaim
            &&!skipped(guest)&&!manual.some(action=>action.guest===guest));
          if(c){c.waterClaim=sf.id;return go({kind:'getWater',c},WATER.spot);}
        }
        const o=drinkWants().find(item=>!skipped(item.m));
        if(o){o.m.dClaim=sf.id;return go({kind:'brewDrink',o:{drink:o.drink,table:o.table,cust:o.c,mi:o.mi}},{x:WATER.spot.x,y:WATER.spot.y+30});}
      } else if (job === 'bus') {
        const t = G.tables.find((t) => t.dirty && !t.cust && !t.reserved && !t.busClaim && !skipped(t));
        if (t) { t.busClaim = sf.id; return go({ kind: 'toTable', t }, { x: t.spot.x, y: t.spot.y + 20 }); }
      }
    }
    if (SUZHOU && !resting(sf.id)) return;
    const home = resting(sf.id) ? def.rest : def.home;
    if (Math.hypot(sf.x - home.x, sf.y - home.y) > 4) { const pth = findPath(sf, home); if (pth) { sf.task = { kind: 'home' }; sf.path = pth; } else { noWay(STAFF_DEF[sf.id].name, home); sf.blockT = G.t + 2; } }
  }
  // 店员拿着东西却走不到：东西留在手上（不丢、不重复认领），过两秒换条路再送（G-003：守住盘子和饮品的账）
  function staffCarry(sf, to) {
    const pth = findPath(sf, to); if (pth) { sf.path = pth; return true; }
    noWay(STAFF_DEF[sf.id].name, to);
    sf.task = null; sf.path = []; sf.carryT = G.t + 2;
    return false;
  }
  function carryRetry(sf) {
    if ((sf.carryT || 0) > G.t) return;
    const h = sf.hands[0], alive = (c) => c && c.table && c.state !== 'leaving';
    if (h.kind === 'plate') { sf.task = { kind: 'toSink' }; staffCarry(sf, SINK2); return; }
    if(h.kind==='water'){
      const c=h.cust;
      if(alive(c)&&!c.watered){sf.task={kind:'giveWater',c};staffCarry(sf,c.table.spot);return;}
      if(c?.waterClaim===sf.id)c.waterClaim=null;
    }
    if ((h.kind === 'dish' || h.kind === 'drink') && alive(h.cust)) { sf.task = { kind: h.kind === 'dish' ? 'deliver' : 'deliverDrink', o: h }; staffCarry(sf, h.cust.table.spot); return; }
    if (h.kind === 'dish') G.plates.dirty++; // 客人走了：这盘菜撤下，盘子算脏盘
    sf.hands.shift();
  }
  function staffArrive(sf) {
    const tk = sf.task, home = resting(sf.id) ? STAFF_DEF[sf.id].rest : STAFF_DEF[sf.id].home;
    if(tk.kind==='sample'){
      sf.task=null;
      if(!G.mischief){G.mischief={who:'laoer',actor:sf,at:G.t};G.snackAt=Infinity;}
      else G.snackAt=G.t+20;
      return;
    }
    const goHome = () => { const pth = findPath(sf, home); if (pth) { sf.task = { kind: 'home' }; sf.path = pth; } else { noWay(STAFF_DEF[sf.id].name, home); sf.task = null; sf.path = []; sf.blockT = G.t + 2; } };
    const alive = (c) => c && c.table && c.state !== 'leaving';
    if (tk.kind === 'pickDish') {
      const meal = tk.meal || [tk.o];
      if (alive(tk.o.cust) && meal.every((dish) => G.kitchen.pass.includes(dish))) {
        sf.hands = pickUpMeal(meal);
        sf.task = { kind: 'deliver', o: tk.o }; staffCarry(sf, tk.o.cust.table.spot);
      } else { for (const dish of meal) dish.claim = null; goHome(); }
    } else if (tk.kind === 'deliver') {
      const meal = sf.hands.splice(0);
      if (alive(tk.o.cust)) for (const dish of meal) serve(tk.o.cust, dish);
      else G.plates.dirty += meal.length;
      goHome();
    } else if (tk.kind === 'brewDrink') {
      if (alive(tk.o.cust)) {
        const drink=tk.o.drink;
        sf.brew={drink,t:0,need:DRINKS[drink].brew,o:tk.o};sf.task={kind:'brewing',o:tk.o};sf.path=[];
        if(DRINKS[drink].leaf)playGameEffect('pour',.42);
      }else goHome();
    } else if (tk.kind === 'pickDrink') {
      const i = G.kitchen.drinkReady.indexOf(tk.o);
      if (i >= 0 && alive(tk.o.cust)) { G.kitchen.drinkReady.splice(i, 1); sf.hands = [{ kind: 'drink', ...tk.o }]; sf.task = { kind: 'deliverDrink', o: tk.o }; staffCarry(sf, tk.o.cust.table.spot); }
      else { if (tk.o) tk.o.claim = null; goHome(); }
    } else if (tk.kind === 'deliverDrink') {
      sf.hands = []; if (alive(tk.o.cust)) serveDrink(tk.o.cust, tk.o); goHome();
    } else if (tk.kind === 'getWater') {
      const c = tk.c;
      if(alive(c)&&!c.watered){
        sf.hands=[{kind:'water',cust:c}];sf.task={kind:'giveWater',c};
        playGameEffect('pour',.42);staffCarry(sf,c.table.spot);
      }else{
        if(c.waterClaim===sf.id)c.waterClaim=null;
        goHome();
      }
    } else if (tk.kind === 'giveWater') {
      const c=tk.c;sf.hands=[];
      if(c.waterClaim===sf.id)c.waterClaim=null;
      if(alive(c)&&!c.watered)giveWater(c);
      sf.task=null;sf.path=[];
    } else if (tk.kind === 'toTable') {
      const t = tk.t; t.busClaim = null;
      if (t.dirty && !t.cust) { sf.hands = [{ kind: 'plate', n: t.dirty }]; t.dirty = 0; sf.task = { kind: 'toSink' }; staffCarry(sf, SINK2); } else goHome();
    } else if (tk.kind === 'toSink') { G.plates.dirty += (sf.hands[0] && sf.hands[0].n) || 1; sf.hands = []; float(SINK.x + 40, SINK.y - 60, '放进洗碗池', '#4a7fb5'); goHome(); }
    else sf.task = null;
  }

  // ---------- 更新 ----------
  const SHOP_STROLLS = {
    penpen: [[510,550],[727,540],[902,561],[980,368],[706,331]],
    laoer: [[LAOER_MAT.x,LAOER_MAT.y],[441,304],[711,530],[973,370]],
    mimi: [[545,568],[734,556],[947,550],[846,371]],
  };
  function stroll(actor, points, dt, speed, grid) {
    if (!actor.strollPath?.length) {
      actor.roaming = false;
      if (actor.strollAgain == null) actor.strollAgain = G.ambientTime + rand(7, 10);
      if (G.ambientTime < actor.strollAgain) return;
      const options = points.filter(([x,y]) => Math.hypot(x-actor.x,y-actor.y)>24);
      const point = options.length && pick(options);
      actor.strollAgain = G.ambientTime + rand(10, 17);
      if (!point) return;
      actor.strollPath = findPath(actor,{ x:point[0], y:point[1] },grid);
      if (!actor.strollPath?.length) return;
    }
    const duty = actor.path;
    actor.path = actor.strollPath; actor.roaming = true;
    if (moveAlong(actor,speed,dt)) actor.roaming = false;
    actor.path = duty;
  }
  function leaveStroll(actor) {
    if (actor.strollPath) actor.strollPath = null;
    if (actor.roaming) actor.roaming = false;
  }
  function releaseSeatGuide(guide,job,requeue=false){
    if(job.table.reserved===job.cust)job.table.reserved=null;
    if(requeue){
      job.cust.state='queue';job.cust.seatRetryAt=G.t+1.8;delete job.cust.qi;layoutQueue();
    }
    guide.seatJob=null;guide.path=[];
  }
  const hostOnDuty=()=>SUZHOU&&save.day>=2;
  const hostBusy=()=>Boolean(G.greeter.outing||G.greeter.seatJob||G.greeter.returning||G.greeter.patrol||Math.hypot(G.greeter.x-HOST_POST.x,G.greeter.y-HOST_POST.y)>12);
  const callingHost=()=>G.waiter.queue.some(task=>task.kind==='call-host');
  function startHostOuting(){
    if(!hostOnDuty()||G.hostWentOut||G.greeter.seatJob||G.closing)return false;
    const host=G.greeter,path=findPath(host,ENTRY_STAIRS);
    if(!path?.length)return false;
    G.hostWentOut=true;
    host.outing={phase:'out',at:G.t};
    host.returning=false;host.patrol=null;host.path=path;
    G.dancer=null;
    return true;
  }
  function returnHost(){
    const host=G.greeter;
    if(!host.outing||host.outing.phase==='back')return;
    const path=findPath(host,HOST_POST);
    if(!path)return;
    host.outing.phase='back';
    host.path=path;
  }
  function updateHostOuting(dt){
    const host=G.greeter,trip=host.outing;
    if(trip.phase==='out'){
      if(G.t-trip.at<.55)return;
      if(moveAlong(host,142*crewPace('shuai'),dt)){trip.phase='away';trip.backAt=G.t+12;}
    }else if(trip.phase==='away'){
      const waiting=save.seatMode==='assisted'&&G.customers.some(c=>c.state==='queue'&&G.tables.some(t=>!t.cust&&!t.dirty&&!t.reserved&&!tableHeld(t)&&t.size>=c.size));
      if(G.t>=trip.backAt||waiting&&G.t>=trip.backAt-6||G.closing)returnHost();
    }else if(moveAlong(host,216*crewPace('shuai'),dt)){
      const recallPending=callingHost();
      host.outing=null;host.face=1;host.patrolAt=G.t+8;
      if(!recallPending){G.greetSince=G.t;G.greetMotion='fan';}
    }
  }
  function nextSeatGuideJob(){
    if(save.day===1||save.seatMode==='manual'){
      if(G.selected&&!canCall(G.selected))G.selected=null;
      return null;
    }
    if(G.selected&&!canCall(G.selected))G.selected=null;
    if(G.selected&&(G.t<(G.manualSeatUntil||0)||G.waiter.queue.some(a=>a.kind==='greet'&&a.cust===G.selected)))return null;
    const free=G.tables.filter(t=>!t.cust&&!t.dirty&&!t.reserved).sort((a,b)=>a.size-b.size||tableNumber(a.id)-tableNumber(b.id));
    if(!free.length)return null;
    let guest=G.customers.find(inLine);
    if(guest?.state!=='queue')return null;
    const compatible=free.filter(t=>t.size>=guest.size&&(!tableHeld(t)||guest.regular));
    let table=guest.regular?compatible.find(tableHeld)||compatible[0]:compatible[0];
    if(!table&&guest.size===4){
      const smallTable=free.find(t=>t.size===2&&!tableHeld(t));
      const pair=smallTable&&G.customers.find(c=>c.size===2&&(c.state==='enter'||c.state==='queue'));
      if(pair?.state==='queue'){guest=pair;table=smallTable;}
    }
    if(!table){
      const reservedGuest=G.visit?.spawned;
      if(reservedGuest?.state!=='queue')return null;
      table=free.find(t=>t.size>=reservedGuest.size&&tableHeld(t));
      if(!table)return null;
      guest=reservedGuest;
    }
    if(G.t<Math.max(guest.seatRetryAt||0,guest.hostAt||0))return null;
    if(G.selected===guest)G.selected=null;
    guest.state='called';guest.calledAt=G.t;table.reserved=guest;
    return {kind:'seat',cust:guest,table,phase:1};
  }
  function updateSeatGuide(dt){
    const guide=G.greeter;
    if(guide.outing){updateHostOuting(dt);return;}
    if(G.dancer){
      if(G.dancer.stepsOut&&G.dancer.t<=2.05)startHostOuting();
      return;
    }
    const waiting=G.customers.some(c=>inLine(c)||c.state==='approach'||c.state==='checkingMenu');
    guide.freeSince=waiting||guide.seatJob||G.danceRequested?G.t:guide.freeSince??G.t;
    const timeToWalk=G.hostOutAt??52;
    if(!G.danceRequested&&!guide.seatJob&&(G.t>=timeToWalk+22||G.t>=timeToWalk&&!waiting&&G.t-guide.freeSince>=9)&&shiftElapsed()<G.shiftLength-26&&startHostOuting())return;
    if(!guide.seatJob&&!G.danceRequested){
      const job=nextSeatGuideJob();
      if(job){
        leaveStroll(guide);guide.seatJob=job;guide.returning=false;guide.patrol=null;
        guide.path=findPath(guide,queueApproach(job.cust));
        if(!guide.path){releaseSeatGuide(guide,job,true);return;}
      }
    }
    const job=guide.seatJob;
    if(!job){
      if(guide.patrol){
        if(!moveAlong(guide,119,dt))return;
        guide.patrol.until??=G.t+rand(.7,1.7);
        if(G.t<guide.patrol.until)return;
        guide.patrol=null;
      }
      if(guide.returning){if(moveAlong(guide,202*crewPace('shuai'),dt)){guide.returning=false;guide.face=1;}return;}
      if(Math.hypot(guide.x-HOST_POST.x,guide.y-HOST_POST.y)>12){
        guide.path=findPath(guide,HOST_POST)||[];guide.returning=guide.path.length>0;return;
      }
      if(save.seatMode==='manual'&&!G.closing&&!G.danceRequested){
        G.recruitAt??=G.t+rand(18,29);
        if(G.t>=G.recruitAt&&G.t>=(G.greetAgain||0)&&G.customers.filter(inLine).length<2
          &&G.tables.some(t=>!t.cust&&!t.reserved&&!t.dirty&&!tableHeld(t))){
          G.recruitAt=G.t+rand(28,43);
          G.greetMotion='fan';G.greetSince=G.t;G.greetAgain=G.t+8;
          G.spawnT=Math.min(G.spawnT,rand(4,7));
          if(!G.recruitAnnounced){G.recruitAnnounced=true;G.rep++;float(guide.x,guide.y-108,'人气 +1','#96593f','heart',1.7);}
        }
      }
      guide.patrolAt??=G.t+rand(8,13);
      if(!G.closing&&!G.danceRequested&&G.t>=guide.patrolAt&&G.t>(G.greetSince??-8)+2.3){
        guide.patrolAt=G.t+rand(9,16);
        const path=findPath(guide,pick(HOST_PATROL));
        if(path?.length){guide.patrol={};guide.path=path;}
      }
      return;
    }
    const c=job.cust;
    const expected=job.phase===1?'called':'following';
    if(c.state!==expected||job.table.reserved!==c){releaseSeatGuide(guide,job);return;}
    if(job.phase===1){
      const approach=queueApproach(c);
      if(job.queueIndex!==c.qi){job.queueIndex=c.qi;guide.path=findPath(guide,approach);}
      if(!guide.path){releaseSeatGuide(guide,job,true);return;}
      if(!moveAlong(guide,222*crewPace('shuai'),dt)||!guestNearGuide(guide,c))return;
      const leaderPath=findPath(guide,job.table.spot),guestPath=findPath(c,job.table.spot);
      if(!leaderPath||!guestPath){releaseSeatGuide(guide,job,true);return;}
      guide.path=leaderPath;c.path=guestPath;c.state='following';
      guide.escortAt=G.t;job.phase=2;layoutQueue();return;
    }
    if(!moveAlong(guide,222*crewPace('shuai'),dt)||c.path.length)return;
    doAction(job);releaseSeatGuide(guide,job);
  }
  function moveAlong(e, speed, dt) {
    if (!e.path.length) return true;
    const tgt = e.path[0];
    const dx = tgt.x - e.x, dy = tgt.y - e.y, d = Math.hypot(dx, dy);
    const step = speed * dt;
    if(SUZHOU){
      const last=e.walkDistance||0,advanced=last+Math.min(d,step);
      e.walkDistance=advanced%528;
      const landing=Math.floor(advanced/44);
      if((e===G.waiter||e===G.D)&&!e.roaming&&landing!==Math.floor(last/44))playGameEffect('step'+(landing%2),.16);
    }
    if (d <= step) { e.x = tgt.x; e.y = tgt.y; e.path.shift(); }
    else { e.x += (dx / d) * step; e.y += (dy / d) * step; if (Math.abs(dx) > 2) e.face = dx > 0 ? 1 : -1; e.back = dy < -Math.abs(dx) * 0.6; }
    return !e.path.length;
  }
  const anyCookable = () => (SUZHOU?mains(menuNow()):menuNow()).some(canCook);
  const NONWORKING = new Set(['approach','checkingMenu','enter','queue','called','leaving','linger','browse']);
  const CHEF_NAP = { x: 267, y: 415 };
  const SNACK_SPOT = { x: 195, y: 560 };
  function mischiefHit(m) {
    const p = m.who === 'laoda' ? CHEF_NAP : m.actor;
    return m.who === 'laoda' ? { x: p.x - 66, y: p.y - 62, w: 132, h: 68 }
      : { x: p.x - 43, y: p.y - 100, w: 86, h: 102 };
  }
  function updateMischief(dt, kitchenIdle) {
    const m = G.mischief;
    if (m) {
      if(m.caught&&G.t-m.caught>=.8){G.mischief=null;G.nextCrewBreak=G.t+17;return;}
      if (!m.caught && !m.hint && G.t - m.at >= 7) {
        m.hint = true;
        // 角色保留动作引导，抓包反馈使用惊叹号。
      }
      return;
    }
    if(G.t<(G.nextCrewBreak||0)||G.closing)return;
    const [earliest,deadline]=G.napTimes?.[0]||[Infinity,Infinity];
    const worker=G.staff.find(sf=>sf.id==='laoer'&&!resting(sf.id));
    if(worker?.task?.kind==='sample')return;
    const chefFree=kitchenIdle&&!G.plates.dirty&&!G.waiter.tickets.length;
    G.chefCalm=chefFree?(G.chefCalm||0)+dt:0;
    if(G.t>=earliest&&(G.chefCalm>=4||G.t>=deadline)){
      G.napTimes.shift();G.chefCalm=0;G.mischief={who:'laoda',at:G.t};return;
    }
    if(G.t>=G.snackAt&&worker&&!worker.task&&!worker.hands.length&&!drinkWants().length&&!readyMeals().length){
      const path=findPath(worker,SNACK_SPOT);
      if(path){worker.task={kind:'sample'};worker.path=path;}else G.snackAt=G.t+20;
    }
  }
  function sendClosingQueueHome(soldOut=false) {
    for(const c of G.customers){
      if(!['approach','checkingMenu','enter','queue','browse'].includes(c.state))continue;
      const line=soldOut?'主菜卖完啦，改天再来。':pick(['今天赶不上啦。','改天我早点来。']);
      sayGuest(c,line,'closing',2.7);
      leave(c,false);
    }
  }
  function sellOutShop(){
    G.soldOut=true;
    if(SUZHOU){
      G.danceRequested=false;G.burstGuests=0;
      sendClosingQueueHome(true);
    }
    toast(SUZHOU?'主菜售罄，招待好店里的客人。':'主菜售罄，招待完这几桌就打烊');
  }
  function canSettleShift() {
    return !G.orderOpen&&!G.reviewTaste
      && G.customers.every(c=>c.state==='leaving'&&(c.sayStyle!=='closing'||c.sayT<=0))
      && !G.tables.some(t=>t.cust||t.reserved||t.dirty)
      && G.plates.dirty===0
      && ![G.waiter,...G.staff].some(actor=>actor.hands.some(item=>item.kind==='plate'));
  }
  function update(dt, clockDt=dt) {
    if (!G || G.paused || G.over) return;
    G.ambientTime = (G.ambientTime || 0) + dt;
    if (G.mode === 'day') { G.idle = (G.idle || 0) + dt; updateDay(dt); hud(); return; }
    dt *= G.orderOpen ? 0.5 : 1;
    if (dt <= 0) return;
    const training=Boolean(G.training);
    G.t += SUZHOU ? clockDt : dt;
    if(shiftOnHold())G.tutorialTime+=clockDt;
    const elapsed=shiftElapsed(), w=G.waiter;
    if(SUZHOU&&!G.closing&&elapsed>=G.shiftLength){
      G.closing=true;G.danceRequested=false;
      toast('停止接客。招待完已带位的客人，再收碗洗净。',2800);
    }
    if(G.closing)sendClosingQueueHome();
    if(G.reviewTaste&&G.t>=G.reviewTaste.openAt&&!G.orderOpen){
      openDex(guestNoteTab(G.reviewTaste.id));return;
    }
    G.danceCD = Math.max(0, G.danceCD - dt);
    if(training)updateOpeningTraining();
    else if(G.script&&!G.closing)scriptSpawn();
    if (elapsed < G.shiftLength && !G.soldOut&&!training) {
      G.spawnT -= dt;
      if ((SUZHOU?G.script?.length:G.script)&&!(G.burstGuests>0)) G.spawnT=99;
      if (G.spawnT <= 0) {
        if (!anyCookable()) sellOutShop();
        else {
          const critic=G.critic&&!G.critic.spawned&&G.t>=12;
          const visit = !critic&&G.visit && !G.visit.spawned && G.t >= 15;
          const easter=SUZHOU&&!critic&&!visit&&easterParty();
          const planned=critic?criticParty():visit?{type:'raccoon',size:4,regular:true}:easter;
          const plannedGuest=planned&&spawnCustomer(planned);
          if(plannedGuest&&easter)G.easterToday=true;
          if(plannedGuest&&critic)G.critic.spawned=true;
          if(plannedGuest&&visit)G.visit.spawned=plannedGuest;
          const customer=plannedGuest||spawnCustomer();
          if (SUZHOU && G.burstGuests>0) {
            if(customer){G.burstGuests--;customer.welcomeUntil=G.t+20;}
            G.spawnT=G.burstGuests>0?(customer?rand(1.65,2.65):.8):rand(12,17);
          } else G.spawnT = SUZHOU ? (customer ? Math.max(9,rand(25,31)-Math.min(9,(save.day-2)*1.9)-elapsed/39) : 4) : rand(18, 25) - Math.min(4, G.t / 40);
        }
      }
    }
    if (SUZHOU && CUR_SE === 'winter') updateGardenDoor(dt);
    for (const c of G.customers.slice()) {
      c.bob += dt * 3; if (c.sayT > 0) c.sayT -= dt;
      if(c.state==='approach') {
        if(moveAlong(c,146,dt)){c.state='checkingMenu';c.timer=.85;c.face=1;}
      } else if(c.state==='checkingMenu') {
        c.timer-=dt;if(c.timer<=0)finishEntrance(c);
      } else if (c.state === 'enter') {
        if(moveAlong(c,SUZHOU?146:170,dt)){
          c.state='queue';
          if(hostOnDuty()&&save.seatMode!=='manual')c.hostAt=G.t+rand(4,8);
        }
      }
      else if (c.state === 'browse') { // 门口看菜单 → 说一句 → 走
        c.timer -= dt;
        if(SUZHOU&&c.timer<=0){leave(c,false);continue;}
        if (c.timer <= 0 && !c.say) { c.say = '没有想吃的……下次再来。'; c.sayT = 1.8; c.timer = 1.8; c.face = 1; }
        else if (c.timer <= 0) { G.customers.splice(G.customers.indexOf(c), 1); continue; }
      }
      else if (c.state === 'queue' || c.state === 'called') moveAlong(c, SUZHOU ? 146 : 170, dt);
      else if (c.state === 'following' && SUZHOU) moveAlong(c,210*(G.greeter.seatJob?.cust===c?crewPace('shuai'):1),dt);
      else if (c.state === 'following') {
        const tx = w.x - (w.face || 1) * 56, ty = w.y - 2;
        const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
        if (d > 6) { const st = Math.min(d, 330 * dt); c.x += (dx / d) * st; c.y += (dy / d) * st; c.face = dx > 0 ? 1 : -1; }
      }
      else if (c.state === 'toSeat' && moveAlong(c, SUZHOU ? 165 : 190, dt)) {
        if (SUZHOU) {
          c.seatWait = (c.seatWait || 0) + dt;
          if (c.seatWait < 0.9 && !guestSeatReady(c)) continue;
          c.seatEase = Math.min(1, (c.seatEase || 0) + dt / 0.28);
          if (c.seatEase < 1) continue;
          delete c.seatWait;
          delete c.seatEase;
        }
        if (SUZHOU||c.wantsWater) { c.state='thirsty';if(!SUZHOU)speak(c,'water'); }
        else { c.state = 'reading'; c.timer = SUZHOU ? 4 : 2.5; }
      }
      else if (c.state === 'reading') { c.timer -= dt; if (c.timer <= 0) startOrdering(c); }
      else if (c.state === 'eating') { c.timer -= dt; if (c.timer <= 0 && !dessertAsk(c)) c.state = 'bill'; }
      else if (c.state === 'linger') { c.timer -= dt; if (c.timer <= 0) { finishLeave(c); continue; } }
      else if (c.state === 'leaving') { if (moveAlong(c, SUZHOU ? 176 : 200, dt)) G.customers.splice(G.customers.indexOf(c), 1); continue; }
      const dr = DRAIN[c.state === 'enter' ? 'queue' : c.state];
      if(dr&&!training) { c.hearts -= dr * c.type.pat * (SUZHOU ? 0.63 : 1) * (c.watered ? 0.75 : 1) * (save.luckDay === save.day ? 0.8 : 1) * (SUZHOU && inLine(c) ? waitingComfort(c) * (G.t < (c.welcomeUntil || 0) ? 0.55 : 1) : 1) * dt; if (c.hearts <= 0) { c.hearts = 0; leave(c, true); } }
    }
    if(SUZHOU){updateGuestChat();updateTableAudio();}
    // 厨房：每种炊具一次一道
    const k = G.kitchen;
    const wares=Object.values(k.wares);
    const kitchenIdle=!wares.some(ws=>ws.cur||ws.q.length);
    const hasOrders=party=>party&&wares.some(ws=>ws.cur?.cust===party||ws.q.some(order=>order.cust===party));
    if(SUZHOU){
      updateMischief(dt,kitchenIdle);
      if(!hasOrders(k.cookingParty)){
        k.cookingParty=wares.find(ws=>ws.cur)?.cur.cust||k.rail.find(hasOrders)||wares.find(ws=>ws.q.length)?.q[0].cust;
      }
    }
    const primary=k.cookingParty;
    for (const ws of wares) {
      if (G.mischief?.who === 'laoda') break;
      if (!ws.cur && ws.q.length) {
        const n=SUZHOU?ws.q.findIndex(o=>o.cust===primary):0;
        if(n<0)continue;
        const [order]=ws.q.splice(n,1);
        ws.cur = { ...order, t: 0, cook: SUZHOU ? Math.round(order.cook * 1.6)/crewPace('laoda') : order.cook };
      }
      if (ws.cur) { ws.cur.t += dt; if (ws.cur.t >= ws.cur.cook && (!SUZHOU || ws.cur.cust===primary) && (SUZHOU || k.pass.length < PASS_MAX) && G.plates.clean > 0) { G.plates.clean--; k.pass.push(ws.cur); ws.cur = null; if(!SUZHOU||!hasOrders(primary))sfx.bell(); } }
    }
    // 老大没菜做的时候，顺手去洗碗（慢一点）
    const pl=G.plates;
    const chefFree=!wares.some(ws=>ws.cur||ws.q.length)||SUZHOU&&pl.clean===0&&wares.every(ws=>!ws.cur||ws.cur.t>=ws.cur.cook);
    G.chefWash = chefFree && G.mischief?.who !== 'laoda' && pl.dirty > (washTutorial()?1:0) && (!SUZHOU || (!w.wash && G.t >= (G.washLessonUntil || 0)));
    if (SUZHOU && G.chefWash && !G.chefWashShown) {
      G.chefWashShown = true;
      float(SINK.x + 29, SINK.y - 66, '老大在洗碗', '#677d73', null, 2.4);
    }
    if (G.chefWash) { pl.washT += dt; if (pl.washT >= 2.2/crewPace('laoda')) { pl.washT = 0; pl.dirty--; pl.clean++; } } else if (!G.waiter.wash) pl.washT = 0;
    // 盆盆洗碗：站在洗碗池前，一只一秒
    const ww = G.waiter.wash;
    if (ww) {
      ww.t += dt;
      if (ww.t >= 1) {
        ww.t = 0;
        if(pl.dirty>0){pl.dirty--;pl.clean++;ww.n--;sfx.tap();}
        if(ww.n<=0||pl.dirty<=0){
          const firstWash=washTutorial();
          G.waiter.wash=null;did('wash');
          if(firstWash){G.training.nextAt=G.t+1.5;persist();}
        }
      }
    }
    if(SUZHOU){const target=w.wash||G.chefWash&&pl.dirty>0?1:0;const v=pl.washVisual||0;pl.washVisual=target?Math.min(1,v+dt*4):Math.max(0,v-dt*2.8);}
    // 茶水台：一杯一杯泡
    w.blinkT -= dt; if (w.blinkT < -0.15) w.blinkT = rand(2, 4);
    G.idle = (G.idle || 0) + dt;
    if (SUZHOU && (w.queue.length || w.hands.length || w.tickets.length || G.selected || G.orderOpen)) leaveStroll(w);
    if (w.sinkDrop !== undefined) {
      w.sinkDrop += dt;
      if(w.sinkDrop>=SINK_DROP_TIME){
        const drop=w.sinkDropAct||{kind:'sink'};
        delete w.sinkDrop;delete w.sinkDropAct;doAction(drop);
      }
    } else if (w.manualPath?.length && !w.wash && !w.brew) {
      const pending=w.path; w.path=w.manualPath;
      const done=moveAlong(w,285*SPD(),dt); w.manualPath=done?null:w.path;
      w.path=done&&w.busyAct?findPath(w,targetSpot(w.busyAct))||pending:pending;
    } else if (w.wash) { /* 洗碗中，站着不动 */ } else if (w.brew) {
      w.brew.t += dt;
      if (w.brew.t >= w.brew.need) { const o = w.brew.o; w.brew = null; if (o.cust.state !== 'leaving' && !full()) { w.hands.push(o); did('drink'); sfx.tap(); } else o.cust.members[o.mi].dClaim = null; }
    } else if (w.busyAct) {
      const act = w.busyAct;
      if(SUZHOU&&act.kind==='seat'&&act.phase===1&&act.queueIndex!==act.cust.qi){
        act.queueIndex=act.cust.qi;
        w.path=findPath(w,queueApproach(act.cust))||w.path;
      }
      const arrived=moveAlong(w,(SUZHOU?265:300)*SPD(),dt);
      const meeting=SUZHOU&&act.kind==='seat'&&act.phase===1&&act.cust.state==='called';
      if(arrived&&(!meeting||guestNearGuide(w,act.cust))){
        const a = w.busyAct;
        if (a.kind === 'seat' && a.phase === 1) {
          if (a.cust.state === 'called') {
            const pth = findPath(w, a.table.spot);
            const guestPath = SUZHOU ? findPath(a.cust, a.table.spot) : [];
            if (pth && guestPath) {
              a.cust.state = 'following'; a.phase = 2; layoutQueue(); w.path = pth;
              if (SUZHOU) a.cust.path = guestPath;
              sfx.tap();
            }
            else { noWay('盆盆', a.table.spot); a.cust.state = 'queue'; a.table.reserved = null; w.busyAct = null; w.queue.shift(); layoutQueue(); }
          }
          else { w.busyAct = null; w.queue.shift(); a.table.reserved = null; }
        } else {
          w.busyAct = null; w.queue.shift();
          const dropping=a.kind==='sink'&&w.hands.some(sinkDiscard)||a.kind==='discard'&&w.hands.some(h=>selectedForDiscard(h,a.dishes));
          if(SUZHOU&&dropping){w.face=-1;w.sinkDrop=0;w.sinkDropAct=a;}
          else doAction(a);
        }
      }
    } else if (w.queue.length && !G.orderOpen) {
      const a=w.queue[0];
      const waitingForGuest=a.kind==='table'&&(a.afterGuest&&a.table.cust===a.afterGuest
        ||a.service==='water'&&a.guest&&(a.table.reserved===a.guest||a.table.cust===a.guest&&a.guest.state==='toSeat'));
      if(!waitingForGuest){
        const to=targetSpot(a),pth=findPath(w,to);
        if(pth){w.busyAct=a;w.path=pth;if(a.kind==='seat'&&SUZHOU)a.queueIndex=a.cust.qi;}
        else {
          noWay('盆盆',to);w.queue.shift();
          if(a.kind==='seat'){a.table.reserved=null;if(a.cust.state==='called')a.cust.state='queue';layoutQueue();}
        }
      }
    } else if (SUZHOU && save.day >= 2 && !w.hands.length && !w.tickets.length && !G.selected && !G.orderOpen) stroll(w, SHOP_STROLLS.penpen, dt, 86);
    else w.back = false;
    if (GREY) { const n = gbPlates(); if (GB.plates != null && n !== GB.plates) GB.plateLog.push({ t: Math.round(G.t * 10) / 10, from: GB.plates, to: n, hands: w.hands.map((h) => h.kind + (h.cust ? ':' + h.cust.state : '')), staff: G.staff.map((sf) => sf.hands.map((h) => h.kind + (h.cust ? ':' + h.cust.state : '')).join('+')), pass: G.kitchen.pass.length, dirty: G.plates.dirty, clean: G.plates.clean }); GB.plates = n; }
    if (GREY) { GB.tick = (GB.tick || 0) + dt; if (GB.tick > 0.25) { GB.tick = 0; GB.trail.push(['盆盆', w.x, w.y]); for (const sf of G.staff) GB.trail.push([sf.id, sf.x, sf.y]); for (const c of G.customers) if (['enter', 'queue', 'called', 'following'].includes(c.state)) GB.trail.push(['客人', c.x, c.y]); if (GB.trail.length > 6000) GB.trail.splice(0, 1000); } }
    for (const sf of G.staff) {
      if (G.mischief?.actor === sf) continue;
      if (sf.brew) {
        sf.brew.t += dt*crewPace(sf.id);
        if (sf.brew.t >= sf.brew.need) { const o = sf.brew.o; sf.brew = null;
          if (o.cust.table && o.cust.state !== 'leaving') { sf.hands = [{ kind: 'drink', ...o }]; sf.task = { kind: 'deliverDrink', o }; staffCarry(sf, o.cust.table.spot); } else sf.task = null; }
        continue;
      }
      if (sf.sinkDrop !== undefined) {
        sf.sinkDrop += dt;
        if (sf.sinkDrop >= SINK_DROP_TIME) { delete sf.sinkDrop; staffArrive(sf); }
      } else if (sf.task) {
        if (moveAlong(sf, ((save.sulk || []).includes(sf.id) ? 150 : SUZHOU ? 194 : 230)*crewPace(sf.id), dt)) {
          if (SUZHOU && sf.task.kind === 'toSink') { sf.face = -1; sf.sinkDrop = 0; }
          else staffArrive(sf);
        }
      } else {
        staffThink(sf);
        if (SUZHOU && !sf.task && !sf.hands.length && !resting(sf.id)) stroll(sf, SHOP_STROLLS[sf.id], dt, 80);
      }
      if (sf.task || sf.hands.length) leaveStroll(sf);
    }
    if(SUZHOU&&G.danceRequested&&(shiftElapsed()>G.shiftLength-18||G.soldOut||G.closing))G.danceRequested=false;
    if(SUZHOU&&G.danceRequested&&!hostBusy()){G.danceRequested=false;openDance();}
    if(hostOnDuty()&&!G.paused)updateSeatGuide(dt);
    G.floats = G.floats.filter((f) => (f.t += dt) < (f.life || 1.6));
    if (G.dancer) { G.dancer.t -= dt; if (G.dancer.t <= 0) G.dancer = null; }
    hud();
    if(SUZHOU?G.closing&&canSettleShift():!G.mischief&&(G.script?!G.script.length:G.t>=G.shiftLength||G.soldOut)
      && G.customers.length===0&&!G.orderOpen)endDay();
  }
  function float(x, y, text, col, ico = null, life = 1.6) { G.floats.push({ x, y, text, col, t: 0, ico, life }); }

  // ---------- 绘制 ----------
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function heart(x, y, s, fill) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.3);
    ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
    ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
    ctx.fillStyle = fill; ctx.fill();
  }
  const FONT = '"ZCOOL KuaiLe","PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif';
  let shopLabelSpace=null;
  function label(t, x, y, size, fill, stroke, lw = 4) {
    ctx.font = `${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if(shopLabelSpace&&t){
      const transform=shopLabelSpace.multiply(ctx.getTransform());
      const halfWidth=ctx.measureText(t).width/2+lw,halfHeight=size*.7+lw;
      const px=transform.a*x+transform.c*y+transform.e,py=transform.b*x+transform.d*y+transform.f;
      const w=Math.abs(transform.a)*halfWidth+Math.abs(transform.c)*halfHeight;
      const h=Math.abs(transform.b)*halfWidth+Math.abs(transform.d)*halfHeight;
      G.serviceOverlays.push({x:px-w,y:py-h,w:2*w,h:2*h});
    }
    if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(t, x, y); }
    ctx.fillStyle = fill; ctx.fillText(t, x, y);
  }
  function bubble(x, y, text, opts = {}) {
    ctx.font = `${(opts.size || 20) + 1}px ${FONT}`;
    const w = ctx.measureText(text).width + 24, h = (opts.size || 20) + 16;
    ctx.fillStyle = opts.bg || '#fbf6ec'; ctx.strokeStyle = '#2c2420'; ctx.lineWidth = 2;
    rr(x - w / 2, y - h, w, h, 12); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 7, y - 1); ctx.lineTo(x, y + 9); ctx.lineTo(x + 7, y - 1); ctx.fill();
    ctx.fillStyle = opts.color || '#2c2420'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - h / 2 + 1);
  }
  function bubbleIcon(x, y, ic, text, bg = '#fbf6ec', size = 19) {
    ctx.font = `${size + 1}px ${FONT}`;
    const tw = text ? ctx.measureText(text).width : 0, w = 46 + (text ? tw + 12 : 0), h = 44;
    ctx.fillStyle = bg; ctx.strokeStyle = '#2c2420'; ctx.lineWidth = 2;
    rr(x - w / 2, y - h, w, h, 14); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 7, y - 1); ctx.lineTo(x, y + 9); ctx.lineTo(x + 7, y - 1); ctx.fill();
    const im = icon(ic); if (im.complete) ctx.drawImage(im, x - w / 2 + 6, y - h + 5, 34, 34);
    if (text) { ctx.fillStyle = '#2c2420'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x - w / 2 + 44, y - h / 2 + 1); }
  }
  function bubbleDish(x, y, dish, note) {
    const w = note ? 116 : 80, h = 50;
    ctx.fillStyle = '#fbf6ec'; ctx.strokeStyle = '#2c2420'; ctx.lineWidth = 2;
    rr(x - w / 2, y - h, w, h, 14); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 7, y - 1); ctx.lineTo(x, y + 9); ctx.lineTo(x + 7, y - 1); ctx.fill();
    const img = DISH_IMG[dish];
    if (img && img.complete) ctx.drawImage(img, x - w / 2 + 6, y - h + 6, 57, 38);
    if (note) { ctx.font = `16px ${FONT}`; ctx.fillStyle = '#2c2420'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(note, x + 30, y - h / 2); }
  }
  const ART_ROOM = () => ok(A('room_courtyard'));
  const GARDEN_ART = new Map();
  const GARDEN_ROOM_PAINT = new Set(['kitchen_g068', 'spring_g066', 'winter_g066', 'winter_open_g066', 'counter_g066', 'counter_winter_g066', 'table_small_g066', 'table_large_g066', 'wall_bamboo_g067', 'wall_canal', 'order_spike', 'tea_set_g066', 'tea_bowl', 'tea_bowl_water']);
  function gardenArt(name, extension = 'png') {
    if (!GARDEN_ART.has(name)) {
      const im = new Image();
      const version = (GARDEN_ROOM_PAINT.has(name) || /^yard_/.test(name)) ? LAYOUT?.scene.paintRevision : (/^(g_.+_dressed_|s_)/.test(name) ? SUZHOU_RELEASE : null);
      im.src = 'assets/suzhou/' + name + '.' + extension + (version ? '?v=' + version : '');
      GARDEN_ART.set(name, im);
    }
    return GARDEN_ART.get(name);
  }
  function gardenSprite(name, x, y, width) {
    const revised = /^table_(large|small)$/.test(name) ? name + '_g066' : name;
    const im = gardenArt(revised);
    if (!ok(im)) return false;
    const height = width * im.naturalHeight / im.naturalWidth;
    ctx.drawImage(im, x - width / 2, y - height, width, height);
    return true;
  }
  function doorLine(x) {
    const [[x1, y1], [x2, y2]] = LAYOUT.scene.threshold;
    return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
  }
  function crossesGuestDoor(a,b){
    const from=a.y-doorLine(a.x),to=b.y-doorLine(b.x);
    if((from<0)===(to<0))return true;
    const x=a.x+(b.x-a.x)*from/(from-to);
    const [middleLeft,middleRight]=LAYOUT.scene.guestDoor.throat;
    return x<985 || x>=middleLeft&&x<=middleRight;
  }
  function updateGardenDoor(dt) {
    const crossing = [G.waiter, G.greeter, ...G.customers].some((actor) => actor.path.length
      && actor.x > 1017 && actor.x < 1120 && Math.abs(actor.y - doorLine(actor.x)) < 49);
    if (crossing) G.doorHold = G.t + 0.33;
    const moving = crossing || G.t < (G.doorHold || 0);
    const open = G.doorBlend || 0;
    G.doorBlend = moving ? Math.min(1, open + dt * 6) : Math.max(0, open - dt * 4);
  }


  const SCENERY_TONES = new WeakMap();
  function sceneryTone(image, yard = false) {
    if (!SCENERY_TONES.has(image)) {
      const surface = document.createElement('canvas');
      surface.width = image.naturalWidth; surface.height = image.naturalHeight;
      const layer = surface.getContext('2d');
      layer.filter = yard ? 'saturate(0.81) contrast(0.93) brightness(1.03)' : 'saturate(0.73) contrast(0.93) brightness(1.035)';
      layer.drawImage(image, 0, 0);
      const doorArt = image.src.match(/\b(spring|winter|winter_open)_g066\.jpg/);
      if (doorArt) alignDoorBase(layer, image, doorArt[1]);
      SCENERY_TONES.set(image, surface);
    }
    return SCENERY_TONES.get(image);
  }
  // 木材与石板交界的原图坐标。这条画线不参与人物寻路。
  const DOOR_ART_FEET = {
    spring: [[1438,478],[1470,495],[1510,517],[1550,537],[1590,559],[1627,578],[1640,579],[1655,583],[1670,593],[1685,602],[1703,608],[1740,620],[1780,634],[1813,648]],
    winter: [[1438,480],[1470,496],[1510,515],[1550,535],[1590,556],[1627,576],[1655,588],[1685,603],[1703,606],[1740,618],[1780,632],[1813,643]],
    winter_open: [[1438,478],[1470,495],[1510,517],[1550,538],[1590,559],[1627,579],[1655,592],[1685,601],[1703,603],[1740,617],[1780,632],[1813,644]],
  };
  function alignDoorBase(layer, image, state) {
    const feet = DOOR_ART_FEET[state];
    let segment = 0;
    for (let x = feet[0][0]; x < image.naturalWidth; x++) {
      while (x >= feet[segment + 1][0]) segment++;
      const [[x0, y0], [x1, y1]] = [feet[segment], feet[segment + 1]];
      const oldFoot = y0 + (y1 - y0) * (x - x0) / (x1 - x0);
      const straight = 478 + (x - 1438) * (200 / 375);
      const inlet = Math.min(1, (x - feet[0][0]) / 14);
      const foot = oldFoot + (straight - oldFoot) * inlet;
      const start = oldFoot - 85, end = oldFoot + 98;
      // 只移动紧邻交界的像素。门柱的 X 坐标、上方木纹和远处石板保持原位。
      layer.drawImage(image, x, start, 1, oldFoot - start, x, start, 1, foot - start);
      layer.drawImage(image, x, oldFoot, 1, end - oldFoot, x, foot, 1, end - foot);
    }
  }
  function drawGardenRoom(decor = save.decor) {
    const winter = CUR_SE === 'winter', room = gardenArt(winter ? 'winter_g066' : 'spring_g066', 'jpg');
    if (!ok(room)) return;
    const { height } = LAYOUT.scene;
    ctx.drawImage(sceneryTone(room), 0, 0, W, height);
    const patch = LAYOUT.scene.windowSource;
    const wx = W / LAYOUT.source.w, wy = height / LAYOUT.source.h;
    const [px, py, pw, ph] = patch;
    if (CUR_SE === 'summer' || CUR_SE === 'autumn') {
      const view = gardenArt('window_' + CUR_SE);
      if (ok(view)) ctx.drawImage(sceneryTone(view), px * wx, py * wy, pw * wx, ph * wy);
    }
    if (winter) {
      const open = gardenArt('winter_open_g066', 'jpg');
      if (G.doorBlend && ok(open)) {
        const [x, y, w, h] = LAYOUT.scene.doorPatch;
        const sx = open.naturalWidth / W, sy = open.naturalHeight / height;
        ctx.save();
        ctx.globalAlpha = G.doorBlend;
        ctx.drawImage(sceneryTone(open), x * sx, y * sy, w * sx, h * sy, x, y, w, h);
        ctx.restore();
      }
    }
    drawWallArt('left', decor); drawWallArt('right', decor);
    const light=gardenLight();
    drawCourtyardNight(light.night,winter);
    const curtain = decor.curtain || CUR_SE;
    if (curtain !== 'winter') {
      const cloth = gardenArt('curtain_' + curtain);
      if (ok(cloth)) ctx.drawImage(cloth, 1459 * W / 1813, 55 * height / 868, 142 * W / 1813, 110 * height / 868);
    }
    paintGardenAmbient(ctx,W,height,light);
    drawKitchenPlane();
    drawGardenWindowFx(px*wx,py*wy,pw*wx,ph*wy,winter,light.night);
    drawLitLanterns(Math.max(light.night,light.dusk*.30));
  }
  const ART_B = () => !GREY && ok(A('room_b')); // D-018：B 绘本水彩背景（2136×1024，两侧延伸，窗洞透明）
  // 试验（主人 11/26「餐厅太黄太花哨，人看不清」）：背景留白 / 换冷淡色两种方案对比，DBG.bg = 'wash' | 'cool'
  const BGT = {};
  const treated = (k, im) => { const mode = DBG.bg; if (!mode) return im; const key = k + ':' + mode; if (BGT[key]) return BGT[key];
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d');
    if (mode === 'cool') x.filter = 'saturate(0.45) brightness(1.05) contrast(0.92)';
    x.drawImage(im, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'source-atop';
    x.fillStyle = mode === 'wash' ? 'rgba(251,248,241,0.5)' : 'rgba(226,233,238,0.22)'; x.fillRect(0, 0, c.width, c.height);
    return (BGT[key] = c); };
  const drawLayer = (k) => { const im = A(k), m = ART[k]; if (ok(im) && m) ctx.drawImage(treated(k, im), m.x, m.y, m.w, m.h); };
  function drawRoom() {
    if (SUZHOU) { drawGardenRoom(); return; }
    if (ART_B()) { // 窗外四季 → 飘落物 → B 背景（窗洞透明）
      const v = A('view_' + CUR_SE); if (ok(v)) ctx.drawImage(treated('view_' + CUR_SE, v), WIN.x, WIN.y, WIN.w, WIN.h);
      drawWindowFx(); drawLayer('room_b'); return;
    }
    if (!ART_ROOM()) { // 美术还没加载：先画旧的
      if (ROOM.complete) ctx.drawImage(ROOM, 0, 0, W, H); else { ctx.fillStyle = '#efe3cc'; ctx.fillRect(0, 0, W, H); }
      return;
    }
    // 窗外（四季）→ 窗外飘落物 → 抠掉品红的店内底图
    const v = A('view_' + CUR_SE); if (ok(v)) ctx.drawImage(v, WIN.x, WIN.y, WIN.w, WIN.h);
    drawWindowFx();
    ctx.drawImage(A('room_courtyard'), 0, 0, W, H);
    // 墙上：四季挂饰、蒜辫；窗台：四季插花、小盆栽
    spr(CUR_SE + '_hanging', 662, 26, 52, { top: true });
    spr('d_garlic', 240, 28, 36, { top: true });
    spr(CUR_SE + '_vase', 440, 262, 40);
    spr('d_pilea', 896, 262, 44);
  }
  // 窗外飘落：春桃花瓣、夏蝴蝶、秋枫叶、冬雪
  const MENU_INK = '"Penpen Menu Ink","Kaiti SC",KaiTi,serif';

  const WALL_FRAMES = new WeakMap();
  const WALL_ART_INSETS = {
    bamboo: { left: 37, right: 161, top: [134, 148], bottom: [484, 452] },
    canal: { left: 10, right: 150, top: [36, 15], bottom: [157, 164] },
  };
  function drawWallArt(side, decor = save.decor) {
    const id = decor[side === 'left' ? 'wallLeft' : 'wallRight'];
    const mount = LAYOUT.scene.wallArt[side];
    if (!id || !mount) return;
    const { x, y, w, h } = mount;
    const native = side === 'left' ? 'bamboo' : 'canal';
    if (id === native) {
      const art = gardenArt(id === 'bamboo' ? 'wall_bamboo_g067' : 'wall_canal');
      if (ok(art)) {
        const fit = Math.min(w / art.naturalWidth, h / art.naturalHeight);
        const aw = art.naturalWidth * fit, ah = art.naturalHeight * fit;
        ctx.drawImage(art, x + (w - aw) / 2, y + (h - ah) / 2, aw, ah);
      }
      return;
    }
    const art = id === 'bamboo' ? gardenArt('wall_bamboo_g067') : id === 'canal' ? gardenArt('wall_canal') : wallPhoto(id);
    if (!ok(art)) return;
    const insetArt = WALL_ART_INSETS[id];
    const naturalWidth = insetArt ? insetArt.right - insetArt.left : art.naturalWidth;
    const naturalHeight = insetArt ? (insetArt.bottom[0] + insetArt.bottom[1] - insetArt.top[0] - insetArt.top[1]) / 2 : art.naturalHeight;
    const width = w - 8, height = Math.min(h - 13, width * naturalHeight / naturalWidth + 12);
    let frame = WALL_FRAMES.get(art);
    if (!frame) {
      frame = document.createElement('canvas');
      const frameWidth = 220;
      frame.width = frameWidth;
      frame.height = Math.min(510, Math.round(frameWidth * naturalHeight / naturalWidth + 31));
      const p = frame.getContext('2d');
      p.fillStyle = '#705039'; p.fillRect(0, 0, frame.width, frame.height);
      p.fillStyle = '#f4e3c9'; p.fillRect(9, 9, frame.width - 18, frame.height - 18);
      const inset = 14, ratio = Math.min((frame.width - inset * 2) / naturalWidth, (frame.height - inset * 2) / naturalHeight);
      const iw = Math.round(naturalWidth * ratio), ih = Math.round(naturalHeight * ratio);
      const imageLeft = (frame.width - iw) / 2, imageTop = (frame.height - ih) / 2;
      if (insetArt) { // 旧画已带原墙透视，换墙时先取画芯，再按新墙的方向挂上。
        const cropY = (edge, u) => edge[0] + (edge[1] - edge[0]) * u;
        for (let i = 0; i < iw; i++) {
          const u = (i + 0.5) / iw, y = cropY(insetArt.top, u);
          p.drawImage(art, insetArt.left + i * naturalWidth / iw, y, naturalWidth / iw, cropY(insetArt.bottom, u) - y,
            imageLeft + i, imageTop, 1, ih);
        }
      } else p.drawImage(art, imageLeft, imageTop, iw, ih);
      WALL_FRAMES.set(art, frame);
    }
    // 保持两条竖边直立，上下边都沿这面墙的消失方向收束。
    const slope = side === 'left' ? 1 : -1, riseTop = Math.min(9, height * 0.13), riseBottom = Math.min(11, height * 0.16);
    const start = (u) => (slope > 0 ? u : 1 - u) * riseTop;
    const end = (u) => height - (slope > 0 ? u : 1 - u) * riseBottom;
    const top = y + (h - height) / 2, left = x + 4;
    ctx.save();
    ctx.fillStyle = '#4b352426';
    ctx.beginPath(); ctx.moveTo(left + 2, top + start(0) + 3);
    ctx.lineTo(left + width + 2, top + start(1) + 3);
    ctx.lineTo(left + width + 2, top + end(1) + 4); ctx.lineTo(left + 2, top + end(0) + 4);
    ctx.closePath(); ctx.fill();
    const bands = Math.ceil(width * 1.3), dx = width / bands;
    for (let i = 0; i < bands; i++) {
      const u = (i + 0.5) / bands, offset = start(u);
      ctx.drawImage(frame, i * frame.width / bands, 0, frame.width / bands, frame.height,
        left + i * dx, top + offset, dx + (i < bands - 1 ? 0.35 : 0), end(u) - offset);
    }
    ctx.restore();
  }
  const WALL_PHOTOS = new Map();
  function wallPhoto(id) {
    if(id!=='family'&&WALL_PHOTOS.has(id))return WALL_PHOTOS.get(id);
    const key = id.split(':');
    const src = id === 'family' ? save.familyPicture?.src||'assets/suzhou/family_photo.jpg' : id === 'paint:huizhou' ? 'assets/suzhou/wall_huizhou.jpg' : pcURL(key[1], +key[2]);
    if (!src) return null;
    const cached=WALL_PHOTOS.get(id);
    if(cached?.getAttribute('src')===src)return cached;
    const image = new Image(); image.src = src;
    WALL_PHOTOS.set(id, image);
    return image;
  }
  function drawWallMenu() {
    const [nearTop, farTop, nearFoot, farFoot] = LI.menurack.paper;
    const width = farTop[0] - nearTop[0];
    const between = (a, b, p) => a + (b - a) * p;
    const row = (v) => {
      const near = between(nearTop[1], nearFoot[1], v), far = between(farTop[1], farFoot[1], v);
      ctx.translate(nearTop[0], near);
      ctx.transform(1, (far - near) / width, 0, 1, 0, 0);
    };
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(nearTop[0] + 2, nearTop[1] + 2);
    ctx.lineTo(farTop[0] + 2, farTop[1] + 2);
    ctx.lineTo(farFoot[0] + 3, farFoot[1] + 3);
    ctx.lineTo(nearFoot[0] + 2, nearFoot[1] + 3); ctx.closePath();
    ctx.fillStyle = '#6f482b24'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(...nearTop); ctx.lineTo(...farTop);
    ctx.lineTo(...farFoot); ctx.lineTo(...nearFoot); ctx.closePath();
    const paper = ctx.createLinearGradient(nearTop[0], nearTop[1], farTop[0], farFoot[1]);
    paper.addColorStop(0, '#f6e7c9'); paper.addColorStop(0.48, '#efe0bf'); paper.addColorStop(1, '#e2c7a4');
    ctx.fillStyle = paper; ctx.fill();
    ctx.strokeStyle = '#a88058'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.lineCap = 'round';
    const nail = [nearTop[0] + width * 0.49, nearTop[1] - 18];
    ctx.strokeStyle = '#8b673e'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(...nearTop); ctx.lineTo(...nail); ctx.lineTo(...farTop); ctx.stroke();
    ctx.fillStyle = '#765133'; ctx.beginPath(); ctx.arc(...nail, 1.9, 0, Math.PI * 2); ctx.fill();
    for (const [a, b] of [[nearTop, farTop], [nearFoot, farFoot]]) {
      ctx.save(); ctx.translate(a[0], a[1]);
      ctx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      ctx.beginPath(); ctx.moveTo(-2.1, 0); ctx.lineTo(length + 2.1, 0);
      ctx.lineWidth = 5.2; ctx.strokeStyle = '#936145'; ctx.stroke();
      ctx.translate(0, -1.05); ctx.lineWidth = 1.5; ctx.strokeStyle = '#d8ae76'; ctx.stroke();
      ctx.fillStyle = '#81553a';
      for (const x of [-2.2, length + 2.2]) { ctx.beginPath(); ctx.arc(x, 0.6, 3.1, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.save(); row(0.126);
    ctx.font = '21px ' + MENU_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const titleInk = ctx.createLinearGradient(width * 0.14, -6, width * 0.85, 6);
    titleInk.addColorStop(0, '#42302a'); titleInk.addColorStop(0.55, '#735a47'); titleInk.addColorStop(1, '#433128');
    ctx.fillStyle = titleInk; ctx.fillText('今日食单', width / 2, 0, width - 8); ctx.restore();
    for (const [i, key] of menuNow().entries()) {
      const dish = DISH[key], art = DISH_IMG[key];
      ctx.save(); row(0.308 + i * 0.174);
      const soldOut = stockOf(dish.ing)<=0;
      if (ok(art)) ctx.drawImage(art, 4, -7, 18, 15);
      ctx.font = '15px ' + MENU_INK; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const ink = ctx.createLinearGradient(39, -7, width - 5, 8);
      ink.addColorStop(0, '#51382a'); ink.addColorStop(0.52, '#82654f'); ink.addColorStop(1, '#4b352b');
      ctx.fillStyle=ink;ctx.fillText(dish.n,24,0,width-27);
      if(soldOut){ctx.strokeStyle='#a45649';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(23,1);ctx.lineTo(25+Math.min(ctx.measureText(dish.n).width,width-27),0);ctx.stroke();}
      ctx.restore();
    }
    ctx.restore();
  }
  function drawMenuRack() {
    if (SUZHOU) { drawWallMenu(); return; }
    const list = menuNow(), n = Math.max(1, list.length), rows = Math.ceil(n / 2), x0 = RACK.x, top = RACK.y, t = performance.now() / 1000;
    const tw = 27, th = Math.min(84, (150 - (rows - 1) * 5) / rows), fs = rows <= 2 ? 15 : 12;
    ctx.save();
    ctx.strokeStyle = '#5a3b28'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x0 - 26, top + 2); ctx.lineTo(x0, top - 10); ctx.lineTo(x0 + 26, top + 2); ctx.stroke();
    ctx.fillStyle = '#5a3b28'; ctx.beginPath(); ctx.arc(x0, top - 10, 2.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a5636'; ctx.strokeStyle = '#4a3020'; rr(x0 - 31, top, 62, 15, 3); ctx.fill(); ctx.stroke();
    label('今日菜单', x0, top + 8, 11, '#f3e3c0');
    list.forEach((dk, i) => {
      const d = DISH[dk], out = stockOf(d.ing) <= 0, hot = trendOf(dk) === 'hot', row = Math.floor(i / 2);
      const cx = n % 2 && i === n - 1 ? x0 : x0 + (i % 2 ? 1 : -1) * (tw / 2 + 2), ty = top + 19 + row * (th + 5);
      const name = d.n.replace('黄土高原', ''), shown = rows <= 2 || name.length <= 3 ? name : name.slice(0, 2);
      ctx.save(); ctx.translate(cx, ty); ctx.rotate(Math.sin(t * 1.1 + i * 1.7) * 0.02);
      ctx.fillStyle = out ? '#d6cdc0' : '#f1dfbb'; ctx.strokeStyle = '#6b4a30'; ctx.lineWidth = 1.5; rr(-tw / 2, 0, tw, th, 3); ctx.fill(); ctx.stroke();
      ctx.font = `bold ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = out ? '#9a8f82' : '#33241a';
      const step = Math.min(fs + 1, (th - 22) / shown.length);
      [...shown].forEach((ch, j) => ctx.fillText(ch, 0, 4 + step / 2 + j * step));
      ctx.fillStyle = out ? '#b0a596' : '#b8402e'; rr(-tw / 2 + 3, th - 16, tw - 6, 13, 3); ctx.fill();
      ctx.font = `bold 10px ${FONT}`; ctx.fillStyle = '#fff6e8'; ctx.fillText(d.price, 0, th - 9);
      if (hot && !out) { ctx.fillStyle = '#d9453a'; ctx.beginPath(); ctx.arc(tw / 2 - 1, 2, 7, 0, 7); ctx.fill(); ctx.font = `bold 9px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText('热', tw / 2 - 1, 2.5); }
      if (out) { ctx.rotate(-0.35); ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 1.6; rr(-14, th / 2 - 8, 28, 15, 2); ctx.stroke(); ctx.font = `bold 10px ${FONT}`; ctx.fillStyle = '#c0392b'; ctx.fillText('售完', 0, th / 2); }
      ctx.restore();
    });
    ctx.restore();
  }
  // 饮品小图（选饮品、开局卡片用）
  function cupSVG(k) {
    const d = k === 'water' ? { col: '#cfe6f2', cup: 'glass' } : DRINKS[k], ink = '#2c2420';
    const body = d.cup === 'glass' ? `<path d="M17 8 L43 8 L39 52 L21 52 Z" fill="#eef5f7" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="M19.5 22 L40.5 22 L38.6 50 L21.4 50 Z" fill="${d.col}"/>`
      : d.cup === 'bowl' ? `<path d="M7 24 Q9 52 30 52 Q51 52 53 24 Z" fill="#f6f1e6" stroke="${ink}" stroke-width="2.4"/><ellipse cx="30" cy="24" rx="23" ry="6" fill="${d.col}" stroke="${ink}" stroke-width="2"/><path d="M11 36 H49" stroke="#7fa9c9" stroke-width="2.4"/>`
        : `<path d="M11 22 Q13 52 30 52 Q47 52 49 22 Z" fill="#f6f1e6" stroke="${ink}" stroke-width="2.4"/><ellipse cx="30" cy="22" rx="19" ry="5" fill="${d.col}" stroke="${ink}" stroke-width="2"/><path d="M24 14 q-4 -5 0 -10 M35 14 q-4 -5 0 -10" stroke="#b9a68c" stroke-width="2" fill="none"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="120" height="120">${body}</svg>`;
  }
  const cupArt=(k)=>k==='jasmine'||k==='puer'?'ing':'prop';
  const cupURL=(k)=>SUZHOU?gardenCupArt(k).src:URLS['c'+k]||(URLS['c'+k]=dataURL(cupSVG(k)));
  // ---------- 菜地面板：3×3 九格，先选种子再点空地 ----------
  const PLOT = { i: 0, seed: null, msg: '' };
  const cropURL = (k, r) => SUZHOU && CROP_IMG[k+Number(r)] ? CROP_IMG[k+Number(r)].src : URLS['cr' + k + r] || (URLS['cr' + k + r] = dataURL(cropSVG(k, r)));
  function openPlot(i) {
    G.paused = true; PLOT.i = i; PLOT.msg = '';
    const phase=farmPhase();
    PLOT.lesson=phase==='plant'&&save.day===1?phase:null;PLOT.seedChosen=false;
    if(PLOT.lesson&&!plotSowingPaid(i)&&G.D.energy<=0&&plotEmpty(i)){
      G.D.energy=1;save.energyDay=save.day;save.energy=1;persist();
    }
    if (!(save.seeds[PLOT.seed] > 0)) PLOT.seed = prog().seeds.find((k) => save.seeds[k] > 0) || null;
    renderPlot(); $('#plot').classList.add('show'); sfx.tap();
  }
  function plantCell(j) {
    const f = save.farm[PLOT.i], k = PLOT.seed;
    if (f.cells[j] || !k || !(save.seeds[k] > 0)) return false;
    if(PLOT.lesson&&(!['plant','replant'].includes(PLOT.lesson)||farmPhase()!==PLOT.lesson||!PLOT.seedChosen))return false;
    if(SUZHOU&&!plotSowingPaid(PLOT.i)){
      if(!spend())return false;
      f.sownEnergyDay=save.day;
    }
    save.seeds[k]--; f.cells[j] = { k, ready: save.day + 1 }; did('plant');
    if(farmPhase()==='replant'){
      save.farmLessonReplanted=(save.farmLessonReplanted||0)+1;
      if(save.farmLessonReplanted>=3||!plotEmpty(PLOT.i)||!prog().seeds.some(key=>save.seeds[key]>0))setFarmPhase('done');
    }
    if (farmPhase() === 'plant') {
      save.farmLessonSown = (save.farmLessonSown || 0) + 1;
      if (save.farmLessonSown >= 3) setFarmPhase('wait');
    }
    if (!(save.seeds[k] > 0)) PLOT.seed = prog().seeds.find((x) => save.seeds[x] > 0) || null;
    return true;
  }
  function renderPlot() {
    const f = save.farm[PLOT.i], ripeN = f.cells.filter(cellRipe).length, emptyN = f.cells.filter((c) => !c).length;
    $('#plot-no').textContent = `第 ${PLOT.i + 1} 块`;
    const planting=PLOT.lesson==='plant'||PLOT.lesson==='replant';
    const harvesting=PLOT.lesson==='harvest'||PLOT.lesson==='harvest-three';
    const finished=Boolean(PLOT.lesson&&farmPhase()!==PLOT.lesson);
    const canSow=!SUZHOU||plotSowingPaid(PLOT.i)||G.D.energy>0;
    const canPlant=canSow&&(!PLOT.lesson||planting&&!finished&&PLOT.seedChosen);
    const costHint=!SUZHOU?'':plotSowingPaid(PLOT.i)?'这畦今天可免费补种。':canSow?'这一畦首次播种用 1 点体力。':'体力已用完，明天再种这畦。';
    $('#plot-grid').innerHTML = f.cells.map((c, j) => {
      if (!c) return `<button class="pc empty" data-j="${j}" ${canPlant?'':'disabled'}>${PLOT.seed ? `<img class="ghost" alt="" src="${ingURL(PLOT.seed)}">` : ''}</button>`;
      const r = cellRipe(c);
      return `<button class="pc ${r ? 'ripe' : 'grow'}" data-j="${j}"><img alt="" src="${cropURL(c.k, r)}"><small>${r ? ING[c.k].n + ' 熟了' : '明天熟'}</small></button>`;
    }).join('');
    $('#plot-seeds').innerHTML = prog().seeds.map((k) => `<button class="sd ${PLOT.seed === k ? 'on' : ''}" data-k="${k}" ${save.seeds[k] > 0&&(!PLOT.lesson||planting&&!finished&&(PLOT.lesson!=='plant'||!save.dayOneSeed||k===save.dayOneSeed)) ? '' : 'disabled'}><img alt="" src="${ingURL(k)}"><b>${ING[k].n}种子</b><i>×${save.seeds[k] || 0}</i></button>`).join('');
    const hb = $('#plot-harvest'), fb = $('#plot-fill');
    const done=$('#plot-ok');done.disabled=Boolean(PLOT.lesson&&!finished);
    hb.disabled = !ripeN||Boolean(PLOT.lesson&&(!harvesting||finished)); hb.textContent = ripeN ? `收菜 ${ripeN} 格（用 1 体力）` : '还没熟';
    fb.hidden=Boolean(PLOT.lesson);
    fb.disabled = !emptyN || !PLOT.seed||!canSow||Boolean(PLOT.lesson); fb.textContent = PLOT.seed && emptyN ? `空地全种${ING[PLOT.seed].n}` : '种满';
    const firstSowingDone=SUZHOU&&save.day===1&&farmPhase()==='wait'&&PLOT.i===0;
    $('#plot-tip').textContent = farmPhase() === 'plant' ? (ING[save.dayOneSeed||PLOT.seed]?.n||'种子')+'已种 '+(save.farmLessonSown||0) + ' / 3，明早一起收。' : firstSowingDone?'三格都种下了，明早来收。':PLOT.msg || (ripeN ? '熟了！点「收菜」一起收' : emptyN && PLOT.seed ? '先选种子，再点空地种下。'+costHint : emptyN ? '没有种子了，去早市买' : '都种上了，明天来收');
    if(PLOT.lesson&&!finished&&planting){
      const count=PLOT.lesson==='plant'?save.farmLessonSown||0:save.farmLessonReplanted||0;
      $('#plot-tip').textContent=!PLOT.seedChosen?'先选种子，明早成熟。'+costHint:'点空地播种 · '+count+' / 3。'+costHint;
    }
    $('#plot-grid').querySelectorAll('.pc').forEach((b) => { b.onclick = () => {
      if(b.disabled)return;
      const c = f.cells[+b.dataset.j]; PLOT.msg = '';
      if (!c) { if (plantCell(+b.dataset.j)) { persist();sfx.tap(); } else PLOT.msg = '没有种子了，去早市买'; }
      else if (cellRipe(c)&&!hb.disabled) return plotHarvest();
      else PLOT.msg = `${ING[c.k].n}明天才熟`;
      renderPlot();
    }; });
    $('#plot-seeds').querySelectorAll('.sd').forEach((b) => { b.onclick = () => { PLOT.seed = b.dataset.k; PLOT.seedChosen=true;PLOT.msg = ''; sfx.tap(); renderPlot(); }; });
  }
  function plotHarvest() {
    if($('#plot-harvest').disabled)return;
    if ((G.D.energy > 0 || farmPhase() !== 'harvest') && !spend()) { PLOT.msg = '今天没体力了'; return renderPlot(); }
    const g = harvestPlot(PLOT.i), point = YARD ? yardPlace('plot', PLOT.i).sign : { x: WMAP.farm.plots[PLOT.i][0], y: WMAP.farm.plots[PLOT.i][1] };
    const { x, y } = point;
    PLOT.msg = '收了 ' + Object.keys(g).map((k) => `${ING[k].n}×${g[k]}`).join('、');
    Object.keys(g).forEach((k, n) => float(x, y - 60 - n * 30, `${ING[k].n} +${g[k]}`, '#3f7a34'));
    sfx.ding(); did('harvest'); updateFarmLesson(); persist(); renderPlot();
  }
  $('#plot-harvest').addEventListener('click', plotHarvest);
  $('#plot-fill').addEventListener('click', () => {
    if($('#plot-fill').disabled)return;
    const limit=save.seeds[PLOT.seed]||0;
    let count=0;
    save.farm[PLOT.i].cells.forEach((cell,i)=>{if(!cell&&count<limit&&plantCell(i))count++;});
    PLOT.msg=count?`种下 ${count} 格。`:'';
    if(count){persist();sfx.ding();}
    renderPlot();
  });
  $('#plot-ok').addEventListener('click', () => { $('#plot').classList.remove('show'); did('plotok'); persist(); if (G) G.paused = false; });
  // 多个按钮的选择框（比如种什么）
  function choose(title, opts) {
    return new Promise((resolve) => {
      const box = $('#choose'); box.querySelector('h3').textContent = title;
      box.querySelector('.opts').innerHTML = opts.map((o) => `<button data-v="${o.v}"><img alt="" src="${o.img}"><b>${o.t}</b></button>`).join('');
      const done = (v) => { box.classList.remove('show'); resolve(v); };
      box.querySelectorAll('.opts button').forEach((b) => { b.onclick = () => done(b.dataset.v); });
      box.querySelector('.no').onclick = () => done(null);
      box.classList.add('show');
    });
  }
  function openRack() {
    if (!G) return;
    G.paused = true; sfx.tap();
    $('#rack-list').innerHTML = menuNow().map((dk) => { const d = DISH[dk], left = stockOf(d.ing);
      return `<div class="rrow ${left ? '' : 'out'}"><img alt="" src="${dishURL(dk)}"><b class="${SUZHOU ? 'wall-menu-name' : ''}">${d.n}</b><span class="rt">${d.tags.map((x) => tagTiny(x)).join('')}</span><span class="rp">¥${d.price}</span><span class="rl">${left ? `还能做 ${left} 份` : '卖完了'}</span></div>`; }).join('');
    show('rack');
  }
  let gardenFx = null;
  function drawGardenWindowFx(x,y,width,height,winter,night=0) {
    const mask = gardenArt('window_mask');
    if (!winter && !ok(mask)) return;
    if (!gardenFx) {
      gardenFx = document.createElement('canvas');
      gardenFx.width = Math.ceil(width);
      gardenFx.height = Math.ceil(height);
    }
    const paint = gardenFx.getContext('2d');
    const w = gardenFx.width, h = gardenFx.height;
    paint.clearRect(0, 0, w, h);
    paint.save();
    if (winter) {
      paint.beginPath();
      for (const [start, end] of [[16, 205], [228, 407], [435, 611], [638, 806]]) {
        paint.rect(start * w / 830, 61 * h / 266, (end - start) * w / 830, 179 * h / 266);
      }
      paint.clip();
    }
    drawSeasonalNight(paint,w,h,night);
    if(night<.98){
      paint.save();paint.globalAlpha=1-night*.96;
      drawWindowFx({x:0,y:0,w,h},paint);paint.restore();
    }
    if (!winter) {
      paint.globalCompositeOperation = 'destination-in';
      paint.drawImage(mask, 0, 0, w, h);
    }
    paint.restore();
    ctx.drawImage(gardenFx, x, y, width, height);
  }
  function drawWindowFx(win = WIN, paint = ctx) {
    const t = performance.now() / 1000, se = CUR_SE;
    paint.save(); paint.beginPath(); paint.rect(win.x, win.y, win.w, win.h); paint.clip();
    for (let i = 0; i < 18; i++) {
      const sp = 0.25 + (i % 5) * 0.05, ph = (i * 0.137 + t * sp / 6) % 1;
      const x = win.x + ((i * 97 + t * (se === 'summer' ? 30 : 14) * (1 + i % 3)) % (win.w + 40)) - 20;
      const y = se === 'summer' ? win.y + 60 + ((i * 41) % 120) + Math.sin(t * 2 + i) * 14 : win.y + ph * (win.h + 20) - 10;
      paint.save(); paint.translate(x, y); paint.rotate(t * (1 + i % 3) + i);
      if (se === 'spring') { paint.fillStyle = '#f6c3cf'; paint.beginPath(); paint.ellipse(0, 0, 5, 3, 0, 0, 7); paint.fill(); }
      else if (se === 'autumn') { paint.fillStyle = ['#c4602f', '#d98c3a', '#b8452a'][i % 3]; paint.scale(Math.cos(t * 3 + i), 1); paint.beginPath(); paint.moveTo(0, -6); paint.lineTo(5, 0); paint.lineTo(0, 6); paint.lineTo(-5, 0); paint.fill(); }
      else if (se === 'winter') { paint.fillStyle = '#ffffff'; paint.globalAlpha = 0.85; paint.beginPath(); paint.arc(0, 0, 2.4 + (i % 3), 0, 7); paint.fill(); }
      else if (i < 4) { paint.rotate(-(t * (1 + i % 3) + i)); const f = Math.abs(Math.sin(t * 9 + i)); paint.fillStyle = ['#f2e6a8', '#f3f0f6', '#cfe2f0', '#f6d0a0'][i]; paint.beginPath(); paint.ellipse(-3, 0, 4 * f + 1, 3, -0.4, 0, 7); paint.ellipse(3, 0, 4 * f + 1, 3, 0.4, 0, 7); paint.fill(); }
      paint.restore();
    }
    paint.restore();
  }
  const IDLE_BEATS = {
    laoda: { start: 1.1, gap: 6.2, duration: 0.74, sway: 0.020 },
    laoer: { start: 1.7, gap: 6.8, duration: 0.88, sway: 0.024 },
    penpen: { start: 0.8, gap: 4.8, duration: 0.37, sway: 0.011 },
    mimi: { start: 2.3, gap: 7.4, duration: 0.95, sway: 0.024 },
    shuai: { start: 2.8, gap: 7.8, duration: 1.16, sway: 0.017 },
  };
  function crewIdle(id, active, gesture = active) {
    if (!SUZHOU) return null;
    const beats = G.crewIdleSince || (G.crewIdleSince = {});
    const tap=G.crewTaps?.[id]-(G.ambientTime||0);
    if(tap>0)return {pose:id==='penpen'?(tap>.48?'greet':'smile'):true,lean:Math.sin(tap*12)*.045,stretch:1+Math.sin(tap*12)*.025};
    if (!active) { delete beats[id]; return null; }
    const clock = G.ambientTime || 0, spec = IDLE_BEATS[id];
    beats[id] ??= clock;
    const elapsed = clock - beats[id], phase = elapsed - spec.start;
    if(id==='laoda')return chefIdleGesture(clock,elapsed);
    return {
      pose:id==='penpen'&&G.penpenSmileUntil>clock?'smile':gesture&&phase>=0&&phase%spec.gap<spec.duration?(id==='penpen'?'blink':true):false,
      lean: Math.sin(elapsed * 1.8) * spec.sway,
      stretch: 1 + 0.017 * Math.sin(elapsed * 2.5),
    };
  }

  function chefIdleGesture(clock,elapsed){
    const rest={pose:false,lean:.012*Math.sin(elapsed*2),stretch:1+.012*Math.sin(elapsed*2.3)};
    if(elapsed<.9)return rest;
    const beat=Math.floor(clock/7)%3,phase=(elapsed-.9)%4.8;
    if(beat===0&&phase<1.72){
      const lick=Math.sin(phase*8);
      return {pose:'groom',lean:-.025+.016*lick,stretch:1+.009*lick};
    }
    if(beat===1&&phase<1.08){
      const bow=Math.sin(phase*Math.PI/1.08);
      return {pose:'smile',lean:.061*bow,stretch:1-.041*bow};
    }
    if(beat===2&&phase<1.52){
      const reach=Math.sin(phase*Math.PI/1.52);
      return {pose:false,lean:-.047*reach,stretch:1+.047*reach};
    }
    return rest;
  }

  function drawSteam(x, y, clock, scale = 1) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const phase = (clock * 0.49 + i * 0.29) % 1;
      const sx = x + (i - 1) * 8 * scale + Math.sin(clock * 1.3 + i) * 3;
      const sy = y - phase * 24 * scale;
      const opacity = Math.sin(phase * Math.PI);
      ctx.beginPath();
      ctx.moveTo(sx - 1, sy + 5 * scale);
      ctx.bezierCurveTo(sx - 7 * scale, sy, sx + 8 * scale, sy - 6 * scale, sx + (i - 1) * 4 * scale, sy - 15 * scale);
      ctx.globalAlpha = opacity * 0.2;
      ctx.strokeStyle = '#fff7ec'; ctx.lineWidth = 7 * scale; ctx.stroke();
      ctx.globalAlpha = opacity * 0.78;
      ctx.strokeStyle = '#fff9ed'; ctx.lineWidth = 2.2 * scale; ctx.stroke();
    }
    ctx.restore();
  }
  function drawCookProgress(x, y, p, width = 34) {
    ctx.fillStyle = '#77605295'; rr(x - width / 2, y, width, 4, 2); ctx.fill();
    if (p > 0) { ctx.fillStyle = '#f5cd8f'; rr(x - width / 2, y, width * p, 4, Math.min(2, width * p / 2)); ctx.fill(); }
  }
  function drawCookware(k, t) {
    for (const [wid, wd] of Object.entries(WARES)) {
      if (!hasWare(wid)) continue;
      const ws = k.wares[wid];
      if (SUZHOU) gardenSprite('burner', wd.x, wd.y + 5, 49);
      if (!spr('ware_' + wid, wd.x, wd.y - (SUZHOU ? 5 : 0), SUZHOU ? 42 : wid === 'steamer' ? 44 : 60)) { const img = WARE_IMG[wid]; if (img.complete) ctx.drawImage(img, wd.x - 32, wd.y - 45, 64, 45); }
      if (ws.cur) {
        const p = Math.min(1, ws.cur.t / ws.cur.cook);
        if (SUZHOU) {
          drawSteam(wd.x, wd.y - (wid === 'steamer' ? 49 : 33), (G.ambientTime || 0) + wd.x * 0.01);
          drawCookProgress(wd.x, wd.y + 3, p);
        } else {
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.5 + 0.25 * Math.sin(t / 150);
        ctx.beginPath(); ctx.arc(wd.x - 6, wd.y - 52 - p * 8, 8, 0, 7); ctx.arc(wd.x + 8, wd.y - 60 - p * 10, 10, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = '#fbf6ecdd'; rr(wd.x - 28, wd.y + 2, 56, 8, 4); ctx.fill();
        ctx.fillStyle = '#c9862f'; rr(wd.x - 28, wd.y + 2, 56 * p, 8, 4); ctx.fill();
        }
      }
      if (ws.q.length && SUZHOU) label('×' + ws.q.length, wd.x + 25, wd.y - 23, 14, '#614b3d', '#f9eedb');
      else if (ws.q.length) { ctx.fillStyle = '#b04a3c'; ctx.beginPath(); ctx.arc(wd.x + 26, wd.y - 40, 11, 0, 7); ctx.fill(); label(`${ws.q.length}`, wd.x + 26, wd.y - 39, 15, '#fff'); }
    }
  }
  function drawKitchen() {
    const k = G.kitchen, t = performance.now();
    const busy = Object.keys(WARES).filter((w) => hasWare(w) && k.wares[w].cur);
    const cx = busy.length ? WARES[busy[Math.floor(t / 1600) % busy.length]].x + 34 : G.chefWash ? (LI.chef && LI.chef.wash ? LI.chef.wash[0] : 320) : 150; // 洗碗时走到洗碗池后面
    G.chefX = G.chefX == null ? cx : G.chefX + (cx - G.chefX) * 0.06;
    const bob = busy.length ? Math.sin(t / (SUZHOU ? 410 : 120)) * 3 : 0;
    const art = ART_ROOM();
    if (SUZHOU) {
      drawCookware(k,t);
      drawSink();
      const [lo, hi] = LI.chef.range.map(([x]) => x);
      const quietTarget = save.day >= 2 && !busy.length && !G.chefWash ? [128,221,291,181][Math.floor((G.ambientTime || 0) / 9) % 4] : cx - 22;
      const target = G.chefWash && !busy.length ? LI.chef.wash[0] : Math.max(lo, Math.min(hi, quietTarget));
      G.gardenChefX ??= LA('chef').x;
      const dx = (target - G.gardenChefX) * 0.06;
      G.gardenChefX += dx;
      G.chefWalk = ((G.chefWalk || 0) + Math.abs(dx)) % 528;
      if (Math.abs(dx) > 0.12) G.chefFace = Math.sign(dx);
      const prank = G.mischief;
      const moving = Math.abs(target - G.gardenChefX) > 2;
      const idle = crewIdle('laoda', !busy.length && !G.chefWash && !moving && prank?.who !== 'laoda');
      let acted = false;
      if (prank?.who === 'laoda') {
        acted = gardenSprite(prank.caught ? 's_laoda_getup' : 's_laoda_nap', CHEF_NAP.x, CHEF_NAP.y, prank.caught ? 88 : 111);
        G.gardenChefX = CHEF_NAP.x;
      }
      if (!acted) drawCat(P('s_laoda') || SPR.chef, G.gardenChefX, LA('chef').y + bob * 0.18, G.chefFace || 1, moving, 1.14, 'laoda', G.chefWalk, idle);
      drawKitchenPlane('front');
    } else if (ART_B()) { // 主人 11/26：老大待在两条木台围出来的厨房圈里，站在灶台前左右走；洗碗时走到洗碗池旁
      const ch = LI.chef || {}, [lo, hi] = ch.range ? [ch.range[0][0], ch.range[1][0]] : [-60, 110], cy = ch.anchor ? ch.anchor[1] : 548;
      const C = G.chef || (G.chef = { x: 96, y: cy, path: [] }), tx = Math.max(lo, Math.min(hi, G.chefWash && !busy.length && ch.wash ? ch.wash[0] : cx));
      C.y = cy; const dx = tx - C.x; if (Math.abs(dx) > 1.5) { C.x += Math.sign(dx) * Math.min(3.2, Math.abs(dx)); C.face = dx < 0 ? -1 : 1; }
      drawLayer('room_b_fgc'); // 台子前沿先画：老大站在后墙灶台的前面
      drawCat(P('s_laoda') || SPR.chef, C.x, C.y + bob, C.face || 1, Math.abs(dx) > 1.5, 1.12);
    } else if (art) { // 老大站在灶台后面：先画人，再盖上灶台
      drawCat(P('s_laoda') || SPR.chef, Math.max(70, Math.min(320, G.chefX)), 376 + bob, 1, false, 1.12);
      const kf = A('kitchen_fg'), m = ART.kitchen_fg, sc = W / 1536;
      if (ok(kf) && !GREY) ctx.drawImage(kf, m.x * sc, m.y * sc, m.w * sc, m.h * sc);
    } else if (SPR.chef.complete) ctx.drawImage(SPR.chef, G.chefX - 45, 2 + bob, 90, 99);
    if (!SUZHOU) drawCookware(k, t);
    // 出菜台上的菜、水壶、收碗处
    if (SUZHOU) readyMeals().forEach((meal, i) => { const [x, y] = PASS.slots[i]; drawMealTray(meal, x, y, 1.01); });
    else k.pass.forEach((o, i) => { const [x, y] = PASS.slots[i] || PASS.slots[PASS.slots.length - 1]; drawPlate(x, y, o, 0.72, true); });
    if (SUZHOU) {
      const tea = gardenArt('tea_set_g076', 'webp');
      if (ok(tea)) { const h=76*tea.naturalHeight/tea.naturalWidth; ctx.drawImage(tea,WATER.x-38,WATER.y-h,76,h); }
    }
    else if (!spr('water_set', WATER.x, WATER.y, ART_B() ? 46 : 66) && DISH_IMG.water.complete) ctx.drawImage(DISH_IMG.water, WATER.x - 21, WATER.y - 28, 42, 28);
    drawVessels();
    drawRail(k);
    if (!SUZHOU) drawCleanPlates();
    if (SUZHOU || ART_B()) { /* 工位由台面和道具辨认 */ }
    else if (art) { label('出菜', 318, 432, 19, '#fbf3e2', '#5a3b28'); label('茶水台', 196, 640, 19, '#fbf3e2', '#3f6680'); }
  }
  function drawSink() { // 石砌洗碗池 + 旁边一摞脏碗；洗的时候冒泡泡
    const x = SINK.x, y = SINK.y, pl = G.plates, t = performance.now() / 1000, washing = G.chefWash || G.waiter.wash;
    if (SUZHOU || ART_B()) {
      if (SUZHOU) {
        if (pl.dirty > 0 && !spr('dirty_dishes', x, y + 3, 19)) drawPlate(x, y - 2, null, 0.32);
        if (pl.washVisual>0) drawSinkBubbles(x,y,t,pl.washVisual);
        return;
      } else {
        for (let i = 0; i < Math.min(pl.dirty, 6); i++) drawPlate(x - 6 + (i % 2) * 6, y - 6 - i * 3, null, 0.5);
      }
      if (washing) { ctx.fillStyle = '#ffffffdd'; for (let i = 0; i < 5; i++) { const ph = (t * 0.8 + i / 5) % 1; ctx.beginPath(); ctx.arc(x - 18 + i * 9, y - 12 - ph * 22, 3.5 + 2 * Math.sin(i), 0, 7); ctx.fill(); } }
      return;
    }
    ctx.fillStyle = '#00000020'; ctx.beginPath(); ctx.ellipse(x, y + 2, 40, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#9a958c'; ctx.strokeStyle = '#4a4540'; ctx.lineWidth = 2.5; rr(x - 36, y - 34, 72, 36, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#bfe0ec'; rr(x - 28, y - 30, 56, 14, 6); ctx.fill();
    ctx.strokeStyle = '#6a7a84'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 24, y - 34); ctx.lineTo(x + 24, y - 50); ctx.lineTo(x + 12, y - 50); ctx.stroke();
    if (washing) { ctx.fillStyle = '#ffffffdd'; for (let i = 0; i < 5; i++) { const ph = (t * 0.8 + i / 5) % 1; ctx.beginPath(); ctx.arc(x - 20 + i * 10, y - 26 - ph * 26, 4 + 2 * Math.sin(i), 0, 7); ctx.fill(); } }
    if (pl.dirty > 0) { spr('dirty_dishes', x - 46, y + 6, 40 + Math.min(pl.dirty, 8) * 3) || drawPlate(x - 46, y - 4, null, 0.7); label(`脏×${pl.dirty}`, x - 46, y - 46, 16, '#fff', '#8a5a3a'); }
    label(G.chefWash ? '老大在洗碗' : G.waiter.wash ? '洗碗中' : '洗碗池', x, y + 14, 18, '#fbf3e2', '#3f6680');
  }
  function drawSinkBubbles(x, y, time, opacity) {
    ctx.save();
    for (let i=0;i<5;i++) {
      const phase=(time*.85+i*.22)%1, radius=1.15+i%3*.45;
      const cx=x-11+i*5+Math.sin(phase*Math.PI+i)*1.5, cy=y-5-phase*13;
      ctx.globalAlpha=opacity*(1-phase)*.62;ctx.lineWidth=.8;ctx.strokeStyle='#f2eee0';ctx.fillStyle='#b5c8c7';
      ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle='#f9f5e9';ctx.beginPath();ctx.arc(cx-.35,cy-.55,.46,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function drawCleanPlates() {
    if (SUZHOU) {
      if (G.t < (G.sinkInfoUntil || 0)) drawGardenSpeech(SINK.x - 2, SINK.y - 64, '干净盘子 ' + G.plates.clean + ' 只');
      return;
    }
    const pl = G.plates, [x, y] = (SUZHOU || ART_B()) ? [SINK.x, SINK.y + 26] : [356, 470];
    if (pl.clean > 0) label(`盘子×${pl.clean}`, x, y, 15, '#2c2420', '#fbf6ec');
    else if (Math.floor(performance.now() / 400) % 2) label('没盘子了！', x, y, 17, '#fff', '#d0453a');
  }
  // 桌号小木牌（盘子、单子、饮品上都用它）
  function tableTag(n, x, y, sz = 15) {
    ctx.fillStyle = '#8a5636'; ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 1.5; rr(x - sz * 0.75, y - sz * 0.72, sz * 1.5, sz * 1.44, 4); ctx.fill(); ctx.stroke();
    label(String(tableNumber(n)), x, y + 1, sz, '#fff6e0');
  }
  // 客人的小头像：圆圈里只露出头
  function faceTag(c, x, y, r = 13) {
    const look=guestLook(c,0);
    const im=SUZHOU ? guestFrames(look).stand||custImg(look) : custImg(look);
    if(!ok(im))return;
    ctx.save(); ctx.fillStyle = '#fbf6ec'; ctx.strokeStyle = '#2c2420'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.clip();
    if(SUZHOU)ctx.drawImage(im,x-r*1.73,y-r*1.3,r*3.46,r*3.46);
    else ctx.drawImage(im,x-r*1.5,y-r*1.05,r*3,r*3.3);
    ctx.restore();
  }
  function drawPlate(x, y, o, s = 1, showTag = true) {
    const img = o ? DISH_IMG[o.dish] : DISH_IMG.dirty;
    if(ok(img)) {
      const w=(SUZHOU?72:66)*s,h=SUZHOU?w*img.naturalHeight/img.naturalWidth:44*s;
      ctx.drawImage(img,x-w/2,y-h*(SUZHOU?0.72:30/44),w,h);
    }
    if (showTag && o && o.cust) { faceTag(o.cust, x + 30 * s, y - 30 * s, 17); if (o.table) tableTag(o.table, x - 26 * s, y - 30 * s); }
  }
  // 茶水台左边的四样器具：玻璃壶茉莉、紫砂壶普洱、酸梅汤坛、豆浆桶。正在做的那样会动、冒热气、头上转圈
  function drawVessels() {
    const act = []; if (G.waiter.brew) act.push(G.waiter.brew); for (const sf of G.staff) if (sf.brew) act.push(sf.brew);
    act.forEach((b, i) => drawVessel(b.drink, SUZHOU ? WATER.x + i * 27 : 128 - i * 44,
      SUZHOU ? WATER.y : 590, Math.min(1, b.t / b.need), b.o.table));
  }
  function drawVessel(id, vx, vy, p, table) {

    if (SUZHOU && ['water','jasmine','puer'].includes(id)) {
      if (id !== 'water') drawSteam(vx - 5, vy - 52, G.ambientTime || 0, 0.75);
      drawCookProgress(vx, vy + 4, p, 29);
      return;
    }
    const t = performance.now() / 1000, d = { ...DRINKS[id], x: vx, y: vy }, on = true, cur = { table };
    {
      ctx.save(); ctx.translate(d.x, d.y); if (on) ctx.rotate(Math.sin(t * 6) * 0.06 - (id === 'jasmine' || id === 'puer' ? 0.12 : 0));
      ctx.strokeStyle = '#2c2420aa'; ctx.lineWidth = 1.4;
      ctx.fillStyle = '#00000018'; ctx.beginPath(); ctx.ellipse(0, 1, 15, 4, 0, 0, 7); ctx.fill();
      if (id === 'jasmine') { // 玻璃壶，看得见黄茶和小白花
        ctx.fillStyle = '#eaf3f3cc'; ctx.beginPath(); ctx.ellipse(0, -13, 13, 12, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = d.col; ctx.beginPath(); ctx.ellipse(0, -10, 11, 8, 0, 0, Math.PI); ctx.fill();
        ctx.fillStyle = '#fff'; for (const [a, b] of [[-4, -8], [3, -6], [0, -11]]) { ctx.beginPath(); ctx.arc(a, b, 1.8, 0, 7); ctx.fill(); }
        ctx.beginPath(); ctx.moveTo(12, -16); ctx.quadraticCurveTo(20, -22, 22, -26); ctx.stroke(); ctx.beginPath(); ctx.arc(-14, -13, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
        ctx.fillStyle = '#c9b48a'; rr(-4, -28, 8, 4, 2); ctx.fill();
      } else if (id === 'puer') { // 紫砂壶
        ctx.fillStyle = '#7b4a3a'; ctx.beginPath(); ctx.ellipse(0, -9, 13, 9, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(11, -11); ctx.lineTo(20, -18); ctx.lineWidth = 3; ctx.strokeStyle = '#7b4a3a'; ctx.stroke(); ctx.lineWidth = 1.4; ctx.strokeStyle = '#2c2420aa';
        ctx.beginPath(); ctx.arc(-13, -10, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
        ctx.fillStyle = '#6a3c2e'; ctx.beginPath(); ctx.ellipse(0, -17, 7, 2.5, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, -20, 2.5, 0, 7); ctx.fill();
      } else if (id === 'plum') { // 酸梅汤坛 + 木勺
        ctx.fillStyle = '#9a3a2e'; ctx.beginPath(); ctx.moveTo(-9, -26); ctx.quadraticCurveTo(-17, -14, -11, 0); ctx.lineTo(11, 0); ctx.quadraticCurveTo(17, -14, 9, -26); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f2e3c4'; rr(-7, -18, 14, 9, 2); ctx.fill(); ctx.fillStyle = '#9a3a2e'; ctx.font = `9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('梅', 0, -13);
        ctx.strokeStyle = '#a0703a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(3, -24); ctx.lineTo(9, -36); ctx.stroke();
      } else if (id === 'water') { // 铜水壶
        ctx.fillStyle = '#c98a4a'; ctx.beginPath(); ctx.ellipse(0, -11, 13, 11, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 3; ctx.strokeStyle = '#8a5a2a'; ctx.beginPath(); ctx.moveTo(11, -12); ctx.lineTo(21, -22); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -22, 9, Math.PI, 0); ctx.stroke(); ctx.lineWidth = 1.4; ctx.strokeStyle = '#2c2420aa';
      } else { // 豆浆桶：白搪瓷，蓝边
        ctx.fillStyle = '#f5f1e6'; rr(-12, -24, 24, 24, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#4a7fb5'; rr(-13, -26, 26, 4, 2); ctx.fill(); rr(-12, -10, 24, 2, 1); ctx.fill();
      }
      if (on && !SUZHOU) for (let i = 0; i < 3; i++) { const ph = (t * 0.8 + i / 3) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - ph)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-5 + i * 5, -30 - ph * 18); ctx.quadraticCurveTo(-1 + i * 5, -36 - ph * 18, -5 + i * 5, -42 - ph * 18); ctx.stroke(); }
      ctx.restore();
      if (SUZHOU) { drawSteam(vx, vy - 26, G.ambientTime || 0, 0.64); drawCookProgress(vx, vy + 4, p, 29); }
      else if (on) {
        ctx.strokeStyle = '#fbf6ec'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(d.x, d.y - 58, 10, 0, 7); ctx.stroke();
        ctx.strokeStyle = '#4a7fb5'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(d.x, d.y - 58, 10, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
        label(`${d.verb}${d.s}`, Math.max(50, d.x + 4), d.y - 80, 17, '#2c2420', '#fbf6ec');
      }
    }
  }
  // 出菜口上方的挂单绳：送到的单子一桌一张，上一道勾一道，上齐盖章取下
  const RAIL = LI.rail && LI.rail.line ? { x0: LI.rail.line[0][0], x1: LI.rail.line[1][0], y: LI.rail.line[0][1] } : { x0: 232, x1: 438, y: 276 };
  function drawSpike(k) {
    const S = SPIKE, t = performance.now() / 1000, show = k.rail.slice(0, 3), n = show.length, top = S.y - (SUZHOU ? 22 : 58);
    if (SUZHOU) gardenSprite('order_spike', S.x, S.y, 32);
    else {
      ctx.fillStyle = '#2c241824'; ctx.beginPath(); ctx.ellipse(S.x, S.y + 2, 14, 4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#8a5636'; ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(S.x, S.y - 3, 12, 5, 0, 0, 7); ctx.fill(); ctx.stroke();
    }
    show.slice().reverse().forEach((c, ri) => { // 最早的单子在最前面
      const i = n - 1 - ri, lines = [];
      c.members.forEach((m) => { const dk = m.drink && m.dst !== 'none'; if (m.dish && m.st !== 'none') lines.push({ dish: m.dish, drink: dk ? m.drink : null, done: m.st === 'served' && (!dk || m.dst === 'served') }); else if (dk) lines.push({ drink: m.drink, done: m.dst === 'served' }); });
      if (!c.railDone && lines.length && lines.every((l) => l.done)) c.railDone = G.t;
      const w = 58, h = 34 + lines.length * 26, sc = 0.7, off = (i - (n - 1) / 2);
      ctx.save(); ctx.translate(S.x + off * 26, top + 6 + Math.abs(off) * 6); ctx.rotate(off * 0.2 + Math.sin(t * 1.1 + i) * 0.015 + (c.railDone ? 0.1 : 0)); ctx.scale(sc, sc);
      ctx.fillStyle = '#00000014'; ctx.fillRect(-w / 2 + 3, 3, w, h);
      ctx.fillStyle = '#fbf6e6'; ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = 1; ctx.fillRect(-w / 2, 0, w, h); ctx.strokeRect(-w / 2, 0, w, h);
      ctx.fillStyle = '#6b4a30'; ctx.beginPath(); ctx.arc(0, 8, 3, 0, 7); ctx.fill(); // 戳穿的小孔
      faceTag(c, 12, 22, 13); if (c.table) tableTag(c.table.id, -14, 22, 16);
      lines.forEach((l, j) => {
        const ly = 44 + j * 26; ctx.globalAlpha = l.done ? 0.45 : 1;
        if (l.dish) { const im = DISH_IMG[l.dish]; if (im && im.complete) ctx.drawImage(im, -27, ly - 11, 36, 24); if (l.drink) drawCup(6, ly + 9, l.drink, 0.5); } else drawCup(-9, ly + 10, l.drink, 0.6);
        ctx.globalAlpha = 1;
        if (l.done) { ctx.strokeStyle = '#3f7a34'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(12, ly); ctx.lineTo(17, ly + 6); ctx.lineTo(25, ly - 6); ctx.stroke(); }
        else { ctx.fillStyle = '#e3a43a'; ctx.beginPath(); ctx.arc(18, ly, 4.5, 0, 7); ctx.fill(); }
      });
      if (c.railDone) { ctx.rotate(-0.3); ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2; rr(-18, h / 2 - 6, 36, 20, 3); ctx.stroke(); label('上齐', 0, h / 2 + 4, 13, '#c0392b'); }
      ctx.restore();
    });
    if (!SUZHOU) {
      ctx.strokeStyle = '#4a4440'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(S.x, S.y - 6); ctx.lineTo(S.x, top); ctx.stroke();
      ctx.fillStyle = '#4a4440'; ctx.beginPath(); ctx.moveTo(S.x - 3, top + 2); ctx.lineTo(S.x, top - 8); ctx.lineTo(S.x + 3, top + 2); ctx.fill();
      if (!n && !ART_B()) label('单子', S.x, S.y + 16, 14, '#fbe9c6', '#8a5636');
    }
    if (k.rail.length > 3) label(`+${k.rail.length - 3}`, S.x + 34, S.y - 12, 14, '#2c2420', '#fbf6ec');
    if (!SUZHOU && !n && G.waiter.tickets.length) { const b = Math.abs(Math.sin(t * 3.3)) * 6; label('↓ 单子插这里', S.x, top - 22 - b, 16, '#b04a3c', '#fbf6ec'); }
  }
  function drawRail(k) {
    k.rail = k.rail.filter((c) => G.customers.includes(c) && c.state !== 'leaving' && !(c.railDone && G.t - c.railDone > 1.6));
    ctx.save();
    if (SPIKE) { drawSpike(k); ctx.restore(); return; }
    ctx.strokeStyle = '#6b4a30'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(RAIL.x0, RAIL.y); ctx.lineTo(RAIL.x1, RAIL.y); ctx.stroke();
    ctx.fillStyle = '#8a5a3a'; for (const x of [RAIL.x0, RAIL.x1]) { ctx.beginPath(); ctx.arc(x, RAIL.y, 4, 0, 7); ctx.fill(); }
    // 挂单处的小木牌
    ctx.fillStyle = '#8a5636'; ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 2; rr(RAIL.x1 - 6, RAIL.y - 34, 62, 28, 5); ctx.fill(); ctx.stroke();
    label('挂单', RAIL.x1 + 25, RAIL.y - 20, 17, '#fbe9c6');
    if (!k.rail.length && G.waiter.tickets.length) { const b = Math.abs(Math.sin(performance.now() / 300)) * 6; label('↓ 单子挂这里', (RAIL.x0 + RAIL.x1) / 2, RAIL.y + 22 + b, 16, '#b04a3c', '#fbf6ec'); }
    const t = performance.now() / 1000, show = k.rail.slice(0, 3);
    show.forEach((c, i) => {
      const lines = []; c.members.forEach((m) => { const dk = m.drink && m.dst !== 'none'; if (m.dish && m.st !== 'none') lines.push({ dish: m.dish, drink: dk ? m.drink : null, done: m.st === 'served' && (!dk || m.dst === 'served') }); else if (dk) lines.push({ drink: m.drink, done: m.dst === 'served' }); });
      if (!c.railDone && lines.length && lines.every((l) => l.done)) c.railDone = G.t;
      const w = 58, h = 34 + lines.length * 26, x = RAIL.x0 + 34 + i * 64;
      ctx.save(); ctx.translate(x, RAIL.y); ctx.rotate(Math.sin(t * 1.3 + i * 2) * 0.03 + (c.railDone ? 0.08 : 0));
      ctx.fillStyle = '#00000014'; ctx.fillRect(-w / 2 + 3, 9, w, h);
      ctx.fillStyle = '#fbf6e6'; ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = 1; ctx.fillRect(-w / 2, 6, w, h); ctx.strokeRect(-w / 2, 6, w, h);
      ctx.fillStyle = '#a0703a'; rr(-4, 0, 8, 12, 2); ctx.fill(); // 小夹子
      faceTag(c, 12, 22, 13); if (c.table) tableTag(c.table.id, -14, 22, 16);
      lines.forEach((l, j) => {
        const ly = 44 + j * 26;
        ctx.globalAlpha = l.done ? 0.45 : 1;
        if (l.dish) { const im = DISH_IMG[l.dish]; if (im && im.complete) ctx.drawImage(im, -27, ly - 11, 36, 24); if (l.drink) drawCup(6, ly + 9, l.drink, 0.5); } else drawCup(-9, ly + 10, l.drink, 0.75);
        ctx.globalAlpha = 1;
        if (l.done) { ctx.strokeStyle = '#3f7a34'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(12, ly); ctx.lineTo(17, ly + 6); ctx.lineTo(25, ly - 6); ctx.stroke(); }
        else { ctx.fillStyle = '#e3a43a'; ctx.beginPath(); ctx.arc(18, ly, 4.5, 0, 7); ctx.fill(); }
      });
      if (c.railDone) { ctx.rotate(-0.3); ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2; rr(-18, h / 2 - 6, 36, 20, 3); ctx.stroke(); label('上齐', 0, h / 2 + 4, 13, '#c0392b'); }
      ctx.restore();
    });
    if (k.rail.length > 3) label(`+${k.rail.length - 3}`, RAIL.x1 - 6, RAIL.y + 20, 14, '#2c2420', '#fbf6ec');
    ctx.restore();
  }
  const gardenCupArt = drink => drink === 'water' ? gardenArt('prop_water_g076', 'webp') : gardenArt(cupArt(drink)+'_'+drink+'_g072','webp');
  function drawCup(x, y, drink, s = 1) { // 茶杯 / 玻璃杯 / 豆浆碗（先用程序画）
    if(SUZHOU) {
      const im=gardenCupArt(drink);
      if(ok(im)){
        const w=35*s,h=w*im.naturalHeight/im.naturalWidth;
        ctx.drawImage(im,x-w/2,y-h+6*s,w,h);
      }
      return;
    }
    const d = DRINKS[drink]; ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#00000018'; ctx.beginPath(); ctx.ellipse(0, 2, 13, 4, 0, 0, 7); ctx.fill();
    if (d.cup === 'glass') { ctx.fillStyle = '#e8f1f4cc'; ctx.beginPath(); ctx.moveTo(-9, -24); ctx.lineTo(9, -24); ctx.lineTo(7, 0); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = d.col; ctx.beginPath(); ctx.moveTo(-8, -16); ctx.lineTo(8, -16); ctx.lineTo(7, -1); ctx.lineTo(-7, -1); ctx.fill(); }
    else { ctx.fillStyle = '#f6f1e6'; ctx.beginPath(); ctx.moveTo(-12, -14); ctx.quadraticCurveTo(-11, 0, 0, 0); ctx.quadraticCurveTo(11, 0, 12, -14); ctx.closePath(); ctx.fill(); ctx.fillStyle = d.col; ctx.beginPath(); ctx.ellipse(0, -14, 11, 3.5, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#7fa9c9'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-10, -9); ctx.lineTo(10, -9); ctx.stroke(); }
    ctx.strokeStyle = '#2c2420aa'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, d.cup === 'glass' ? -24 : -14, d.cup === 'glass' ? 9 : 12, 3.5, 0, 0, 7); ctx.stroke();
    ctx.restore();
  }
  function drawHeld(h, hx, hy, k = 1) {
    if (h.kind === 'drink') { drawCup(hx, hy + 8, h.drink, 1.1); if (h.cust) faceTag(h.cust, hx + 20, hy - 24, 17); if (h.table) tableTag(h.table, hx - 16, hy - 24); return; }
    if (h.kind === 'dish') drawPlate(hx, hy, h);
    else if (SUZHOU && h.kind === 'plate') drawPlate(hx, hy, null, 0.58 * k, false);
    else if (SUZHOU && h.kind === 'water') drawCup(hx, hy + 5, 'water', .59 * k);
    else if (DISH_IMG[h.kind] && DISH_IMG[h.kind].complete) ctx.drawImage(DISH_IMG[h.kind], hx - 30, hy - 26, 60, 40);
    else drawPlate(hx, hy, null);
  }
  function drawTeaCart() {
    if (SUZHOU) { if (has('snack')) gardenSprite('pastries', TEA.cx - 43, TEA.cy, 78); return; }
    if (!(has('tea') || has('snack'))) return;
    if (!spr('tea_cart', TEA.cx, TEA.cy, 120)) { if (!TEA_IMG || !TEA_IMG.complete) return; ctx.drawImage(TEA_IMG, TEA.cx - 80, TEA.cy - 110, 160, 120); }
    for (const [key, x, n] of [['tea', TEA.cx - 30, '茶'], ['snack', TEA.cx + 30, '点心']]) if (has(key)) label(n, x, TEA.cy + 12, 16, '#fbf3e2', '#5a3b28');
  }
  function drawStool(x, y, k = 1) {
    if (!spr('stool', x, y + 12 * k, 46 * k)) { ctx.fillStyle = '#b07a4e'; ctx.beginPath(); ctx.ellipse(x, y, 20 * k, 8 * k, 0, 0, 7); ctx.fill(); } }
  function gardenTableSurface(t) {
    const large = t.size === 4;
    const width = TW[t.size] * t.k;
    const bottom = t.cy + 48 * t.k;
    const native = large ? [417, 274, 64, 63] : [292, 238, 47, 46];
    return { x: t.cx, y: bottom - (native[1] - native[2]) * width / native[0],
      rx: width / 2 - 1, ry: native[3] * width / native[0], width, bottom,
      sprite: large ? 'table_large' : 'table_small' };
  }
  const GARDEN_RUNNERS = new Map();
  function drawGardenRunner(surface, k, decor) {
    const linen=decor.linen||CUR_SE;
    const folded=LINEN_IMAGES[linen];
    const runner=folded?gardenArt(folded,'webp'):A((linen==='natural'?'summer':linen)+'_runner');
    if (!ok(runner)) return;
    const { x, y, rx, ry, width } = surface;

    const farW = width * 0.32, nearW = width * 0.40, pad = 2;
    const key = linen + ':' + width;
    let fitted = GARDEN_RUNNERS.get(key);
    if (!fitted) {
      fitted = document.createElement('canvas');
      fitted.width = Math.ceil(nearW + 2 * pad);
      fitted.height = Math.ceil(2 * ry + 19 * k + pad);
      const paint = fitted.getContext('2d'), center = pad + nearW / 2;
      const sw=runner.naturalWidth,sh=runner.naturalHeight,split=sh*(folded?.68:93/242);
      if(linen==='natural')paint.filter='saturate(.52) brightness(.87)';
      const rows = Math.ceil(2 * ry);
      paint.save(); paint.beginPath(); paint.ellipse(center, ry, rx, ry, 0, 0, Math.PI * 2); paint.clip();
      for (let row = 0; row < rows; row++) {
        const p = row / rows;
        const w = farW + (nearW - farW) * p;
        const inset = sw * (0.29 - p * 0.175);
        paint.drawImage(runner, inset, sh * (10 / 242) + p * (split - sh * (10 / 242)), sw - inset * 2, 1,
          center - w / 2, row * (2 * ry / rows), w, 2 * ry / rows + 0.45);
      }
      paint.restore();
      const bands = Math.ceil(nearW / 2), dx = nearW / bands;
      for (let i = 0; i < bands; i++) {
        const px = pad + i * dx, offset = (px + dx / 2 - center) / rx;
        const edge = ry + ry * Math.sqrt(1 - offset ** 2);
        const sx = sw * (0.055 + 0.89 * i / bands);
        paint.drawImage(runner, sx, split, sw * 0.89 / bands, sh - split,
          px, edge - 1.2, dx + 0.42, 18 * k + 1.2);
      }
      paint.save();
      paint.globalCompositeOperation = 'source-atop';
      if(linen==='natural'){paint.fillStyle='#507c8290';paint.fillRect(0,0,fitted.width,fitted.height);}
      const shade = paint.createLinearGradient(0, 0, 0, fitted.height);
      shade.addColorStop(0, '#71504a18'); shade.addColorStop(0.55, '#f6dbb000'); shade.addColorStop(1, '#513b321a');
      paint.fillStyle = shade; paint.fillRect(0, 0, fitted.width, fitted.height);
      paint.restore();
      GARDEN_RUNNERS.set(key, fitted);
    }
    ctx.drawImage(fitted, x - nearW / 2 - pad, y - ry);
  }
  function drawGardenSeatArt(name, x, bottom, height, facingRight) {
    const im = gardenArt(name);
    if (!ok(im)) return false;
    const w = height * im.naturalWidth / im.naturalHeight;
    ctx.save();
    ctx.translate(x, bottom);
    if (facingRight) ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, -height, w, height);
    ctx.restore();
    return true;
  }

  function guestExpression(c) {
    if (c.state === 'called' || (c.sayT > 0 && c.say === c.type.say.happy)) return 'greet';
    if (c.upset || c.hearts < 1.5 || (c.state === 'leaving' && c.angry)) return 'upset';
    if (c.hearts < 3) return 'worry';
    return 'calm';
  }
  function guestPose(look, pose) {
    const key = guestNativeName(look, pose);
    if (!key) return null;
    return gardenArt(key);
  }
  function drawGardenDiner(c, i, seat, t, surface, chairTop) {
    if(c.critic){drawCritic(c,seat.x,seat.y+28,132*t.k);return;}
    const look = guestLook(c, i);
    const frames = guestFrames(look);
    const tasting = c.state === 'eating' && c.members[i]?.st === 'served';
    const bunny = c.type.id === 'bunny';
    const delighted = tasting && (bunny ? c.timer < 2.4 : (G.t + i * 1.2 + c.id) % 8 < 1.5);

    const mood = guestExpression(c);
    const uneasy = !seat.front && !tasting && (mood === 'worry' || mood === 'upset');
    const face = uneasy ? frames.sit_worry||guestPose(look,'sit_worry') : null;
    const im = seat.front ? frames.rear : delighted && ok(frames.smile) ? frames.smile : ok(face) ? face : frames.sit;

    const nod = tasting ? Math.max(0, Math.sin(G.t * 2.1 + i * 0.78 + c.bob)) : 0;
    const settling = 1 - (c.seatEase ?? 1);
    const h = (bunny ? 68 : 73) * t.k - 2 * nod * t.k;
    const hem = seat.front ? 6 * t.k : 0;
    const bottom = (seat.front ? chairTop + 18 * t.k : surface.y - 2 * t.k) + (2 * nod - 7 * settling) * t.k;
    ctx.save(); ctx.translate(seat.x, bottom);
    if (seat.x < t.cx) ctx.scale(-1, 1);
    if (ok(im)) {
      const w = h * im.naturalWidth / im.naturalHeight;
      if (hem) {
        // Keep the painted head size and extend only the lower coat behind the chair.
        const y = Math.floor(im.naturalHeight * 0.83), lower = h * (im.naturalHeight - y) / im.naturalHeight;
        ctx.drawImage(im, 0, 0, im.naturalWidth, y, -w / 2, -h, w, h - lower);
        ctx.drawImage(im, 0, y, im.naturalWidth, im.naturalHeight - y, -w / 2, -lower - 0.35, w, lower + hem + 0.35);
      } else {
        ctx.drawImage(im, -w / 2, -h, w, h);
      }
    } else if (ok(frames.stand)) {
      const stand = frames.stand, w = stand.naturalWidth, height = stand.naturalHeight;
      ctx.drawImage(stand, w * 0.13, height * 0.09, w * 0.74, height * 0.57, -h * 0.60, -h, h * 1.20, h + hem);
    }
    ctx.restore();
  }
  function drawGardenTable(t, decor = save.decor, preview = false) {
    const surface = gardenTableSurface(t), k = t.k;
    const c = t.cust && seated(t.cust) && (t.cust.state !== 'toSeat' || t.cust.seatEase != null) ? t.cust : null;
    const selected = canCall(G.selected) && !t.cust && !t.reserved && !t.dirty;
    const selectable = selected && save.day===1&&!save.did.seat && t.size >= G.selected.size && (!tableHeld(t) || G.selected.regular);
    const spare = selected && save.day===1&&!save.did.seat && !selectable;
    if (selectable) {
      ctx.save();
      ctx.strokeStyle = '#e79439';
      ctx.fillStyle = '#f2a33a22';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(t.cx, surface.bottom - 10 * k, surface.rx + 19, 37 * k, 0, 0, 2 * Math.PI);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (spare) ctx.globalAlpha = 0.70;
    ctx.fillStyle = '#453c3720';
    ctx.beginPath();
    ctx.ellipse(t.cx, surface.bottom - 5 * k, surface.rx * 0.88, 10 * k, 0, 0, 2 * Math.PI);
    ctx.fill();
    for (const [i, seat] of t.seats.entries()) {
      if (seat.front) continue;
      const h = 58 * k, bottom = seat.y + 25 * k;
      drawGardenSeatArt('chair_far', seat.x, bottom, h, seat.x < t.cx);
      if (c && i < c.size) drawGardenDiner(c, i, seat, t, surface, bottom - h);
    }
    gardenSprite(surface.sprite, surface.x, surface.bottom, surface.width);
    if (t.size === 4||decor.linen) drawGardenRunner(surface, k, decor);
    if(t.size!==4)spr((decor.flowers && decor.flowers !== 'gift' ? decor.flowers : CUR_SE)
      + '_vase', surface.x + surface.rx * 0.61, surface.y - surface.ry * 0.1, 17 * k);
    if (tableHeld(t) && !c && !t.dirty) label('熟客留桌', t.cx, surface.y + 2, 15, '#f9eedb', '#7d5745');
    t.topY = [surface.y - 0.43 * surface.ry, surface.y + 0.48 * surface.ry];
    if (t.dirty) drawPlate(surface.x, surface.y + 7 * k, null, 0.53 * k);
    if(c&&c.state!=='bill'){
      for(const [i,seat] of t.seats.slice(0,c.size).entries()){
        const m=c.members[i],side=seat.x<surface.x?-1:1;
        const py=t.topY[Number(seat.front)]+6*k;
        const plateX=surface.x+side*Math.min(Math.abs(seat.x-surface.x)*.64,surface.rx-50*k);
        const cupX=plateX+side*37*k;
        const paid=m?.dst==='served'&&m.drink&&m.drink!=='water';
        if(c.state==='linger')drawPlate(plateX,py,null,.49*k);
        else if(m?.st==='served'&&!m.noPlate)drawPlate(plateX,py,{dish:m.servedDish||m.dish},.72*k);
        if(c.watered)drawCup(cupX,py-(paid?15:7)*k,'water',.49*k);
        if(paid)drawCup(cupX,py+6*k,m.drink,.54*k);
      }
    }
    for (const [i, seat] of t.seats.entries()) {
      if (!seat.front) continue;
      const h = 50 * k, bottom = seat.y + 16 * k;
      if (c && i < c.size) drawGardenDiner(c, i, seat, t, surface, bottom - h);
      drawGardenSeatArt('chair_near', seat.x, bottom, h, seat.x < t.cx);
    }
    ctx.globalAlpha = 1;
    if (preview) return;
    const tx = t.cx - surface.rx * 0.86, ty = surface.y + surface.ry * 0.52;
    if (hasTableRequest(c)) t.sizeAt = null;
    else {
      const tag={x:tx-20,y:ty-25*k,w:40,h:54*k};
      G.serviceInk?.push(tag);G.serviceOverlays?.push(tag);
      tableTag(t.id,tx,ty-4*k,18);t.sizeAt={x:tx,y:ty+12*k};
    }
    if (spare) label('坐不下 ' + G.selected.size + ' 位', t.cx, surface.y - 10, 16, '#fbf6ec', '#5a4b3a');
  }
  function drawTable(t) {
    const k = t.k, sel = G.selected && G.selected.state === 'queue' ? G.selected : null, empty = !t.cust && !t.reserved && !t.dirty;
    if (sel && empty && t.size >= sel.size) { // T-02：选了排队的客人 → 坐得下的空桌亮起来
      const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 160);
      ctx.save(); ctx.globalAlpha = pulse; ctx.strokeStyle = '#f2a33a'; ctx.lineWidth = 7; ctx.fillStyle = '#f2a33a22';
      ctx.beginPath(); ctx.ellipse(t.cx, t.cy + 14 * k, TW[t.size] * 0.62 * k + 18, 62 * k, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.fillStyle = '#2c241824'; ctx.beginPath(); ctx.ellipse(t.cx, t.cy + (t.size === 4 ? 80 : 74) * k, TW[t.size] * 0.55 * k, 12 * k, 0, 0, 7); ctx.fill();
    const art = spr(t.size === 4 ? 'table_m' : 'table_s', t.cx, t.cy + (t.size === 4 ? 82 : 76) * k, TW[t.size] * k);
    if (!art) { const img = t.size === 4 ? TABLE4 : TABLE2; if (img.complete) ctx.drawImage(img, t.cx - 160, t.cy - 90, 320, 200); }
    const tw = TW[t.size] * k, sc = tw / (t.size === 4 ? 351 : 247), ty = t.cy + (t.size === 4 ? 82 : 76) * k - tw * (t.size === 4 ? 225 / 351 : 218 / 247);
    if (t.size === 4) { const rn = A(CUR_SE + '_runner'); if (ok(rn)) { const rw = tw * 0.6, rs = rw / rn.naturalWidth; ctx.drawImage(rn, 0, 0, rn.naturalWidth, 92 * rn.naturalHeight / 242, t.cx - rw / 2, ty + 8 * sc, rw, 95 * sc); ctx.drawImage(rn, 0, 92 * rn.naturalHeight / 242, rn.naturalWidth, 150 * rn.naturalHeight / 242, t.cx - rw / 2, ty + 103 * sc, rw, 34 * sc); } }
    else spr(CUR_SE + '_vase', t.cx + tw * 0.3, ty + 62 * sc, 22 * k);
    t.topY = [ty + 40 * sc, ty + 82 * sc]; // 桌面上后排、前排放菜的高度
    { // 桌号牌：木底座 + 白卡片，大号数字
      const nx = t.cx - tw * 0.34, ny = ty + 58 * sc;
      ctx.fillStyle = '#7a4d30'; rr(nx - 13, ny - 3, 26, 7, 3); ctx.fill();
      ctx.fillStyle = '#fbf6ec'; ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 2; rr(nx - 12, ny - 30, 24, 28, 4); ctx.fill(); ctx.stroke();
      label(`${t.id}`, nx, ny - 15, 20, '#b04a3c');
      t.sizeAt = { x: nx, y: ny + 16 }; // T-02：几人桌的小牌，等人物画完再画在最上层
    }
    if (t.dirty) drawPlate(t.cx, t.cy, null, 0.7 * k);
    const c = t.cust;
    if (c && ['waitFood', 'eating', 'bill', 'ordering', 'ordering-open', 'linger'].includes(c.state)) c.members.forEach((m, i) => {
      const sp = t.seats[i], py = t.topY[sp.front ? 1 : 0];
      if (c.state === 'linger') { drawPlate(sp.x, py, null, 0.55 * k); return; }
      if (m.st === 'served' && c.state !== 'bill') drawPlate(sp.x, py, { dish: m.dish }, 0.6 * k);
      if (m.dst === 'served' && c.state !== 'bill') drawCup(sp.x + 26 * k, py + 2, m.drink, 0.7 * k);
    });
    if (sel && empty && t.size < sel.size) { // 坐不下的空桌变灰
      ctx.save(); ctx.fillStyle = '#e9e2d6b3'; ctx.beginPath(); ctx.ellipse(t.cx, t.cy + 14 * k, TW[t.size] * 0.62 * k + 14, 70 * k, 0, 0, 7); ctx.fill();
      label(`坐不下 ${sel.size} 位`, t.cx, t.cy + 14 * k, 17, '#fbf3e2', '#8a7a6a'); ctx.restore();
    }
  }
  function memberPos(c, i) {
    if (seated(c) && c.state !== 'toSeat') return c.table.seats[i];
    if (!SUZHOU && c.state === 'toSeat' && c.table) { const sp = c.table.seats[i], f = Math.min(1, Math.hypot(c.x - sp.x, c.y - sp.y) / 200); return { x: sp.x + (c.x - sp.x) * f, y: sp.y + (c.y - sp.y) * f }; }

    const n = c.size;
    if (SUZHOU && c.x>=995&&c.x<=1166&&Math.abs(c.y-doorLine(c.x))<92) {
      const row = Math.floor(i / 2), count = Math.min(2, n - row * 2);
      return { x: c.x + (i % 2 - (count - 1) / 2) * 16 - row * 5, y: c.y - row * 11 + (i % 2) * 3 };
    }
    const r = i < 2 ? 0 : 1, inRow = r ? n - 2 : 2;
    const group = n <= 2
      ? { x: c.x + (i - (n - 1) / 2) * 30, y: c.y + (i % 2) * 6 - 3 }
      : { x: c.x + ((i % 2) - (inRow - 1) / 2) * 32 + (r ? 6 : -6), y: c.y + (r ? 10 : -12) };
    if (!SUZHOU || c.state !== 'toSeat' || !c.table) return group;
    const lead = c.table.seats[0], seat = c.table.seats[i];
    const far = Math.min(1, Math.hypot(c.x - lead.x, c.y - lead.y) / 138);
    const f = far * far * (3 - 2 * far);
    return { x: seat.x + (group.x - seat.x) * f, y: seat.y + (group.y - seat.y) * f };
  }
  function anchor(c) {
    if (c.table && seated(c) && c.state !== 'toSeat') return { x: c.table.chip.x + 56, y: c.table.chip.y };
    return { x: c.x, y: c.y - 124 };
  }
  function drawGardenWalk(name, x, y, size, flip, distance) {
    const im = typeof name === 'string' ? gardenArt(name) : name;
    if (!ok(im)) return false;
    const count=Math.max(1,Math.round(im.naturalWidth/im.naturalHeight)),cell=im.naturalWidth/count;
    const frame=Math.floor((distance||0)/(count===2?32:22))%count;
    ctx.save(); ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, frame * cell, 0, cell, im.naturalHeight, -size / 2, -size * 0.875, size, size);
    ctx.restore();
    return true;
  }

  function drawWaitingPose(im, x, y, size, flip, time, lean, nod, mood) {
    const w = im.naturalWidth, h = im.naturalHeight, unit = size / h;
    const easing = mood === 'upset' ? -0.88 : 1;
    const sway = Math.sin(time * 1.6) * 0.8;
    const breath = Math.sin(time * 2.2) * 0.75;
    const edges = [0, 23, 45, 63, 80, 99, 121, 144];
    ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
    const dx = (v) => (sway + easing * lean * 4 - nod * 4.3) * Math.max(0, 1 - v / 106) * unit;
    const dy = (v) => (breath - lean * 1.35 - nod * 5.3) * Math.max(0, 1 - v / 111) * unit;
    for (let i = 1; i < edges.length; i++) {
      const a = edges[i - 1], b = edges[i], top = a * size / 144, bottom = b * size / 144;
      ctx.save();
      ctx.translate(dx(a) - size / 2, top - size * 0.875 + dy(a));
      ctx.transform(1, 0, (dx(b) - dx(a)) / (bottom - top), 1, 0, 0);
      ctx.drawImage(im, 0, a * h / 144, w, (b - a) * h / 144, 0, 0, size, bottom - top + dy(b) - dy(a) + 0.22);
      ctx.restore();
    }
    ctx.restore();
  }
  function drawCriticPen(){
    ctx.save();ctx.translate(PASS_POINT.x-22,PASS_POINT.y-11);ctx.rotate(-.2);
    ctx.lineCap='round';ctx.shadowColor='#55443160';ctx.shadowOffsetY=1;ctx.shadowBlur=2;
    ctx.strokeStyle='#252627';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(15,0);ctx.stroke();
    ctx.shadowBlur=0;ctx.strokeStyle='#ba8a57';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(7,-1);ctx.lineTo(14,-1);ctx.moveTo(-3,-2);ctx.lineTo(-3,2);ctx.stroke();
    ctx.restore();
  }
  function drawCritic(c,x,y,h){
    const pose=c.table&&c.state!=='toSeat'?'tasting_sit':'stand';
    const art=gardenArt('critic_'+pose+'_g082','webp');
    if(ok(art)){const w=h*art.naturalWidth/art.naturalHeight;ctx.drawImage(art,x-w/2,y-h,w,h);}
  }
  function drawMember(c, i) {
    if(c.critic){const p=memberPos(c,i);drawCritic(c,p.x,p.y,132);return;}
    const p = memberPos(c, i);
    if (SUZHOU) {

      const look = guestLook(c, i), frames = guestFrames(look);
      if (!ok(frames.stand)) return;
  
      const depth = p.x >= 991 && p.x <= 1168 ? Math.max(0, doorLine(p.x) - p.y) : 0;
      const distanceScale = 1 - Math.min(0.47, depth * 0.0053);
      const scale = (c.size > 1 ? 0.95 : 1.02) * K(p.y) * 1.23 * distanceScale, size = GUEST_S * scale;
      const responseAt=c.state==='called'?c.greetedAt??c.calledAt:G.selected===c?c.greetedAt:null;
      const called=responseAt==null?-1:G.t-responseAt-i*.06;
      const time = G.t + c.id * 0.37 + i * 0.62;
      const moving = c.path.length > 0, flip = c.face > 0;
      const mood = guestExpression(c);
      const idleBeat = time % (4.5 + (i % 3) * 0.47);
      const lean = idleBeat > 3.16 && idleBeat < 4.02 ? Math.sin((idleBeat - 3.16) * Math.PI / 0.86) : 0;
      const nod = called > 0.06 && called < 0.8 ? Math.sin((called - 0.06) * Math.PI / 0.74) : 0;
      ctx.fillStyle = '#00000018'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 24 * scale, 7 - nod, 0, 0, 7); ctx.fill();
      if (moving && drawGardenWalk(frames.walk, p.x, p.y - nod * 3, size, flip, (c.walkDistance || 0) + 11 * i)) return;
      if (called >= 0.06 && called < 0.30
        && drawGardenWalk(frames.walk, p.x, p.y - nod * 3, size, flip, (called < 0.18 ? 1 : 3) * 22)) return;
      const blink=c.type.id!=='bunny'&&idleBeat>1.29&&idleBeat<1.45;
      const next = mood === 'upset' || mood === 'worry' ? 'stand_worry'
        : c.type.id !== 'bunny' && ((called > 0.30 && called < 0.91) || (mood === 'greet' && c.state !== 'called')) ? 'greet' : blink ? 'blink' : null;
      const alternate=next?(frames[next]||guestPose(look,next)):null;
      drawWaitingPose(ok(alternate) ? alternate : frames.stand, p.x, p.y, size, flip, time, lean, nod, mood);
      return;
    }
    const moving = ['enter', 'toSeat', 'leaving', 'following'].includes(c.state);
    const bob = Math.sin(c.bob + i) * (moving ? 4 : 1.2);
    const sit = c.table && seated(c) && c.state !== 'toSeat', sp = sit ? c.table.seats[i] : null;
    const sc = (c.size > 1 ? 0.95 : 1.02) * K(p.y), w = 96 * sc, h = 106 * sc;
    if (!sit) { ctx.fillStyle = '#00000018'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 24 * sc, 7, 0, 0, 7); ctx.fill(); }
    const away = (sp && sp.front) || c.state === 'leaving' || (moving && c.path.length && c.path[c.path.length - 1].y < c.y - 20);
    const lk = (c.looks && c.looks[i]) || c.type.id, gk = !GREY && guestKey(lk, sit);
    const gi = gk && A(gk);
    if (gi && ok(gi)) { // 新画的客人：图朝左；走向右边或坐在桌子左侧时翻过来
      const S = GUEST_S * sc, nx = c.path && c.path.length ? c.path[0].x : c.x;
      const flip = sit ? (sp && sp.x < c.table.cx) : moving && nx > c.x + 2;
      const t = performance.now() / 1000 + i * 0.37 + (c.bob || 0), m = c.members[i] || {};
      let hop = 0, rot = 0, sy = 1 + 0.012 * Math.sin(t * 2.2); // 呼吸
      if (moving && !sit) { const ph = t * 8; hop = -Math.abs(Math.sin(ph)) * 6 * sc; rot = Math.sin(ph) * 0.13; sy = 1 - 0.05 * Math.abs(Math.cos(ph)); } // 主人：走路身体左右摇、上下颠，萌一点
      else if (sit && c.state === 'eating' && m.st === 'served') { // 低头吃一口、抬头嚼
        const e = Math.max(0, Math.sin(t * 4.2)), dir = sp.x < c.table.cx - 4 ? 1 : sp.x > c.table.cx + 4 ? -1 : 0;
        rot = dir * 0.1 * e; sy = 1 - 0.045 * e; hop = (dir ? 0 : 3 * e) * sc;
      } else if (sit && c.state === 'ordering' && i === 0) hop = -Math.abs(Math.sin(t * 5)) * 3 * sc;
      ctx.save(); ctx.translate(p.x, p.y + hop); ctx.rotate(rot); ctx.scale(flip ? -1 : 1, sy);
      ctx.drawImage(gi, -S / 2, -0.878 * S, S, S);
      ctx.restore(); return;
    }
    const im = away ? custImgBack(lk) : custImg(lk);
    if (im.complete) ctx.drawImage(im, p.x - w / 2, p.y - h + 4 + bob, w, h);
  }
  // 人身上的动作提示：生气冒火、等久了冒汗、举手点单、吃饭冒热气、聊天的小点点、结账掏钱
  function drawMood(c) {
    if (!c.table || !seated(c) || c.state === 'toSeat') return;
    const t = performance.now() / 1000;
    c.members.forEach((m, i) => {
      const p = memberPos(c, i), k = K(p.y), hy = p.y - 96 * k, hx = p.x + 22 * k;
      if (c.upset || c.hearts < 1.5) { ctx.save(); ctx.translate(hx, hy - 4 + Math.sin(t * 8) * 2); ctx.strokeStyle = '#d0453a'; ctx.lineWidth = 3; for (const r of [0, 1.57, 3.14, 4.71]) { ctx.beginPath(); ctx.arc(Math.cos(r + 0.78) * 7, Math.sin(r + 0.78) * 7, 5, r - 0.9, r + 0.9); ctx.stroke(); } ctx.restore(); }
      else if (['waitFood', 'thirsty', 'ordering'].includes(c.state) && c.hearts < 3) { ctx.fillStyle = '#7fb6e0'; ctx.beginPath(); const yy = hy + 4 + (t * 12 % 10); ctx.moveTo(hx, yy - 9); ctx.quadraticCurveTo(hx + 6, yy, hx, yy + 4); ctx.quadraticCurveTo(hx - 6, yy, hx, yy - 9); ctx.fill(); }
      if (!SUZHOU && c.state === 'ordering' && i === 0) { const yy = hy - 18 - Math.abs(Math.sin(t * 5)) * 6; ctx.fillStyle = '#e3a43a'; ctx.beginPath(); ctx.arc(p.x, yy, 13, 0, 7); ctx.fill(); label('!', p.x, yy + 1, 20, '#fff'); }
      if (c.state === 'eating' && m.st === 'served') for (let j = 0; j < 2; j++) { const ph = (t * 0.7 + j / 2 + i * 0.3) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - ph)})`; ctx.lineWidth = 2.5; const sx = p.x - 6 + j * 10, sy = c.table.topY[c.table.seats[i].front ? 1 : 0] - 20 - ph * 22; ctx.beginPath(); ctx.moveTo(sx, sy + 8); ctx.quadraticCurveTo(sx + 5, sy + 2, sx, sy - 4); ctx.stroke(); }
      if (!SUZHOU && c.state === 'bill' && i === 0) { const im = icon('bill'); if (im.complete) ctx.drawImage(im, p.x - 14, hy - 34 - Math.abs(Math.sin(t * 4)) * 5, 28, 28); }
    });
    if (c.state === 'linger') { const p = memberPos(c, 0), k = K(p.y); for (let j = 0; j < 3; j++) { ctx.fillStyle = `rgba(192,96,122,${0.4 + 0.6 * ((Math.floor(t * 3) % 3) === j)})`; ctx.beginPath(); ctx.arc(p.x + (c.size > 1 ? 30 : 0) * k - 10 + j * 10, p.y - 112 * k, SUZHOU ? 2.4 : 4, 0, 7); ctx.fill(); } }
  }
  // 坐下的客人：状态牌挂在桌子右边（图标 + 字 + 一排小爱心），不挡别的桌
  const CHIP = { thirsty: ['#dceefa', '#3f86c4'], reading: ['#eeeae4', '#9a8f82'], ordering: ['#fff0b8', '#e3a43a'], waitFood: ['#fbf6ec', '#6e5a4b'], eating: ['#e2f3d6', '#4f9a3a'], bill: ['#ffe6a8', '#c98a14'], linger: ['#fbe3ea', '#c0607a'], upset: ['#fbd3cc', '#d0453a'] };
  function hasTableRequest(c) {
    if(!c)return false;
    if(['ordering','thirsty','bill'].includes(c.state))return true;
    return c.state==='waitFood'&&G.waiter.hands.some(h=>h.kind==='dish'&&h.cust===c);
  }
  function tableRequestBox(t) {
    if(!G.serviceBoxes?.has(t.id))return tableRequestAnchor(t);
    const box=G.serviceBoxes.get(t.id);return box?.w?box:null;
  }
  function tableRequestAnchor(t) {
    const surface = gardenTableSurface(t), w = Math.min(156, Math.max(126, t.rx * 2));
    return { x: t.cx - w / 2, y: surface.y + surface.ry - 6, w, h: 38 };
  }
  const covers=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  const labelClear=box=>!(G.serviceInk||[]).some(other=>covers(box,other));
  function reserveInk(box) {
    if(!labelClear(box))return false;
    G.serviceInk?.push(box);G.serviceOverlays?.push(box);return true;
  }
  function positionServiceLabels() {
    const ink=[];
    const protect=(x,y,w,h)=>ink.push({x:x-w/2,y:y-h,w,h});
    if(hostOnDuty()&&G.greeter.outing?.phase!=='away')protect(G.greeter.x,G.greeter.y,49,82);
    for(const sf of G.staff)protect(sf.x,sf.y,47*K(sf.y),86*K(sf.y));
    protect(G.gardenChefX??LA('chef').x,LA('chef').y-35,53,53);
    for(const c of G.customers){
      for(let i=0;i<c.size;i++){
        const at=memberPos(c,i),k=K(at.y);
        protect(at.x,at.y-30*k,41*k,47*k);
      }
    }
    G.serviceInk=ink;
    G.serviceBoxes=new Map();
    let speaking=1;
    G.serviceSpeech=()=>{if(!speaking)return false;speaking--;return true;};
    for(const t of G.tables){
      if(!t.cust||!seated(t.cust)||t.cust.state==='toSeat')continue;
      const base=tableRequestAnchor(t);
      const parts=hasTableRequest(t.cust);
      const width=parts?base.w:76,y=Math.min(base.y+(parts?0:base.h),LAYOUT.scene.height-(parts?base.h+25:20));
      const x=Math.max(10,Math.min(W-width-10,t.cx-width/2));
      const patience={x:x+width/2,y:y+(parts?base.h+12:8)};
      G.serviceBoxes.set(t.id,parts?{...base,x,y,patience}:{patience});
      ink.push({x,y:y-8,w:width,h:parts?base.h+28:20});
    }
  }

  function tableChip(c, ic, text, bg = '#fbf6ec', dish = null) {
    const t = c.table, st = c.upset ? 'upset' : c.state === 'ordering-open' ? 'ordering' : c.state, sty = CHIP[st] || ['#fbf6ec', '#2c2420'];
    const now = performance.now() / 1000, x = t.chip.x + (st === 'upset' ? Math.sin(now * 30) * 1.5 : 0), y = t.chip.y - (['ordering', 'bill'].includes(st) ? Math.abs(Math.sin(now * 4)) * 5 : 0);

    if (SUZHOU) {
      const box = tableRequestBox(t);
      if(!box)return;
      const urgent = c.hearts < 2.5;
      const { x: left, y: top, w, h } = box;
      ctx.save();
      ctx.shadowColor = '#6348333b'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
      const theme = c.upset ? ['#fbe3db','#ae5e4f'] : c.followup && st==='ordering' ? ['#f5e3ef','#9a6d8a'] : text==='上菜' ? ['#e7eedc','#6a8b71'] : ({thirsty:['#e3eff1','#648b98'],ordering:['#fff0cd','#bb915a'],bill:['#ffedcf','#b1843d'],waitFood:['#f7eadb','#ad8b70']}[st]||['#fcf3e3','#ab8966']);
      ctx.fillStyle = theme[0];
      ctx.strokeStyle = urgent ? '#ae5e4f' : theme[1]; ctx.lineWidth = 1.4;
      rr(left, top, w, h, 9); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.stroke();
      ctx.beginPath();
      const tip=Math.max(left+12,Math.min(left+w-12,t.cx));
      ctx.moveTo(tip-6,top+1);ctx.lineTo(tip,top-8);ctx.lineTo(tip+6,top+1);
      ctx.fill(); ctx.stroke();
      rr(left + 4, top + 4, 41, h - 8, 6); ctx.fillStyle = '#8d674b'; ctx.fill();
      label(String(tableNumber(t.id)) + '桌', left + 24, top + h / 2, 16, '#fff6e7');
      ctx.font = '600 23px "PingFang SC","Microsoft YaHei",sans-serif';
      const im=dish?DISH_IMG[dish]:ic==='water'?gardenCupArt('water'):ic?icon(ic):null;
      if(ok(im)){const size=ic==='water'?16:20;ctx.drawImage(im,left+51,top+(h-size)/2,size,size);}
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#52382a';
      ctx.fillText(text || '', left + (ok(im)?69:46) + (w-(ok(im)?75:50))/2, top + h / 2, w-(ok(im)?76:52));
      if (urgent) heart(left + w - 8, top + 6, 11, '#b66151');
      ctx.restore();
      return;
    }
    bg = sty[0];
    ctx.font = `bold 20px ${FONT}`;
    const tw = text ? ctx.measureText(text).width : 0, w = Math.max(104, 48 + tw + 12), h = 66;
    ctx.fillStyle = bg; ctx.strokeStyle = sty[1]; ctx.lineWidth = 3.5;
    rr(x, y - h / 2, w, h, 12); ctx.fill(); ctx.stroke(); ctx.fillStyle = sty[1]; rr(x + 3, y - h / 2 + 4, 5, h - 8, 3); ctx.fill(); ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(x + 1, y - 7); ctx.lineTo(x - 9, y); ctx.lineTo(x + 1, y + 7); ctx.fill();
    if (dish) { const im = DISH_IMG[dish]; if (im && im.complete) ctx.drawImage(im, x + 3, y - 30, 46, 31); }
    else { const im = icon(ic); if (im && im.complete) ctx.drawImage(im, x + 6, y - 31, 36, 36); }
    if (text) { ctx.fillStyle = '#2c2420'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 50, y - 12); }
    for (let i = 0; i < 5; i++) heart(x + 11 + i * 18, y + 14, 15, c.hearts >= i + 0.5 ? (c.hearts < 2 ? '#ff4d4d' : '#ef6f7a') : '#d9cfc6');
  }
  function queueChip(c) {

    const r = qCard(c);
    if (SUZHOU) {
      const called = c.state === 'called';
      if (G.selected === c) {
        ctx.fillStyle = '#ad86562c'; ctx.strokeStyle = '#aa8052'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(c.x, c.y + 1, 24 + c.size * 9, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      if(!reserveInk(r))return;
      ctx.save();
      ctx.strokeStyle = '#a5866b'; ctx.lineWidth = 1;
      ctx.fillStyle = called ? '#f6e6ce' : '#f9f0df';
      rr(r.x, r.y, r.w, r.h, 7); ctx.fill(); ctx.stroke();
      const left = r.x > c.x, p = left ? r.x + 1 : r.x + r.w - 1;
      ctx.beginPath(); ctx.moveTo(p, r.y + 17); ctx.lineTo(p + (left ? -7 : 7), r.y + 17); ctx.lineTo(p, r.y + 20); ctx.fill();
      const named = called ? '已叫到' : c.size + ' 位';
      label(named, r.x + r.w / 2, r.y + 12, 17, '#655044');
      drawPatience(r.x+r.w/2,r.y+25,c.hearts,8);
      ctx.restore();
      return;
    }
    const w = r.w, h = r.h, x = r.x + w, y = r.y + h / 2; // D-006：牌子挂在这组左上，斜线排队时不压前后两组；点按用同一矩形
    if (G.selected === c) { ctx.strokeStyle = '#f2a33a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(c.x, c.y + 2, 30 + c.size * 14, 14, 0, 0, 7); ctx.stroke(); }
    ctx.fillStyle = c.state === 'called' ? '#fff3c4' : '#fbf6ec'; ctx.strokeStyle = '#2c2420'; ctx.lineWidth = 2;
    rr(x - w, y - h / 2, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 1, y - 6); ctx.lineTo(x + 8, y); ctx.lineTo(x - 1, y + 6); ctx.fill();
    const im = icon('wait'); if (im.complete) ctx.drawImage(im, x - w + 3, y - 21, 24, 24);
    label(`${c.size}位`, x - 18, y - 9, 18, '#2c2420');
    for (let i = 0; i < 5; i++) heart(x - w + 8 + i * 11.5, y + 8, 10, c.hearts >= i + 0.5 ? (c.hearts < 2 ? '#ff4d4d' : '#ef6f7a') : '#d9cfc6');
  }
  function drawDrinkWants(c) { // 点了茶水还没送到：杯子画在那位客人头上
    if (!c.table || !['ordering', 'ordering-open', 'waitFood', 'eating'].includes(c.state)) return;
    const t = performance.now() / 1000;
    c.members.forEach((m, i) => {
      if (!m.drink || m.dst === 'served' || m.dst == null || (SUZHOU && m.dst !== 'make')) return;
      const p = memberPos(c, i), k = K(p.y), x = p.x + 30 * k, y = p.y - 128 * k + Math.sin(t * 3 + i) * 2;

      if (SUZHOU) {
        if(!reserveInk({x:x-9,y:y-9,w:18,h:17}))return;
        ctx.fillStyle = '#f9efdd'; ctx.strokeStyle = '#a69177'; ctx.lineWidth = 1;
        rr(x-9,y-9,18,17,4);ctx.fill();ctx.stroke();
        drawCup(x,y+5,m.drink,.49);
        return;
      }
      ctx.fillStyle = m.dst === 'make' ? '#e4f0f6' : '#fbf6ecdd'; ctx.strokeStyle = '#3f86c4'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 5, y + 17); ctx.lineTo(x, y + 25); ctx.lineTo(x + 5, y + 17); ctx.fill();
      drawCup(x, y + 11, m.drink, 0.78);
    });
  }
  function drawPatience(x,y,value,size=10) {
    for(let i=0;i<5;i++) {
      const px=x+(i-2)*(size+3);
      heart(px,y,size,'#d3c2af');
      const amount=Math.max(0,Math.min(1,value-i));
      if(amount){ctx.save();ctx.beginPath();ctx.rect(px-size/2,y-size,size*amount,size*2);ctx.clip();heart(px,y,size,value<2?'#b64d44':'#be766b');ctx.restore();}
    }
  }
  function drawGardenSpeech(x, y, text, tone='talk', time=0) {
    const width = 210, lines = [''];
    if (!text) return;
    ctx.save();
    ctx.font = '18px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
    for (const char of SUZHOU?Array.from(text).slice(0,15):text) {
      const i = lines.length - 1;
      if (char === '\n') lines.push('');
      else if (lines[i] && ctx.measureText(lines[i] + char).width > width) lines.push(char);
      else lines[i] += char;
    }

    const lineH = 24, w = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 26, height = lines.length * lineH + 10;
    let left=Math.max(12,Math.min(x-w/2,W-w-12)),top=Math.max(75,y-height-5);
    if(SUZHOU&&G.mode==='shop'){
      const safe=[[0,0],[0,-26],[-40,-10],[40,-10]].map(([dx,dy])=>({x:Math.max(12,Math.min(left+dx,W-w-12)),y:Math.max(66,top+dy),w,h:height+8})).find(labelClear);
      if(!safe||!G.serviceSpeech?.()){ctx.restore();return;}
      left=safe.x;top=safe.y;reserveInk(safe);
    }
    const tail=Math.max(left+12,Math.min(left+w-12,x));
    const theme=({bad:['#ffe9de','#b65343'],water:['#e5f4f5','#6995a3'],order:['#fff1ce','#aa8049'],followup:['#f7e7f0','#a57794'],happy:['#f8eed2','#ae863e'],bill:['#fff0d3','#b78641'],greet:['#eef1db','#8d9a60']}[tone]||['#fff6e7f8','#ac8a6d']);
    const entrance=time>0?Math.min(1,time/0.25):1;
    ctx.translate(0,-(1-entrance)*9); ctx.globalAlpha*=0.4+0.6*entrance;
    ctx.fillStyle = theme[0]; ctx.strokeStyle = theme[1]; ctx.lineWidth = tone==='bad'?2.3:1.2;
    ctx.shadowColor = '#5c463846'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 2;
    ctx.beginPath(); ctx.roundRect(left, top, w, height, 8); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tail - 6, top + height - 1); ctx.lineTo(tail + 1, top + height + 5);
    ctx.lineTo(tail + 6, top + height - 1); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#58463e';
    lines.forEach((line, i) => ctx.fillText(line, left + w / 2, top + 5 + lineH * (i + 0.5)));
    if(['happy','followup','bad'].includes(tone)&&time<0.72){
      ctx.fillStyle=theme[1];const r=4+Math.sin(time*11)*2, xx=left+w-5,yy=top-4-time*12;
      ctx.beginPath();ctx.moveTo(xx-r,yy);ctx.lineTo(xx,yy-r*1.5);ctx.lineTo(xx+r,yy);ctx.lineTo(xx,yy+r*1.5);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    return true;
  }
  function drawGuestTaste(){
    const c=G.reviewTaste?.c||G.customers.find(c=>c.table&&c.tasteCallout?.until>G.t);
    if(!c?.table||!c.tasteCallout||G.orderOpen)return;
    const p=memberPos(c,0);
    drawGardenSpeech(p.x,p.y-95*K(p.y),c.tasteCallout.text,'happy');
  }
  function drawGuestChatter(){
    if(G.orderOpen)return;
    const visitor=G.customers.find(c=>c.easter?.introUntil>G.t&&inLine(c)&&c.state!=='called');
    if(visitor){const p=memberPos(visitor,0);drawGardenSpeech(p.x,p.y-96*K(p.y),visitor.type.greeting,'greet');return;}
    const time=guestChatTime();
    const c=G.customers.find(c=>c.chatter&&c.chatter.until>G.t&&c.chatter.states.includes(c.state)&&(!c.chatter.time||c.chatter.time===time));
    if(!c)return;
    const p=memberPos(c,0),chat=c.chatter;
    if(drawGardenSpeech(p.x,p.y-93*K(p.y),chat.text,'talk',3.4-(chat.until-G.t))){
      chat.shown=true;
      (G.chatSeen||=new Set()).add(chat.id);
    }
  }
  function drawPartyUI(c) {
    if(c.state==='approach'||c.state==='checkingMenu')return;
    if(SUZHOU){
      const justCalled=(G.selected===c&&G.t-(c.greetedAt??-Infinity)<1.1)||c.state==='following'&&G.t-(c.calledAt??-Infinity)<.85;
      if(justCalled||c.state==='called'){drawGardenSpeech(c.x,c.y-96*K(c.y),'到号啦！','greet');return;}
      if(inLine(c)){queueChip(c);return;}
      if(c.state==='browse'||c.state==='leaving'){
        if(c.sayT>0&&(c.state==='browse'||['bad','closing'].includes(c.sayStyle)))drawGardenSpeech(c.x,c.y-105*K(c.y),c.say,c.sayStyle);
        return;
      }
      if(!c.table||!seated(c)||c.state==='toSeat')return;
      drawMood(c);
      drawDrinkWants(c);
      if(c.state==='thirsty')return tableChip(c,'water','上茶水');
      if(c.state==='ordering')return tableChip(c,c.upset?'cross':'order',c.recovery||c.upset?'补单':c.followup?'续单':c.type.kind==='omakase'?'主厨推荐':'点单');
      if(c.state==='waitFood'&&hasTableRequest(c))return tableChip(c,null,'上菜');
      if(c.state==='bill')return tableChip(c,'bill','结账');
      return;
    }
    const a = anchor(c); drawMood(c); drawDrinkWants(c);
    if (inLine(c)) {
      if (c.sayT > 0 && c.state === 'called') bubble(c.x, c.y - 112, c.say, { size: 19 });
      queueChip(c); return;
    }
    if (c.state === 'browse') {
      if (c.say) bubble(c.x, c.y - 112, c.say, { size: 19 });
      else bubbleIcon(c.x, c.y - 100, 'wait', '看菜单', '#fbf6ec', 16);
      return;
    }
    if (c.table && seated(c) && c.state !== 'toSeat') {
      const oma = c.type.kind === 'omakase', w = G.waiter;
      const waiting = c.members.filter((m) => m.st === 'cook'), want = oma && c.members.find((m) => m.st === 'none' && m.want);
      const t = c.table;
      if (oma && ['reading', 'ordering', 'ordering-open', 'waitFood', 'thirsty'].includes(c.state)) { // 随缘客：已解锁的喜好排在牌子上面
        const dx = dexOf(c.type.id), ks = c.type.likes.filter((x) => dx.likes.includes(x)).map((x) => [x, 'heart']).concat(c.type.hates.filter((x) => dx.hates.includes(x)).map((x) => [x, 'cross']));
        label('随缘', t.chip.x + 22, t.chip.y - 50, 17, '#8a5a8a', '#fbf6ec');
        ks.slice(0, 3).forEach(([x2, b], i) => { const xx = t.chip.x + 60 + i * 32, yy = t.chip.y - 66; const im = icon(x2), bi = icon(b); ctx.fillStyle = '#fbf6ecdd'; ctx.beginPath(); ctx.arc(xx, yy + 14, 16, 0, 7); ctx.fill(); if (im.complete) ctx.drawImage(im, xx - 14, yy, 28, 28); if (bi.complete) ctx.drawImage(bi, xx + 4, yy - 4, 15, 15); });
      }
      if (c.sayT > 0) { tableChip(c, 'order', c.say.length > 6 ? c.say.slice(0, 6) + '…' : c.say, '#fbf6ec'); return; }
      if(c.state==='thirsty')return tableChip(c,'water','先要水','#e4f0f6');
      if (c.state === 'ordering' && c.followup) return tableChip(c,'order','续单');
      if (c.state === 'ordering') return c.upset ? tableChip(c, 'cross', '换一道', '#fbdcd8') : want ? tableChip(c, want.want, `想吃${want.want}`, '#fff3c4') : tableChip(c, 'order', '点单', '#fff3c4');
      if (c.state === 'reading') return tableChip(c, 'wait', '看菜单');
      if (c.state === 'waitFood' && w.tickets.some((tk) => tk.c === c)) return tableChip(c, 'order', '没送单', '#fde7c8');
      if (c.state === 'waitFood' && waiting.length) return tableChip(c, null, waiting.length > 1 ? `等×${waiting.length}` : '等菜', '#fbf6ec', waiting[0].dish);
      if (c.state === 'bill') return tableChip(c, 'bill', '结账', '#e4f4d8');
      if (c.state === 'linger') return tableChip(c, 'heart', c.size > 1 ? '聊天中' : '坐一会', '#fbeef0');
      if (c.state === 'eating') return tableChip(c, 'eat', c.members.some((m) => m.dst === 'make') ? (c.members.every((m) => m.dst !== 'make' || m.drink === 'water') ? '等茶水' : '等茶') : '好香');
      return tableChip(c, 'wait', '…');
    }
    if (c.state === 'leaving') { if (c.sayT > 0) bubble(a.x, a.y - 8, c.say, { size: 19 }); return; }
    if (G.selected === c) { ctx.strokeStyle = '#f2a33a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(c.x, c.y + 2, 30 + c.size * 14, 14, 0, 0, 7); ctx.stroke(); }
    for (let i = 0; i < 5; i++) heart(a.x - 30 + i * 15, a.y + 8, 12, c.hearts >= i + 0.5 ? (c.hearts < 2 ? '#ff4d4d' : '#ef6f7a') : '#d9cfc6');
    if (c.watered) { const im=SUZHOU?gardenCupArt('water'):icon('water'); if (im.complete) ctx.drawImage(im, a.x + 54, a.y - 4, 22, 22); }
    const oma = c.type.kind === 'omakase';
    if (oma && c.state !== 'queue' && c.state !== 'enter') label('随缘', a.x - 66, a.y + 9, 15, '#8a5a8a');
    // 随缘客头顶的图鉴引导：已解锁的喜欢 / 不吃
    if (oma && ['reading', 'ordering', 'ordering-open', 'waitFood', 'thirsty'].includes(c.state)) {
      const dx = dexOf(c.type.id), ks = c.type.likes.filter((t) => dx.likes.includes(t)).map((t) => [t, 'heart']).concat(c.type.hates.filter((t) => dx.hates.includes(t)).map((t) => [t, 'cross']));
      ks.slice(0, 6).forEach(([t, b], i) => { const x = a.x - (Math.min(6, ks.length) - 1) * 15 + i * 30, y = a.y + 22; const im = icon(t), bi = icon(b); ctx.fillStyle = '#fbf6eccc'; ctx.beginPath(); ctx.arc(x, y + 12, 15, 0, 7); ctx.fill(); if (im.complete) ctx.drawImage(im, x - 13, y - 1, 26, 26); if (bi.complete) ctx.drawImage(bi, x + 4, y - 4, 14, 14); });
    }
    const waiting = c.members.filter((m) => m.st === 'cook');
    const want = oma && c.members.find((m) => m.st === 'none' && m.want);
    if (c.sayT > 0) bubble(a.x, a.y - 8, c.say, { size: 19 });
    else if (c.state === 'thirsty') bubbleIcon(a.x, a.y - 8, 'water', '先要水', '#e4f0f6');
    else if (c.state === 'ordering') { if (c.upset) bubbleIcon(a.x, a.y - 8, 'cross', '换一道', '#fbdcd8'); else if (want) bubbleIcon(a.x, a.y - 8, want.want, `想吃${want.want}`, '#fff3c4'); else bubbleIcon(a.x, a.y - 8, 'order', '点单', '#fff3c4'); }
    else if (c.state === 'reading') bubbleIcon(a.x, a.y - 8, 'wait', '看菜单', '#fbf6ec', 16);
    else if (c.state === 'waitFood' && waiting.length) bubbleDish(a.x, a.y - 8, waiting[0].dish, waiting.length > 1 ? `还差${waiting.length}` : '');
    else if (c.state === 'called') bubbleIcon(a.x, a.y - 8, 'wait', '等领位', '#fbf6ec', 16);
    else if (c.state === 'bill') bubbleIcon(a.x, a.y - 8, 'bill', '结账', '#e4f4d8');
    else if (c.state === 'eating') bubbleIcon(a.x, a.y - 8, 'eat', '好香', '#fbf6ec', 16);
    else if (c.state === 'queue' || c.state === 'enter') bubbleIcon(a.x, a.y + 4, 'wait', `${c.size}位`, '#fbf6ec', 14);
  }
  function drawCat(img,x,y,face,walking,s=1,gait=null,distance=0,idle=null,motion='walk'){
    const t = performance.now() / 1000;
    const bob = walking ? -Math.abs(Math.sin(t * (SUZHOU ? 5 : 12))) * (SUZHOU ? 1 : 6) : 0;
    const rot = walking && !SUZHOU ? Math.sin(t * 12) * 0.06 : 0;
    ctx.fillStyle = '#00000020'; ctx.beginPath(); ctx.ellipse(x, y, 34 * s, 9 * s, 0, 0, 7); ctx.fill();
    const penpen=gait==='penpen_empty';
    const steps=walking&&gait?(penpen?penpenSprite(SPR.pLook,motion):'s_'+gait+'_walk'):null;
    if(SUZHOU&&steps&&drawGardenWalk(steps,x,y,146*s,face<0,distance))return 0;
    ctx.save(); ctx.translate(x, y + bob); ctx.rotate(rot); ctx.scale((face < 0 ? -1 : 1) * s, s);
    if (idle) ctx.transform(1, 0, idle.lean, idle.stretch, 0, 0);
    const grooming=gait==='laoda'&&idle?.pose==='groom';
    const pose=grooming?gardenArt('s_laoda_groom'):idle?.pose&&gait?(penpen?penpenSprite(SPR.pLook,typeof idle.pose==='string'?idle.pose:'blink'):gardenArt('s_'+gait+'_idle')):null;
    if (ok(pose)) {
      if(grooming){const height=106,width=height*pose.naturalWidth/pose.naturalHeight;ctx.drawImage(pose,-width/2,-height,width,height);}
      else ctx.drawImage(pose,-73,-128,146,146);
    }
    else if (PAINTED.has(img)) {
      if (ok(img)) {
        ctx.drawImage(img, -73, -128, 146, 146);
      }
    }
    else if (img && img.complete) ctx.drawImage(img, -52, -110, 104, 114);
    ctx.restore();
    return bob;
  }
  function drawMealTray(meal, x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    const art=gardenArt('serving_tray_g074','webp');
    const width=meal.length>2?76:meal.length===2?71:61;
    if(ok(art)){
      const height=width*art.naturalHeight/art.naturalWidth;
      ctx.drawImage(art,-width/2,8-height,width,height);
    }
    const slots=meal.length>2?[[-13,-12],[13,-12],[-13,-3],[13,-3]]:meal.length===2?[[-15,-5],[15,-5]]:[[0,-5]];
    const size=meal.length===1?.64:meal.length===2?.48:.45;
    slots.slice(0,meal.length).forEach(([px,py],i)=>drawPlate(px,py,meal[i],size,false));
    tableTag(meal[0].table,width/2-6,5,13);
    ctx.restore();
  }
  function drawHands(actor, k, bob, staff = false) {
    const face=actor.face||1;
    const held=actor.hands[0]||(SUZHOU&&!staff&&actor.tickets?.length?{kind:'ticket'}:null);
    if(SUZHOU&&!staff&&actor.sinkDrop===undefined&&held&&['plate','dish','water','ticket'].includes(held.kind)){
      const {image,anchors}=penpenModel(SPR.pLook||PAINT_DEFAULT);
      const [gripX,gripY]=ok(image)&&anchors?anchors.paw:[171,136];
      const px=-73+gripX*146/256,py=-128+gripY*146/256,sc=1.18*k;
      const x=actor.x+face*px*sc,y=actor.y+py*sc+bob;
      if(held.kind==='plate')drawPlate(x,y,null,.55*k,false);
      else if(held.kind==='dish')drawMealTray(actor.hands,x,y,.91*k);
      else if(held.kind==='water')drawCup(x+face*6*k,y+5*k,'water',.59*k);
      else drawHeldTicket(x,y,k,face);
      if(SPR.pPaint){
        const im=penImg(false,false);
        if(ok(im)){
          ctx.save();ctx.translate(actor.x,actor.y+bob);ctx.scale(face*sc,sc);
          const small=held.kind==='ticket'||held.kind==='water';
          ctx.beginPath();ctx.ellipse(px,py,small?6.4:8.4,small?4.3:5.9,-.12,0,Math.PI*2);ctx.clip();
          ctx.drawImage(im,-73,-128,146,146);ctx.restore();
        }
      }
      return;
    }
    if(SUZHOU&&actor.sinkDropAct?.kind==='discard'){
      const choices=actor.sinkDropAct.dishes,dishes=actor.hands.filter(h=>h.kind==='dish');
      const x=actor.x+face*25*k,y=actor.y-56*k+bob;
      const remaining=dishes.filter(h=>!selectedForDiscard(h,choices));
      if(remaining.length)drawMealTray(remaining,x,y,.87*k);
      const p=Math.min(1,actor.sinkDrop/SINK_DROP_TIME),ease=p*p*(3-2*p);
      if(p<.96)dishes.filter(h=>selectedForDiscard(h,choices)).forEach((h,i)=>{
        drawPlate(x+(SINK.x-x)*ease+i*5*k,y+(SINK.y-5-y)*ease-7*Math.sin(Math.PI*p),h,(.53-.27*ease)*k,false);
      });
      return;
    }
    if(SUZHOU && held?.kind==='dish'){
      drawMealTray(actor.hands,actor.x+face*25*k,actor.y-56*k+bob,0.87*k);return;
    }
    actor.hands.forEach((h, i) => {
      const x = actor.x + (SUZHOU ? face*(staff?24:32)+i*5 : staff&&actor.sinkDrop===undefined?32/k:i?42:-42)*k;
      const y = actor.y - (staff ? 50 : 56 * k) + bob;

      const progress = actor.sinkDrop === undefined || !sinkDiscard(h) ? 0 : Math.min(1, actor.sinkDrop / SINK_DROP_TIME);
      if (!SUZHOU || !progress) { drawHeld(h, x, y, k); return; }
      const drop = progress * progress * (3 - 2 * progress);
      if (drop >= 0.96) return;
      const px = x + (SINK.x + i * 5 - x) * drop;
      const py = y + (SINK.y - 5 - y) * drop - 6 * Math.sin(Math.PI * drop);
      ctx.save(); ctx.translate(px, py); ctx.rotate(-drop * 0.24);
      const shrink = 1 - 0.51 * drop;
      ctx.scale(shrink, shrink);
      drawHeld(h, 0, 0, k);
      ctx.restore();
    });
  }
  function drawHeldTicket(x,y,k,face){
    ctx.save();ctx.translate(x+face*7*k,y-1*k);ctx.rotate(face*.15);ctx.scale(k,k);
    ctx.fillStyle='#f5e6c9';ctx.strokeStyle='#8b6c51';ctx.lineWidth=.9;
    rr(-6,-9,12,17,2);ctx.fill();ctx.stroke();
    ctx.strokeStyle='#a0785d';ctx.beginPath();
    for(const line of [-4,0,4]){ctx.moveTo(-3,line);ctx.lineTo(line===4?1:3,line);}
    ctx.stroke();ctx.restore();
  }
  function drawWaiter() {
    const w = G.waiter, walking = w.roaming || w.manualPath?.length || (!!w.busyAct && w.path.length);
    const k = K(w.y);
    const frame = walking && SPR.pWalk && SPR.pWalk[w.back ? 1 : 0][Math.floor((w.walkDistance || 0) / 22) % 4];
    const waving=!walking&&G.t-(w.waveAt??-10)<1.4;
    const idle = waving?{pose:true,lean:.05*Math.sin((G.t-w.waveAt)*16),stretch:1.04}:crewIdle('penpen', !walking && !w.busyAct && !w.wash && !w.brew && w.sinkDrop === undefined);
    const blink = SUZHOU ? idle?.pose : w.blinkT < 0;
    const motion=w.hands.length||w.tickets.length?'carry':w.back?'walkBack':'walk';
    const bob=drawCat(ok(frame)?frame:penImg(w.back&&walking,blink),w.x,w.y,w.face,walking,
      (SUZHOU?1.18:1.05)*k,SPR.pPaint?(SUZHOU?'penpen_empty':'penpen'):null,w.walkDistance,idle,motion);
    if(waving){
      const s=Math.sin((G.t-w.waveAt)*18);
      ctx.save();ctx.strokeStyle='#a86539';ctx.lineWidth=1.8;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(w.x+38*k,w.y-(88+s*4)*k);ctx.quadraticCurveTo(w.x+48*k,w.y-100*k,w.x+45*k,w.y-110*k);
      ctx.moveTo(w.x+44*k,w.y-(79+s*4)*k);ctx.quadraticCurveTo(w.x+59*k,w.y-89*k,w.x+58*k,w.y-100*k);ctx.stroke();ctx.restore();
    }
    if (w.sinkDrop === undefined) drawHands(w, k, bob);
    if(!SUZHOU&&w.tickets.length){ const im = icon('order'); if (im.complete) ctx.drawImage(im, w.x + 18 * k, w.y - 132 * k, 30, 30); label(`单×${w.tickets.length}`, w.x + 33 * k, w.y - 92 * k, 17, '#8a5a10', '#fbf6ec'); }
  }
  function drawStaff(sf) {
    const moving = sf.roaming || (sf.task && sf.path.length), zz = !sf.task && resting(sf.id);
    const prank = G.mischief;
    const idle = crewIdle(sf.id, !moving && !sf.task && !sf.hands.length && prank?.actor !== sf);
    if (SUZHOU && prank?.actor === sf && gardenSprite(prank.caught ? 's_laoer_caught' : 's_laoer_nibble', sf.x, sf.y, 70)) return;
    drawCat(P('s_' + sf.id) || (sf.back && moving ? custImgBack(sf.id) : custImg(sf.id)), sf.x, sf.y, sf.face, moving, (sf.id === 'mimi' ? 0.8 : 0.92) * K(sf.y) * (SUZHOU ? 1.13 : 1), sf.id, sf.walkDistance, idle);
    if (sf.sinkDrop === undefined) drawHands(sf, K(sf.y), 0, true);
    if (zz) { const t = performance.now() / 1000; ctx.fillStyle = '#4a6384'; ctx.font = `bold 18px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('z', sf.x + 26, sf.y - 96 - (t * 8 % 10)); ctx.fillText('Z', sf.x + 38, sf.y - 112 - (t * 8 % 10)); } // 主人 11/26：店员脚下不写字
  }
  function drawHost(){
    const actor=G.greeter;
    if(actor.outing?.phase==='away')return;
    if(actor.x<991||actor.y>=doorLine(actor.x)){drawIdleShuai(actor);return;}
    ctx.save();ctx.beginPath();traceGardenDoor(CUR_SE!=='winter'||G.doorBlend>=.62);ctx.clip();drawIdleShuai(actor);ctx.restore();
  }
  function drawHostWalk(actor,art,size=1.02){
    const {x,y,walkDistance=0,face=1}=actor;
    const stride=Math.sin(walkDistance/10),w=art.naturalWidth,h=art.naturalHeight;
    const frame=G.mode==='shop'?146:114;
    const splitX=w*.5,splitY=h*.73,leg=h-splitY,scaleX=frame/w,scaleY=frame/h;
    const doorDepth=G.mode==='shop'&&x>991&&y<doorLine(x)?Math.max(.66,1-(doorLine(x)-y)*.004):1;
    const depth=size*doorDepth;
    ctx.fillStyle='#00000019';ctx.beginPath();ctx.ellipse(x,y,23*depth,5.8*depth,0,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(x,y);ctx.scale(face*depth,depth);ctx.translate(-frame/2,-frame*.876-Math.abs(stride));
    ctx.drawImage(art,0,0,w,splitY,0,0,frame,splitY*scaleY);
    for(const side of [-1,1]){
      const sourceX=side<0?0:splitX;
      const swing=side*stride;
      ctx.save();ctx.translate(sourceX*scaleX,splitY*scaleY);
      ctx.transform(1,0,4.5*swing/(leg*scaleY),1-Math.max(0,swing)*.16,0,0);
      ctx.drawImage(art,sourceX,splitY,splitX,leg,0,0,splitX*scaleX,leg*scaleY);ctx.restore();
    }
    ctx.restore();
  }
  function drawIdleShuai(actor) {
    const {x,y}=actor,art=P('s_shuai')||SPR.dancer;
    const outing=actor.outing;
    const guided=actor.seatJob||actor.returning;
    if((guided||actor.patrol||outing&&G.t-outing.at>=.55)&&actor.path.length&&ok(art)){drawHostWalk(actor,art);return;}
    const beat = guided ? G.t-(actor.escortAt??-20) : G.t - (G.greetSince ?? -20);
    const stowing=outing?.phase==='out'&&G.t-outing.at<.55;
    const greeting=!outing&&beat>=0&&beat<2.2, motion=guided?'fan':G.greetMotion;
    if(greeting&&motion==='step'){drawDancer(x,y,1,{phase:beat,s:.84});return;}
    const bow=greeting&&motion==='bow', dip=bow?Math.sin(Math.min(1,beat/1.2)*Math.PI):0;
    const lift=greeting&&!bow?Math.sin(Math.min(1,beat/1.3)*Math.PI)*4:-6*dip;
    ctx.save();ctx.translate(x,y);ctx.rotate(bow?.18*dip:greeting?Math.sin(beat*5)*.047:0);
    const pose = stowing ? {pose:true,lean:-.075,stretch:.94} : greeting ? { pose:true, lean:Math.sin(beat*7)*0.035, stretch:1 } : crewIdle('shuai',!actor.roaming);
    drawCat(P('s_shuai') || SPR.dancer, 0, -lift, greeting ? 1 : actor.face || 1, actor.roaming, 1.02, actor.roaming ? null : 'shuai', actor.walkDistance, pose);
    if (greeting && motion==='fan' && beat < 1.35) {
      ctx.strokeStyle = '#b77c4e'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(33,-66); ctx.quadraticCurveTo(52,-74,48,-85); ctx.moveTo(40,-60);ctx.quadraticCurveTo(61,-70,60,-79); ctx.stroke();
    }
    ctx.restore();
  }
  const DANCE_SPOT = SUZHOU ? HOST_POST : { x: 760, y: 690 };
  function drawDancer(x0,y0,k=1,local=null){
    const t=local?.phase??performance.now()/1000,size=local?.s??1;
    const x=x0+Math.sin(t*4)*(local?7:14);
    ctx.save();ctx.translate(x0,y0);ctx.scale(size,size);ctx.translate(-x0,-y0);ctx.globalAlpha*=k;
    ctx.fillStyle = '#00000018'; ctx.beginPath(); ctx.ellipse(x, y0, 34, 9, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(x, y0 - Math.abs(Math.sin(t * 8)) * 14); ctx.rotate(Math.sin(t * 6) * 0.22); ctx.scale(Math.sin(t * 2) > 0 ? 1 : -1, 1);
    const di = P('s_shuai_dance');
    if (di) {
      ctx.drawImage(di, -73, -128, 146, 146);
    } else if (SPR.dancer.complete) ctx.drawImage(SPR.dancer, -52, -110, 104, 114);
    ctx.restore();
    const note=icon('note');
    if(ok(note)){ctx.drawImage(note,x-76,y0-138+Math.sin(t*8)*8,25,25);ctx.drawImage(note,x+59,y0-127-Math.sin(t*8)*8,21,21);}
    ctx.restore();
  }
  function drawQueueBadges() {
    const w = G.waiter;
    w.queue.forEach((a, i) => {
      const s = targetSpot(a);
      let x = s.x + 50, y = s.y - 50;
      if (a.kind === 'table') { x = a.table.cx + a.table.rx - 10; y = a.table.cy - a.table.ry - 20; }
      if (a.kind === 'seat' || a.kind === 'give') { const tb = a.kind === 'seat' && a.phase === 2; x = tb ? a.table.cx + a.table.rx - 10 : a.cust.x + 40; y = tb ? a.table.cy - a.table.ry - 20 : a.cust.y - 100; }
      if (a.kind === 'tea' || a.kind === 'snack') { x = TEA.cx + 60; y = TEA.cy - 90; }
      if (a.kind === 'pass') {
        const slot = a.step === 'pickup' && PASS.slots[readyMeals().findIndex((dishes) => dishes.includes(a.order))];
        const point=a.step==='return'?PASS_POINT:TICKET_POINT;
        x = SUZHOU ? slot?.[0] ?? point.x : 340;
        y = (SUZHOU ? slot?.[1] ?? point.y : 470) - (i % 2) * 10;
      }
      if (a.kind === 'water') { x = WATER.x + 34; y = WATER.y - 40; }
      if(SUZHOU)G.serviceOverlays.push({x:x-13,y:y-14,w:26,h:25});
      ctx.save(); ctx.globalAlpha = 0.85; ctx.fillStyle = '#f2a33a'; // 排着要去的地方：小爪印（不标数字）
      ctx.beginPath(); ctx.ellipse(x, y + 4, 8, 7, 0, 0, 7); ctx.fill();
      for (const [dx, dy] of [[-8, -6], [-3, -10], [3, -10], [8, -6]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, 3, 0, 7); ctx.fill(); }
      ctx.restore();
    });
  }
  function drawFloats(ox = 0, oy = 0) {
    for (const f of G.floats) {
      const life = f.life || 1.6, y = f.y - oy - Math.min(f.t, 1) * 34, x = f.x - ox;
      ctx.globalAlpha = Math.max(0, Math.min(1, (life - f.t) / 0.5));

      if (SUZHOU && G.mode === 'shop') {
        ctx.save(); ctx.font = '16px "PingFang SC","Microsoft YaHei",sans-serif';
        const tone = f.ico==='bill' ? ['#fff0cc','#a67733'] : f.ico==='cross' ? ['#ffe5db','#a75141'] : f.ico==='heart' ? ['#fae7eb','#a85f77'] : f.ico==='water' ? ['#e8f4f0','#5d8790'] : ['#fbf2e1ec',f.col||'#9f8069'];
        const im = typeof f.ico==='string'?icon(f.ico):null, pad=ok(im)?22:0;
        if(!f.text&&ok(im)){ctx.drawImage(im,x-11,y-11,22,22);ctx.restore();ctx.globalAlpha=1;continue;}
        const w=ctx.measureText(f.text).width+18+pad,left=Math.max(6,Math.min(W-w-6,x-w/2));
        if(!reserveInk({x:left,y:y-15,w,h:29})){ctx.restore();ctx.globalAlpha=1;continue;}
        ctx.fillStyle=tone[0];ctx.strokeStyle=tone[1];ctx.lineWidth=1.2;
        rr(left,y-13,w,26,7);ctx.fill();ctx.stroke();
        if(ok(im))ctx.drawImage(im,left+5,y-9,18,18);
        ctx.fillStyle=tone[1];ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(f.text,left+(w+pad)/2,y+0.5);
        if(f.t<.55&&['bill','heart','cross'].includes(f.ico)){
          for(const dx of [-1,1]){
            const px=left+w/2+dx*(w/2+4+f.t*18),py=y-9-f.t*16;
            ctx.beginPath();ctx.arc(px,py,Math.max(1,3-f.t*3),0,Math.PI*2);ctx.fill();
          }
        }
        ctx.restore(); ctx.globalAlpha = 1;
        continue;
      }
      ctx.font = `24px ${FONT}`; const tw = ctx.measureText(f.text).width;
      if (f.ico) {
        const im = typeof f.ico === 'object' ? fishImg(f.ico.fish) : icon(f.ico), iw = typeof f.ico === 'object' ? 56 : 34;
        if (im.complete) ctx.drawImage(im, x - tw / 2 - iw - 4, y - (typeof f.ico === 'object' ? 18 : 17), iw, typeof f.ico === 'object' ? 35 : 34);
      }
      label(f.text, x, y, 24, f.col, '#fff', 5);
      ctx.globalAlpha = 1;
    }
  }

  // 大地图先画到一张离屏画布上，之后每帧只裁一块
  let WORLD_CV = null; const WS = 1.5;
  function worldCanvas() {
    if (WORLD_CV || !WORLD_IMG.complete) return WORLD_CV;
    const c = document.createElement('canvas'); c.width = WORLD_W * WS; c.height = WORLD_H * WS;
    const x = c.getContext('2d'); x.drawImage(WORLD_IMG, 0, 0, c.width, c.height);
    x.setTransform(WS, 0, 0, WS, 0, 0);
    const old = ctx; // 用同一个 label 函数把地名写上去
    for (const l of WORLD_LABELS.filter((l) => !MAP_SPR || !/[→←]|盆盆餐厅/.test(l.t))) { x.font = `${l.size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; if (l.stroke) { x.lineWidth = l.lw; x.strokeStyle = l.stroke; x.strokeText(l.t, l.x, l.y); } x.fillStyle = l.fill; x.fillText(l.t, l.x, l.y); }
    WORLD_CV = c; return c;
  }

  function drawYardShuai(D){
    const actor=D.companions?.shuai;
    if(!actor)return;
    const {x,y}=actor,visit=D.shuaiVisit,t=G.ambientTime;
    const seatedPose=visit?.t>0?visit.kind:actor.hobby;
    const sprite=['chess','dumpling','tea','fish'].includes(seatedPose)
      ?gardenArt('shuai_yard_'+seatedPose+'_g079','webp'):null;
    if(!actor.roaming&&actor.hobby==='trade'&&!actor.tradeReturn&&!visit)return;
    if(!actor.roaming&&ok(sprite)){
      const h=78,w=h*sprite.naturalWidth/sprite.naturalHeight;
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(t*(seatedPose==='fish'?2.1:3.1))*.018);
      ctx.scale(seatedPose==='fish'?-1:1,1+Math.sin(t*2.7)*.018);ctx.drawImage(sprite,-w/2,-h,w,h);ctx.restore();
      if(seatedPose==='chess')drawYardChess();
      if(seatedPose==='dumpling'){
        const plate=yardPoint([273,699]);
        drawPlate(plate.x,plate.y,{dish:'xiajiao'},.39,false);
      }
      if(seatedPose==='tea'){
        const plate=yardPoint([264,698]);
        drawCup(plate.x+7,plate.y+3,'water',.47);
      }
      if(seatedPose==='fish'){
        const wave=Math.sin(t*2.1)*1.1;
        ctx.save();ctx.strokeStyle='#685b488c';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(x+40,y-71+wave);ctx.quadraticCurveTo(x+43,y-34,x+49,y-12+wave);ctx.stroke();
        const buoy=gardenArt('fishing_float_g076','webp');
        if(ok(buoy))ctx.drawImage(buoy,x+45,y-20+wave,8,11);
        ctx.restore();
      }
      return;
    }
    if(!actor.roaming&&actor.hobby==='dance'){
      drawDancer(x,y,.97,{phase:actor.hobbyWait,s:.65});return;
    }
    const art=P('s_shuai')||SPR.dancer;
    if(actor.roaming&&ok(art)){
      drawHostWalk(actor,art,.65);
      if(actor.tradeReturn)spr('d_vegbasket',x+(actor.face||1)*17,y-12,24);
      return;
    }
    const working=actor.hobby==='harvest';
    const pose=working?{pose:true,lean:Math.sin(t*3.2)*.15,stretch:.92}:crewIdle('shuai',!actor.roaming);
    drawCat(art,x,y,-1,false,.64,'shuai',actor.walkDistance,pose);
    if(working||actor.tradeReturn)spr('d_vegbasket',x+(actor.face||1)*20,y-12,27);
  }
  function drawYardChess(){
    const {x,y}=yardPoint([268,697]);
    ctx.save();ctx.translate(x,y);ctx.transform(1,-.11,.47,.38,0,0);
    ctx.fillStyle='#c29761';ctx.strokeStyle='#836143';ctx.lineWidth=1.8;
    rr(-27,-26,54,54,2);ctx.fill();ctx.stroke();
    ctx.beginPath();
    for(let a=-19;a<=19;a+=6.35){ctx.moveTo(a,-19);ctx.lineTo(a,19);ctx.moveTo(-19,a);ctx.lineTo(19,a);}
    ctx.strokeStyle='#8e6c4bc7';ctx.lineWidth=.9;ctx.stroke();
    const stones=[[-13,-13,true],[6,-12,false],[0,0,true],[12,6,false],[-6,6,true],[-12,13,false]];
    for(const [a,b,dark] of stones){ctx.fillStyle=dark?'#514b46':'#fff2d6';ctx.beginPath();ctx.arc(a,b,2.8,0,Math.PI*2);ctx.fill();}
    ctx.restore();
  }
  function yardTag(x, y, text, active = false) {
    ctx.save();
    ctx.font = (active ? '700 24px ' : '19px ') + '"PingFang SC","Microsoft YaHei",sans-serif';
    const w = ctx.measureText(text).width + 20;
    ctx.fillStyle = active ? '#f9e8be' : '#fff7e4e8';
    ctx.strokeStyle = active ? '#a7804c' : '#927b60b0'; ctx.lineWidth = active ? 1.5 : 0.85;
    rr(x - w / 2, y - 17, w, 32, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#554332'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y - 1);
    ctx.restore();
  }
  function interpolateBed(corners, x, y) {
    const [a, b, c, d] = corners;
    return yardPoint([
      (a[0] + (b[0] - a[0]) * x) * (1 - y) + (d[0] + (c[0] - d[0]) * x) * y,
      (a[1] + (b[1] - a[1]) * x) * (1 - y) + (d[1] + (c[1] - d[1]) * x) * y,
    ]);
  }
  function yardWater() {
    const p = yardPoint(YARD.bobber), D = G.D, fish = D.fishing;
    const tick = (G.ambientTime || G.D.fishing?.t || performance.now() / 1000);
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = (tick * 0.21 + i / 3) % 1, x = p.x + 31 * i - 20, y = p.y + 10 + i * 9;
      ctx.globalAlpha = 0.24 * Math.sin(Math.PI * a); ctx.strokeStyle = '#f3fff7'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(x, y, 4 + a * 15, 1.8 + 5 * a, -0.08, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (fish && fish.stage !== 'ready') {
      const nibble = fish.stage === 'bite', y = p.y + (nibble ? 3 + Math.sin(fish.t * 15) * 3 : Math.sin(fish.t * 3));
      const hand={x:D.x+13,y:D.y-38}, tip={x:p.x-8,y:p.y-34};
      const bamboo=ctx.createLinearGradient(hand.x,hand.y,tip.x,tip.y);
      bamboo.addColorStop(0,'#76583d');bamboo.addColorStop(.55,'#a77b50');bamboo.addColorStop(1,'#b79a6b');
      ctx.strokeStyle=bamboo;ctx.lineCap='round';ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(hand.x,hand.y);
      ctx.quadraticCurveTo(p.x-38,p.y-73,tip.x,tip.y);ctx.stroke();
      ctx.strokeStyle='#e3d2a5';ctx.lineWidth=.85;ctx.beginPath();ctx.moveTo(tip.x,tip.y);
      ctx.quadraticCurveTo(p.x+3,p.y-16,p.x,y);ctx.stroke();
      if(nibble){
        const ripple=(fish.t*2.15)%1;ctx.strokeStyle='rgba(232,234,206,'+(.53*(1-ripple))+')';ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(p.x,y+5,5+ripple*15,2+ripple*5,0,0,Math.PI*2);ctx.stroke();
      }
      const floatArt=gardenArt('fishing_float_g076','webp');
      if(ok(floatArt)){
        const h=nibble?17:19,w=h*floatArt.naturalWidth/floatArt.naturalHeight;
        ctx.save();ctx.translate(p.x,y+4);ctx.rotate(-.17+Math.sin(fish.t*(nibble?12:3))*.14);
        ctx.drawImage(floatArt,-w/2,-h+1,w,h);ctx.restore();
      }
      if (nibble) yardTag(p.x, p.y - 22, '咬钩了', true);
    }
    ctx.restore();
  }
  function drawYardLetterPin(x,y){
    const bob=Math.sin((G.ambientTime||0)*2.7)*2;
    ctx.save();ctx.translate(x,y+bob);ctx.rotate(-.12);
    ctx.fillStyle='#f7e6c5';ctx.strokeStyle='#86694d';ctx.lineWidth=1.45;rr(-15,-10,30,19,3);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(-14,-9);ctx.quadraticCurveTo(0,7,14,-9);ctx.stroke();
    ctx.beginPath();ctx.arc(1,1,3.5,0,Math.PI*2);ctx.fillStyle='#ae5e50';ctx.fill();ctx.restore();
  }
  function drawYardGuidePath(actor){
    const spacing=25;let offset=12,previous=actor;
    ctx.save();ctx.fillStyle='#fff3cf';ctx.strokeStyle='#7d624c';ctx.lineWidth=1;
    for(const next of actor.path){
      const dx=next.x-previous.x,dy=next.y-previous.y,length=Math.hypot(dx,dy);
      for(;offset<length;offset+=spacing){
        const x=previous.x+dx*offset/length,y=previous.y+dy*offset/length;
        ctx.beginPath();ctx.ellipse(x,y,4,2.35,Math.atan2(dy,dx),0,Math.PI*2);ctx.fill();ctx.stroke();
      }
      offset-=length;previous=next;
    }
    ctx.restore();
  }
  function drawLockedBed(x,y){
    ctx.save();ctx.fillStyle='#f1e0c4';ctx.strokeStyle='#89694e';ctx.lineWidth=1.2;
    rr(x-14,y-11,28,23,6);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.arc(x,y-3,4,Math.PI,0);ctx.stroke();
    rr(x-6,y-3,12,10,2);ctx.fillStyle='#9b7755';ctx.fill();ctx.restore();
  }
  function drawYard(showUI=true) {
    const art = gardenArt('yard_' + CUR_SE, 'jpg');
    if (!ok(art)) return;
    ctx.drawImage(sceneryTone(art, true), 0, 0, W, H);
    const D=G.D, lesson=requiredFarmLesson(), target=yardGoal()?.place;
    const nodes = [];
    for (const [i, bed] of YARD.beds.entries()) {
      const site = yardPlace('plot', i);
      if(!plotOpen(i)){if(showUI)drawLockedBed(site.sign.x,site.sign.y-4);continue;}
      save.farm[i].cells.forEach((plant, k) => {
        if (!plant) return;
        const ground = interpolateBed(bed, 0.17 + 0.33 * (k % 3), 0.18 + Math.floor(k / 3) * 0.33);
        const crop = CROP_IMG[plant.k + Number(cellRipe(plant))];
        if (ok(crop)) {
          const w = cellRipe(plant) ? 34 : 24;
          ctx.drawImage(crop, ground.x - w / 2, ground.y - w + 5, w, w);
        }
      });
      if (!lesson || target === site) {
        const ripe = save.farm[i].cells.filter(cellRipe).length;
        const growing = save.farm[i].cells.filter(Boolean).length - ripe;
        const text=ripe?'可收 '+ripe:growing?'生长中 '+growing:'第 '+(i+1)+' 畦';
        if(target!==site)nodes.push(()=>yardTag(site.sign.x,site.sign.y-4,text,false));
      }
    }
    yardWater();
    if(showUI){
      for(const h of YARD_PLACES){
        if(h.id==='mail'){if(spotOpen('mail')&&save.mail)nodes.push(()=>drawYardLetterPin(h.sign.x+31,h.sign.y-21));continue;}
        if(h.id==='cottage'&&!spotOpen('cottage')){if(!lesson)nodes.push(()=>yardTag(h.sign.x,h.sign.y,'小屋未开放'));continue;}
        if(h.id==='plot'||!spotOpen(h.id)||lesson&&target!==h)continue;
        if(!['door','market','pond','coop','cottage','tea'].includes(h.id))continue;
        const name=({pond:'鱼塘',coop:'鸡舍',tea:'茶铺',cottage:'小屋'})[h.id]||h.name;
        nodes.push(()=>yardTag(h.sign.x,h.sign.y,name,target===h));
      }
      for(const node of nodes)node();
      drawFloats();
      if(D.task&&D.path.length)drawYardGuidePath(D);
    }
    for(const [id,park,size] of [['laoer',YARD.staff,.57],['mimi',YARD.helper,.5]]){
      if(id==='mimi'?!mimiOpen():!staffIds().includes(id))continue;
      const actor=D.companions?.[id]||yardPoint(park);
      drawCat(staffImg(id),actor.x,actor.y,actor.face||1,Boolean(actor.roaming),size,id,actor.walkDistance,crewIdle(id,!actor.roaming));
    }
    drawYardShuai(D);
    const walking=D.path.length>0,visit=D.shuaiVisit,band=visit?.t>0?Math.sin(visit.t*6):0;
    const idle=visit?.t>0?{pose:band>.25?'smile':'blink',lean:band*.042,stretch:1}:crewIdle('penpen',!walking&&!D.fishing);
    drawCat(penImg(D.back&&walking,false),D.x,D.y,visit?.t>0?1:D.face,walking,
      YARD.actorScale,SPR.pPaint?'penpen_empty':null,D.walkDistance,idle,D.back?'walkBack':'walk');
    if(visit?.t>0){
      if(visit.kind==='tea')drawCup(D.x+18,D.y-36+band*4,'water',.40);
      else drawPlate(D.x+18,D.y-32+band*2,{dish:'xiajiao'},.21,false);
    }
  }
  function refreshYardTask() {
    const box = $('#yard-task'), goal = yardGoal();
    const caught=G.D.catchNote, catchPanel=$('#yard-catch-note');
    catchPanel.hidden=!caught||G.D.fishing||G.ambientTime>=caught.until;
    if(!catchPanel.hidden)$('#yard-catch-name').textContent=caught.f.n+' · '+caught.cm+' cm';
    const day='第 '+save.day+' 天';
    const meter={'menu-one':day+' · 1 / 4',seed:day+' · 2 / 4','market-intro':day+' · 3 / 4',plant:day+' · 4 / 4',
      'menu-two':day+' · 1 / 5',harvest:day+' · 2 / 5','seed-shop':day+' · 3 / 5','market-two':day+' · 4 / 5',replant:day+' · 5 / 5',
      fish:day+' · 1 / 3',plan:day+' · 2 / 3',buy:day+' · 3 / 3'};
    box.hidden = !goal || Boolean(G.D.fishing)||!catchPanel.hidden;
    if (box.hidden) return;
    const button = $('#yard-task-go');
    const travel = goal.place && G.D.task === goal.place && G.D.path.length > 0;
    button.disabled = Boolean(travel);
    button.hidden=goal.place?.id==='door'||['open','energy','menu','decorate'].includes(goal.action);
    button.textContent=travel?'正在前往':goal.place?'去'+goal.place.name:goal.action==='visit'?'找阿福':'';
    const jobs=['wait','pond-wait','free'].includes(goal.key)?farmEnergyJobs():[];
    const energy=$('#yard-energy-tip'), tip=jobs.length?(G.D.energy?'体力还剩 '+G.D.energy+' 点':'体力已用完')+' · 还能'+jobs.join('、'):'';
    if(energy.textContent!==tip)energy.textContent=tip;
    const copy=goal.action==='menu'?'点右上角「今日菜单」，看要用的食材和能做的份数。':goal.msg;
    if($('#yard-task-text').textContent!==copy)$('#yard-task-text').textContent=copy;
    if (button.dataset.step === goal.key) return;
    button.dataset.step = goal.key;
    $('#yard-task-progress').textContent = meter[goal.key] || '';
    $('#yard-task-title').textContent = goal.title||'';
  }
  $('#yard-task-go').onclick = () => {
    if (G?.mode !== 'day' || G.paused || G.D.fishing) return;
    const goal = yardGoal();
    if (!goal || $('#yard-task-go').hidden) return;
    if (goal.place) walkToYard(goal.place);
    else if(goal.action==='visit')openShuaiYard();
  };
  function setYardMenu(open){
    $('#hud-screen').classList.toggle('yard-more-open',open);
    $('#b-yard-more').setAttribute('aria-expanded',String(open));
  }
  $('#b-yard-more').onclick=()=>setYardMenu(!$('#hud-screen').classList.contains('yard-more-open'));
  $('#yard-more-menu').addEventListener('click',event=>{if(event.target.closest('button'))setYardMenu(false);});
  function renderDay() {
    if (YARD) { drawYard(); return; }
    const D = G.D, cam = D.cam, wc = worldCanvas(), EX = SX / scale, EY = SY / scale; // 全屏：两侧多画一截地图
    ctx.fillStyle = '#d5dfb8'; ctx.fillRect(-EX, -EY, W + 2 * EX, H + 2 * EY);
    if (wc) { const x0 = Math.max(0, cam.x - EX), x1 = Math.min(WORLD_W, cam.x + W + EX); ctx.drawImage(wc, x0 * WS, cam.y * WS, (x1 - x0) * WS, H * WS, x0 - cam.x, 0, x1 - x0, H); }
    ctx.save(); ctx.translate(-cam.x, -cam.y);
    const items = [];
    const sign = (x, y, d) => { ctx.fillStyle = '#8a5a3a'; ctx.fillRect(x - 3, y - 40, 6, 42); ctx.fillStyle = '#d9b98a'; ctx.strokeStyle = '#5a3b28'; ctx.lineWidth = 2; rr(x - 46, y - 62, 92, 30, 6); ctx.fill(); ctx.stroke(); label(`第 ${d} 天开`, x, y - 47, 16, '#5a3b28'); };
    WMAP.farm.plots.forEach(([x, y], i) => {
      const f = save.farm[i], open = plotOpen(i), ripe = plotReady(i);
      items.push({ y: y - 40, d: () => { // 土垄
        ctx.globalAlpha = open ? 1 : 0.45;
        for (let j = 0; j < 9; j++) { const cx = x - 56 + (j % 3) * 56, cy = y - 36 + Math.floor(j / 3) * 32; ctx.fillStyle = '#9a7048'; rr(cx - 25, cy - 12, 50, 26, 10); ctx.fill(); ctx.fillStyle = '#b48a5c'; rr(cx - 23, cy - 12, 46, 9, 6); ctx.fill(); }
        ctx.globalAlpha = 1;
      } });
      if (!open) { items.push({ y: y + 40, d: () => { ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 4; for (const yy of [y - 30, y + 26]) { ctx.beginPath(); ctx.moveTo(x - 92, yy); ctx.lineTo(x + 92, yy); ctx.stroke(); } for (let j = 0; j < 5; j++) { ctx.fillStyle = '#8a6440'; rr(x - 92 + j * 46 - 4, y - 40, 8, 76, 3); ctx.fill(); } sign(x, y + 10, openDay('plots', i + 1)); } }); return; }
      if (open) f.cells.forEach((c, j) => { if (!c) return; const img = CROP_IMG[c.k + (cellRipe(c) ? 1 : 0)], cx = x - 56 + (j % 3) * 56, cy = y - 36 + Math.floor(j / 3) * 32; items.push({ y: cy + 12, d: () => { if (img && img.complete) ctx.drawImage(img, cx - 19, cy - 30, 38, 38); } }); });
      const rn = open ? f.cells.filter(cellRipe).length : 0, gn = open ? f.cells.filter((c) => c && !cellRipe(c)).length : 0, en = open ? f.cells.filter((c) => !c).length : 0;
      if (rn) items.push({ y: 9999, d: () => label(`${rn} 格熟了`, x, y - 76, 18, '#fbf3e2', '#5a6b3c') });
      else if (gn) items.push({ y: 9999, d: () => label(en ? `明天熟 · 空 ${en} 格` : '明天熟', x, y - 74, 15, '#fbf3e2', '#6b7a4c') });
      else if (open && en === 9) items.push({ y: 9999, d: () => label('空地', x, y - 74, 15, '#fbf3e2', '#8a6a50') });
    });
    if (spotOpen('mirror')) items.push({ y: 660, d: drawMirror });
    items.push({ y: 1000, d: drawTeaGarden });
    for (const [id, x, y] of [['market', 370, 560], ['pond', 1520, 960], ['coop', 2160, 540], ['mail', 1317, 700], ['tea', 1170, 1010]]) if (!spotOpen(id)) items.push({ y: 9998, d: () => sign(x, y, openDay('map', id)) });
    if (spotOpen('coop') && save.coopDay !== save.day) items.push({ y: 9999, d: () => { const im = ING_IMG.egg; if (im.complete) ctx.drawImage(im, 2190, 470, 40, 40); label('有蛋', 2210, 466, 16, '#fbf3e2', '#7a5a2c'); } });
    if (spotOpen('market')) items.push({ y: WMAP.market.y + 150, d: () => { drawCat(SPR.vendor, WMAP.market.x + 150, WMAP.market.y + 150, 1, false, 0.8); label(`特价豆腐`, WMAP.market.x + 150, WMAP.market.y + 186, 17, '#fbf3e2', '#8a3a2c'); } });
    items.push({ y: WMAP.plaza.cy, d: () => SUZHOU ? drawIdleShuai(WMAP.plaza.cx, WMAP.plaza.cy) : drawDancer(WMAP.plaza.cx, WMAP.plaza.cy, 1) });
    if (MAP_SPR) { // GPT 画的房子、摊子、鸡舍、邮筒、路牌、稻草人
      items.push({ y: 640, d: () => { if (spr('m_shop', 1000 + 0.08 * 480, 646, 480)) label('盆盆餐厅', 1000, 486, 20, '#f3e3c0', '#2a201a'); } });
      items.push({ y: 520, d: () => spr('m_market', 370, 526, 330) });
      items.push({ y: 500, d: () => spr('m_coop', 2160, 504, 250) });
      items.push({ y: 660, d: () => spr('m_mailbox', 1317, 664, 0, { h: 104 }) });
      items.push({ y: 796, d: () => { if (spr('m_sign', 1300, 800, 120)) { label('菜地 →', 1300, 734, 15, '#4a3326'); label('← 早市', 1300, 754, 15, '#4a3326'); } } });
      items.push({ y: 480, d: () => spr('m_scarecrow', 1600, 484, 0, { h: 112 }) });
    }
    if (save.mail && spotOpen('mail')) items.push({ y: 9999, d: () => { const b = Math.sin(performance.now() / 200) * 4; ctx.fillStyle = '#fbf6ec'; ctx.strokeStyle = '#2c2420'; ctx.lineWidth = 2; rr(1296, 546 + b, 44, 30, 4); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(1296, 546 + b); ctx.lineTo(1318, 562 + b); ctx.lineTo(1340, 546 + b); ctx.stroke(); label('有信！', 1318, 530 + b, 18, '#fbf3e2', '#b04a3c'); } });
    if (staffIds().includes('laoer')) items.push({ y: 720, d: () => drawCat(staffImg('laoer'), 1120, 720, -1, false, 0.8, 'laoer', 0, crewIdle('laoer', true)) });
    if (staffIds().includes('mimi')) items.push({ y: 1040, d: () => { drawCat(staffImg('mimi'), 1290, 1040, -1, false, 0.7, 'mimi', 0, crewIdle('mimi', true)); label('咪咪', 1290, 1056, 15, '#fbf3e2', '#4f7d3a'); } }); // 咪咪在茶园边上
    items.push({ y: D.y, d: () => {
      const walking = D.path.length > 0;
      const frame = walking && SPR.pWalk && SPR.pWalk[D.back ? 1 : 0][Math.floor((D.walkDistance || 0) / 22) % 4];
      const idle = crewIdle('penpen', !walking && !D.fish);
      drawCat(ok(frame) ? frame : penImg(D.back && walking, idle?.pose), D.x, D.y, D.face, walking, 1, SPR.pPaint ? 'penpen' : null, D.walkDistance, idle);
      if (D.fish > 0) { const t = performance.now() / 300; ctx.strokeStyle = '#2c2420'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(D.x + 30, D.y - 70); ctx.quadraticCurveTo(D.x + 90, D.y - 110, D.x + 130, D.y - 10 + Math.sin(t) * 3); ctx.stroke(); ctx.fillStyle = '#d9453a'; ctx.beginPath(); ctx.arc(D.x + 130, D.y - 8 + Math.sin(t) * 3, 6, 0, 7); ctx.fill(); label('钓鱼中…', D.x, D.y - 130, 18, '#fbf3e2', '#3f6680'); }
    } });
    items.sort((a, b) => a.y - b.y).forEach((i) => i.d());
    // 今日菜单需要、但库存不够的食材：在能弄到的地方亮起来
    const nd = needIngs(), pulse = 0.55 + 0.45 * Math.sin(performance.now() / 260);
    const hl = (x, y, rx, ry, ings) => {
      ctx.strokeStyle = `rgba(242,163,58,${pulse})`; ctx.lineWidth = 6; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      const txt = '菜单要用', w = 40 + ings.length * 34 + 70; ctx.fillStyle = '#fff3c4ee'; rr(x - w / 2, y - ry - 44, w, 38, 12); ctx.fill(); ctx.strokeStyle = '#e3a43a'; ctx.lineWidth = 2; ctx.stroke();
      label(txt, x - w / 2 + 50, y - ry - 25, 17, '#8a5a10');
      ings.forEach((k, i) => { const im = ING_IMG[k]; if (im.complete) ctx.drawImage(im, x - w / 2 + 92 + i * 34, y - ry - 42, 32, 32); });
    };
    WMAP.farm.plots.forEach(([x, y], i) => { if (!plotOpen(i)) return; const ks = [...new Set(save.farm[i].cells.filter(cellRipe).map((c) => c.k))].filter((k) => nd[k]); if (ks.length) hl(x, y, 100, 72, ks); });
    const pondNeed = ['shrimp', 'fish'].filter((k) => nd[k]); if (pondNeed.length && spotOpen('pond')) hl(1470, 990, 110, 60, pondNeed);
    if (nd.egg && spotOpen('coop') && save.coopDay !== save.day) hl(2160, 430, 140, 110, ['egg']);
    const mk = Object.keys(nd).filter((k) => prog().ings.includes(k)); if (mk.length && spotOpen('market')) hl(370, 420, 190, 110, mk.slice(0, 4));
    if (D.task) { const s = D.task.spot(); ctx.strokeStyle = '#f2a33a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(s.x, s.y, 26, 9, 0, 0, 7); ctx.stroke(); }
    const PC = { spring: '#f2c6d0', autumn: '#d98c3a', winter: '#ffffff' }[CUR_SE];
    if (PC) for (const q of G.parts) { ctx.fillStyle = PC; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(q.x, q.y, CUR_SE === 'winter' ? 3.5 : 6, CUR_SE === 'winter' ? 3.5 : 3.5, q.t * 2 + q.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.restore();
    drawFloats(cam.x, cam.y);
  }
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = SUZHOU ? '#d8ceba' : '#e9dcc4'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, SX * dpr, SY * dpr);
    if (!G) { ctx.fillStyle = '#f3ead9'; ctx.fillRect(0, 0, W, H); return; }
    if (SUZHOU) { ctx.save(); ctx.beginPath(); ctx.rect(0, viewTop, W, viewBottom - viewTop); ctx.clip(); }
    if (G.mode === 'day') renderDay(); else drawShopScene();
    if (SUZHOU) ctx.restore();
  }
  function sideFill() { // 美术还没有两侧延伸图之前：把场景最边上一截镜像过去，再压一点暗角，让画面铺满不留空条
    const sx = Math.round(SX * dpr), sy = Math.round(SY * dpr), w = cv.width, h = Math.round(H * scale * dpr);
    if (sx < 2) return;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save(); ctx.translate(sx, 0); ctx.scale(-1, 1); ctx.drawImage(cv, sx, sy, sx, h, 0, sy, sx, h); ctx.restore();
    ctx.save(); ctx.translate(w - sx, 0); ctx.scale(-1, 1); ctx.drawImage(cv, w - 2 * sx, sy, sx, h, -sx, sy, sx, h); ctx.restore();
    for (const [x0, x1] of [[sx, 0], [w - sx, w]]) { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#2c242000'); g.addColorStop(1, '#2c242040'); ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, sx, cv.height); }
    ctx.restore();
  }
  function drawGardenBench() {
    ctx.save(); ctx.translate(1240, 481);
    ctx.fillStyle = '#6750432a'; ctx.beginPath(); ctx.ellipse(0, 5, 29, 7, -0.16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#865838'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-21,-1); ctx.lineTo(-21,8); ctx.moveTo(21,-9); ctx.lineTo(21,0); ctx.stroke();
    ctx.fillStyle = '#ae7855'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-26,-8); ctx.lineTo(20,-19); ctx.lineTo(27,-11); ctx.lineTo(-20,1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#d4aa80'; ctx.beginPath(); ctx.moveTo(-22,-7); ctx.lineTo(21,-17); ctx.stroke();
    ctx.restore();
  }


  let widenedKitchen;
  function kitchenSurface(image) {
    if(widenedKitchen)return widenedKitchen;
    widenedKitchen=document.createElement('canvas');widenedKitchen.width=image.width;widenedKitchen.height=image.height;
    const p=widenedKitchen.getContext('2d');p.drawImage(image,0,0);
    for(let y=442;y<605;y++){
      const u=(y-442)/163,inner=553-95*u,outer=610-80*u;
      const inset=27*Math.min(1,(y-442)/15),row=y-354;
      p.clearRect(inner-47,row,outer-inner+47,1);
      p.drawImage(image,inner-47,row,47,1,inner-47,row,47-inset,1);
      p.drawImage(image,inner,row,outer-inner,1,inner-inset,row,outer-inner+inset,1);
    }
    return widenedKitchen;
  }
  function drawKitchenPlane(layer) {
    const art = gardenArt('kitchen_g068'), geom = LAYOUT.scene.kitchenArt;
    if (!ok(art)) return;
    const [left, top, w, h] = geom.source;
    ctx.save();
    const k = W / 1816;
    ctx.translate(0, (LAYOUT.scene.height / 866 - k) * 530);
    ctx.scale(k, k);
    // 柱与墙脚取自房间原画。厨房合成块只覆盖墙脚以下和柜台。
    ctx.beginPath();
    // 一块连续的蒙版包住龙头、盆口和左前台面，避免在盆边叠出第二道板缝。
    geom.surround.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
    ctx.clip();
    if (layer) {
      ctx.beginPath();
      for (const polygon of geom[layer]) {
        polygon.forEach(([x,y],i)=>{
          const edge=layer==='front'&&i===polygon.length-1?x-27:x;
          if(i)ctx.lineTo(edge,y);else ctx.moveTo(edge,y);
        });
        ctx.closePath();
      }
      ctx.clip();
    }
    const surface=kitchenSurface(sceneryTone(art));
    ctx.drawImage(litKitchenSurface(surface),left,top,w,h);
    ctx.restore();
  }

  function gardenLight(){
    if(G?.mode!=='shop')return {dusk:0,night:0};
    const progress=shiftElapsed()/(G.shiftLength*(save.day===1?DAY_ONE_LIGHT_RATIO:1));
    return {dusk:Math.min(1,Math.max(0,(progress-.30)/.20)),night:Math.min(1,Math.max(0,(progress-.51)/.30))};
  }
  function traceGardenDoor(open){
    if(!open){
      ctx.rect(1005,113,64,124);ctx.rect(1081,112,78,131);
      return;
    }
    for(const [i,[x,y]] of LAYOUT.scene.courtyardOpening.entries()){
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
    ctx.closePath();
  }
  function paintGardenAmbient(paint,w,h,{dusk,night}) {
    if(!dusk)return;
    const warm=dusk*(1-night)**1.6;
    const light=paint.createLinearGradient(w*.74,0,w*.22,h);
    light.addColorStop(0,'rgba(255,193,83,'+(warm*.39)+')');
    light.addColorStop(.52,'rgba(242,142,66,'+(warm*.31)+')');
    light.addColorStop(1,'rgba(198,86,53,'+(warm*.26)+')');
    paint.fillStyle=light;paint.fillRect(0,0,w,h);
    if(!night)return;
    paint.fillStyle='rgba(44,49,83,'+(night*.28)+')';paint.fillRect(0,0,w,h);
  }
  let kitchenLightLayer;
  function litKitchenSurface(surface) {
    const light=gardenLight();
    if(!light.dusk)return surface;
    const dusk=Math.round(light.dusk*60),night=Math.round(light.night*60);
    if(!kitchenLightLayer){const canvas=document.createElement('canvas');kitchenLightLayer={canvas,paint:canvas.getContext('2d')};}
    const layer=kitchenLightLayer,{canvas,paint}=layer;
    if(layer.source===surface&&layer.dusk===dusk&&layer.night===night)return canvas;
    canvas.width=surface.width;canvas.height=surface.height;
    paint.drawImage(surface,0,0);paint.globalCompositeOperation='source-atop';
    paintGardenAmbient(paint,canvas.width,canvas.height,{dusk:dusk/60,night:night/60});
    Object.assign(layer,{source:surface,dusk,night});return canvas;
  }
  function drawCourtyardNight(night,winter){
    if(!night)return;
    const blend=winter?(G.doorBlend||0):1,mask=LAYOUT.scene.courtyardLight;
    const ink=ctx.createLinearGradient(0,75,0,395);
    ink.addColorStop(0,'rgba(15,27,62,.63)');ink.addColorStop(.64,'rgba(21,35,67,.51)');
    ink.addColorStop(1,'rgba(31,42,70,.34)');
    const shade=(panes,strength)=>{
      if(!strength)return;
      ctx.save();ctx.globalAlpha*=night*strength;ctx.fillStyle=ink;ctx.beginPath();
      for(const pane of panes){pane.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}
      ctx.fill();ctx.restore();
    };
    shade(mask.glass,(1-blend)*.84);shade([mask.open],blend);
  }
  function drawQilinLamp(night){
    const lamp=icon('qilin-lamp'),x=909,y=271;
    if(night){
      const glow=ctx.createRadialGradient(x,y+12,2,x,y+12,36);
      glow.addColorStop(0,'rgba(250,190,86,'+(.48*night)+')');glow.addColorStop(1,'rgba(250,190,86,0)');
      ctx.fillStyle=glow;ctx.fillRect(x-36,y-24,72,72);
    }
    if(ok(lamp))ctx.drawImage(lamp,x-15,y,30,30);
  }
  function drawLitLanterns(amount){
    if(!amount)return;
    const t=G.ambientTime||0;
    for(const [x,y,phase] of [[320,96,0],[941,92,1.3]]){
      const light=amount*(.95+.05*Math.sin(t*1.3+phase));
      const spread=ctx.createRadialGradient(x,y+9,8,x,y+9,139);
      spread.addColorStop(0,'rgba(255,193,92,'+.32*light+')');
      spread.addColorStop(.38,'rgba(248,173,81,'+.15*light+')');
      spread.addColorStop(1,'rgba(243,158,70,0)');
      ctx.fillStyle=spread;ctx.fillRect(x-139,y-130,278,278);
      ctx.save();ctx.translate(x,y);ctx.scale(1,1.3);ctx.globalCompositeOperation='screen';
      const shade=ctx.createRadialGradient(0,0,1,0,0,22);
      shade.addColorStop(0,'rgba(255,235,165,'+.92*light+')');
      shade.addColorStop(.55,'rgba(249,184,85,'+.73*light+')');
      shade.addColorStop(1,'rgba(244,126,44,0)');
      ctx.fillStyle=shade;ctx.fillRect(-22,-22,44,44);ctx.restore();
    }
  }
  function drawSeasonalNight(paint,w,h,night){
    if(!night)return;
    const sky=paint.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'rgba(13,26,67,'+(.83*night)+')');
    sky.addColorStop(.58,'rgba(29,42,86,'+(.71*night)+')');
    sky.addColorStop(1,'rgba(28,45,74,'+(.49*night)+')');
    paint.fillStyle=sky;paint.fillRect(0,0,w,h);
    paint.save();paint.globalAlpha=night*.92;
    const t=G.ambientTime||0;
    if(CUR_SE==='summer'){
      for(let i=0;i<13;i++){
        const x=((i*89+t*(4+i%4))%(w+24))-12,y=h*(.63+.30*((i*7)%13)/13)+Math.sin(t*.8+i)*9;
        const blink=.22+.78*Math.pow(.5+.5*Math.sin(t*1.9+i*2.4),2);
        const glow=paint.createRadialGradient(x,y,1,x,y,9);
        glow.addColorStop(0,'rgba(255,243,163,'+blink+')');glow.addColorStop(.3,'rgba(211,248,121,'+.44*blink+')');glow.addColorStop(1,'rgba(182,229,102,0)');
        paint.fillStyle=glow;paint.fillRect(x-10,y-10,20,20);
      }
    }else if(CUR_SE==='spring'){
      for(let i=0;i<6;i++){
        const p=(t*.026+i*.174)%1;
        const x=w*(.08+i*.163)+Math.sin(t*.42+i)*10,y=h*(.83-p*.85),k=.36+(i%3)*.19;
        paint.save();paint.translate(x,y);paint.scale(k,k);paint.rotate(Math.sin(t*.65+i)*.11);
        const glow=paint.createRadialGradient(0,0,1,0,0,22);
        glow.addColorStop(0,'rgba(255,181,86,.61)');glow.addColorStop(1,'rgba(255,152,82,0)');
        paint.fillStyle=glow;paint.fillRect(-22,-22,44,44);
        paint.fillStyle='#efab63';paint.strokeStyle='#97564d';paint.lineWidth=1.1;
        paint.beginPath();paint.moveTo(-7,6);paint.quadraticCurveTo(-10,-2,-7,-8);paint.quadraticCurveTo(0,-13,7,-8);paint.quadraticCurveTo(10,-2,7,6);paint.closePath();paint.fill();paint.stroke();
        paint.fillStyle='#fff1b8';paint.beginPath();paint.ellipse(0,5,4,2,0,0,Math.PI*2);paint.fill();paint.restore();
      }
    }else if(CUR_SE==='autumn'){
      const x=w*.62,y=h*.35,glow=paint.createRadialGradient(x,y,4,x,y,33);
      glow.addColorStop(0,'rgba(252,234,175,.75)');glow.addColorStop(1,'rgba(253,220,159,0)');
      paint.fillStyle=glow;paint.fillRect(x-33,y-33,66,66);
      paint.fillStyle='#f4ddb2';paint.beginPath();paint.arc(x,y,12,0,Math.PI*2);paint.fill();
      paint.fillStyle='rgba(228,232,221,.44)';
      for(let i=0;i<16;i++){paint.beginPath();paint.arc((41+i*83)%w,h*(.19+(i%9)*.034),i%4===0?1.45:.75,0,Math.PI*2);paint.fill();}
    }else{
      const silk=paint.createLinearGradient(0,0,w,0);
      silk.addColorStop(0,'rgba(127,185,207,.07)');
      silk.addColorStop(.16,'rgba(126,215,187,.59)');
      silk.addColorStop(.48,'rgba(121,208,185,.78)');
      silk.addColorStop(.72,'rgba(159,158,213,.47)');
      silk.addColorStop(1,'rgba(124,157,205,.06)');
      const flicker=.5+.5*Math.sin(t*.4);
      paint.strokeStyle=silk;paint.lineJoin='round';paint.lineCap='round';
      for(let band=0;band<2;band++){
        paint.beginPath();
        for(let i=0;i<=32;i++){
          const u=i/32,y=h*(.35+band*.075+.12*Math.sin(u*5.8+t*.43+band*.28)+.025*Math.cos(u*12-t*.17));
          if(i)paint.lineTo(w*u,y);else paint.moveTo(0,y);
        }
        for(const [width,alpha] of [[34,.095],[25,.105],[17,.14],[9,.14],[3,.15]]){
          paint.lineWidth=width;paint.globalAlpha=night*alpha*(.79+.21*flicker);paint.stroke();
        }
      }
    }
    paint.restore();
  }
  function drawNapLetters(nap){
    ctx.save();
    for(let i=0;i<3;i++){
      const phase=((G.t-nap.at)*.48+i*.24)%1;
      ctx.globalAlpha=Math.sin(phase*Math.PI)*.96;
      label(i?'z':'Z',CHEF_NAP.x+31+phase*35,CHEF_NAP.y-67-phase*42,23+phase*13,'#fff2cf','#60483f',3.6);
    }
    ctx.restore();
  }
  function drawShopScene() {
    if(SUZHOU){
      G.serviceOverlays=[];
      shopLabelSpace=ctx.getTransform().inverse();
    }
    if (GREY) drawGreyBase(); else { drawRoom(); if (!SUZHOU && !ART_B()) sideFill(); } // B 背景自带两侧延伸；旧图才镜像

    if (SUZHOU && G.waiter.walkCue && G.t-G.waiter.walkCue.at<.55) {
      const {x,y,at}=G.waiter.walkCue,age=(G.t-at)/.55;
      ctx.save();ctx.globalAlpha=1-age;ctx.lineWidth=2;ctx.strokeStyle='#b47b40';ctx.beginPath();ctx.ellipse(x,y,7+age*10,4+age*3,0,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    const behind = (a) => SUZHOU && a.y < 320 && a.x < 474;
    if(SUZHOU&&staffIds().includes('laoer'))spr('d_catbed',LAOER_MAT.x,LAOER_MAT.y+4,58);
    const backActors = [G.waiter, ...G.staff].filter(behind).sort((a, b) => a.y - b.y);
    for (const a of backActors) a === G.waiter ? drawWaiter() : drawStaff(a);
    if (backActors.length) drawKitchenPlane('rear');
    drawKitchen();
    if (SUZHOU) {
      if (save.decor.bench) drawGardenBench();
      if (save.decor.qilinLamp) drawQilinLamp(gardenLight().night);
      if(save.decor.criticPen)drawCriticPen();
      if (save.regular?.flower && save.decor.flowers === 'gift') spr('spring_vase', 1174, 295, 33);
    }
    for (const a of backActors) if (a.sinkDrop !== undefined) drawHands(a, K(a.y), 0, a !== G.waiter);
    if(SUZHOU)positionServiceLabels();
    const items = [];
    G.tables.forEach((t) => {
      if (SUZHOU) { items.push({ y: t.cy + 48 * t.k, d: () => drawGardenTable(t) }); return; }
      items.push({ y: t.cy + 20, d: () => (GREY ? drawGreyTable(t) : drawTable(t)) });
      if (!GREY) t.seats.forEach((sp) => items.push({ y: sp.y - 1, d: () => drawStool(sp.x, sp.y, t.k) }));
    });
    if (SUZHOU) {
      if(hostOnDuty()&&!G.dancer&&G.greeter.outing?.phase!=='away')items.push({y:G.greeter.y,d:drawHost});
      else crewIdle('shuai', false);
    }
    else if (ART_ROOM() && !GREY) {
      items.push({ y: SINK.y, d: drawSink });
      if (!ART_B()) items.push({ y: 706, d: () => { spr('d_ricesack', 402, 712, 60); spr('d_vegbasket', 460, 708, 62); } }); // B 背景里米袋菜筐画在角落了
      items.push({ y: 704, d: () => { spr('d_catbed', 1168, 712, 90); spr('d_cattree', 1236, 706, 60); } });
    }
    G.customers.forEach((c) => {
      if (SUZHOU && seated(c) && (c.state !== 'toSeat' || c.seatEase != null)) return;
      for (let i = 0; i < c.size; i++) {
        const p = memberPos(c, i);
        const d = () => {

          if (!SUZHOU || c.x<991 || c.y>=doorLine(c.x)) { drawMember(c,i);return; }
          ctx.save(); ctx.beginPath();
          traceGardenDoor(CUR_SE!=='winter'||G.doorBlend>=.62);
          ctx.clip();
          drawMember(c, i);
          ctx.restore();
        };
        items.push({ y: p.y + 0.5, d });
      }
    });
    if (!behind(G.waiter)) items.push({ y: G.waiter.y, d: drawWaiter });
    G.staff.forEach((sf) => { if (!behind(sf)) items.push({ y: sf.y, d: () => drawStaff(sf) }); });
    items.push({ y: TEA.cy, d: drawTeaCart });
    items.push({ y: RACK.y, d: drawMenuRack });
    if (G.dancer) items.push({ y: DANCE_SPOT.y, d: () => { drawDancer(DANCE_SPOT.x, DANCE_SPOT.y, Math.min(1, (4 - G.dancer.t) * 3, G.dancer.t * 3)); label('阿福', DANCE_SPOT.x, DANCE_SPOT.y + 16, 18, '#fbf3e2', '#b04a3c'); } });
    items.sort((a, b) => a.y - b.y).forEach((i) => i.d());
    if (GREY || SUZHOU) { /* 苏式前台遮挡已随厨房绘制 */ } else if (ART_B()) drawLayer('room_b_fgd'); else if (ART_ROOM()) { const f = A('room_fg'); if (ok(f)) ctx.drawImage(f, 0, 0, W, H); } else if (ROOM_FG.complete) ctx.drawImage(ROOM_FG, 0, 0, W, H);
    G.tables.forEach((t) => { if (t.sizeAt) label(String(t.size)+'人', t.sizeAt.x, t.sizeAt.y, 15, '#fbf3e2', '#7a4d30'); });
    if(SUZHOU)drawGuestTaste();
    G.customers.forEach(drawPartyUI);
    if(SUZHOU)drawGuestChatter();
    if(SUZHOU)for(const t of G.tables){
      const c=t.cust;
      if(!c||!seated(c)||c.state==='toSeat')continue;
      const marker=G.serviceBoxes.get(t.id)?.patience;if(!marker)continue;
      const {x,y}=marker;
      ctx.save();ctx.fillStyle='#fbefdc';ctx.strokeStyle=c.hearts<2?'#b26452':'#ad9071';ctx.lineWidth=1;
      rr(x-38,y-8,76,16,7);ctx.fill();ctx.stroke();
      drawPatience(x,y-2,c.hearts,9);ctx.restore();
    }
    if (G.mischief) {
      const m = G.mischief, p = m.who === 'laoda' ? CHEF_NAP : m.actor;
      const x=p.x+(m.who==='laoda'?65:32),y=p.y-(m.who==='laoda'?105:111);
      if(SUZHOU&&m.who==='laoda'&&!m.caught)drawNapLetters(m);
      if(m.caught&&(!SUZHOU||reserveInk({x:x-28,y:y-14,w:56,h:28})))label('！',x,y,26,'#fff0cf','#8c5546');
      if (m.caught && m.who === 'laoer') {
        ctx.fillStyle = '#cda05e'; const t = (G.t - m.caught) / 0.8;
        for (const dx of [14, 23]) { ctx.beginPath(); ctx.arc(p.x + dx + t * dx, p.y - 66 - Math.sin(t * Math.PI) * 12, 2 + dx / 18, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    drawQueueBadges();
    drawFloats();
    if(SUZHOU){
      drawCleanPlates();
      shopLabelSpace=null;
      const actors=[G.waiter,...G.staff].sort((a,b)=>a.y-b.y);
      ctx.save();ctx.beginPath();
      for(const box of G.serviceOverlays)ctx.rect(box.x-7,box.y-10,box.w+14,box.h+21);
      for(const box of G.serviceBoxes.values()){
        if(box.w)ctx.rect(box.x-6,box.y-9,box.w+12,box.h+16);
        if(box.patience)ctx.rect(box.patience.x-44,box.patience.y-12,88,24);
      }
      ctx.clip();
      for(const actor of actors){
        if(behind(actor)){ctx.save();ctx.beginPath();ctx.rect(0,0,W,302);ctx.clip();}
        if(actor===G.waiter)drawWaiter();else drawStaff(actor);
        if(behind(actor))ctx.restore();
      }
      ctx.restore();
    }
    if (GREY) drawGreyOverlay();
  }
  // ---------- 界面 ----------
  // 游戏内的确认框（网页环境里不能用浏览器自带的 confirm）
  function ask(msg, yes = '确定', only = false) { // only：只有一个按钮的提示
    return new Promise((resolve) => {
      const box = $('#ask');
      box.querySelector('p').innerHTML = msg; box.querySelector('.no').style.display = only ? 'none' : '';
      box.querySelector('.yes').textContent = yes;
      box.classList.add('show');
      const done = (v) => { box.classList.remove('show'); box.querySelector('.yes').onclick = null; box.querySelector('.no').onclick = null; resolve(v); };
      box.querySelector('.yes').onclick = () => { done(true); if (save) did('ask'); };
      box.querySelector('.no').onclick = () => done(false);
    });
  }
  let toastT = null;
  function toast(msg, duration = 1600) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), duration); }
  function hud() {
    const date=SEASONS[SUZHOU?CUR_SE:seasonOf(save.day)].n+' · 第 '+save.day+' 天';
    if($('#h-day-name').textContent!==save.name)$('#h-day-name').textContent=save.name;
    if($('#h-day-date').textContent!==date)$('#h-day-date').textContent=date;
    for (const b of ['#b-dex', '#b-dex2']) $(b).classList.toggle('newdot', !!save.noteNew);
    $('#b-dex2').classList.toggle('required-read',Boolean(G.reviewTaste));
    $('#b-decor').style.display = SUZHOU && G.mode === 'day' && save.day >= 2 ? '' : 'none';
    $('#b-decor').classList.toggle('newdot',SUZHOU&&G.mode==='day'&&needsTableGuide());
    document.querySelectorAll('#dex .tabs .suzhou-tab,#dex .tabs [data-tab=card]').forEach(b=>{if(SUZHOU)b.hidden=true;});
    $('#b-letters').hidden=!SUZHOU||save.day<3;
    $('#b-critic').hidden=!SUZHOU||G.mode!=='day'||!save.invite;
    $('#b-letters').classList.toggle('newdot',Boolean(save.mail));
    $('#b-staff').hidden = staffIds().length===0; $('#b-invent').style.display = G.mode === 'day' && (ideaNow() || practiceDishes().length) ? '' : 'none'; $('#b-invent').classList.toggle('newdot', !!ideaNow()); $('#b-menu').classList.toggle('newdot', !!save.menuNew && G.mode === 'day'); $('#b-dance').style.display = (SUZHOU?hostOnDuty():prog().dance) ? '' : 'none';

    if (G.mode === 'day') {
      if (YARD) refreshYardTask();
      $('#h-energy').textContent = `盆盆体力 ${G.D.energy}/${ENERGY}`;
      $('#b-mimi').hidden=!mimiOpen();
      $('#b-train').hidden=!SUZHOU||save.day<CREW_TRAINING[0].day;
      $('#b-shuai').hidden=!shuaiYardOpen();
      if(mimiOpen())$('#b-mimi').textContent='咪咪体力 '+yardDaily().mimi;
      const coins='存款 ¥'+save.coins;
      if($('#h-save').textContent!==coins){$('#h-save').textContent=coins;$('#yard-menu-coins').textContent=coins;}
      return;
    }
    $('#h-coin').textContent = `¥ ${G.coins}`;
    $('#h-rep').textContent = `口碑 ${G.rep >= 0 ? '+' : ''}${G.rep}`;
    const remaining=Math.max(0,G.shiftLength-shiftElapsed());
    const percent=!SUZHOU&&G.script?Math.min(100,(G.script.length+G.customers.length)/(DAY1.length+1)*100):remaining/G.shiftLength*100;
    $('#h-time').style.width=`${percent}%`;
    const meter=$('#h-timebox'),value=String(Math.round(percent));
    if(meter.getAttribute('aria-valuenow')!==value)meter.setAttribute('aria-valuenow',value);
    meter.classList.toggle('nearly-done',remaining<=30);
    const teaching=shiftOnHold();
    if(meter.classList.contains('tutorial-hold')!==teaching){
      meter.classList.toggle('tutorial-hold',teaching);
      meter.setAttribute('aria-label',teaching?'新手教学期间接客时间暂停':'剩余接客时间');
    }
    $('#h-q').textContent = `动作 ${G.waiter.queue.length}/${MAXQ}`;
    const bell=$('#b-host-call'), outing=G.greeter.outing;
    bell.hidden=!SUZHOU||outing?.phase!=='away';
    if(!bell.hidden){
      const pos=toUI(HOST_BELL.x,HOST_BELL.y);
      bell.style.left=pos.x+'px';bell.style.top=pos.y+'px';bell.disabled=callingHost();
    }
    const db = $('#b-dance');
    const danceReady=danceUnlocked();
    db.disabled=!danceReady||G.danceCD>0||Boolean(G.danceRequested)||G.closing||G.soldOut||shiftElapsed()>G.shiftLength-18;
    db.title='招来一波客人并增加耐心';
    db.textContent=G.danceRequested?'等阿福开舞':G.danceCD>0?`跳舞 ${Math.ceil(G.danceCD)}s`:'跳舞揽客';
  }
  function show(id) {
    if(id!=='hud-screen')setYardMenu(false);
    document.querySelectorAll('.screen').forEach((screen) => screen.classList.toggle('show', screen.id === id));
    syncSound();
  }

  function renderSaves() {
    const list = loadSaves();
    $('#title').classList.toggle('garden-title',SUZHOU);
    $('#title').classList.toggle('has-saves',list.length>0);
    $('#title').classList.remove('show-saves');
    $('#saves-toggle').hidden=!SUZHOU||!list.length;
    $('#saves-toggle').textContent='存档';
    $('#saves-toggle').onclick=()=>{const open=$('#title').classList.toggle('show-saves');$('#saves-toggle').setAttribute('aria-expanded',String(open));};
    const box = $('#save-list');
    box.innerHTML = list.length ? '' : '<p class="empty">还没有存档，先新建一个吧。</p>';
    list.sort(newestSaveFirst).forEach((s) => {
      const stars = (s.history || []).reduce((a, h) => a + h.stars, 0);
      const row = document.createElement('div');
      row.className = 'save';
      const stamp=new Date(saveCreated(s)),hasDate=Number.isFinite(+stamp)&&+stamp>0;
      const dateLabel=hasDate?SAVE_TIME.format(stamp):'';
      const date=hasDate?`<time datetime="${stamp.toISOString()}">新建于 ${dateLabel}</time>`:'';
      row.innerHTML = `<div class="sname">${SAVE_NAME}</div><div class="sinfo">第 ${s.day} 天 · ¥${s.coins} · ${drawnIcon('star','评星')}${stars}${date}</div>
        <button class="play">继续</button>${SUZHOU?'':'<button class="look">捏脸 / 换衣服</button>'}<button class="del" aria-label="删除存档">删除</button>`;
      row.querySelector('.play').addEventListener('click', () => startSave(s.id));
      row.querySelector('.look')?.addEventListener('click', () => openCreator(s, false));
      const av = document.createElement('img'); av.className = 'avatar'; av.alt = '';
      av.src = SUZHOU&&(s.look?.paint||plainLook(s.look))?penpenSprite(penpenStyle(s.look,s.day)).src
        : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(catSVG({ ...CATS.penpen.look, ...(s.look || {}) }, 'front', { w: 120, h: 132 }));
      row.prepend(av);
      row.querySelector('.del').addEventListener('click', () => {
        ask(`确定删除${dateLabel?' '+dateLabel+' 建立的':''}「${SAVE_NAME}」存档吗？删除后找不回来。`, '删除').then((ok) => { if (ok) { storeSaves(loadSaves().filter((x) => x.id !== s.id)); renderSaves(); } });
      });
      box.appendChild(row);
    });
  }
  function escapeHTML(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  $('#title-new').onclick=()=>{
    const now=Date.now();
    const s={id:now.toString(36),name:SAVE_NAME,day:1,coins:50,rep:0,history:[],
      look:{...CATS.penpen.look},created:now,updated:now};
    if(SUZHOU){openCreator(s,true);return;}
    storeSaves(loadSaves().concat(s));renderSaves();startSave(s.id);
  };
  $('#title-start').onclick=()=>{
    const latest=loadSaves().sort(newestSaveFirst)[0];
    if(latest)startSave(latest.id);else $('#title-new').click();
  };
  function startSave(id) {
    save = loadSaves().find((s) => s.id === id); if (!save) return;
    fixSave(save);
    travel.page = 0;
    buildPlayerSprites(save.look || CATS.penpen.look);
    const ck = save.ck && save.ck.day === save.day ? save.ck : null;
    if (ck) Object.assign(save, { stock: ck.stock, seeds: ck.seeds, coins: ck.coins, menu: ck.menu, menuDay: ck.menuDay, drinkMenu:ck.drinkMenu, offerDesserts:ck.offerDesserts, farm: ck.farm, energy: ck.energy, energyDay: save.day }); // 营业中退出：回到开店那一刻
    newDay(); show('hud-screen');
    if (ck) { G.resuming=true;G.staffDay = save.day; openShop(); G.paused = true; save.lastSeen = Date.now(); persist(); ask('上次营业到一半就离开了，这一班从开店那一刻重新开始。', '好的', true).then(() => { G.paused = false; }); sfx.tap(); return; }
    if (!showAway()) showTip('day');
    sfx.tap();
  }

  // ---------- 挂机经营：不玩的时候店员自己卖基础款，累了就去休息 ----------
  const IDLE_CAP_MIN = 8 * 60; // 最多算 8 小时
  const RESTS = [
    (n) => `${n}去后山泡了一会儿温泉，回来毛都蓬松了。`,
    (n) => `${n}在田野里散步，叼回来一朵小野花。`,
    (n) => `${n}趁没人偷吃了一块叉烧……嘴边还有酱汁。`,
    (n) => `${n}在窗台上打了个长长的盹。`,
    (n) => `${n}抓到一只小虫子，得意地拿给大家看。`,
    (n) => `${n}去河边钓鱼，钓到两条小鱼。`,
    (n) => `${n}躺在门口晒太阳，晒成了一张猫饼。`,
    (n) => `${n}把桌子擦得亮亮的，然后在上面睡着了。`,
  ];
  function showAway() {
    const now = Date.now(), last = save.lastSeen || now;
    const mins = Math.min(IDLE_CAP_MIN, Math.floor((now - last) / 60000));
    save.lastSeen = now;
    if (mins < 3) { persist(); return false; }
    const rate = 1 + Math.min(1, totalStars(save) / 30); // 星星越多，挂机卖得越好
    const earned = Math.floor(mins * rate);
    const sold = Math.max(1, Math.round(earned / 6));
    save.coins += earned; persist();
    const staff = ['老大', '老二', '咪咪', '盆盆'];
    const events = shuffle(RESTS).slice(0, Math.min(4, 1 + Math.floor(mins / 45))).map((fn, i) => fn(staff[i % staff.length]));
    const hrs = mins >= 60 ? `${Math.floor(mins / 60)} 小时${mins % 60 ? (mins % 60) + ' 分钟' : ''}` : `${mins} 分钟`;
    $('#away-body').innerHTML = `
      <p class="away-sum">你离开了 ${hrs}。店员们照常营业，卖出了 <b>${sold}</b> 份家常小菜和清茶，收入 <b>¥ ${earned}</b>。</p>
      <ul class="away-list">${events.map((e) => `<li>${escapeHTML(e)}</li>`).join('')}</ul>
      ${mins >= IDLE_CAP_MIN ? '<p class="goal">店员们最多帮忙 8 小时，之后就收摊休息了。</p>' : ''}`;
    show('away'); G.paused = true;
    return true;
  }
  $('#away-ok').addEventListener('click', () => { G.paused = false; show('hud-screen'); showTip('day'); });
  const TIPS = {
    day: `<h3>白天：准备食材</h3><ol>
      <li>点地图上的地方，盆盆会自己走过去：<b>菜地</b>摘辣椒和花生、<b>池塘</b>钓虾、<b>鸡舍</b>捡蛋，每次花 1 点体力。</li>
      <li><b>早市</b>可以花存款买食材，豆腐是小店的固定特价。</li>
      <li>按住拖动可以看地图别的地方。右上「储藏室」看库存，「图鉴」看客人的口味。</li>
      <li>准备好了点「开店营业」，或者走到店门口。</li></ol>`,
    shop: `<h3>开张啦！怎么玩：</h3><ol>
      <li>${SUZHOU?'先点候位客人，再点坐得下的空桌。客人坐好后，点桌面接单。':'点门口排队的客人，再点一张坐得下的空桌，盆盆会去领客。'}</li>
      <li>有的客人坐下先要水：点长台上的<b>茶水台</b>（水壶）拿水。多余的水再点一次茶水台就倒掉。</li>
      <li>点完单，盆盆手里会拿着<b>单子</b>，送到<b>出菜台</b>后单子挂在墙上，老大开始做菜。</li>
      <li>客人点的<b>饮品</b>写在单子上：茉莉花茶用玻璃壶泡、普洱用紫砂壶冲、酸梅汤从坛里舀、豆浆从桶里盛，时间各不一样。做好的杯子摆在茶水台前（写着几号桌），点茶水台拿，再点桌子送去。</li>
      <li>客人「点单！」时点桌子。<b>点菜客</b>自己报菜名，只要按要求点一下配料；<b>随缘客</b>只说想吃什么口味，要你挑菜，挑对了口味会记进图鉴。</li>
      <li>每人各点各的。同一种锅一次只做一道，换着锅点上菜更快。做好的菜放在出菜口。</li>
      <li>盆盆可以连着记 6 件事。比如点茶壶、1 桌、再点茶壶和 2 桌，她会按这个顺序走。开店前也可以安排店员帮忙。</li></ol>`,
  };
  // 每天开头一张小卡：今天新开放了什么（图 + 两三个字）；第 7 天起是猫猫日报
  // 店门口的落地镜：照一照换毛色、换衣服
  const MIRROR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 120" width="160" height="240"><rect x="36" y="96" width="8" height="16" fill="#8a5a3a"/><path d="M18 116 H62" stroke="#6b4a30" stroke-width="6" stroke-linecap="round"/><ellipse cx="40" cy="52" rx="28" ry="44" fill="#a7744a" stroke="#4a3020" stroke-width="3"/><ellipse cx="40" cy="52" rx="21" ry="36" fill="#dcecf2"/><path d="M28 30 Q34 22 42 22 M27 42 L45 24" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.9"/><circle cx="40" cy="10" r="4" fill="#c9503a"/></svg>`;
  const MIRROR_IMG = SUZHOU ? paintImage('prop','mirror') : svgImg(MIRROR_SVG);
  function drawMirror() { if (MIRROR_IMG.complete) ctx.drawImage(MIRROR_IMG, 734, 540, 72, 108); label('镜子', 770, 662, 17, '#fbf3e2', '#5a3b28'); }
  // 茶园：三丛茶树，今天摘过就少点嫩芽
  function drawTeaGarden() {
    const open = spotOpen('tea'), picked = save.teaDay === save.day;
    ctx.save(); ctx.globalAlpha = open ? 1 : 0.5;
    for (const [x, y] of [[1100, 980], [1170, 950], [1240, 985], [1135, 1020], [1210, 1020]]) {
      ctx.fillStyle = '#00000018'; ctx.beginPath(); ctx.ellipse(x, y + 14, 40, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#4f7d3a'; ctx.beginPath(); ctx.ellipse(x, y, 40, 24, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6a9a4a'; ctx.beginPath(); ctx.ellipse(x - 6, y - 8, 30, 15, 0, 0, 7); ctx.fill();
      if (!picked) { ctx.fillStyle = '#a9d36a'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(x - 24 + i * 9, y - 14 + (i % 2) * 6, 4, 2.4, -0.5, 0, 7); ctx.fill(); } }
    }
    ctx.restore();
    if (open) label(picked ? '茶园 · 明天再摘' : '茶园', 1170, 900, 18, '#fbf3e2', '#4f7d3a');
  }
  function dayCard() {
    if(!SUZHOU&&save.day===1&&G?.mode==='day'){openShop();G.paused=true;hud();}
    const add = PROG_ADD[Math.min(save.day, 8)] || {}, it = [];
    const tile = (img, t) => `<div class="nt"><i>新</i><img alt="" src="${img}"><b>${t}</b></div>`;
    for (const k of add.dishes || []) it.push(tile(dishURL(k), DISH[k].n));
    for (const k of add.drinks || []) it.push(tile(cupURL(k), DRINKS[k].n));
    for (const k of add.seeds || []) it.push(tile(ingURL(k), ING[k].n + '种子'));
    for (const k of add.staff || []) it.push(tile(charURL(k), STAFF_DEF[k].name));
    if ((add.map || []).includes('mirror')) it.push(tile(MIRROR_IMG.src, '镜子'));
    if(SUZHOU&&save.day===4)it.push(tile(gardenArt('cottage_wardrobe','webp').src,'小屋开门了'));
    if(SUZHOU&&Object.values(TABLE_PURCHASE).some(x=>x.day===save.day))it.push('<div class="nt farm"><b>装修目录添了新桌</b><small>点右上角「装修」试摆，再决定要不要买。</small></div>');
    if(SUZHOU&&CREW_TRAINING.some(tier=>tier.day===save.day))it.push('<div class="nt farm"><b>员工培训开放</b><small>在「院务」里选要培训的员工。</small></div>');
    if(SUZHOU&&save.day===6)it.push('<div class="nt farm"><b>田边的咪咪</b><small>去农场点咪咪，给它选种植、收成或垂钓。</small></div>');
    if(SUZHOU&&wardrobeOpen(save.day)){const apron=wardrobeAprons(save.day).find(o=>o.day===save.day);
      if(apron)it.push(tile(gardenArt('penpen_outfit_'+apron.id+'_g076','webp').src,'衣橱添了'+apron.label));
    }
    const MAPN = { tea: ['茶铺', 'tealeaf'], market: ['早市', 'tofu'], plot: ['菜地', 'chili'], pond: ['池塘', 'fish'], coop: ['鸡舍', 'egg'], mail: ['邮筒', null] };
    for (const k of add.map || []) if (MAPN[k]&&spotOpen(k)) it.push(tile(MAPN[k][1] ? ingURL(MAPN[k][1]) : iconURL('order'), MAPN[k][0]));
    if (add.plots && !(add.map || []).includes('plot')) it.push(tile(ingURL('chili'), `第 ${add.plots} 块地`));
    if (add.water) it.push(tile(cupURL('water'), '倒茶水'));
    for (const id of staffIds()) if (skipping(id)) it.push(`<div class="nt farm"><img alt="" src="${charURL(id)}"><b>${STAFF_DEF[id].name} · 休工</b><small>工钱未结清，在院子里晒太阳</small></div>`); // D-001
    for (const f of (save.farmLog||[]).filter(o=>!SUZHOU||o.id!=='mimi')) it.push(`<div class="nt farm"><img alt="" src="${charURL(f.id)}"><b>${STAFF_DEF[f.id].name}干农活</b><small>${f.got.join(' ')}</small></div>`);
    if (save.invite && !save.inviteShown) { save.inviteShown = true; it.push(tile(pcURL('hotspring'), '樱花之国的邀请')); }
    for (const id of add.tables || []) if (!SUZHOU && save.day > 1) it.push(tile(`assets/${TABLES.find((t) => t.id === id).size === 4 ? 'table_m' : 'table_s'}.webp`, TABLES.find((t) => t.id === id).size === 4 ? '四人桌' : '两人桌'));
    const tr = save.trend && save.trend.day === save.day ? save.trend : null;
    const note = dailyNote();
    if (teachingFarm()) it.unshift('<div class="nt farm"><b>今天的备料</b><small>' + teachingFarm().msg + '</small></div>');
    if (SUZHOU && save.day === 2 && !save.decorTaught) it.push('<div class="nt farm"><b>可以装修了</b><small>试摆新桌，看看能多坐几位客人。</small></div>');
    if(SUZHOU&&save.pondToken?.day===save.day-1)it.push('<div class="nt farm"><b>木牌上的手印</b><small>阿福看了一眼，说下个集日也许有人认得这块木牌。</small></div>');
    if (note) it.unshift('<div class="nt farm"><b>街坊消息</b><small>' + note + '</small></div>');
    const paper = tr ? `<div class="paper"><div class="mast">猫猫日报 <small>第 ${save.day} 天</small></div><div class="hl"><img alt="" src="${iconURL(tr.hot)}"><b>今天流行「${tr.hot}」</b></div><div class="cold"><img alt="" src="${iconURL(tr.cold)}">「${tr.cold}」没人点</div></div>` : '';
    $('#tip-close').innerHTML = save.day===1&&!SUZHOU ? '<button type="button" class="primary tip-open">开始营业</button>' : SUZHOU ? '<button type="button" class="tip-go">开始备料</button>' : '点这里关闭'; // T-02：第一天一个大按钮
    const lead=yardGoal()?.title;
    const compact=SUZHOU&&save.day>=2;
    $('#tip-body').innerHTML = `<h3>第 ${save.day} 天${add.title ? ` · ${add.title}` : ''}</h3>${compact&&lead?`<p class="day-next-task">先做 · ${lead}</p>`:''}${paper}${it.length?(compact?`<details class="day-more"><summary>查看今日新内容</summary><div class="newrow">${it.join('')}</div></details>`:`<div class="newrow">${it.join('')}</div>`):''}`;
    $('#start-tip').classList.add('show');
  }
  function showTip(k) {
    if (k === 'day') { dayCard(); return; }
    $('#tip-body').innerHTML = TIPS[k]; $('#tip-close').textContent = '点这里关闭'; $('#start-tip').classList.add('show');
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && save) { save.lastSeen = Date.now(); persist(); if (G && !G.over && !G.paused) { G.paused = true; G.sysPaused = true; } } // T-03：只记系统挂起
    if (document.visibilityState === 'visible' && G && G.sysPaused) { G.sysPaused = false; G.paused = false; } // 回来只解除系统挂起，玩家自己按的暂停不动
  });

  // ---------- 捏猫 / 换衣服 ----------
  const totalStars = (s) => (s.history || []).reduce((a, h) => a + h.stars, 0);
  const isUnlocked = (o, s) => !o.unlock || (o.unlock.day && s.day >= o.unlock.day) || (o.unlock.stars && totalStars(s) >= o.unlock.stars);
  const lockText = (o) => (o.unlock.day ? `第 ${o.unlock.day} 天解锁` : `${o.unlock.stars} 颗星解锁`);
  let creatorFor = null, creatorThen = null;
  function openCreator(s, thenStart, fromCottage=false) {
    if(SUZHOU){
      if(thenStart||fromCottage&&G?.mode==='day'&&wardrobeOpen(s.day)&&$('#cottage-room').classList.contains('show'))openPaintedCreator(s,thenStart,fromCottage);
      return;
    }
    creatorFor = s; creatorThen = thenStart;
    const look = { eye2: 'same', tuft: 'none', pupil: 'normal', ...CATS.penpen.look, ...(s.look || {}) };
    const box = $('#creator');
    const swatch = (list, key) => list.map((x) => `<button class="sw ${look[key] === x.id ? 'on' : ''}" data-k="${key}" data-v="${x.id}" style="background:${x.c}" aria-label="${x.n}"><span>${x.n}</span></button>`).join('');
    const pills = (list, key) => list.map((x) => `<button class="pill ${look[key] === x.id ? 'on' : ''}" data-k="${key}" data-v="${x.id}">${x.n}</button>`).join('');
    const yesno = (key, a, b) => `<button class="pill ${look[key] ? 'on' : ''}" data-k="${key}" data-v="1">${a}</button><button class="pill ${!look[key] ? 'on' : ''}" data-k="${key}" data-v="0">${b}</button>`;
    const outfits = OUTFITS.map((o) => {
      const ok = isUnlocked(o, s);
      return `<button class="pill ${look.outfit === o.id ? 'on' : ''} ${ok ? '' : 'locked'}" data-k="outfit" data-v="${o.id}" ${ok ? '' : 'disabled'}>${o.n}${ok ? '' : `<small>${lockText(o)}</small>`}</button>`;
    }).join('');
    box.innerHTML = `
      <div class="cr-left"><img id="cr-img" alt="盆盆的样子"><div class="cr-name">${escapeHTML(s.name)}</div></div>
      <div class="cr-right">
        <h2>捏一只自己的盆盆</h2>
        <div class="row"><label>毛色</label><div>${swatch(FURS, 'fur')}</div></div>
        <div class="row"><label>花纹</label><div>${pills(PATTERNS, 'pattern')}</div></div>
        <div class="row"><label>眼睛</label><div>${swatch(EYES, 'eye')}</div></div>
        <div class="row"><label>异瞳</label><div>${swatch(EYES2, 'eye2')}</div></div>
        <div class="row"><label>头顶毛</label><div>${pills(TUFTS, 'tuft')}</div></div>
        <div class="row"><label>体型</label><div>${pills(BUILDS, 'build')}</div></div>
        <div class="row"><label>瞳孔</label><div>${pills([{ id: 'normal', n: '普通' }, { id: 'big', n: '大大的' }], 'pupil')}</div></div>
        <div class="row"><label>豆豆眉</label><div>${yesno('brows', '有', '没有')}</div></div>
        <div class="row"><label>项圈</label><div>${pills(COLLARS, 'collar')}</div></div>
        <div class="row"><label>衣服</label><div class="wrap">${outfits}</div></div>
        <button class="go" id="cr-done">${thenStart ? '开张营业！' : '换好了'}</button>
      </div>`;
    const refresh = () => {
      $('#cr-img').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(catSVG(look, 'front', { w: 400, h: 440 }));
      box.querySelectorAll('[data-k]').forEach((b) => {
        const k = b.dataset.k, v = b.dataset.v;
        b.classList.toggle('on', k === 'brows' ? String(look.brows ? 1 : 0) === v : look[k] === v);
      });
    };
    box.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, v = b.dataset.v;
      look[k] = k === 'brows' ? v === '1' : v; sfx.tap(); refresh();
    }));
    $('#cr-done').addEventListener('click', () => {
      if (save) did('look');
      const list = loadSaves(); const t = list.find((x) => x.id === creatorFor.id);
      if (t) { t.look = look; t.updated = Date.now(); storeSaves(list); }
      if (save && save.id === creatorFor.id) { save.look = look; buildPlayerSprites(look); }
      if (creatorThen) startSave(creatorFor.id);
      else if(fromCottage && G) openCottage();
      else if (G && save && save.id === creatorFor.id) { G.paused = false; show('hud-screen'); }
      else { renderSaves(); show('title'); }
    });
    refresh(); show('creator');
  }
  function persist() {
    save.lastSeen=Date.now();
    const list=loadSaves().map(s=>{
      if(s.id!==save.id)return s;
      if(SUZHOU&&s.replies)save.replies={...save.replies,...s.replies};
      return save;
    });
    storeSaves(list);
  }
  const WAGE_FISH = () => SUZHOU ? gardenArt('wage_dried_anchovies_g091','webp').src : URLS.stick || (URLS.stick = dataURL('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g transform="rotate(-35 32 32)"><rect x="25" y="3" width="14" height="58" rx="4" fill="#f2a33a" stroke="#2c2420" stroke-width="2.4"/><rect x="25" y="3" width="14" height="9" rx="3" fill="#d9603a" stroke="#2c2420" stroke-width="2"/><rect x="25" y="52" width="14" height="9" rx="3" fill="#d9603a" stroke="#2c2420" stroke-width="2"/><path d="M28 32 q4 -6 8 0 q-4 6 -8 0z" fill="#fbf6ec"/><path d="M35 32 l3 -3 v6z" fill="#fbf6ec"/></g></svg>'));
  function endDay() {
    if(G.over)return;
    G.over = true;
    if(SUZHOU){
      $('#order').classList.remove('show');
      $('#coach').classList.remove('show');
      G.orderOpen=null;delete G.reviewTaste;delete G.noteOrder;
    }
    const goals = save.day === 1 ? [60, 100, 140] : save.day <= 3 ? [120, 200, 280] : [200, 360, 520];
    const stars = goals.filter((g) => G.coins >= g).length;
    // 工资先用营业额支付，再用存款。欠薪优先补发。
    const owed = save.owed || {}, ids = payrollIds();
    const work = (id) => !resting(id) && !skipping(id); // 休息、欠薪没来的那天不发
    const full = ids.map((id) => ({ id, due: work(id) ? STAFF_DEF[id].wage || 30 : 0, back: owed[id] || 0, why: resting(id) ? '休假' : skipping(id) ? '休工' : '' }));
    // 主人 11/25：不减半，发不出就直接记欠薪
    const need = full.reduce((a, x) => a + x.due + x.back, 0), can = Math.max(0, G.coins) + Math.max(0, save.coins);
    let left = Math.min(need, can); const fromShift = Math.min(left, Math.max(0, G.coins)), fromSave = left - fromShift;
    full.forEach((x) => { x.paidBack = Math.min(x.back, left); left -= x.paidBack; }); // 先补欠薪
    full.forEach((x) => { x.paid = Math.min(x.due, left); left -= x.paid; });
    save.owed = {}; full.forEach((x) => { const o = (x.back - x.paidBack) + (x.due - x.paid); if (o > 0) save.owed[x.id] = o; });
    save.skip = Object.keys(save.owed).filter(id=>!SUZHOU||id==='laoer'||id==='mimi'); save.skipDay = save.day + 1; save.sulk = [];
    const paidW = fromShift + fromSave; save.coins -= paidW; // 下面 save.coins += G.coins，合起来就是净额
    const wages = full, wageAll = need;
    const stick = (n) => `<span class="stk"><img alt="" src="${WAGE_FISH()}">${n} ${SUZHOU?'小鱼干':'根猫条'}</span>`;
    const wardrobeWasOpen=SUZHOU&&wardrobeOpen(save.day);
    const before=SUZHOU?wardrobeAprons(save.day).map(option=>option.id):OUTFITS.filter(o=>isUnlocked(o,save)).map(o=>o.id);
    if (G.invitedRegular) save.regular = G.invitedRegular;
    if (G.visit) {
      if (G.visit.gift) save.regular.flower = true;
      else save.regular.due = save.day + 2;
    }
    if(G.critic){
      const passed=stars===3&&Boolean(G.critic.satisfied);
      save.criticReview={passed,stars,satisfied:Boolean(G.critic.satisfied),comment:G.critic.comment||'下回再来。'};
      if(passed){save.branchUnlocked=save.invite;save.decor.criticPen??=true;}
      delete save.criticDay;
    }
    delete save.ck; // 这一班结算了，存档点作废（只结算一次）
    save.coins += G.coins; save.rep += G.rep; save.history.push({ day: save.day, stars, coins: G.coins }); save.day++; save.updated = Date.now();
    persist();
    let outfitNotice='';
    if(SUZHOU&&wardrobeOpen(save.day)){
      outfitNotice=wardrobeWasOpen?wardrobeAprons(save.day).filter(option=>!before.includes(option.id))
        .map(option=>`<p class="unlock">新围裙 · ${option.label}。到小屋的衣柜试穿。</p>`).join('')
        :'<p class="unlock">小屋衣柜开放了。到小屋点衣柜换装。</p>';
    }else if(!SUZHOU){
      outfitNotice=OUTFITS.filter(o=>isUnlocked(o,save)&&!before.includes(o.id)).map(o=>`<p class="unlock">新服装 · ${o.n}</p>`).join('');
    }
    $('#res-body').innerHTML = `
      ${SUZHOU&&G.closing?'<p class="goal">今日打烊。</p>':''}
      <div class="stars">${drawnIcon('star').repeat(stars)}<span class="dim">${drawnIcon('star').repeat(3-stars)}</span><span class="star-text">${stars} 星</span></div>
      <table><tr><td>营业额</td><td>¥ ${G.coins}</td></tr><tr><td>　含小费</td><td>¥ ${G.tips}</td></tr>
      <tr><td>接待</td><td>${G.served} 位</td></tr><tr><td>不满离店</td><td>${G.angry} 位</td></tr>
      <tr><td>口碑</td><td>${G.rep >= 0 ? '+' : ''}${G.rep}</td></tr>
      ${wages.map((x) => { const nm = STAFF_DEF[x.id].name, why = x.why;
        return `<tr class="wage"><td>工钱 · ${nm}${why ? `<small>（${why}）</small>` : ''}${x.back ? `<br><small>含补发欠薪 ${x.back}</small>` : ''}</td><td>${stick(x.due + x.back)}</td></tr>`; }).join('')}
      ${wageAll ? `<tr><td>实付</td><td>${stick(paidW)}</td></tr><tr><td colspan="2"><small>营业额支付 ¥${fromShift}${fromSave ? ` · 存款垫付 ¥${fromSave}` : ''}</small></td></tr>` : ''}
      ${G.visit?.gift ? '<tr><td colspan="2">狸猫阿姨送了候位花。开店前可以在装修里摆上。</td></tr>' : ''}
      <tr><td><b>今日结余</b></td><td><b>¥ ${G.coins - paidW}</b></td></tr></table>
      ${Object.keys(save.owed).length?`<p class="unlock" style="color:#a8322a">工钱未结清：${Object.entries(save.owed).map(([id,n])=>`${STAFF_DEF[id].name} ${n} ${SUZHOU?'小鱼干':'根猫条'}`).join('、')}。下次结算优先补发。${save.skip.length?'<br>'+save.skip.map(id=>STAFF_DEF[id].name).join('、')+'明日休工。':''}</p>`:''}
      ${G.critic?`<p class="goal">${save.criticReview.passed?'分店可以开张了。钢笔已收进装修。':'评论员挑战 · '+(stars<3?'本班未满三星。':'')+(!G.critic.satisfied?'评论员这桌还未满意。':'')} ${save.criticReview.comment}</p>`:''}
      <p class="goal">星星目标：¥${goals.join(' / ¥')}</p>
      <button id="res-dex" style="font-size:20px;min-height:48px">看笔记</button>
      ${outfitNotice}`;
    renderShop();
    show('result'); sfx.coin();
    $('#res-dex').addEventListener('click', () => openDex('cust'));
  }
  function renderShop() {
    const up = save.upgrades || {};
    const box = $('#res-shop');
    box.innerHTML = `<h3>店铺升级 <small>存款 ¥ ${save.coins}</small></h3>` + UPGRADES.filter(u=>!SUZHOU||save.day>=u.day||up[u.id]).map((u) => {
      const own = up[u.id], open = save.day >= u.day, afford = save.coins >= u.cost;
      const btn = own ? '<span class="owned">已拥有</span>' : !open ? `<span class="lock">第 ${u.day} 天解锁</span>` : `<button class="buy" data-id="${u.id}" ${afford ? '' : 'disabled'}>¥${u.cost} 购买</button>`;
      return `<div class="up ${own ? 'own' : ''}"><div><b>${u.n}</b><p>${u.desc}</p></div>${btn}</div>`;
    }).join('');
    box.querySelectorAll('.buy').forEach((b) => b.addEventListener('click', () => {
      const u = UPGRADES.find((x) => x.id === b.dataset.id);
      if (!u || save.coins < u.cost) return;
      save.coins -= u.cost; save.upgrades = { ...(save.upgrades || {}), [u.id]: true }; persist(); sfx.coin();
      toast(`${u.n}已就位，明天开始可以用`); renderShop();
    }));
  }
  $('#b-next').addEventListener('click', () => { newDay(); show('hud-screen'); showTip('day'); });
  $('#b-menu').addEventListener('click',()=>{setYardMenu(false);openMenuPick();});
  function drawDecorPreview(draft,frame=$('#decor-room')) {
    const drawing = frame.getContext('2d'), previous = ctx;
    ctx = drawing;
    try {
      const k = Math.min(frame.width / W, frame.height / LAYOUT.scene.height);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.fillStyle = '#eee4d3'; ctx.fillRect(0, 0, W, LAYOUT.scene.height);
      drawGardenRoom(draft);
      if (draft.bench) drawGardenBench();
      if (draft.qilinLamp) drawQilinLamp(0);
      if(draft.criticPen)drawCriticPen();
      tableSetup(draft).sort((x, y) => x.cy - y.cy).forEach((table) => drawGardenTable(table, draft, true));
    } finally { ctx = previous; }
  }

  const DECOR_CATALOG={
    linen:[
      {id:'',n:'随四季',swatch:'#dfbd9d'},
      {id:'natural',n:'青灰素麻',swatch:'#6c9092'},
      {id:'spring',n:'桃粉',day:4,price:145,swatch:'#d79791'},
      {id:'summer',n:'荷绿',day:6,price:205,swatch:'#668778'},
      {id:'autumn',n:'桂褐',day:8,price:275,swatch:'#9e6f57'},
      {id:'winter',n:'雪蓝',day:10,price:340,swatch:'#8cabc2'},
      {id:'porcelain',n:'青花梅枝',letter:'snowpeak'},
      {id:'riverSilk',n:'水纹青绸',letter:'karst'},
      {id:'ginkgo',n:'杏雨银杏',letter:'autumn'}
    ],
    flowers:[
      {id:'',n:'随四季',seasonal:true},
      {id:'spring',n:'桃枝',day:4,price:105,src:'assets/spring_vase.webp'},
      {id:'summer',n:'荷花',day:6,price:155,src:'assets/summer_vase.webp'},
      {id:'autumn',n:'桂枝',day:8,price:195,src:'assets/autumn_vase.webp'},
      {id:'winter',n:'腊梅',day:10,price:245,src:'assets/winter_vase.webp'}
    ],
    curtain:[
      {id:'',n:'随四季',swatch:'#b6a0b5'},
      {id:'spring',n:'淡紫',day:5,price:150,swatch:'#a69bb6'},
      {id:'summer',n:'松绿',day:7,price:210,swatch:'#527665'},
      {id:'autumn',n:'赭红',day:9,price:275,swatch:'#aa6856'},
      {id:'winter',n:'靛蓝',day:11,price:330,swatch:'#545c94'}
    ]
  };
  const DECOR_TAB_DAY={linen:2,flowers:4,wallLeft:4,curtain:5,bench:6,wallRight:7};
  const LINEN_IMAGES={porcelain:'linen_porcelain_g076',riverSilk:'linen_river_g076',ginkgo:'linen_ginkgo_g076'};
  function openDecor(startSlot) {
    if(!SUZHOU||G?.mode!=='day'||save.day<2)return;
    G.paused=true;
    const clone=()=>({...save.decor,tables:{...save.decor.tables},ownedTables:{...save.decor.ownedTables}});
    let draft=clone();
    let refreshPreview;
    const first=!save.decorTaught;
    const labels={linen:'桌布',flowers:'插花',curtain:'门帘',wallLeft:'左墙挂画',wallRight:'右墙挂画',bench:'候位凳'};
    const descriptions={
      linen:'点一块布就在预览里试铺，可以随时换回随四季。',
      flowers:'选一枝当季花。候位花摆好后，等待的客人会更有耐心。',
      curtain:'选一款门帘试挂，随四季会自动换色。',
      wallLeft:'从已有收藏里选一件挂在左墙。',
      wallRight:'食单上方可以挂画或裱好的旅行照片。',
      bench:'固定在门内的候位区，给等候的客人歇脚。'
    };
    const availableTables=TABLES.filter(t=>OPENING_TABLES.includes(t.id)||draft.ownedTables[t.id]||save.day>=(TABLE_PURCHASE[t.id]?.day??Infinity));
    const lessonTable=needsTableGuide()&&availableTables.find(table=>TABLE_PURCHASE[table.id]&&!save.decor.ownedTables[table.id]);
    let slot=typeof startSlot==='string'?startSlot:lessonTable?'table'+lessonTable.id:'linen';
    const upgradePrice=table=>table.size===4||save.tableSeatsPaid?.[table.id]?0:SEAT_UPGRADE_PRICE+25*TABLE_NUMBERS.indexOf(table.id);
    const stylePrice=(key,option)=>save.decorOwned?.[key]?.includes(option.id)?0:option.price||0;
    const bill=()=>{
      const charges=[];
      for(const table of availableTables){
        const id=table.id,buying=draft.ownedTables[id]&&!save.decor.ownedTables[id];
        if(TABLE_PURCHASE[id]&&buying)charges.push({kind:'table',id,amount:TABLE_PURCHASE[id].price});
        if(draft.tables[id]===4&&upgradePrice(table))charges.push({kind:'size',id,amount:upgradePrice(table)});
      }
      for(const [key,opts] of Object.entries(DECOR_CATALOG)){
        const o=opts.find(choice=>choice.id===draft[key]);
        if(o&&stylePrice(key,o))charges.push({kind:'style',key,id:o.id,amount:stylePrice(key,o)});
      }
      if(draft.bench&&!save.decorOwned?.bench?.includes('true'))charges.push({kind:'style',key:'bench',id:'true',amount:260});
      return charges;
    };
    const slots=()=>{
      const allowed=key=>save.day>=DECOR_TAB_DAY[key]||Boolean(save.decorOwned?.[key]?.length);
      const out=Object.entries(DECOR_CATALOG).filter(([key])=>allowed(key)).map(([key,items])=>({
        key,n:labels[key],options:items.filter(o=>o.id===draft[key]||(o.letter?save.cards?.includes(o.letter):save.day>=(o.day||1)||save.decorOwned?.[key]?.includes(o.id)))
          .map(o=>({...o,price:stylePrice(key,o),...(o.letter?{src:gardenArt(LINEN_IMAGES[o.id],'webp').src}:o.seasonal?{src:'assets/'+CUR_SE+'_vase.webp'}:{})}))
      }));
      if(save.regular?.flower)out.find(f=>f.key==='flowers')?.options.push({id:'gift',n:'狸猫阿姨的候位花',src:'assets/spring_vase.webp'});
      for(const table of availableTables){
        const active=OPENING_TABLES.includes(table.id)||draft.ownedTables[table.id];
        const base=TABLE_PURCHASE[table.id];
        out.push({key:'table'+table.id,n:tableNumber(table.id)+'号桌',table,
          options:active?[{id:2,n:'两人桌',swatch:'2'},{id:4,n:'四人桌',swatch:'4',price:upgradePrice(table)}]
          :[{id:'buy',n:table.size===4?'添置四人桌':'添置两人桌',swatch:String(table.size),price:base.price}]});
      }
      const wallItems=[...artEntries().filter(o=>o.id!=='pond-token'),...photoEntries(),...postEntries().filter(o=>o.kind==='明信片')];
      for(const key of ['wallLeft','wallRight'])if(allowed(key))out.push({key,n:labels[key],options:[{id:'',n:'留空'},...wallItems.map(a=>({id:a.id,n:a.title,src:a.src}))]});
      if(save.easterVisits?.qilin?.reward)out.push({key:'qilinLamp',n:'麒麟小灯',options:[{id:false,n:'留空'},{id:true,n:'石窗边的小灯',src:iconURL('qilin-lamp')}]});
      if(save.branchUnlocked)out.push({key:'criticPen',n:'柜台摆件',options:[{id:false,n:'留空'},{id:true,n:'评论员的钢笔',swatch:'#3e372c'}]});
      if(allowed('bench'))out.push({key:'bench',n:labels.bench,options:[{id:false,n:'留空'},{id:true,n:'摆候位凳',swatch:'凳',price:save.decorOwned?.bench?.includes('true')?0:260}]});
      return out;
    };
    const selected=field=>field.table?(OPENING_TABLES.includes(field.table.id)||draft.ownedTables[field.table.id]?draft.tables[field.table.id]||field.table.size:null):draft[field.key];
    const setChoice=(field,id)=>{
      if(field.table){
        if(id==='buy'){
          draft.ownedTables[field.table.id]=true;
          if(field.table===lessonTable&&!save.did.decorTablePreview){did('decorTablePreview');persist();}
        }else draft.tables[field.table.id]=id;
      }else draft[field.key]=id;
      render();
    };
    const preview=()=>{
      drawDecorPreview(draft);
      clearTimeout(refreshPreview);
      refreshPreview=setTimeout(()=>{if($('#decorate').classList.contains('show'))drawDecorPreview(draft);},280);
      const charges=bill(),seats=tableSetup(draft).reduce((n,t)=>n+t.size,0),total=charges.reduce((n,item)=>n+item.amount,0);
      $('#decor-apply').textContent=charges.some(item=>item.kind==='table')?'购买并保存':'保存布置';
      const shortfall=Math.max(0,total-save.coins);
      const info=$('#decor-info');
      info.textContent=seats+' 个座位 · 存款 ¥'+save.coins+(total?' · 保存时支付 ¥'+total:'');
      if(shortfall){
        const warning=document.createElement('strong');
        warning.className='decor-shortfall';warning.textContent='存款不足，还差 ¥'+shortfall;
        info.append(warning);
      }
      $('#decor-apply').disabled=shortfall>0;
      $('#decor-close').textContent=shortfall?'稍后再买':'取消';
      if(shortfall&&$('#decorate').dataset.tableLesson==='save'){
        $('#decorate').dataset.tableLesson='later';
        $('#decor-guide').textContent='新桌已经试摆。可以先开店，攒够后再回来买。';
      }
    };
    function render(){
      const fields=slots();
      if(!fields.some(item=>item.key===slot))slot='linen';
      const current=fields.find(item=>item.key===slot);
      const make=(title,click)=>{const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=click;return b;};
      $('#decor-slots').replaceChildren(...fields.map(field=>{
        const b=make(field.n,()=>{slot=field.key;render();});b.dataset.slot=field.key;b.setAttribute('aria-pressed',String(field.key===slot));return b;
      }));
      const tableTrial=lessonTable&&current.table===lessonTable;
      $('#decorate').dataset.tableLesson=tableTrial?(draft.ownedTables[lessonTable.id]?'save':'try'):'';
      const trial=first&&slot==='linen';
      $('#decor-guide').textContent=tableTrial?(draft.ownedTables[lessonTable.id]?'新桌已摆进预览。看过新增座位后，可以购买并保存。':'点「添置」试摆新桌，看看多出的座位和花费。'):trial?(draft.linen==='natural'?'2 / 2 查看左侧预览，再点「保存布置」。想换回时选「随四季」。':'1 / 2 点「青灰素麻」试铺，看看左侧桌面怎么变。')
        :descriptions[slot]||'购入新桌或扩座会先预览，确认保存时扣款。';
      $('#decor-choices').replaceChildren(...current.options.map(o=>{
        const label=o.n+(o.price?' · ¥'+o.price:o.letter?' · 来信':'');
        const card=make(label,()=>setChoice(current,o.id));
        card.dataset.choice=String(o.id);card.setAttribute('aria-pressed',String(selected(current)===o.id));
        if(o.src){const im=document.createElement('img');im.src=o.src;im.alt='';card.prepend(im);}
        else if(o.swatch){const sample=document.createElement('span');sample.className='decor-swatch';if(o.swatch.startsWith('#'))sample.style.background=o.swatch;else sample.textContent=o.swatch;card.prepend(sample);}
        return card;
      }));
      preview();
    }
    const close=()=>{clearTimeout(refreshPreview);G.paused=false;show('hud-screen');};
    $('#decor-close').onclick=close;
    $('#decor-reset').onclick=()=>{draft=clone();render();};
    $('#decor-apply').onclick=()=>{
      const entries=bill(),cost=entries.reduce((n,item)=>n+item.amount,0);
      if(cost>save.coins)return;
      save.coins-=cost;save.tableSeatsPaid||={};save.decorOwned||={};
      for(const item of entries){
        if(item.kind==='size')save.tableSeatsPaid[item.id]=true;
        if(item.kind==='style')(save.decorOwned[item.key]||=[]).push(item.id);
      }
      if(entries.some(item=>item.kind==='table')&&!save.did.decorTable)did('decorTable');
      save.decor=draft;if(!first||draft.linen==='natural')save.decorTaught=true;
      if(save.prep?.day===save.day&&draft.tables[save.prep.table]===2)save.prep.table=null;
      G.tables=tableSetup();G.plates.clean=startingPlates(G.tables);
      persist();close();toast('布置已保存');
    };
    show('decorate');render();fitPanels();
  }
  $('#b-mimi').onclick=openMimi;$('#h-energy').onclick=openEnergy;
  $('#b-decor').addEventListener('click',()=>{setYardMenu(false);openDecor();});
  $('#b-open').addEventListener('click',()=>{setYardMenu(false);requestOpenShop();});
  $('#b-pantry').addEventListener('click', openPantry);
  $('#b-critic').onclick=openCriticStation;
  $('#critic-ready').onclick=()=>{G.paused=false;show('hud-screen');openShop();};
  $('#b-letters').onclick=()=>{if(!G||G.paused)return;if(G.mode==='day'&&save.mail){const mail=yardPlace('mail');if(mail){walkToYard(mail);return;}}openCollection('post','hud-screen');};
  for(const id of ['#b-dex','#p-dex','#b-dex2'])$(id).addEventListener('click',()=>openDex(guestNoteTab(save?.noteNew)));
  $('#hud-screen').addEventListener('click',event=>{
    if(G?.reviewTaste&&!event.target.closest('#b-dex2,#coach')){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  for (const id of ['market-ok', 'pantry-ok']) $('#' + id).addEventListener('click', () => { G.paused = false; show('hud-screen'); });
  $('#dex-ok').addEventListener('click', () => {
    const resumeOrder=G?.noteOrder;
    if(SUZHOU&&G?.readingGuestNotes){
      if(G.reviewTaste&&G.readingGuestNotes.includes(G.reviewTaste.id))delete G.reviewTaste;
      for(const id of G.readingGuestNotes){
        delete save.noteUnread?.[id];
        delete save.requiredGuestNotes?.[id];
      }
      delete G.readingGuestNotes;
      save.noteNew=Object.keys(save.noteUnread||{}).at(-1)||null;
      if(resumeOrder){delete G.noteOrder;if(resumeOrder.chefGuide)resumeOrder.c.chefStep=1;did('guestLesson');}
      persist();
    }
    if(save)did('dexok');
    if(G&&!G.over){
      G.paused=false;show('hud-screen');
      const c=resumeOrder?.c;
      if(c?.state==='ordering'&&c.table?.cust===c)openOrder(c);
    }else show('result');
  });
  document.querySelectorAll('#dex .tabs button').forEach((b) => b.addEventListener('click', () => openDex(b.dataset.tab)));

  // 旅行收件、纸相簿和墙上装饰共用同一份收藏。
  const TRAVEL_PAINTINGS = {
    bamboo: { title: '竹石卷轴', from: '苏式首店', msg: '墨竹随窗外的春光一起挂着。', src: 'assets/suzhou/wall_bamboo_g067.png' },
    canal: { title: '春水石桥', from: '江南水乡', msg: '呆猫沿河走过一座石桥，把春天画下来寄回了店里。', src: 'assets/suzhou/wall_canal.png' },
  };
  const travel = { from: 'hud-screen', page: 0, placing: '', ids: [] };
  const zhNumber = (n) => n < 10 ? '〇一二三四五六七八九'[n] : (n < 20 ? '' : zhNumber(Math.floor(n / 10))) + '十' + (n % 10 ? zhNumber(n % 10) : '');
  function albumDate(info) {
    if (!info?.day) return '收件日期未记';
    const year = Math.ceil(info.day / 28);
    const day = (info.day - 1) % 7 + 1;
    return (year === 1 ? '元' : year < 100 ? zhNumber(year) : year) + '年 · ' + SEASONS[seasonOf(info.day)].n + zhNumber(day) + '日';
  }
  function sortReceived(entries){
    const order=new Map(Object.keys(save.album.notes).map((id,index)=>[id,index]));
    return entries.sort((a,b)=>(a.date?.day??Infinity)-(b.date?.day??Infinity)||(order.get(a.id)??0)-(order.get(b.id)??0));
  }
  function postEntries() {
    const notes = save.album.notes;
    const letters=(save.cards || []).flatMap((id) => {
      const p = POSTCARDS.find((entry) => entry.id === id);
      return p ? [{ id: 'card:' + id, title: p.n, from: p.from, msg: p.msg, src: pcURL(id), date: notes['card:' + id], kind: '明信片' }] : [];
    });
    return sortReceived(letters.concat(photoEntries().filter(o=>!o.date?.albumOnly).map(o=>({...o,title:o.from+'随手拍',kind:'来信'}))));
  }
  function photoEntries() {
    const notes = save.album.notes;
    return sortReceived((save.snaps||[]).flatMap(({id,v,day})=>{
      const p=POSTCARDS.find(entry=>entry.id===id),key='snap:'+id+':'+v,src=pcURL(id,v);
      return p&&src?[{id:key,title:'路上的一张照片',from:p.from,msg:notes[key]?.msg||'呆猫在旅途中拍下的风景。',src,date:notes[key]||{day},kind:'相片'}]:[];
    }));
  }
  function artEntries() {
    const notes = save.album.notes;
    const paintings = Object.entries(TRAVEL_PAINTINGS).map(([id, p]) => ({ ...p, id, kind: '挂画', date: notes[id] }));
    if ((save.cards || []).includes('huizhou')) paintings.push({ id: 'paint:huizhou', title: '白墙黛瓦', from: POSTCARDS.find((p) => p.id === 'huizhou').from,
      msg: '桥那头的青瓦在雨里特别好看。想把这一抹墨色也寄给你们。', src: 'assets/suzhou/wall_huizhou.jpg', date: notes['card:huizhou'], kind: '挂画' });
    if(save.pondToken)paintings.push({id:'pond-token',title:'系着旧结绳的木牌',from:'鱼塘',msg:'木牌泡旧了。正面有个像人的手印，背面还有一条划痕。',src:gardenArt('story_pond_tag_g073','webp').src});
    if(save.familyPicture?.src)paintings.push({id:'family',title:'首店全员合照',from:'盆盆餐厅',
      msg:'忙完以后，在店里拍了一张合照。',src:save.familyPicture.src,date:save.familyPicture,kind:'相片'});
    return paintings;
  }
  function noteReceived(id,msg,albumOnly=false,day=save.day) {
    const notes = save.album.notes;
    notes[id] ||= {day,...(msg?{msg}:{}),...(albumOnly?{albumOnly:true}:{})};
    if (SUZHOU && id.startsWith('snap:') && !save.album.taughtPhoto) {
      save.album.taughtPhoto = true;
      toast('旅行照片已收进相簿。在书信里翻看，或在装修时选来挂上。', 4200);
    }
  }
  function openTravelAlbum(from = 'dex', focus) {
    if (!G || !save) return;
    G.paused = true; travel.from = from; travel.placing = '';
    travel.ids = photoEntries().map((item) => item.id);
    if (focus) travel.page = Math.max(0, travel.ids.indexOf(focus));
    travel.page = Math.max(0,Math.min(travel.page, travel.ids.length - 1));
    show('travel-album'); renderTravelAlbum();
  }

  const REPLY_PHOTOS={shop:'店里一角',farm:'院里近况',penpen:'盆盆近照',family:'全员合照',dish:'桌上的菜',guests:'客人来吃饭',window:'窗外',linen:'新桌布'};
  const LOCAL_CREW=['penpen','laoda','shuai','laoer','mimi'];
  const recentPhoto=record=>record?.day>=save.day-1&&record.day<=save.day;
  function replyPhotoChoices(){
    const choices={shop:{title:REPLY_PHOTOS.shop},farm:{title:REPLY_PHOTOS.farm}};
    const inYard=G.mode==='day';
    const locals=['penpen','laoda'];
    const shuai=inYard?G.D.companions?.shuai:hostOnDuty()&&!G.greeter.outing;
    if(shuai&&(!inYard||shuai.hobby!=='trade'||shuai.tradeReturn))locals.push('shuai');
    if(inYard?G.D.companions?.laoer&&staffIds().includes('laoer')&&!skipping('laoer'):G.staff.some(actor=>actor.id==='laoer'))locals.push('laoer');
    if(inYard&&mimiOpen()&&G.D.companions?.mimi)locals.push('mimi');
    for(const id of locals)choices['portrait:'+id]={title:id==='penpen'?REPLY_PHOTOS.penpen:STAFF_DEF[id].name+'近照',actor:id};
    if(LOCAL_CREW.every(id=>locals.includes(id)))choices.family={title:'首店全员合照',actors:locals};
    const dishes=recentPhoto(save.replyDishes)?save.replyDishes.keys:[];
    const todaysMenu=save.menuDay===save.day?menuNow():[];
    for(const key of new Set([...dishes,...todaysMenu])){
      if(!DISH_IMG[key])continue;
      const label=todaysMenu.includes(key)?'今日食单':'近两日上桌';
      choices['dish:'+key]={title:label+' · '+DISH[key].n,dish:key};
    }
    if(recentPhoto(save.guestPicture)&&save.guestPicture.src)choices.guests={title:REPLY_PHOTOS.guests,src:save.guestPicture.src};
    if(save.did.open)choices.window={title:'窗外 · '+SEASONS[CUR_SE].n};
    const cloth=DECOR_CATALOG.linen.find(item=>item.id&&item.id===save.decor.linen);
    if(cloth)choices.linen={title:'新桌布 · '+cloth.n,linen:cloth.id};
    return choices;
  }
  function rememberReplyDish(key){
    if(save.replyDishes?.day!==save.day)save.replyDishes={day:save.day,keys:[]};
    if(!save.replyDishes.keys.includes(key))save.replyDishes.keys.push(key);
  }
  function cropReplyPhoto(scene,[x,y,w,h]){
    const photo=document.createElement('canvas');photo.width=350;photo.height=Math.round(350*h/w);
    photo.getContext('2d').drawImage(scene,x,y,w,h,0,0,photo.width,photo.height);
    return photo.toDataURL('image/jpeg',.7);
  }
  function closeCrop(scene,x,y,w,h){
    return [Math.max(0,Math.min(scene.width-w,x-w/2)),Math.max(0,Math.min(scene.height-h,y-h/2)),w,h];
  }
  function rememberGuestPicture(table){
    const scene=document.createElement('canvas');scene.width=W;scene.height=LAYOUT.scene.height;
    const previous=ctx;
    try{
      ctx=scene.getContext('2d');drawGardenRoom();drawGardenTable({...table},save.decor,true);
      const top=gardenTableSurface(table);
      save.guestPicture={day:save.day,src:cropReplyPhoto(scene,closeCrop(scene,top.x,top.y+14,390,266))};
    }catch{ /* 照片没显影时仍可接着上菜。 */ }
    finally{ctx=previous;}
  }
  async function replySnapshot(place,subject=replyPhotoChoices()[place]){
    if(!subject)return null;
    if(subject.src)return subject.src;
    const game=G,profile=save;
    const inYard=place==='farm',style=penpenStyle(save.look,save.day);
    const season=CUR_SE,room=season==='winter'?'winter_g066':'spring_g066';
    const actors=subject.actors||(subject.actor?[subject.actor]:place==='shop'?['penpen','laoda']:[]);
    const imageFor=id=>id==='penpen'?(style?penpenSprite(style,'smile'):penImg(false,false)):A('s_'+id);
    const cloth=subject.linen||save.decor.linen||season,folded=LINEN_IMAGES[cloth];
    const runner=folded?gardenArt(folded,'webp'):A((cloth==='natural'?'summer':cloth)+'_runner');
    const backdrop=inYard?gardenArt('yard_'+season,'jpg'):gardenArt(room,'jpg');
    const art=[backdrop,runner,gardenArt('table_large'),gardenArt('table_small'),DISH_IMG[subject.dish],
      ...actors.filter(id=>id!=='penpen').map(imageFor),style&&actors.includes('penpen')?penpenModel(style).image:null];
    if(place==='window'&&['summer','autumn'].includes(season))art.push(gardenArt('window_'+season));
    await Promise.all(art.filter(image=>image?.decode).map(image=>image.decode().catch(()=>{})));
    if(!ok(backdrop)||subject.linen&&!ok(runner)||subject.dish&&!ok(DISH_IMG[subject.dish]))return null;
    const portraits=actors.map(id=>({id,art:imageFor(id)}));
    await Promise.all(portraits.filter(item=>item.art?.decode).map(item=>item.art.decode().catch(()=>{})));
    if(G!==game||save!==profile||portraits.some(item=>!ok(item.art)))return null;
    const scene=document.createElement('canvas');scene.width=W;scene.height=inYard?H:LAYOUT.scene.height;
    const drawing=scene.getContext('2d');
    if(inYard){
      const previous=ctx;ctx=drawing;
      try{drawYard(false);}finally{ctx=previous;}
    }else drawDecorPreview(save.decor,scene);
    const placeCat=(item,x,y,height)=>{
      const w=height*item.art.width/item.art.height;
      drawing.drawImage(item.art,x-w/2,y-height,w,height);
    };
    let crop=closeCrop(scene,640,306,W,inYard?640:570);
    if(subject.actor){
      placeCat(portraits[0],668,493,208);crop=closeCrop(scene,668,382,378,270);
    }else if(subject.actors){
      portraits.forEach((item,i)=>placeCat(item,665+(i-2)*97,526+(i%2)*18,item.id==='mimi'?100:146));
      crop=closeCrop(scene,665,411,628,374);
    }else if(place==='shop'){
      placeCat(portraits[0],683,542,122);placeCat(portraits[1],250,450,109);
    }else if(place==='window'){
      const [x,y,w,h]=LAYOUT.scene.window;
      crop=closeCrop(scene,x+w/2,y+h/2,w+52,h+53);
    }else if(subject.linen||subject.dish){
      const table=tableSetup().sort((a,b)=>b.size-a.size||a.cy-b.cy)[0];
      if(!table)return null;
      const surface=gardenTableSurface(table);
      if(subject.dish){
        const previous=ctx;ctx=drawing;
        try{drawPlate(surface.x,surface.y+3,{dish:subject.dish},1.68,false);}finally{ctx=previous;}
        crop=closeCrop(scene,surface.x,surface.y+8,240,163);
      }else crop=closeCrop(scene,surface.x,surface.y+13,surface.width+64,surface.ry*2+88);
    }
    return cropReplyPhoto(scene,crop);
  }

  let letterPage=0;
  const letterClose=from=>{
    if(from==='dex')openDex('cust');
    else if(from==='pause')show('pause');
    else closeActivity();
  };
  function openLetterArchive(from='hud-screen',focus) {
    const entries=postEntries();
    letterPage=focus?Math.max(0,entries.findIndex(entry=>entry.id===focus)):0;
    renderLetterBook(entries[letterPage], '', false, from, entries);
  }
  function renderLetterBook(entry, smallGifts, incoming, from='hud-screen', entries=[]) {
    G.paused=true;
    const mail=$('#mail'),credit=entry?.date||(incoming?{day:save.mailArrivedDay||save.day}:null),total=entries.length;
    mail.classList.add('letter-book-mode');
    $('#toast').classList.remove('show');
    const heading=$('#mail-heading'), nav=$('#letter-nav'), reply=$('#mail-reply'), close=$('#letter-close');
    heading.textContent='盆盆和呆猫的通信簿';
    const lesson=Boolean(entry&&!save.did.replyPhotoLesson);
    nav.hidden=incoming||lesson||total<2;close.hidden=false;close.disabled=lesson;$('#mail-ok').hidden=!incoming;
    $('#letter-pages').textContent=(letterPage+1)+' / '+total;
    $('#letter-prev').disabled=letterPage===0;$('#letter-next').disabled=letterPage>=total-1;
    $('#letter-prev').onclick=()=>openLetterArchive(from,entries[letterPage-1]?.id);
    $('#letter-next').onclick=()=>openLetterArchive(from,entries[letterPage+1]?.id);
    close.onclick=()=>letterClose(from);
    reply.hidden=!entry;
    reply.inert=incoming&&lesson;
    const body=$('#mail-body');body.classList.toggle('empty-letter',!entry);
    body.innerHTML=entry?`<div class="letter-front"><div class="letter-meta"><div class="letter-date">${albumDate(credit)} · ${escapeHTML(entry.from)}</div><div class="letter-stamp">呆猫寄</div></div>
       <div class="album-print"><img alt="${escapeHTML(entry.title)}" src="${entry.src}"></div>
       <div class="album-letter"><b>${escapeHTML(entry.title)}</b><p>${escapeHTML(entry.msg)}</p></div>
       ${smallGifts?'<div class="letter-gifts">'+smallGifts+'</div>':''}</div>`
      :'<p class="empty-letter">通信簿正等着第一封信。</p>';
    if(entry)renderReply(entry.id,reply,lesson&&!incoming);
    show('mail');
  }
  function renderReply(key,root=$('#mail-reply'),lesson=false) {
    const choices=replyPhotoChoices();
    const recentDish=recentPhoto(save.replyDishes)?save.replyDishes.keys.at(-1):null;
    const lines=['等你回来，我们一起喝茶。','拍了一张近照，给你看看。'];
    if(recentDish)lines.unshift('店里刚做过'+DISH[recentDish].n+'，也想留一份给你。');
    if(choices.linen)lines.push('店里换了'+DECOR_CATALOG.linen.find(item=>item.id===save.decor.linen).n+'，我拍给你看。');
    if(G.mode==='day')lines.push('院子里起了风，今天也很好看。');
    save.replies||={};
    const session={};root.replySession=session;
    const shots=new Map(),pending=new Set();
    let editing=false,choosingPhoto=false,photo=null,line=lines[0],gift='';
    const draw=()=>{
      const sent=save.replies[key],parcel=specialtyOf(sent?.gift||gift);
      const options=Object.entries(save.specialties||{}).filter(([,n])=>n>0).map(([id])=>specialtyOf(id)).filter(Boolean);
      const giftPick=editing&&options.length?`<label class="parcel-select">本地特产 <select aria-label="随信特产"><option value="">只寄信和照片</option>${options.map(o=>`<option value="${o.id}" ${gift===o.id?'selected':''}>${o.name} · 余 ${save.specialties[o.id]}</option>`).join('')}</select></label>`:'';
      const picked=photo;
      if(editing&&picked&&!shots.has(picked)&&!pending.has(picked)){
        pending.add(picked);
        replySnapshot(picked,choices[picked]).then(src=>shots.set(picked,src??null),()=>shots.set(picked,null)).finally(()=>{
          pending.delete(picked);
          if(root.replySession===session&&editing&&photo===picked&&root.closest('#mail.show')){draw();fitPanels();}
        });
      }
      const source=sent?.src||(editing?shots.get(photo):null);
      const title=sent?.title||choices[photo]?.title||REPLY_PHOTOS[sent?.photo]||'回信照片';
      const picker=editing&&choosingPhoto?`<div class="reply-photo-options">${Object.entries(choices).map(([id,item])=>`<button type="button" class="reply-photo-option" data-photo="${id}">${escapeHTML(item.title)}</button>`).join('')}</div>`:'';
      const blank=editing&&photo?(shots.has(photo)?'这张近照还没显影，请重新选择。':'照片正在显影。'):sent?(sent.photo?'这封回信的旧照片未保留。':'这封回信只寄了文字。'):'等盆盆贴一张近况照。';
      root.classList.toggle('has-photo',Boolean(source));
      root.innerHTML=`<div class="letter-meta"><div class="letter-date">${sent?albumDate(sent):'回信页'}</div><div class="letter-stamp reply-stamp">盆盆寄</div></div>
        ${source?`<figure class="album-print reply-print"><img alt="${escapeHTML(title)}" src="${source}"><figcaption>${escapeHTML(title)}</figcaption></figure>`:`<div class="reply-blank">${blank}</div>`}
        <div class="album-letter"><p>${escapeHTML(sent?.text||(editing?line:'写一句近况，夹一张自己拍的照片。'))}</p></div>
        ${parcel?`<div class="letter-parcel"><img alt="" src="${parcel.src}"><span>${sent?'已随信寄出':'随信夹带'} · ${parcel.name}</span></div>`:''}
        ${editing?`<div class="reply-choices"><button type="button" class="reply-attach">${photo?'换一张照片':'贴照片'}</button><label>留言 <select aria-label="回信留言">${lines.map(text=>`<option ${text===line?'selected':''}>${escapeHTML(text)}</option>`).join('')}</select></label>${giftPick}</div>${picker}`:''}
        ${sent?'<p class="reply-sent">已寄出</p>':`<button type="button" class="letter-action" ${editing&&(photo&&!source||lesson&&!photo)?'disabled':''}>${editing?'寄回信':'写回信'}</button>`}`;
      if(sent)return;
      if(editing){
        const [linePicker,giftPicker]=root.querySelectorAll('select');
        root.querySelector('.reply-attach').onclick=()=>{choosingPhoto=!choosingPhoto;draw();};
        root.querySelectorAll('.reply-photo-option').forEach(button=>button.onclick=()=>{
          photo=button.dataset.photo;choosingPhoto=false;
          if(shots.has(photo)&&!shots.get(photo))shots.delete(photo);
          draw();
        });
        linePicker.onchange=()=>{line=linePicker.value;draw();};
        if(giftPicker)giftPicker.onchange=()=>{gift=giftPicker.value;draw();};
      }
      root.querySelector('.letter-action').onclick=()=>{
        if(!editing){editing=true;draw();return;}
        const saved=loadSaves().find(profile=>profile.id===save.id)?.replies?.[key];
        if(saved){save.replies[key]=saved;editing=false;draw();return;}
        if(lesson&&!source||photo&&!source)return;
        if(gift&&!(save.specialties?.[gift]>0)){gift='';toast('这份特产已经寄出，请再选一份。');draw();return;}
        if(gift)save.specialties[gift]--;
        save.replies[key]={photo,text:line,day:save.day,season:CUR_SE,...(source?{src:source,title}:{}),...(gift?{gift}:{})};
        if(photo==='family')save.familyPicture={src:source,day:save.day};
        if(photo){did('replyPhotoLesson');$('#letter-close').disabled=false;}
        editing=false;choosingPhoto=false;persist();sfx.coin();draw();fitPanels();
      };
    };
    draw();
  }

  function renderTravelAlbum() {
    const entries = photoEntries(), entry = entries[travel.page];
    $('#album-empty').hidden = Boolean(entry);
    $('#travel-album .album-spread').hidden = !entry;
    $('#travel-album footer').hidden = !entry;
    if (!entry) return;
    $('#album-title').textContent = entry.title;
    $('#album-sender').textContent = entry.id === 'family' || entry.id === 'bamboo' ? entry.from : '呆猫 · 寄自' + entry.from;
    $('#album-date').textContent = albumDate(entry.date);
    $('#album-message').textContent = entry.msg;
    $('#album-photo').src = entry.src; $('#album-photo').alt = entry.title;
    $('#album-photo').classList.toggle('narrow', entry.id === 'bamboo');
    $('#album-prev').disabled = travel.page <= 0;
    $('#album-next').disabled = travel.page >= travel.ids.length - 1;
    $('#album-page-number').textContent = (travel.page + 1) + ' / ' + travel.ids.length;
  }
  $('#album-prev').onclick = () => { if (travel.page > 0) { travel.page--; travel.placing = ''; renderTravelAlbum(); } };
  $('#album-next').onclick = () => { if (travel.page + 1 < travel.ids.length) { travel.page++; travel.placing = ''; renderTravelAlbum(); } };
  $('#album-close').onclick = () => {
    if (travel.from === 'collection') openCollection('post','hud-screen');
    else if (travel.from === 'dex') openDex('cust');
    else if (travel.from === 'pause') show('pause');
    else { G.paused = false; show('hud-screen'); }
  };
  function openHelp() {
    if (!G) return;
    G.paused = true;
    const pages = {
      shop: ['营业','从第二天起，每局开店前都能选阿福负责揽客或带位。手动带位时先点候位人数牌，再点合适的空桌。拿着招待茶点时，点客人本人递茶点。阿福按候位顺序叫号。队首四位在等四人桌时，空的两人桌先给后面最早到的两位客人。按人点菜，再去插单器送票。','每桌先倒免费茶水。点茶壶再点桌，额外饮品按客人的要求准备。','一桌菜齐后取餐。客人吃完结账，再收碗放进池子，点洗碗。老大做完菜偶尔会帮忙。','选带位或揽客都可以手动点「跳舞揽客」。按顺序点对三步，会招来一波客人，正在候位的客人也会更耐心。点错后要等一小会儿才能再试。接客时间到，候位客会离开。招待完已带位的客人，收碗洗净再打烊。'],
      farm: ['农场','点右上角「今日菜单」，核对每道菜的库存和可做份数，再去收菜、补货。','点左上角体力条可查看剩余体力。体力每天早上恢复。','小屋里有衣柜和布置。茶铺采叶，鸡舍收蛋。咪咪在院里可独立选种植、收成或垂钓。','第三天可以在石桌找阿福。每天第一次一起喝茶或包饺子，心情加 1。'],
      decor: ['装修与收藏','农场点装修，先选桌面、墙面或门口的位置，再点一件藏品试摆。','保存才会换上布置并扣扩座费。四人客要四座桌。','旅行照片去旅行相簿，画和全家福在艺术品仓库。呆猫寄来的唱片可在唱片柜播放。'],
    };
    const draw = (tab) => {
      const [title,...steps] = pages[tab];
      $('#help-title').textContent = title;
      const list = $('#help-steps'); list.replaceChildren(...steps.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
      $('#help-tabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.page===tab)));
    };
    $('#help-tabs').onclick = e => { const tab=e.target.closest('button')?.dataset.page; if (tab) draw(tab); };
    $('#help-close').onclick = () => { G.paused=false; show('hud-screen'); };
    draw(G.mode==='day'?'farm':'shop'); show('howto');
  }
  $('#b-help').onclick = openHelp;
  $('#p-help').onclick = openHelp;

  function openCollection(kind, from = 'dex', focus) {
    if (!G || !save) return;
    if(kind==='post'){openLetterArchive(from,focus);return;}
    G.paused=true;
    const config={
      art:['艺术品仓库','在装修里选择左墙或右墙，就能把藏品挂上。',artEntries],
      records:['唱片柜','在营业时播放所选唱片。新唱片会随呆猫的旅行来信寄来。',recordEntries],
    };
    const draw=(place,active)=>{
      const [title,tip,items]=config[place], entries=items();
      const entry=entries.find(x=>x.id===active)||entries[0];
      $('#collection-title').textContent=title;
      $('#collection-guide').textContent=tip;
      $('#collection-tabs').querySelectorAll('[data-c]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.c===place)));
      $('#collection-list').replaceChildren(...entries.map(o=>{
        const b=document.createElement('button');b.type='button';b.textContent=o.title;
        b.setAttribute('aria-pressed',String(o===entry)); if(o.src){const i=document.createElement('img');i.src=o.src;i.alt='';b.prepend(i);}
        b.onclick=()=>draw(place,o.id);return b;
      }));
      const figure=$('#collection-detail'), image=$('#collection-art'), play=$('#collection-play'), edit=$('#collection-decor');
      $('#collection-empty').hidden=Boolean(entry); figure.hidden=!entry;
      image.hidden=!entry?.src;if(entry?.src){image.src=entry.src;image.alt=entry.title;}
      $('#collection-name').textContent=entry?.title||'';
      $('#collection-message').textContent=entry?.msg||'';
      play.hidden=place!=='records'||!entry; edit.hidden=place!=='art'||G.mode!=='day'||(SUZHOU?save.day<4:save.day<2);
      if(place==='records'&&entry){
        const setting=G.mode==='day'?'farmRecord':'record', label=setting==='farmRecord'?'农场':'营业';
        play.disabled=(save[setting]||'guzheng')===entry.id;
        play.textContent=play.disabled?'正在播放这张':'选为'+label+'音乐';
        play.onclick=()=>{ save[setting]=entry.id;persist();syncSound();draw(place,entry.id);toast(label+'音乐已切换'); };
      }
      edit.onclick=()=>openDecor('wallLeft');
    };
    $('#collection-tabs').onclick=(e)=>{
      const tab=e.target.closest('button')?.dataset.c;
      if(tab==='album')openTravelAlbum(from==='hud-screen'?'collection':from);
      else if(tab==='post')openLetterArchive(from);else if(tab)draw(tab);
    };
    $('#collection-close').onclick=()=>{if(from==='dex')openDex('cust');else if(from==='pause')show('pause');else{G.paused=false;show('hud-screen');}};
    show('collection');draw(kind,focus);
  }

  // ---------- 图鉴 ----------
  const RARE_NOTE={
    panda:{title:'国宝',intro:'从竹馆来的国宝。她用膳讲究清雅，愿把这一餐托付给主厨。',story:'她把食谱翻到夹着竹叶的一页，说起了竹馆从前的一盏灯。'},
    critic:{title:'评论员',intro:'对火候、口味和上菜顺序都很讲究。',story:'他合上了食记。'},
    fox:{title:'行旅美食家',intro:'狐狸美食家沿水路写食记。他们对照每家灶头的做法，也会把地方传闻写在页边。',story:'狐狸合上食记，说下一个集日会带旧渡口的地图来。',token:'狐狸认出木牌上的结绳，是旧渡口用来给夜船认路的记号。'}
  };
  const guestNoteTab=id=>SUZHOU&&(RARE_NOTE[id]||EASTER_BY_ID[id])?'special':'cust';
  function openDex(tab) {
    const review=SUZHOU?G?.reviewTaste:null;
    const lesson=SUZHOU?G?.noteOrder||review:null;
    if(lesson)tab=guestNoteTab(lesson.id);
    const unread=new Set([...Object.keys(save.noteUnread||{}),...(save.noteNew?[save.noteNew]:[]),...(lesson?[lesson.id]:[])]);
    const onlySpecial=tab==='special',guestTab=tab==='cust'||onlySpecial;
    const visibleIds=lesson?[lesson.id]:[...unread].filter(id=>guestNoteTab(id)===tab);
    if(SUZHOU&&G&&guestTab)G.readingGuestNotes=[...new Set([...(G.readingGuestNotes||[]),...visibleIds])];
    const guide=$('#dex-lesson');guide.hidden=!lesson;
    $('#dex-ok').textContent=review?'记下了':lesson?'继续本桌点单':'关上';
    $('#dex .tabs').inert=!!lesson;
    if(lesson){
      const first=!save.did.guestLesson;
      const notes=visibleIds.sort((a,b)=>Number(b===lesson.id)-Number(a===lesson.id)).map(id=>{
        const t=CT.find(type=>type.id===id),d=dexOf(id);
        const bits=save.noteUnread?.[id]?.length?save.noteUnread[id]:[...d.reqs,...d.likes.map(tag=>'喜欢'+tag),...d.hates.map(tag=>'不吃'+tag)];
        return `<p>${t?.n||'这位客人'}${bits.length?' · '+bits.join('、'):''}</p>`;
      }).join('');
      guide.innerHTML=review?'<b>熊猫奶奶的新口味</b><p>圈起来的是刚发现的口味。记好后就能继续营业。</p>':`<b>${lesson.chefGuide?'她偏爱清淡，也不吃辣。':first?'认识客人的习惯':'新口味入册'}</b>${onlySpecial?'':notes}${lesson.chefGuide?'':onlySpecial?'<span>圈起来的是这次发现的口味。为客人配菜时，可以看这里。</span>':first?'<span>看看客人喜欢什么、避开什么。也可以在点单时调整配料。</span>':''}`;
    }
    if (SUZHOU && tab === 'album') { openTravelAlbum(); return; }
    if (SUZHOU && ['card','art','records'].includes(tab)) { openCollection(tab==='card'?'post':tab,'dex'); return; }
    if (G) G.paused = true;
    document.querySelectorAll('#dex .tabs button').forEach(b=>{b.classList.toggle('on',b.dataset.tab===tab);b.classList.toggle('fresh-tab',[...unread].some(id=>guestNoteTab(id)===b.dataset.tab));});
    const box = $('#dex-list');
    box.classList.toggle('rare-list',onlySpecial);
    if(guestTab){
      const visitors=SUZHOU?[...CT,CRITIC,...EASTER_GUESTS.filter(t=>save.easterVisits?.[t.id]?.met)].filter(t=>lesson?t.id===lesson.id:guestNoteTab(t.id)===tab&&(t!==CRITIC||Boolean(save.dex.critic?.met))).sort((a,b)=>Number(unread.has(b.id))-Number(unread.has(a.id))):CT;
      box.innerHTML = visitors.map((t) => {
        const d = (save.dex || {})[t.id];
        if (!d || !d.met) return `<div class="dx locked"><div class="ph">？</div><b>？？？</b><small>还没来过</small></div>`;
        const easter=EASTER_BY_ID[t.id],info=onlySpecial?RARE_NOTE[t.id]||easter:null, fresh=save.noteUnread?.[t.id]||[];
        const known=(all,seen,style,label)=>all.map(tag=>seen.includes(tag)?tagChip(tag,style+(fresh.includes(label+tag)?' fresh-taste':'')):'<span class="chip unk">？</span>').join('');
        const portrait=info&&!easter?gardenArt(t===CRITIC?'critic_stand_g082':'rare_guest_'+t.id+'_g078','webp').src:custURL(t.id);
        const reward=easter&&save.easterVisits?.[t.id]?.reward;
        const story=info?`<div class="rare-story">${info.intro}${reward?`<p>${info.story}</p><strong>${info.reward}</strong>`:d.meals?`<p>${t.id==='fox'&&save.pondToken?info.token:info.story}</p>`:''}</div>`:'';
        const regularTaste=SUZHOU?gardenTaste(t):null;
        const noteGroups=[['喜欢',d.likes,'want'],['不太喜欢',d.dislikes,'meh'],['不吃',d.hates,'hate']];
        const drinkNotes=SUZHOU&&d.drinks?.length?`<div>常点饮品 ${d.drinks.map(name=>`<span class="chip">${name}</span>`).join('')}</div>`:'';
        const normalNotes=regularTaste?noteGroups.filter(([,tags])=>tags?.length).map(([label,tags,cls])=>`<div>${label} ${tags.map(tag=>tagChip(tag,cls)).join('')}</div>`).join(''):'';
        const body = t.kind === 'omakase'
          ? `<div>喜欢：${known(t.likes,d.likes,'want','喜欢')}</div><div>不太喜欢：${known(t.dislikes,d.dislikes||[],'meh','不太喜欢')}</div><div>不吃：${known(t.hates,d.hates,'hate','不吃')}</div>`
          : `<div>常说：${d.reqs.length ? d.reqs.map((x) => `<span class="chip">${x}</span>`).join('') : '<span class="none">还没提过要求</span>'}</div>${normalNotes}`;

        const kind=info?.title||(easter?'异闻来客':t.kind==='omakase'?'主厨推荐':'点菜客');
        const content=`<b>${t.n}</b><span class="kind ${t.kind}">${kind}</span><small>${info?'来过 '+d.met+' 次':t.blurb+'　来过 '+d.met+' 次'}</small>${easter?story:body+story+drinkNotes+'<div class="tiph">小费：'+(TIP_TXT[t.tip]||'')+'</div>'}`;
        return `<div class="dx ${unread.has(t.id)?'fresh':''}" data-id="${t.id}"><img class="${info?'rare-portrait':''}" alt="" src="${portrait}">${unread.has(t.id)?'<i class="newb">新</i>':''}${info?'<div class="rare-note">'+content+'</div>':content}</div>`;
      }).join('');
    } else if (tab === 'fish') {
      const count=FISH.filter(f=>save.fishDex[f.id]?.n).length;
      box.innerHTML = '<p class="fish-count">水产图鉴 · 已记录 '+count+' / '+FISH.length+' 种</p>'+FISH.map((f) => { const r = (save.fishDex || {})[f.id];
        return r ? `<div class="dx"><img class="fish" alt="" src="${fishImg(f.id).src}"><b>${f.n}</b><small>${f.se.map((x) => SEASONS[x].n).join(' ')} · 钓到 ${r.n} 条 · 最大 ${r.max}cm</small><small>${f.blurb}</small></div>`
          : `<div class="dx locked"><div class="ph">${uiIcon(gardenArt('fishing_float_g076','webp').src)}</div><b>？？？</b><small>${f.se.length === 4 ? '四季都有' : f.se.map((x) => SEASONS[x].n).join('、') + '天才有'}</small></div>`; }).join('');
    } else if (tab === 'card') {
      box.innerHTML = POSTCARDS.map((p) => (save.cards || []).includes(p.id)
        ? `<div class="dx"><img class="pcimg" alt="" src="${URLS['p' + p.id] || (URLS['p' + p.id] = pcURL(p.id))}"><b>${p.n}</b><small>${p.from} · ${SEASONS[p.se].n}</small></div>`
        : `<div class="dx locked"><div class="ph">${drawnIcon('letter')}</div><b>？？？</b><small>呆猫还没寄来</small></div>`).join('')
        + (save.snaps || []).map((x) => { const p = POSTCARDS.find((q) => q.id === x.id); return p ? `<div class="dx"><img class="pcimg" alt="" src="${pcURL(x.id, x.v)}"><b>随手拍</b><small>${p.from} · 第 ${x.day} 天</small></div>` : ''; }).join('');
    } else {
      const how = (k) => (INVENT[k] ? '老大还在琢磨' : POSTCARDS.some((p) => (p.recipes || []).includes(k)) ? '等呆猫寄来' : `第 ${openDay('dishes', k)} 天学会`);
      box.innerHTML = (SUZHOU?dishList().filter(onMenu):Object.keys(DISH)).map((k) => {
        if (!knownDish(k)) return `<div class="dx locked"><div class="ph">？</div><b>？？？</b><small>${how(k)}</small></div>`;
        const d = DISH[k], n = (save.dishDex || {})[k] || 0;
        return `<div class="dx ${n ? '' : 'dim'}"><img class="dish" alt="" src="${dishURL(k)}"><b>${d.n}</b><small>${WARES[d.ware].n} · ${ING[d.ing].n} · ¥${d.price}${onMenu(k) ? '' : '（未解锁）'}　上过 ${n} 份</small><div>${d.tags.map((x) => tagChip(x)).join('')}</div></div>`;
      }).join('');
    }
    show('dex');fitPanels();
    const freshCard=box.querySelector('.dx.fresh');
    box.scrollTop=freshCard?freshCard.offsetTop:0;
    if(freshCard&&!SUZHOU&&!lesson){save.noteNew=null;did('note');}
  }
  $('#b-home').addEventListener('click', () => { G = null; renderSaves(); show('title'); });
  $('#b-pause').addEventListener('click', () => { if (!G) return; G.paused = true; $('#p-resume').textContent = G.mode === 'day' ? '继续' : '继续营业'; renderSeatPreference();show('pause'); });

  $('#p-fullscreen').addEventListener('click', async () => {
    if (document.fullscreenElement) { await document.exitFullscreen(); return; }
    if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
      try { await document.documentElement.requestFullscreen(); return; } catch {}
    }
    toast('在 iPhone 的 Safari 分享菜单选「添加到主屏幕」，打开「以网页 App 打开」。', 6500);
  });
  function renderSeatPreference(){
    const button=$('#p-seat-mode'),assisted=save?.seatMode!=='manual';
    button.hidden=!(G?.mode==='day'&&hostOnDuty()&&save.hostRoleVersion===2);
    button.setAttribute('aria-pressed',String(assisted));
    button.textContent=assisted?'阿福 · 带位':'阿福 · 揽客';
  }
  function openHostChoice(done,back){
    G.paused=true;
    $('#host-choice-back').hidden=!back;
    $('#host-choice-back').onclick=back||null;
    for(const button of document.querySelectorAll('#host-choice [data-mode]')){
      button.setAttribute('aria-pressed',String((save.seatMode||'assisted')===button.dataset.mode));
      button.onclick=()=>{
        save.seatMode=button.dataset.mode;save.hostRoleVersion=2;
        persist();renderSeatPreference();sfx.tap();done();
      };
    }
    show('host-choice');fitPanels();
  }
  $('#p-seat-mode').onclick=()=>{
    if(G?.mode==='day'&&hostOnDuty()&&save.hostRoleVersion===2){const back=()=>show('pause');openHostChoice(back,back);}
  };
  $('#p-resume').addEventListener('click', () => { G.paused = false; show('hud-screen'); });
  $('#p-quit').addEventListener('click', () => { ask('回到存档列表？今天的进度不会保存。', '回去').then((ok) => { if (ok) { G = null; renderSaves(); show('title'); } }); });
  const danceUnlocked=()=>SUZHOU?hostOnDuty():prog().dance;
  const DANCE_SUCCESS_CD=110;
  const DANCE_BURST_PARTIES=6;
  function finishDance(){
    G.dancer={t:4,stepsOut:SUZHOU&&!G.hostWentOut&&shiftElapsed()<G.shiftLength-26&&(G.t>=(G.hostOutAt||52)||Math.random()<.30)};G.danceCD=SUZHOU?DANCE_SUCCESS_CD:42;sfx.dance();
    if(SUZHOU){G.burstGuests=DANCE_BURST_PARTIES;G.spawnT=.65;G.danceTaught=true;G.rep++;toast('人气 +1 · 客人正往茶社走');did('dance');}
    for(const c of G.customers.filter(inLine)){
      addHeart(c);
      if(SUZHOU)c.welcomeUntil=Math.max(c.welcomeUntil||0,G.t+20);
      const a=anchor(c);float(a.x,a.y-20,'耐心回升','#bd6677','heart',1.7);
    }
  }
  const DANCE_STEPS=[['dance-wave','招手'],['dance-beat','拍子'],['dance-turn','转身']];
  const DANCE_ORDERS=['012','021','102','120','201','210'];
  const DANCE_MISS_CD=10;
  function openDance(){
    const order=pick(DANCE_ORDERS.filter(candidate=>candidate!==save.lastDanceOrder));
    save.lastDanceOrder=order;persist();
    let count=0;
    const sequence=[...order].map((step,index)=>{
      const [icon,label]=DANCE_STEPS[Number(step)];
      const item=document.createElement('li');
      item.innerHTML=`<small>${index+1}</small>${drawnIcon(icon)}<span>${label}</span>`;
      item.dataset.step=step;
      return item;
    });
    $('#dance-order').replaceChildren(...sequence);
    const finish=()=>{G.paused=false;show('hud-screen');hud();};
    $('#dance-options').replaceChildren(...DANCE_STEPS.map(([icon,label],i)=>{
      const button=document.createElement('button');button.type='button';
      button.innerHTML=drawnIcon(icon)+' '+label;button.dataset.step=String(i);
      button.onclick=()=>{
        if(order[count]!==button.dataset.step){
          G.danceCD=DANCE_MISS_CD;sfx.bad();finish();
          toast('舞步点错了，稍后再试。',2400);return;
        }
        sequence[count].classList.add('done');count++;sfx.crew('shuai');
        if(count===sequence.length){finishDance();finish();}
      };
      return button;
    }));
    $('#dance-close').onclick=finish;
    G.paused=true;show('dance-steps');fitPanels();
  }
  $('#b-host-call').onclick=()=>{
    if(G?.mode==='shop'&&G.greeter.outing?.phase==='away'&&!callingHost()){
      if(enqueue({kind:'call-host'}))hud();
    }
  };
  $('#b-dance').addEventListener('click', () => {
    if(!G||G.mode!=='shop'||!danceUnlocked()||G.danceCD>0||G.paused||G.closing||G.soldOut||shiftElapsed()>G.shiftLength-18)return;
    if(SUZHOU){if(hostBusy()){G.danceRequested=true;if(G.greeter.outing&&!callingHost())enqueue({kind:'call-host'});hud();return;}openDance();return;}
    finishDance();
  });
  $('#start-tip').addEventListener('click', event => { if(event.target.closest('details'))return;$('#start-tip').classList.remove('show'); if (G && G.mode === 'shop') G.paused = false; if (G && G.mode === 'day') { if (save.day===1&&!SUZHOU)openShop();else if(save.menuDay!==save.day&&!YARD&&!teachingFarm()) openMenuPick(); } });

  // ---------- 老大试菜 ----------
  const INV = { target: null, ing: null, ware: null, running: false };
  const PRACTICE = ['xiajiao', 'guihua', REGULAR_DISH, 'mapo'];
  const practiceDishes = () => SUZHOU && save.day >= 2 && save.signature?.day !== save.day
    ? PRACTICE.filter((k) => menuNow().includes(k) && canCook(k)) : [];
  function openInvent() {
    if (G?.mode !== 'day') return;
    const ideas=SUZHOU?ideasNow():ideasNow().slice(0,1),practice=practiceDishes();
    if(!ideas.length&&!practice.length)return;
    G.paused = true;
    const target = $('#inv-target');
    const choices=[...ideas,...practice];
    target.hidden = choices.length < 2;
    target.innerHTML = choices.map((k) => '<option value="' + k + '">' + (ideas.includes(k) ? '研发 · ' + DISH[k].n : '做招牌 · ' + DISH[k].n) + '</option>').join('');
    const render = (k) => {
      Object.assign(INV, { target: k, ing: null, ware: null, running: false });
      const iv=INVENT[k],isIdea=ideas.includes(k);
      $('#inv-ok').textContent = '先不试了';
      $('#inv-go').textContent = '开始准备（用掉 1 份）';
      $('#inv-idea').innerHTML = '<img alt="" src="' + charURL('laoda') + '"><div><b>'
        + (isIdea ? '老大的灵感' : '今天做道招牌菜')
        + '</b><p>' + (isIdea ? '「' + iv.idea + '」' : DISH[k].n + '用' + ING[DISH[k].ing].n + '和' + WARES[DISH[k].ware].n + '。学会这道，再交给老大出餐。') + '</p></div>';
      $('#inv-res').innerHTML = '';
      const ings = Object.keys(ING).filter((x) => stockOf(x) > 0);
      $('#inv-ings').innerHTML = ings.length ? ings.map((x) => '<button data-k="' + x + '"><img alt="" src="' + ingURL(x) + '"><b>'
        + ING[x].n + '</b><small>×' + stockOf(x) + '</small></button>').join('') : '<p class="none">先去早市买一点食材</p>';
      $('#inv-wares').innerHTML = Object.keys(WARES).filter(hasWare).map((x) =>
        '<button data-k="' + x + '"><b>' + WARES[x].n + '</b></button>').join('');
      const sync = () => {
        document.querySelectorAll('#inv-ings button').forEach((b) => { b.disabled = !stockOf(b.dataset.k); b.classList.toggle('on', b.dataset.k === INV.ing); });
        document.querySelectorAll('#inv-wares button').forEach((b) => b.classList.toggle('on', b.dataset.k === INV.ware));
        $('#inv-go').disabled = !(INV.ing && stockOf(INV.ing) && INV.ware);
      };
      $('#inv-ings').onclick = (e) => { const b = e.target.closest('button'); if (b && !INV.running) { INV.ing = b.dataset.k; sfx.tap(); sync(); } };
      $('#inv-wares').onclick = (e) => { const b = e.target.closest('button'); if (b && !INV.running) { INV.ware = b.dataset.k; sfx.tap(); sync(); } };
      sync();
    };
    target.onchange = () => { if (!INV.running) render(target.value); };
    target.disabled = false;
    render(choices[0]); show('invent'); fitPanels();
    $('#inv-go').onclick = () => {
      const k = INV.target;
      if (INV.running || !INV.ing || !INV.ware || !stockOf(INV.ing)) return;
      const recipe=ideas.includes(k);
      const expected = recipe ? INVENT[k] : DISH[k];
      const ok = INV.ing === expected.ing && INV.ware === expected.ware;
      save.stock[INV.ing]--; did('inventdo'); persist();
      if (!ok) {
        render(k);
        $('#inv-res').innerHTML = '<div class="no">老大尝了一口：「食材或炊具还差点意思。」</div>';
        sfx.bad(); return;
      }
      INV.running = true; target.disabled = true;
      $('#inv-go').disabled = true;
      const finish = () => {
        if (recipe) learnRecipe(k);
        else save.signature = { day: save.day, dish: k };
        if(SUZHOU)packSpecialty('dish:'+k);
        sfx.coin(); did('invent'); persist();
        $('#inv-res').innerHTML = '<div class="ok"><img alt="" src="' + dishURL(k) + '"><b>'
          + (recipe ? '学会了' : '今日招牌') + ' · ' + DISH[k].n + '</b><small>'
          + (recipe ? '加进菜单就能供应' : '今天第一次正确端上这道菜时，多加半颗心') + (SUZHOU?' · 留了一份可随信寄出':'')+'</small></div>';
        $('#inv-ok').textContent = '好了';
      };
      if (!SUZHOU) { finish(); return; }
      startCookingTrial(k, finish);
    };
  }
  function startCookingTrial(k, finish) {
    const box = $('#inv-res');
    const dumpling = k === 'xiajiao', ware = DISH[k].ware;
    const steps = dumpling ? ['放虾馅','从左捏第一褶','捏中间一褶','合上右边'] :
      ware === 'steamer' ? ['摆好食材','盖上蒸笼','揭盖出锅'] :
      ware === 'wok' ? ['把食材入锅','翻炒拌匀','盛入碟子'] :
      ware === 'clay' ? ['放好米和配料','盖上焖一会儿','开盖出锅'] : ['把食材入锅','拨散面条','盛入碗中'];
    let step = 0;
    const paint = () => {
      box.innerHTML = '<div class="trial"><div class="trial-food ' + (dumpling ? 'dumpling' : '') + '" data-step="' + step + '"><img alt="" src="'
        + ingURL(DISH[k].ing) + '"><span></span><i></i><i></i><i></i></div><div class="trial-actions">'
        + '<p aria-live="polite">' + steps[step] + ' · ' + (step + 1) + '/' + steps.length + '</p>'
        + steps.map((name, i) => '<button type="button" data-step="' + i + '" ' + (i === step ? '' : 'disabled')
          + ' aria-label="' + name + '">' + (i < step ? drawnIcon('tick','完成') : name) + '</button>').join('') + '</div></div>';
      box.querySelector('button:not([disabled])').onclick = () => {
        sfx.tap(); step++;
        if (step === steps.length) finish(); else paint();
      };
      fitPanels();
    };
    paint();
  }
  $('#inv-ok').addEventListener('click', () => { if (G) G.paused = false; show('hud-screen'); });
  $('#b-invent').addEventListener('click', openInvent);

  // ---------- 安排店员 ----------
  let staffThen = null; // 主人 11/26：店员职责只能在开店前安排；按「开店营业」时先弹出来
  function openStaff(thenOpen) {
    if (!G || G.mode !== 'day') return;
    if (thenOpen !== undefined) staffThen = thenOpen === true;
    G.paused = true; $('#staff-ok').textContent = staffThen ? '就这样，开店营业！' : '安排好了';
    const box = $('#staff-list');
    box.innerHTML = staffIds().map((id) => { const js = jobsOf(id);
      return `<div class="srow"><img alt="" src="${charURL(id)}"><b>${STAFF_DEF[id].name}<small class="wg"><img alt="" src="${WAGE_FISH()}">每天 ${STAFF_DEF[id].wage} ${SUZHOU?'小鱼干':'根猫条'}</small></b><div class="jobs">${JOBS.map((j) => { const n = js.indexOf(j.id); return `<button class="pill ${n >= 0 ? 'on' : ''}" data-s="${id}" data-j="${j.id}">${n >= 0 && j.id !== 'rest' ? `<i>${n + 1}</i>` : ''}${j.n}</button>`; }).join('')}</div></div>`; }).join('')
      + '<p class="goal">每只猫最多两件事，数字是先后顺序。开店后就不能换了。</p>'
      + (has('mimi') ? '' : '<p class="goal">咪咪从第 6 天起在农场帮忙</p>');
    box.querySelectorAll('[data-j]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.s, j = b.dataset.j; let js = jobsOf(id).filter((x) => x !== 'rest');
      if (j === 'rest') js = ['rest'];
      else if (js.includes(j)) js = js.filter((x) => x !== j);
      else js = js.length >= 2 ? [js[0], j] : js.concat(j);
      if (!js.length) js = ['rest'];
      save.jobs = { ...(save.jobs || {}), [id]: js }; persist(); sfx.tap();
      const sf = G.staff.find((x) => x.id === id);
      if (sf && sf.task && sf.task.kind === 'home') sf.task = null;
      openStaff();
    }));
    show('staff');
  }
  function openCrewTraining(){
    if(!SUZHOU||G?.mode!=='day'||save.day<CREW_TRAINING[0].day)return;
    G.paused=true;
    const roster=['laoda','shuai',...staffIds(),...(mimiOpen()?['mimi']:[])];
    $('#crew-training-coins').textContent='存款 ¥'+save.coins;
    const list=$('#crew-training-list');
    list.innerHTML=roster.map(id=>{
      const level=trainingLevel(id),tier=CREW_TRAINING[level];
      const label=!tier?'已练满':save.day<tier.day?'第 '+tier.day+' 天开放':'培训 · ¥'+tier.cost;
      return `<div class="crew-training-row"><img alt="" src="${charURL(id)}"><div><b>${STAFF_DEF[id].name} · ${level} / ${CREW_TRAINING.length} 级</b><small>${TRAINABLE_CREW[id]}${level?' · 当前提速 '+level*12+'%':''}</small></div><button type="button" data-train="${id}" ${!tier||save.day<tier.day||save.coins<tier.cost?'disabled':''}>${label}</button></div>`;
    }).join('');
    list.querySelectorAll('[data-train]').forEach(button=>button.onclick=()=>{
      const id=button.dataset.train,level=trainingLevel(id),tier=CREW_TRAINING[level];
      if(!tier||save.day<tier.day||save.coins<tier.cost)return;
      save.coins-=tier.cost;(save.crewTraining||={})[id]=level+1;
      persist();sfx.coin();openCrewTraining();
      toast(STAFF_DEF[id].name+'的培训完成。',1800);
    });
    show('crew-training');fitPanels();
  }
  $('#b-train').onclick=openCrewTraining;
  $('#crew-training-close').onclick=closeActivity;
  $('#b-staff').addEventListener('click', () => openStaff(false));
  $('#staff-ok').addEventListener('click', () => { G.paused = false; show('hud-screen'); did('staffok'); if (staffThen) { staffThen = false; openShop(); } });
  $('#rack-ok').addEventListener('click', () => { G.paused = false; show('hud-screen'); });

  // ---------- 引导：一次只指一处（脉动圆圈 + 猫爪 + 几个字），做过两次就不再指；发呆 8 秒会再提示 ----------
  const LIM = 2;
  const DBG = { all: false, speed: 1 }; // 测试用：总是提示、加速
  const need = (k, lim = LIM) => DBG.all || (save.did[k] || 0) < lim || (G && G.idle > 8);
  const shown=sel=>{const e=document.querySelector(sel);return e&&!e.hidden&&!e.closest('[inert]')&&e.offsetParent!==null?e:null;};
  function shopHint() {
    const w = G.waiter, k = G.kitchen;
    const queued = (f) => w.queue.some(f) || (w.busyAct && f(w.busyAct));
    const qT = (t) => queued((a) => (a.kind === 'table' || a.kind === 'seat') && a.table === t);
    const T = (t, text, type) => ({ type, x: t.cx, y: t.cy - 16 * t.k, r: 62 * t.k, text });
    const P = (x, y, r, text, type) => ({ type, x, y, r, text });
    const requestCue=(t,text,type)=>{
      const box=tableRequestBox(t);
      return box?{...P(box.x+box.w/2,box.y+box.h/2,28,text,type),request:box}:T(t,text,type);
    };
    if(G.mischief&&!G.mischief.caught&&G.t-G.mischief.at>(save.day===1?3:6)){
      const z=mischiefHit(G.mischief);
      return P(z.x+z.w/2,z.y+z.h/2,43,'','catch');
    }
    if (G.teaOpen) { const b = shown('#teamenu .topt.want') || shown('#teamenu .topt:not([disabled])'); return b && need('drink') ? { type: 'drink', sel: b, text: '选这个' } : null; }
    const cand = [];
    if(SUZHOU&&G.greeter.outing?.phase==='away'&&!callingHost()&&(G.idle>=8||G.t-G.greeter.outing.at>=8)&&shown('#b-host-call'))cand.push({type:'host-call',sel:shown('#b-host-call'),text:''});
    if(SUZHOU&&danceUnlocked()&&G.t>18&&(!save.did.dance||G.idle>=8)&&shown('#b-dance:not(:disabled)'))cand.push({type:'dance',sel:shown('#b-dance:not(:disabled)'),text:''});
    for(const c of G.customers)if(c.state==='bill'&&!qT(c.table)){
      if(!SUZHOU)cand.push(T(c.table,'收钱','pay'));
      else if(G.training||!save.did.pay||G.idle>=8)cand.push(requestCue(c.table,'结账','pay'));
    }
    for(const h of w.hands){
      if((h.kind==='dish'||h.kind==='drink')&&h.cust.table&&!qT(h.cust.table)
        &&!queued(a=>a.kind==='pass'&&a.step==='return'&&a.dishes.includes(h)))cand.push(T(h.cust.table,'端过去','serve'));
    }
    if(w.hands.some(h=>h.kind==='water')){
      const c=G.customers.find(c=>c.state==='thirsty'&&!qT(c.table));
      if(c)cand.push(SUZHOU?requestCue(c.table,'送茶水','water-serve'):T(c.table,'送茶水','water'));
    }
    if (w.hands.some((h) => h.kind === 'plate') && w.sinkDrop === undefined && !queued((a) => a.kind === 'sink')) cand.push(P(SINK.x, SINK.y - 30, 50, '放碗', 'sink'));
    if ((G.plates.clean <= 2 || SUZHOU && (G.closing || G.training || !save.did.wash)) && G.plates.dirty > 0 && !w.hands.length && !w.wash && !queued((a) => a.kind === 'sink')) cand.unshift(P(SINK.x, SINK.y - 30, 50, '洗碗', 'wash'));
    if (w.tickets.length && !queued((a) => a.kind === 'pass')) cand.push(P(TICKET_POINT.x, TICKET_POINT.y, 50, SUZHOU ? '插单给老大' : '送单子', 'pass'));
    const rabbit=G.training?.rabbitTable;
    const waitForRabbit=rabbit&&!['eating','bill','linger','leaving'].includes(rabbit.state);
    const readyIndex = SUZHOU ? readyMeals().findIndex(meal=>{
      if(waitForRabbit&&meal[0].cust===G.training.pandaTable)return false;
      return meal.every(dish=>!dish.claim&&!queued(a=>a.order===dish));
    }) : k.pass.findIndex((dish) => !dish.claim);
    if (readyIndex >= 0 && w.hands.length < (SUZHOU ? 1 : 2) && !queued((a) => a.kind === 'pass')) {
      const [x, y] = SUZHOU ? PASS.slots[readyIndex] : [PASS_POINT.x, PASS_POINT.y];
      cand.push(P(x,y-4,SUZHOU?34:60,'取菜','pick'));
    }
    if (G.customers.some(c=>c.state==='thirsty'&&(!SUZHOU||!c.waterClaim))&&!w.hands.length&&!queued(a=>a.kind==='water')) cand.push(P(TEA_POINT.x, TEA_POINT.y, 46, '倒茶水', 'water'));
    const brewer = G.staff.some((sf) => jobsOf(sf.id).includes('drink') && !resting(sf.id));
    if (drinkWants().length && !brewer && !w.brew && w.hands.length < 2 && !queued((a) => a.kind === 'pour')) cand.push(P(TEA_POINT.x, TEA_POINT.y, 46, drinkWants().every((o) => o.drink === 'water') ? '倒茶水' : '泡饮品', 'drink'));
    for(const c of G.customers)if(c.state==='ordering'&&!qT(c.table)){
      const title=c.members.some(m=>m.dessert&&m.st==='none')?'加单':'点单';
      if(SUZHOU)cand.push(requestCue(c.table,title,'order'));
      else cand.push(T(c.table,title,'order'));
    }
    const q = (canCall(G.selected) ? G.selected : null) || G.customers.filter((c) => c.state === 'queue').sort((a, b) => a.id - b.id)[0];
    if(q&&(!SUZHOU||G.training||G.idle>=8)){
      const free=G.tables.filter(t=>!t.cust&&!t.dirty&&!t.reserved&&t.size>=q.size&&(!SUZHOU||!tableHeld(t)||q.regular)).sort((a,b)=>a.size-b.size)[0];
      if(free){
        if(G.selected===q)cand.unshift(T(free,'选空桌',SUZHOU?'seat-table':'seat'));
        else if(SUZHOU){const badge=qCard(q);cand.unshift(P(badge.x+badge.w/2,badge.y+badge.h/2,34,'点候位人数牌','seat-guest'));}
        else cand.unshift(P(q.x,q.y-50,50,'点候位客人','seat'));
      }
    }
    for (const t of G.tables) if (t.dirty && !t.cust && !qT(t) && !t.busClaim) { cand.push(T(t, '收盘子', 'bus')); break; }
    if (save.noteNew && (!SUZHOU || save.day > 1) && shown('#b-dex2')) cand.push({ type: 'note', sel: shown('#b-dex2'), text: '看笔记' });
    return cand.find(h=>G.training||need(h.type))||null;
  }
  function panelHint() {
    const c = G.orderOpen; if (!c) return null;
    if (SUZHOU) {
      const declineCue=shown('#order [data-decline-cue]');
      if(declineCue)return {type:'go',sel:declineCue,text:''};
      const forced=shown('#order .chef-note:not(:disabled)');
      if(c.type.id==='panda'&&!save.did.chefGuide){
        const target=c.chefStep===1?null:c.chefStep===2?shown('#order .confirm-toppings'):c.chefStep===3?shown('#order .go:not(:disabled)'):forced;
        return target?{type:'go',sel:target,text:''}:null;
      }
      if(!G.training&&G.idle<8) return null;
      const focused=$('#order [data-person].on'), i=Number(focused?.dataset.person||0), m=c.members[i];
      const dish=shown('#order [data-dish].on');
      const box=(sel,text)=>{const el=shown(sel);return el?{type:'go',sel:el,text}:null;};
      if(!dish)return null;
      if(dish){
        const known=dexOf(c.type.id),key=dish.dataset.dish,base=gardenTags(key,{});
        const troublesome=([top])=>gardenTags(key,{[top]:true}).some(tag=>!base.includes(tag)&&(known.hates.includes(tag)||known.dislikes.includes(tag)));
        const guideTop=c.type.kind==='omakase'&&DISH[key].tops.find(top=>troublesome(top)&&shown('#order [data-top="'+top[0]+'"][data-add="0"]'));
        const topping=m.req?.top||guideTop?.[0],add=m.req?.t==='add';
        const fix=topping&&box('#order [data-top="'+topping+'"][data-add="'+Number(add)+'"]',(add?'加回':'去掉')+topping);
        if(fix)return fix;
      }
      const next=[...document.querySelectorAll('#order [data-person]')].find(b=>!b.classList.contains('on')&&b.dataset.ready!=='true');
      return next?{type:'go',sel:next,text:'下一位客人'}:box('#order .go:not(:disabled)','下单');
    }
    for (const [m, i] of c.members.map((m, i) => [m, i]).filter(([m]) => m.st === 'none')) {
      if (m.kind === 'menu' && m.req && (m.req.t === 'no') === !!m.tops[m.req.top] && need('req', 3)) return { type: 'req', sel: shown(`#order .tp.must[data-i="${i}"]`), text: m.req.t === 'no' ? `去掉${m.req.top}` : `加${m.req.top}` };
      if (m.kind === 'omakase' && !m.dish && need('oma')) {
        const best = mains(menuNow()).find((k) => canCook(k) && DISH[k].tags.includes(m.want) && !DISH[k].tags.some((x) => c.type.hates.includes(x)));
        return best ? { type: 'oma', sel: shown(`#order .dcard[data-i="${i}"][data-k="${best}"]`), text: `想吃${m.want}` } : null;
      }
    }
    return need('go') ? { type: 'go', sel: shown('#order .go:not([disabled])'), text: '下单' } : null;
  }
  function dayHint() {
    if (YARD) {
      const f=G.D.fishing;
      if (f && f.stage!=='cast') return {type:f.stage==='bite'?'reel':'cast',sel:shown('#yard-fish-action'),text:''};
      if(f||G.D.path.length||shown('#yard-catch-note:not([hidden])'))return null;
      const goal=yardGoal(),moreOpen=$('#hud-screen').classList.contains('yard-more-open');
      if(goal?.action==='menu')return {type:'yard-menu',sel:shown('#b-menu'),text:''};
      if(goal?.action==='decorate')return {type:'decorate',sel:shown('#b-decor'),text:''};
      if(moreOpen)return null;
      if(goal?.key==='open-one')return {type:'open',sel:shown('#b-open'),text:''};
      if(goal?.action==='energy')return {type:'energy',sel:shown('#h-energy'),text:''};
      if(!teachingFarm()&&!goal?.key.endsWith('-guide'))return null;
      if(!goal.place)return {type:goal.key,sel:shown('#yard-task-go'),text:''};
      const {r,sign}=goal.place;
      const point=goal.place.id==='plot'?{x:r.x+r.w*.52,y:r.y+r.h*.54}:{x:Math.max(r.x+8,Math.min(r.x+r.w-8,sign.x)),y:Math.max(r.y+8,Math.min(r.y+r.h-8,sign.y+11))};
      return {type:goal.key,...point,r:26,text:'',farmTarget:true};
    }
    const D = G.D; if (D.path.length || D.fish > 0) return null;
    const W_ = (x, y, r, text, type) => ({ type, x: x - D.cam.x, y: y - D.cam.y, r, text, wx: x, wy: y });
    const cand = [], plots = WMAP.farm.plots;
    const lesson = teachingFarm();
    if (lesson) {
      const [x, y] = lesson.site === 'plot' ? plots[0] : [lesson.x, lesson.y];
      return W_(x, y, 90, lesson.msg, farmPhase());
    }
    if (save.noteNew && need('note')) return { type: 'note', sel: shown('#b-dex'), text: '看笔记' };
    if (save.menuNew && save.menuDay === save.day && need('remenu', 2)) return { type: 'remenu', sel: shown('#b-menu'), text: '加新菜' };
    if (ideaNow() && need('invent', 2)) return { type: 'invent', sel: shown('#b-invent'), text: '老大想试菜' };
    if (spotOpen('tea') && save.teaDay !== save.day && prog().drinks.some((k) => DRINKS[k].leaf) && stockOf('tealeaf') < 4 && D.energy > 0) cand.push(W_(1170, 960, 90, '摘茶', 'tea'));
    for (let i = 0; i < prog().plots; i++) {
      const [x, y] = plots[i];
      if (plotReady(i) && D.energy > 0) cand.push(W_(x, y, 90, '收菜', 'harvest'));
      else if (plotEmpty(i) && prog().seeds.some((k) => save.seeds[k] > 0)) cand.push(W_(x, y, 90, '种下', 'plant'));
      else if (plotEmpty(i) && spotOpen('market') && seedBuyable()) cand.push(W_(370, 430, 110, '买种子', 'seed'));
    }
    const low = menuNow().map((k) => DISH[k].ing).find((ing) => marketIngs().includes(ing) && stockOf(ing) < 6 && save.coins >= priceOf(ing) * 5 && mktLeft(ing) >= 5);
    if (low && spotOpen('market')) cand.unshift(W_(370, 430, 110, `买${ING[low].n}`, 'buy'));
    if (spotOpen('pond') && D.energy > 0) cand.push(W_(1520, 990, 90, '钓鱼', 'fish'));
    if (spotOpen('coop') && save.coopDay !== save.day && D.energy > 0) cand.push(W_(2160, 430, 100, '捡蛋', 'egg'));
    if (spotOpen('mail') && save.mail) cand.push(W_(1317, 620, 60, '有信', 'mail'));
    if (spotOpen('mirror') && !(save.did.mirror > 0)) cand.push(W_(770, 600, 56, '照镜子', 'mirror'));
    const h = cand.find((h) => need(h.type, ['fish', 'egg', 'mirror'].includes(h.type) ? 1 : h.type === 'buy' ? 4 : h.type === 'plant' ? 12 : LIM));
    if (h) return h;
    const door = WMAP.shop.door; return need('open') || G.idle > 8 ? W_(door.x, door.y - 60, 80, '开店', 'open') : null;
  }
  function currentHint() {
    if(SUZHOU&&save&&!save.did.discardDish&&shown('#discard-dishes.show')){
      const target=shown('#discard-confirm:not(:disabled)')||shown('#discard-list .discard-choice input');
      if(target)return {type:'discard',sel:target,text:''};
    }
    if (!G || !save) return null;
    if (shown('#ask.show')) return need('ask') ? { type: 'ask', sel: shown('#ask .yes'), text: '好' } : null;
    if (shown('#fish-lesson.show')) return { type: 'reel', sel: shown('#fish-reel'), text: '收线' };
    if (shown('#plot.show')) {
      if(PLOT.lesson)return {type:'plot',sel:shown('#plot-harvest:not(:disabled)')||(!PLOT.seedChosen&&shown('#plot-seeds .sd:not(:disabled)'))||shown('#plot-grid .pc.empty:not(:disabled)')||shown('#plot-ok:not(:disabled)'),text:''};
      const f = save.farm[PLOT.i];
      if (f.cells.some(cellRipe) && G.D.energy > 0 && need('harvest')) return { type: 'harvest', sel: shown('#plot-harvest'), text: '收菜' };
      if (PLOT.seed && f.cells.some((c) => !c) && need('plant', 12)) return { type: 'plant', sel: shown('#plot-grid .pc.empty'), text: '点空地种下' };
      if (!PLOT.seed && prog().seeds.some((k) => save.seeds[k] > 0) && need('plant', 12)) return { type: 'plant', sel: shown('#plot-seeds .sd:not([disabled])'), text: '选种子' };
      return need('plotok', 3) ? { type: 'plotok', sel: shown('#plot-ok'), text: '好了' } : null;
    }
    if (shown('#choose.show')) return need('plant') ? { type: 'choose', sel: shown('#choose .opts button'), text: '选一个' } : null;
    if (shown('#start-tip.show')) return null;
    if (shown('#result.show')) return need('next') ? { type: 'next', sel: shown('#b-next'), text: '下一天' } : null;
    if(shown('#menu.show')){
      if(G.D.teaFirstPending&&!save.did.teaMenu)return {type:'menu',sel:shown('#menu [data-offer=jasmine]:not(.on)')||shown('#menu-ok:not(:disabled)'),text:''};
      const inspect=shown('#menu-inspect .lesson-focus:not(:disabled)');
      if(inspect)return {type:'menu',sel:inspect,text:''};
      if(SUZHOU&&save.day===1&&menuFarmPhase()){
        return {type:'menu',sel:shown('#menu-ok:not(:disabled)')||shown('#menu .mcard:not(:disabled)'),text:''};
      }
      return need('menu')?{type:'menu',sel:shown('#menu-ok'),text:''}:null;
    }

    if (shown('#market.show')) {
      const first=shown('#market [data-first-market]');
      if(first)return {type:'buy',sel:first,text:''};
      if(SUZHOU&&shown('#market-next'))return {type:'market-lesson',sel:shown('#market-next'),text:''};
      if (farmPhase() === 'seed') return { type: 'seed', sel: shown('#market .buy1[data-seed]'), text: '领种子' };
      if(farmPhase()==='market-two')return {type:'buy',sel:shown('#market [data-market-read]')||shown('#market .buy1:not(:disabled)'),text:''};
      if(SUZHOU&&['market-intro','seed-shop'].includes(farmPhase()))return {type:'buy',sel:shown('#market .buy1:not([disabled])'),text:''};
      if(SUZHOU&&farmPhase()==='shop-three'){
        const short=farmShortages();
        const target=[...document.querySelectorAll('#market .buy1:not(:disabled)')].find(button=>Boolean(short[button.dataset.k]));
        return {type:'buy',sel:target||shown('#market-ok'),text:''};
      }
      if (farmPhase() === 'buy') return null;
      const low = menuNow().map((k) => DISH[k].ing).find((ing) => marketIngs().includes(ing) && stockOf(ing) < 6 && save.coins >= priceOf(ing) * 5 && mktLeft(ing) >= 5);
      if (low && need('buy', 4)) return { type: 'buy', sel: shown(`#market .buy1:not([data-seed])[data-k="${low}"][data-n="5"]`), text: `买${ING[low].n}` };
      const sk = !prog().seeds.some((k) => save.seeds[k] > 0) && seedBuyable(), sn = sk && mktLeft(sk + '_seed') >= 9 && save.coins >= SEED_PRICE[sk] * 9 ? 9 : 3;
      if (sk && save.farm.some((f, i) => plotEmpty(i)) && need('seed')) return { type: 'seed', sel: shown(`#market .buy1[data-seed][data-k="${sk}"][data-n="${sn}"]`), text: '买种子' };
      return need('mok') ? { type: 'mok', sel: shown('#market-ok'), text: '买好了' } : null;
    }
    if(shown('#pantry.show')&&shown('#pantry-egg-count'))return {type:'pantry',sel:shown('#pantry-egg-count'),text:''};
    if (shown('#dex.show')) return G.noteOrder||G.reviewTaste||need('dexok') ? {type:'dexok',sel:shown('#dex-ok'),text:''}:null;
    if(shown('#decorate.show[data-table-lesson=try]'))return {type:'decor-try',sel:shown('#decor-choices [data-choice=buy]'),text:''};
    if(shown('#decorate.show[data-table-lesson=save]'))return {type:'decor-save',sel:shown('#decor-apply:not(:disabled)'),text:''};
    if(shown('#decorate.show[data-table-lesson=later]'))return {type:'decor-save',sel:shown('#decor-close'),text:''};
    if(shown('#decorate.show')&&!save.decorTaught){
      const choice=shown('#decor-choices [data-choice=natural]');
      return choice?.getAttribute('aria-pressed')==='true'?{type:'decor-save',sel:shown('#decor-apply'),text:''}:{type:'decor-try',sel:choice,text:''};
    }
    if(shown('#cottage-room.show')){
      if(!save.did.wardrobe)return {type:'wardrobe',sel:shown('#cottage-wardrobe'),text:''};
      if(!save.did.cottageDecor){const mat=[...document.querySelectorAll('#cottage-styles button')].find(b=>b.dataset.style!=='bamboo'&&b.getAttribute('aria-pressed')!=='true');return {type:'rug',sel:mat,text:''};}
    }
    if(shown('#creator.show[data-wardrobe-cue=apron]'))return {type:'wardrobe-apron',sel:shown('#creator [data-k=apron]:not([aria-pressed=true])'),text:''};
    if(shown('#creator.show[data-wardrobe-cue=confirm]'))return {type:'wardrobe-save',sel:shown('#cr-done'),text:''};
    if (shown('#creator.show')) return need('look', 1) ? { type: 'look', sel: shown('#cr-done'), text: '换好了' } : null;
    if (shown('#invent.show')) {
      const k = INV.target; if (!k||!INVENT[k]||!ideasNow().includes(k)) return { type: 'inventok', sel: shown('#inv-ok'), text: '好了' }; if (!need('inventdo', 2)) return null; const iv = INVENT[k];
      if (INV.ing !== iv.ing) return { type: 'inventdo', sel: shown(`#inv-ings button[data-k="${iv.ing}"]`), text: '用这个' };
      if (INV.ware !== iv.ware) return { type: 'inventdo', sel: shown(`#inv-wares button[data-k="${iv.ware}"]`), text: '用这个' };
      return { type: 'inventdo', sel: shown('#inv-go'), text: '试一试' };
    }
    if(shown('#shuai-yard.show')&&!save.did.shuaiActivity){const target=shown('#shuai-tea:not(:disabled)');if(target)return {type:'visit',sel:target,text:''};}
    if(shown('#mimi-chores.show')&&!save.did.mimiTask){const target=shown('#mimi-options button:not(:disabled)');return target?{type:'mimi',sel:target,text:''}:null;}
    if(shown('#mail.show')){
      const target=shown('#mail-ok:not([hidden])')||(!save.did.replyPhotoLesson&&(shown('#mail .reply-photo-option')||shown('#mail:not(:has(.has-photo)) .reply-attach')||shown('#mail .letter-action:not(:disabled)')));
      return target?{type:'mailok',sel:target,text:''}:null;
    }
    if (shown('#staff.show')) return { type: 'staffok', sel: shown('#staff-ok'), text: staffThen ? '开店' : '好了' };
    if (!shown('#hud-screen.show') || G.paused || G.over) return null;
    if(G.reviewTaste)return {type:'note',sel:shown('#b-dex2'),text:''};
    if (G.mode === 'shop') {
      if (G.orderOpen) return panelHint();
      if(SUZHOU&&!DBG.all&&G.idle<(G.training ? .35 : 8))return null;
      return shopHint();
    }
    return dayHint();
  }
  let HINT = null;
  let lastDayHint = '';
  function followCoach() {
    if(!HINT||!G)return;
    if (HINT.sel) { HINT.sel.click(); return; }
    if (G.paused || G.over) return;
    G.idle = 0;
    if(G.mode==='shop')shopTap({x:HINT.x,y:HINT.y});
    else if(HINT.farmTarget)dayTap({x:HINT.x,y:HINT.y});
  }
  $('#coach .cap').addEventListener('click', followCoach);
  $('#coach .paw').addEventListener('click', followCoach);
  $('#coach .tap-finger').addEventListener('click',followCoach);
  $('#coach .tap-finger').addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();followCoach();}});
  const LESSON_STEPS={
    'auto-seat':['1 · 带客人落座','点等候的客人，再选一张空桌。'],
    'seat-guest':['1 · 带客人落座','先点候位人数牌，看清这一组有几位。'],
    'seat-table':['1 · 选桌','点一张坐得下的空桌。'],
    water:['2 · 倒茶水','点茶壶，给客人倒茶'],
    'water-serve':['2 · 上茶水','点等茶的桌子。这一桌每位客人都有一杯。'],
    order:['3 · 点菜','看到举手或点单牌时，点客人的桌面。'],
    go:['3 · 点菜','配料默认全放。客人说不放，就点掉那一项。'],
    pass:['4 · 送单','把手上的单子插到厨房转角的挂单柱，老大收到才开锅。'],
    pick:['5 · 取菜','整桌菜齐后，点出菜台上的托盘。'],
    serve:['6 · 上菜','看托盘上的桌号，把菜端到同号桌。'],
    pay:['7 · 结账','吃完出现钱币牌时，点那一桌结账。'],
    bus:['8 · 收盘','客人离座后，点桌面收走脏盘。'],
    sink:['8 · 放盘','端到左里侧的水池，点水池放下。'],
    wash:['9 · 洗盘','再点水池洗盘。端菜时，也能在这里倒掉错菜。'],
    'catch-laoda':['',''],
    'catch-laoer':['','']
  };
  let lastOrderCue=null;
  function updateCoach() {
    const el=$('#coach'),h=currentHint();HINT=h;
    const step=$('#guide-step'),stepType=h?.type==='catch'?'catch-'+G?.mischief?.who:h?.type||(!save?.did.seat?'auto-seat':''),info=LESSON_STEPS[stepType];
    const teaching=Boolean(G?.training&&G.mode==='shop'&&info?.some(Boolean)&&!G.orderOpen&&$('#hud-screen').classList.contains('show'));
    step.hidden=!teaching;
    if(teaching&&step.dataset.type!==stepType){step.dataset.type=stepType;step.firstElementChild.textContent=info[0];step.lastElementChild.textContent=info[1];}
    el.classList.toggle('farm-finger',Boolean(h?.farmTarget));
    el.classList.toggle('visual-only',Boolean(h?.type==='catch'));
    el.classList.toggle('form-target',Boolean(h?.sel&&!h.sel.classList.contains('lesson-focus')&&['menu','buy','market-lesson','seed','plot','harvest','wardrobe','decor-save','decor-try'].includes(h.type)));
    if (h && h.wx != null && G.mode === 'day') { // 地图上的新提示：不在画面里就把镜头挪过去
      const key = h.type + h.wx + ',' + h.wy;
      if (key !== lastDayHint) { lastDayHint = key; if (h.x < 80 || h.x > W - 80 || h.y < 110 || h.y > H - 60) { const D = G.D; D.manual = true; D.camGoal = { x: Math.max(0, Math.min(WORLD_W - W, h.wx - W / 2)), y: Math.max(0, Math.min(WORLD_H - H, h.wy - H / 2)) }; } }
    }
    if (!h || (h.sel === null)) { el.classList.remove('show'); return; }
    let x, y, w, hh, box = false;
    if(h.sel!==lastOrderCue){
      lastOrderCue=h.sel;
      const body=h.sel?.closest('.garden-order-body, #market-list, .menu-content, .cr-right');
      if(body){const card=h.sel.getBoundingClientRect(),inner=body.getBoundingClientRect();
        if(card.bottom>inner.bottom)body.scrollTop+=(card.bottom-inner.bottom+8)/uiScale;
        else if(card.top<inner.top)body.scrollTop-=(inner.top-card.top+8)/uiScale;}
    }
    if (h.sel) { const r = h.sel.getBoundingClientRect(), u = ui.getBoundingClientRect(); x = (r.left - u.left + r.width / 2) / uiScale; y = (r.top - u.top + r.height / 2) / uiScale; w = r.width / uiScale + 18; hh = r.height / uiScale + 18; box = true; }
    else { const k = scale / uiScale, q = toUI(Math.max(70, Math.min(W - 70, h.x)), Math.max(110, Math.min(H - 60, h.y))); x = q.x; y = q.y; w = hh = h.r * 2 * k; }
    const [ring, paw, cap, finger] = el.children;
    Object.assign(ring.style, { left: `${x - w / 2}px`, top: `${y - hh / 2}px`, width: `${w}px`, height: `${hh}px` });
    Object.assign(paw.style, { left: `${x + Math.min(w, 120) * 0.22}px`, top: `${y + Math.min(hh, 120) * 0.12}px` });
    const dishCue=Boolean(h.sel?.matches('#order .dcard, #order .topping-toggle'));
    const dockBelow=Boolean(h.sel&&y-hh/2<47||(h.request||dishCue)&&y+hh/2+41<UH);
    const fingerX=h.request?x+(h.request.w/2-12)*(h.request.x+h.request.w/2>W/2?-1:1)*scale/uiScale
      :dishCue?Math.min(UW-22,x+w/2-19):x;
    const fingerY=Math.min(UH-49,Math.max(12,dockBelow?(h.request?y+11:y+hh/2-4):y-57));
    el.classList.toggle('dock-below',dockBelow);
    Object.assign(finger.style,{left:(fingerX-20)+'px',top:fingerY+'px'});
    el.classList.toggle('route-hand',SUZHOU);
    cap.textContent = SUZHOU?'':h.text;
    finger.setAttribute('aria-label',h.text||'按提示操作');
    paw.setAttribute('aria-label', h.type === 'pick' ? '取菜' : '操作提示');
    cap.hidden = SUZHOU||!h.text;
    const above = y - hh / 2 - 48 > 64 && !(h.sel && h.sel.closest && h.sel.closest('#order, #ask')); // 提示框里的按钮：字放在按钮下面，不压提示文字
    const below = y + hh / 2 + 10, capTop = above || below > UH - 50 ? Math.max(8, y - hh / 2 - 48) : below; // 屏幕下面放不下就放上面
    Object.assign(cap.style, { left: `${Math.max(60, Math.min(UW - 60, x))}px`, top: `${capTop}px`, transform: 'translateX(-50%)' });
    const paper = SUZHOU && G.mode === 'shop';
    el.classList.toggle('paper-hint', paper);
    el.classList.toggle('has-text',!SUZHOU&&!!h.text);
    if (paper && h.text) {
      const sinkCue = h.type === 'sink' || h.type === 'wash';
      const side=h.type==='catch'||sinkCue;
      const top=side?Math.max(62,y-52):Math.max(58,y-Math.min(63,hh*.44)-29);
      cap.style.top=top+'px';
      if(side)cap.style.left=Math.min(UW-100,x+102)+'px';
    }
    el.classList.toggle('box', box); el.classList.add('show');
  }
  $('#b-next').addEventListener('click', () => did('next'));
  $('#market-ok').addEventListener('click', () => { did('mok'); if (farmPhase() === 'buy') setFarmPhase('done'); });

  // ---------- 主循环 ----------
  let last = performance.now();
  function loop(now) {
    const clockDt = Math.max(0,(now - last) / 1000), dt = Math.min(0.05,clockDt); last = now;
    requestAnimationFrame(loop);
    try { for (let i = 0; i < DBG.speed; i++) update(dt,clockDt); render(); updateCoach(); } catch (e) { console.error(e); }
  }
  if (!SUZHOU) document.querySelectorAll('.suzhou-tab,#p-audio,#p-seat-mode,#dex [data-tab=special]').forEach(el=>el.hidden=true);
  $('#logo-cat').src = SUZHOU ? gardenArt('s_penpen_empty').src : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(catSVG('penpen', 'front', { w: 400, h: 440 }));
  resize(); renderSaves(); show('title');
  requestAnimationFrame(loop);
  // ---------- 灰盒（T-07）：色块画场景，叠上占地 / 站位 / 点按区 / 碰撞格 / 安全区 / 走位 / 不可达 ----------
  function polyPath(P) { ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
  function gbLabel(t, x, y, col = '#2c2420', size = 14) { ctx.save(); ctx.font = `${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#ffffffcc'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); ctx.restore(); }
  const GB_COL = { stove: '#e8a25a', pass: '#d9c08a', sink: '#8fc1dd', rail: '#c0504a', menurack: '#9a6a44', tea: '#8fc48a', door: '#a58ac8', queue: '#c8b4e6', idle: '#f0d070', staff: '#f3c0a0', chef: '#e8a25a' };
  const GB_NAME = { 'stove.wok': '灶·炒锅', 'stove.pot': '灶·面锅', 'stove.steamer': '灶·蒸笼', 'stove.clay': '灶·砂锅', pass: '出菜台', sink: '洗碗池', rail: '挂单绳', menurack: '菜单架', tea: '茶水台', teacart: '茶车', door: '门', 'idle.penpen': '盆盆待命', 'staff.laoer': '老二', 'staff.mimi': '咪咪', chef: '老大' };
  function drawGreyBase() {
    ctx.fillStyle = '#ece7dd'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#00000010'; ctx.lineWidth = 1; for (let x = 0; x <= W; x += TS) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); } for (let y = 0; y <= H; y += TS) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    if (LAYOUT) for (const it of LAYOUT.items) if (it.kind === 'wall') { ctx.fillStyle = '#b8b0a2cc'; polyPath(it.footprint); ctx.fill(); }
    ctx.fillStyle = '#cfe3ee'; ctx.fillRect(WIN.x, WIN.y, WIN.w, WIN.h); gbLabel('窗', WIN.x + WIN.w / 2, WIN.y + WIN.h / 2, '#4a7fb5', 20);
    if (!LAYOUT) return;
    for (const it of LAYOUT.items) {
      if (it.kind === 'table' || it.kind === 'wall' || it.kind === 'queue' || it.kind === 'staff' || it.kind === 'idle' || it.kind === 'chef') continue;
      const col = GB_COL[it.kind] || '#ccc';
      if (it.needs && !it.needs.some((k) => has(k))) continue; // 茶车：和碰撞用同一个判定
      if (it.footprint) { ctx.fillStyle = col + 'cc'; polyPath(it.footprint); ctx.fill(); }
      if (it.line) { ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(...it.line[0]); ctx.lineTo(...it.line[1]); ctx.stroke(); }
      if (it.hit && !it.footprint && !it.line) { ctx.fillStyle = col + '99'; ctx.fillRect(it.hit.x, it.hit.y, it.hit.w, it.hit.h); }
      if (it.slots) it.slots.forEach(([x, y], i) => { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#8a6a40'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y, 14, 7, 0, 0, 7); ctx.fill(); ctx.stroke(); gbLabel('盘' + (i + 1), x - 26, y, '#8a6a40', 11); });
      const a = it.anchor; if (a) gbLabel(GB_NAME[it.id] || it.id, a[0], a[1] - (it.kind === 'stove' ? 58 : 0), '#2c2420', 15);
    }
    QSPOTS.forEach((q, i) => { ctx.fillStyle = GB_COL.queue + 'aa'; ctx.beginPath(); ctx.ellipse(q.x, q.y, 34, 14, 0, 0, 7); ctx.fill(); gbLabel('候位' + (i + 1), q.x, q.y + 22, '#6a4a9a', 13); });
  }
  function drawGreyTable(t) {
    ctx.fillStyle = t.cust ? '#d8b88acc' : '#c9a77caa'; ctx.strokeStyle = '#7a5434'; ctx.lineWidth = 2;
    if (t.foot) polyPath(t.foot); else { ctx.beginPath(); ctx.ellipse(t.cx, t.cy + 12, t.rx, t.ry, 0, 0, 7); }
    ctx.fill(); ctx.stroke();
    t.seats.forEach((sp, i) => { ctx.fillStyle = sp.front ? '#fff8' : '#fffc'; ctx.strokeStyle = '#7a5434'; ctx.beginPath(); ctx.arc(sp.x, sp.y + 10, 9, 0, 7); ctx.fill(); ctx.stroke(); });
    gbLabel(`桌${t.id} · ${t.size}人`, t.cx, t.cy + 6, '#4a3020', 18);
    t.topY = [t.cy - 6, t.cy + 16];
  }
  function gbPlates() { // 盘子总数：干净 + 脏 + 桌上待收 + 出菜台 + 手上 + 客人面前
    const pl = G.plates, k = G.kitchen, hand = (h) => (h.kind === 'dish' ? 1 : h.kind === 'plate' ? h.n || 1 : 0);
    return pl.clean + pl.dirty + G.tables.reduce((a, t) => a + (+t.dirty || 0), 0) + k.pass.length + G.waiter.hands.reduce((a, h) => a + hand(h), 0) + G.staff.reduce((a, sf) => a + sf.hands.reduce((b, h) => b + hand(h), 0), 0)
      + G.customers.reduce((a, c) => a + (c.table ? c.members.filter((m) => m.st === 'served').length + (c.extraPlates || 0) : 0), 0);
  }
  const GB = { plateLog: [], plates: null, trail: [], show: { foot: true, stand: true, hit: false, grid: false, safe: true, trail: false, unreach: true, ids: false } };
  function drawGreyOverlay() {
    const S = GB.show;
    if (S.grid && SHOP_GRID) { ctx.fillStyle = '#d0453a22'; ctx.strokeStyle = '#d0453a55'; for (let r = 0; r < SHOP_GRID.rows; r++) for (let c = 0; c < SHOP_GRID.cols; c++) if (SHOP_GRID.b[r][c]) { ctx.fillRect(c * TS, r * TS, TS, TS); ctx.beginPath(); ctx.moveTo(c * TS, r * TS); ctx.lineTo(c * TS + TS, r * TS + TS); ctx.stroke(); } }
    if (LAYOUT) for (const it of LAYOUT.items) {
      if (it.kind === 'table' && !G.tables.some((t) => 'table.' + t.id === it.id)) continue;
      if (it.needs && !it.needs.some((k) => has(k))) continue;
      if (S.foot && it.footprint) { ctx.strokeStyle = '#d0453a'; ctx.lineWidth = 1.5; ctx.setLineDash([]); polyPath(it.footprint); ctx.stroke(); }
      if (S.hit && it.hit) { ctx.strokeStyle = '#3f86c4'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.strokeRect(it.hit.x, it.hit.y, it.hit.w, it.hit.h); ctx.setLineDash([]); }
      if (S.hit && it.card) { ctx.strokeStyle = '#8a5ab5'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.strokeRect(it.card.x, it.card.y, it.card.w, it.card.h); ctx.setLineDash([]); } // 候位人数牌
      if (S.stand && it.stand) it.stand.forEach(([x, y]) => { ctx.fillStyle = '#2e8b57'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); });
      if (S.ids) { const a = it.anchor || (it.stand && it.stand[0]); if (a) gbLabel(it.id, a[0], a[1] + 16, '#3f5a8a', 11); }
    }
    if (S.trail && GB.trail.length) { const cols = { '盆盆': '#c0504a', laoer: '#3f86c4', mimi: '#2e8b57' }; for (const [who, x, y] of GB.trail) { ctx.fillStyle = (cols[who] || '#666') + '55'; ctx.fillRect(x - 2, y - 2, 4, 4); } }
    if (S.unreach && G.unreach) for (const u of G.unreach) { ctx.strokeStyle = '#d0453a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(u.x - 10, u.y - 10); ctx.lineTo(u.x + 10, u.y + 10); ctx.moveTo(u.x + 10, u.y - 10); ctx.lineTo(u.x - 10, u.y + 10); ctx.stroke(); }
    if (S.safe) { // 顶部 44 CSS px 的界面安全区（按当前屏幕缩放换算）
      const top = 44 / scale; // 顶部 44 CSS px 换成游戏 px ctx.fillStyle = '#3f86c41f'; ctx.fillRect(0, 0, W, top); ctx.strokeStyle = '#3f86c4'; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke(); ctx.setLineDash([]);
      gbLabel(`顶部界面安全区 44 CSS px = ${top.toFixed(0)} 游戏 px`, W / 2, Math.min(top - 10, 60), '#3f5a8a', 14);
    }
  }
  function gbPreset(name) { // 两桌 / 五桌：换桌子、重算碰撞格。只在 gbStart 开新班时调用（G-005：运行中换桌会丢桌上脏盘、盘数预算对不上）
    if (!G || !LAYOUT) return;
    const ids = LAYOUT.presets[name] || LAYOUT.presets.two;
    if (G.customers.some((c) => c.table)) { toast('有客人坐着，等这一班结束再换'); return; }
    G.tables = TABLES.filter((t) => ids.includes('table.' + t.id)).map((t) => ({ ...t, cust: null, dirty: false, reserved: null, busClaim: null }));
    buildShopGrid(G.tables); GB.preset = name; gbInfo();
  }
  function gbStart(name) { // 开一班：灰盒专用存档，跳过地图直接营业
    const day = name === 'five' ? 7 : 1;
    const s = { id: 'gb' + Date.now().toString(36), name: name === 'five' ? '灰盒五桌' : '灰盒两桌', day, coins: 500, rep: 0, history: [], look: { ...CATS.penpen.look }, created: Date.now(), updated: Date.now(), did: {} };
    if (day > 1) { s.recipes = ['shuizhu', 'dandan']; s.menu = ['mapo', 'mian', 'gongbao', 'shuizhu', 'dandan']; s.menuDay = day; s.stock = Object.fromEntries(Object.keys(ING).map((k) => [k, 30])); }
    storeSaves([s]); startSave(s.id); GB.trail = []; GB.plateLog = []; GB.plates = null;
    $('#start-tip').classList.remove('show'); show('hud-screen');
    if (G.mode === 'day') openShop();
    G.paused = false; gbPreset(name);
  }
  function gbInfo() {
    const el = document.getElementById('gb-info'); if (!el) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    el.textContent = `屏幕 ${vw}×${vh} CSS · 画面缩放 ${scale.toFixed(2)} · 16 CSS px 字 = ${(16 / scale).toFixed(0)} 游戏 px · 44 CSS px 按钮 = ${(44 / scale).toFixed(0)} 游戏 px · 桌子：${GB.preset === 'five' ? '五桌' : '两桌'} · 走不到 ${(G && G.unreach || []).length} 次`;
  }
  if (GREY) {
    const p = document.createElement('div'); p.id = 'gb-panel';
    p.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;background:#fffffff0;border:2px solid #3f86c4;border-radius:10px;padding:6px 8px;font:13px sans-serif;max-width:min(96vw,760px);display:flex;flex-wrap:wrap;gap:6px;align-items:center';
    const btn = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'font-size:13px;padding:4px 8px;min-height:32px'; b.onclick = f; p.appendChild(b); return b; };
    const tog = (k, t) => { const l = document.createElement('label'); l.style.cssText = 'display:flex;gap:2px;align-items:center'; const c = document.createElement('input'); c.type = 'checkbox'; c.checked = GB.show[k]; c.onchange = () => { GB.show[k] = c.checked; }; l.append(c, t); p.appendChild(l); };
    const tt = document.createElement('b'); tt.textContent = '灰盒'; p.appendChild(tt);
    btn('两桌开一班', () => gbStart('two')); btn('五桌开一班', () => gbStart('five'));
    tog('foot', '占地'); tog('stand', '站位'); tog('hit', '点按区'); tog('grid', '碰撞格'); tog('safe', '安全区'); tog('trail', '走位'); tog('unreach', '走不到'); tog('ids', 'ID');
    const info = document.createElement('div'); info.id = 'gb-info'; info.style.cssText = 'flex-basis:100%;color:#3f5a8a'; p.appendChild(info);
    const fold = document.createElement('button'); fold.textContent = '灰盒 ▸'; fold.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;font:13px sans-serif;padding:4px 10px;min-height:32px;border:2px solid #3f86c4;border-radius:10px;background:#fff';
    const setOpen = (o) => { p.style.display = o ? 'flex' : 'none'; fold.style.display = o ? 'none' : 'block'; };
    fold.onclick = () => setOpen(true); btn('收起 ◂', () => setOpen(false));
    document.body.append(p, fold); setOpen(window.innerHeight >= 500); setInterval(gbInfo, 1000);
  }
  window.__penpen = { release: SUZHOU_RELEASE, hasWare, get season() { return CUR_SE; }, QSPOTS, DOOR, openMenuPick, catchFish, openMail, openMarket, openOrder, endDay, spawnCustomer, get ui() { return { scale, uiScale, UW, UH, SX, SY, viewTop, viewBottom }; }, newDay: () => { newDay(); show('hud-screen'); showTip('day'); }, openDex, get G() { return G; }, get save() { return save; }, TABLES, PASS, SINK, WATER, DISH, findPath, YARD_PLACES, YARD_GRID, get LAYOUT() { return LAYOUT; }, GB, gbStart, gbPreset: gbStart, get SHOP_GRID() { return SHOP_GRID; }, enqueue, gbPlates, WMAP, openShop, dayTap, openRack, openOrder, startOrdering, CT, DBG, get hint() { const h = HINT; return h && { type: h.type, text: h.text, sel: h.sel ? true : false, el: h.sel || null, x: h.x, y: h.y, wx: h.wx, wy: h.wy }; } };
})();
