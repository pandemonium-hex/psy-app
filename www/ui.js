function addVoice(id, autoPlay){
  if(!ALL_VOICES[id]) return;
  if(!activeVoices.has(id)){
    var st = preState[id] || {};
    activeVoices.set(id, {vol: st.vol!=null?st.vol:1, pan: st.pan||0, wave: st.wave||"sine"});
  }
  if(isPlaying && autoPlay){ initAudio(); startVoiceNode(id); }
  renderUI();
}
function removeVoice(id){
  if(!activeVoices.has(id)) return;
  stopVoiceNode(activeVoices.get(id)); activeVoices.delete(id); renderUI();
}
function clearAllVoices(){
  activeVoices.forEach(function(it){ stopVoiceNode(it); });
  activeVoices.clear(); renderUI();
}
function loadMix(name){
  clearAllVoices();
  var saved = JSON.parse(localStorage.getItem("q_user_mixes") || "{}");
  var list = BUILTIN_MIXES[name] || saved[name] || [];
  list.forEach(function(e){
    if(typeof e === "string") addVoice(e, true);
    else if(ALL_VOICES[e.id]){
      preState[e.id] = {vol: e.vol!=null?e.vol:1, pan: e.pan||0, wave: e.wave||"sine"};
      activeVoices.set(e.id, Object.assign({}, preState[e.id]));
      if(isPlaying){ initAudio(); startVoiceNode(e.id); }
    }
  });
  renderUI();
}
function toggleAcc(id){
  document.getElementById(id).classList.toggle("closed");
  var o1 = !document.getElementById("sec-osc").classList.contains("closed");
  var o2 = !document.getElementById("sec-mix").classList.contains("closed");
  var o3 = !document.getElementById("sec-shift").classList.contains("closed");
  document.getElementById("sec-wave").classList.toggle("grow", !(o1||o2||o3));
}
function setBVol(id, v){
  var val = v/100; preState[id] = Object.assign(preState[id]||{}, {vol: val});
  if(activeVoices.has(id)){
    var it = activeVoices.get(id); it.vol = val;
    if(it.g && ctx){
      it.g.gain.setTargetAtTime(0.045*val, ctx.currentTime, 0.02);
      it.sg.gain.setTargetAtTime(0.04*val, ctx.currentTime, 0.02);
    }
  }
}
function setBPan(id, v){
  var p = v/100; preState[id] = Object.assign(preState[id]||{}, {pan: p});
  if(activeVoices.has(id)){
    var it = activeVoices.get(id); it.pan = p;
    if(it.panNode && ctx) it.panNode.pan.setTargetAtTime(p, ctx.currentTime, 0.02);
  }
}
function setBWave(id, w){
  preState[id] = Object.assign(preState[id]||{}, {wave: w});
  if(activeVoices.has(id)){
    var it = activeVoices.get(id); it.wave = w;
    if(it.osc){
      it.osc.type = w;
      it.filt.frequency.value = w==="sawtooth"?1800:(w==="square"?1500:20000);
    }
  }
  renderUI();
}
function renderUI(){
  document.getElementById("wave-status").textContent = currentKey + " · " + activeVoices.size + (lang==="ru"?" гол.":" vox");
  document.getElementById("mix-count").textContent = activeVoices.size + (lang==="ru"?" активных":" active");
  document.getElementById("btn-all-tab").style.display = currentMode==="spec" ? "inline-block" : "none";
  var grid = document.getElementById("bubbles-grid"); grid.innerHTML = "";
  var list = [];
  if(currentMode==="spec") list = SPECTRA[currentKey].concat(customVoices);
  else{
    var saved = JSON.parse(localStorage.getItem("q_user_mixes") || "{}");
    var raw = BUILTIN_MIXES[currentKey] || saved[currentKey] || [];
    var ids = new Set(raw.map(function(x){ return typeof x==="string"?x:x.id; }));
    activeVoices.forEach(function(_, id){ ids.add(id); });
    list = Array.from(ids).map(function(id){ return ALL_VOICES[id]; }).filter(Boolean);
  }
  list.forEach(function(v){
    var act = activeVoices.has(v.id);
    var st = act ? activeVoices.get(v.id) : (preState[v.id] || {vol:1, pan:0, wave:"sine"});
    var b = document.createElement("div"); b.className = "bubble" + (act?" active":"");
    var del = v.isCustom ? '<span class="b-del">×</span>' : '';
    var wBtns = ['sine','triangle','sawtooth','square'].map(function(w){
      var lbl = {sine:'SIN',triangle:'TRI',sawtooth:'SAW',square:'SQR'}[w];
      return '<button class="w-btn '+(st.wave===w?'accent':'')+'" onclick="setBWave(\''+v.id+'\',\''+w+'\')">'+lbl+'</button>';
    }).join('');
    b.innerHTML = '<div class="b-hz">'+calcHz(v.hz).toFixed(2)+' Hz</div><div class="b-name">'+v.name+'</div>'+del+
      '<div class="b-ctrl" onclick="event.stopPropagation()">'+
      '<div class="b-sl"><span>VOL</span><input type="range" min="0" max="100" value="'+Math.round(st.vol*100)+'" oninput="setBVol(\''+v.id+'\',this.value)" /></div>'+
      '<div class="b-sl"><span>L</span><input type="range" min="-100" max="100" value="'+Math.round(st.pan*100)+'" oninput="setBPan(\''+v.id+'\',this.value)" /><span>R</span></div>'+
      '<div class="b-waves">'+wBtns+'</div></div>';
    b.onclick = function(e){
      if(e.target.classList.contains("b-del")){
        removeVoice(v.id); customVoices = customVoices.filter(function(x){return x.id!==v.id;});
        localStorage.setItem("q_custom_v", JSON.stringify(customVoices)); delete ALL_VOICES[v.id]; renderUI(); return;
      }
      act ? removeVoice(v.id) : addVoice(v.id, true);
    };
    grid.appendChild(b);
  });
}
function updFreqs(){
  if(!ctx) return;
  activeVoices.forEach(function(i, id){
    var v = ALL_VOICES[id];
    if(i.osc && v){
      i.osc.frequency.setTargetAtTime(calcHz(v.hz), ctx.currentTime, 0.03);
      i.shim.frequency.setTargetAtTime(calcShimHz(v.hz), ctx.currentTime, 0.03);
    }
  });
}
function setSemi(v){
  semi = Math.max(-12, Math.min(12, Number(v))); document.getElementById("s-semi").value = semi;
  var t = (semi>0?"+":"") + semi + (lang==="ru"?" пт":" st");
  document.getElementById("v-semi").textContent = t; document.getElementById("shift-sub").textContent = t;
  updFreqs(); renderUI();
}
function stepSemi(d){ setSemi(semi+d); }
function setRevShift(v){
  revShift = Math.max(-12, Math.min(24, Number(v))); document.getElementById("s-rev-shift").value = revShift;
  document.getElementById("v-rev-shift").textContent = (revShift>0?"+":"") + revShift + (lang==="ru"?" пт":" st");
  updFreqs();
}
function stepRev(d){ setRevShift(revShift+d); }
function buildSelects(){
  var sel = document.getElementById("unified-select"); sel.innerHTML = "";
  var g1 = document.createElement("optgroup"); g1.label = lang==="ru"?"— Миксы —":"— Mixes —";
  var saved = JSON.parse(localStorage.getItem("q_user_mixes") || "{}");
  var allM = Object.assign({}, BUILTIN_MIXES, saved);
  Object.keys(allM).forEach(function(k){
    var o = document.createElement("option"); o.value = "mix:"+k; o.textContent = k;
    if(currentMode==="mix" && currentKey===k) o.selected = true; g1.appendChild(o);
  });
  var g2 = document.createElement("optgroup"); g2.label = lang==="ru"?"— Спектры —":"— Spectra —";
  Object.keys(SPECTRA).forEach(function(k){
    var o = document.createElement("option"); o.value = "spec:"+k; o.textContent = k;
    if(currentMode==="spec" && currentKey===k) o.selected = true; g2.appendChild(o);
  });
  sel.appendChild(g1); sel.appendChild(g2);
  var scSel = document.getElementById("arp-scale"); scSel.innerHTML = "";
  SCALES.forEach(function(s, idx){
    var o = document.createElement("option"); o.value = idx; o.textContent = lang==="ru"?s.ru:s.en;
    if(idx===arpScaleIdx) o.selected = true; scSel.appendChild(o);
  });
}
document.getElementById("unified-select").onchange = function(e){
  var p = e.target.value.split(":"); currentMode = p[0]; currentKey = p.slice(1).join(":");
  if(currentMode==="mix") loadMix(currentKey); else renderUI();
};
document.getElementById("btn-all-tab").onclick = function(){ if(currentMode==="spec") SPECTRA[currentKey].forEach(function(v){addVoice(v.id,true);}); };
document.getElementById("btn-clear").onclick = clearAllVoices;
document.getElementById("btn-save-mix").onclick = function(){
  var n = document.getElementById("mix-name").value.trim(); if(!n || activeVoices.size===0) return;
  var saved = JSON.parse(localStorage.getItem("q_user_mixes") || "{}");
  var arr = []; activeVoices.forEach(function(i,id){ arr.push({id:id,vol:i.vol,pan:i.pan,wave:i.wave}); });
  saved[n] = arr; localStorage.setItem("q_user_mixes", JSON.stringify(saved));
  document.getElementById("mix-name").value = ""; currentMode = "mix"; currentKey = n; buildSelects(); renderUI();
};
function addCustom(){
  var raw = document.getElementById("custom-hz").value.replace(",",".").trim();
  var hz = parseFloat(raw); if(!hz || hz<1 || hz>20000) return;
  var nm = document.getElementById("custom-name").value.trim() || "Custom ✨";
  var v = {id:"c_"+Date.now(), name:nm, hz:hz, isCustom:true};
  ALL_VOICES[v.id] = v; customVoices.push(v); localStorage.setItem("q_custom_v", JSON.stringify(customVoices));
  document.getElementById("custom-hz").value = ""; document.getElementById("custom-name").value = ""; addVoice(v.id, true);
}
document.getElementById("btn-add-custom").onclick = addCustom;
document.getElementById("custom-hz").onkeydown = function(e){ if(e.key==="Enter") addCustom(); };
document.getElementById("play-toggle").onclick = function(){
  initAudio();
  if(!isPlaying){
    if(ctx.state==="suspended") ctx.resume();
    isPlaying = true; activeVoices.forEach(function(_,id){ startVoiceNode(id); }); restartArp();
    var b = document.getElementById("play-toggle"); b.textContent = lang==="ru"?"❚❚ Пауза":"❚❚ Pause"; b.classList.add("playing");
  }else{
    isPlaying = false; activeVoices.forEach(function(it){ stopVoiceNode(it); }); restartArp();
    var b = document.getElementById("play-toggle"); b.textContent = lang==="ru"?"▶ Слушать":"▶ Listen"; b.classList.remove("playing");
  }
};
document.getElementById("s-freq").oninput = function(e){
  var v = e.target.value/100; document.getElementById("v-freq").textContent = e.target.value + "%";
  if(ctx){ masterGain.gain.setTargetAtTime(v,ctx.currentTime,0.02); shimOscBus.gain.setTargetAtTime(v,ctx.currentTime,0.02); }
};
document.getElementById("arp-toggle").onclick = function(e){
  arpOn = !arpOn; e.target.textContent = arpOn ? (lang==="ru"?"Вкл":"On") : (lang==="ru"?"Выкл":"Off");
  e.target.classList.toggle("on", arpOn); initAudio(); restartArp();
};
document.getElementById("s-arp-vol").oninput = function(e){
  var pct = Number(e.target.value), curve = Math.pow(pct/100, 1.8);
  document.getElementById("v-arp-vol").textContent = pct + "%";
  if(arpGain && ctx) arpGain.gain.setTargetAtTime(curve, ctx.currentTime, 0.02); restartArp();
};
document.getElementById("arp-scale").onchange = function(e){ arpScaleIdx = Number(e.target.value); genMotif(); };
document.getElementById("s-arp-rate").oninput = function(e){ arpIdx = Number(e.target.value); restartArp(); };
document.getElementById("arp-new-motif").onclick = function(e){
  genMotif(); var b = e.target; b.classList.add("accent");
  b.textContent = lang==="ru"?"✓ Обновлено":"✓ Updated";
  setTimeout(function(){ b.classList.remove("accent"); b.textContent = I18N[lang].newMotif; }, 500);
};
document.getElementById("s-arp-rep").oninput = function(e){
  arpRep = Number(e.target.value); document.getElementById("v-arp-rep").textContent = arpRep + "%";
  if(arpRep>=100 && !arpMotif.length) genMotif();
};
document.getElementById("glide-toggle").onclick = function(e){
  glideOn = !glideOn; e.target.textContent = glideOn ? (lang==="ru"?"Вкл":"On") : (lang==="ru"?"Выкл":"Off");
  e.target.classList.toggle("on", glideOn); if(!glideOn) stopGlide();
};
document.getElementById("s-glide").oninput = function(e){ glideSec = Number(e.target.value)/1000; document.getElementById("v-glide").textContent = e.target.value + " ms"; };
function curveMs(val, min, max){ var t = val/1000; return Math.round(min + (max-min)*t*t); }
document.getElementById("s-atk").oninput = function(e){ var ms = curveMs(e.target.value,5,600); arpAtk = ms/1000; document.getElementById("v-atk").textContent = ms + " ms"; };
document.getElementById("s-dec").oninput = function(e){ var ms = curveMs(e.target.value,20,800); arpDec = ms/1000; document.getElementById("v-dec").textContent = ms + " ms"; };
document.getElementById("s-sus").oninput = function(e){ arpSus = e.target.value/100; document.getElementById("v-sus").textContent = e.target.value + "%"; };
document.getElementById("s-rel").oninput = function(e){ var ms = curveMs(e.target.value,30,2000); arpRel = ms/1000; document.getElementById("v-rel").textContent = ms + " ms"; };

function updFlt(){
  var hp = Math.round(20*Math.pow(400,document.getElementById("s-fhp").value/100));
  var lp = Math.round(60*Math.pow(333.3,document.getElementById("s-flp").value/100));
  var q = 0.7 + (document.getElementById("s-fres").value/100)*17;
  document.getElementById("v-fhp").textContent = hp + " Hz";
  document.getElementById("v-flp").textContent = lp + " Hz";
  document.getElementById("v-fres").textContent = document.getElementById("s-fres").value + "%";
  if(ctx){ fHP.frequency.setTargetAtTime(hp,ctx.currentTime,0.02); fLP.frequency.setTargetAtTime(lp,ctx.currentTime,0.02); fHP.Q.setTargetAtTime(q,ctx.currentTime,0.02); fLP.Q.setTargetAtTime(q,ctx.currentTime,0.02); updFilterBypass(); }
}
["s-fhp","s-flp","s-fres"].forEach(function(id){ document.getElementById(id).oninput = updFlt; });
document.getElementById("s-lofi").oninput = function(e){
  var v = Number(e.target.value), mix = v/100;
  document.getElementById("v-lofi").textContent = v===0 ? "0% (Bypass)" : v+"%";
  if(ctx){ setLofiBypass(v>0); if(lofiDry && lofiWet){ lofiDry.gain.setTargetAtTime(1-mix,ctx.currentTime,0.02); lofiWet.gain.setTargetAtTime(mix*0.72,ctx.currentTime,0.02); } }
};
document.getElementById("s-sr").oninput = function(e){ var t = e.target.value/100; lofiSrHz = Math.round(400+8600*t*t); document.getElementById("v-sr").textContent = lofiSrHz>=1000?(lofiSrHz/1000).toFixed(1)+" kHz":lofiSrHz+" Hz"; };
document.getElementById("s-clip").oninput = function(e){ lofiClip = Number(e.target.value); document.getElementById("v-clip").textContent = lofiClip + "%"; if(lofiShape) lofiShape.curve = makeClipCurve(lofiClip); };
document.getElementById("s-dly").oninput = function(e){ var v = Number(e.target.value); document.getElementById("v-dly").textContent = v===0?"0% (Bypass)":v+"%"; if(ctx){ setDlyBypass(v>0); dlyOut.gain.setTargetAtTime((v/100)*0.75,ctx.currentTime,0.035); } };
document.getElementById("s-dly-fb").oninput = function(e){ document.getElementById("v-dly-fb").textContent = e.target.value + "%"; if(ctx){ var fb = e.target.value/100; dlyFbL.gain.setTargetAtTime(fb,ctx.currentTime,0.02); dlyFbR.gain.setTargetAtTime(fb,ctx.currentTime,0.02); } };
document.getElementById("s-dly-t").oninput = function(e){ dlyIdx = Number(e.target.value); updDlyTime(); };
document.getElementById("dly-pp").onclick = function(e){ dlyPP = !dlyPP; e.target.textContent = (lang==="ru"?"Пинг-Понг: ":"Ping-Pong: ")+(dlyPP?(lang==="ru"?"Вкл":"On"):(lang==="ru"?"Выкл":"Off")); e.target.classList.toggle("on",dlyPP); updDlyTime(); };
document.getElementById("s-rev").oninput = function(e){ var v = Number(e.target.value); document.getElementById("v-rev").textContent = v===0?"0% (Bypass)":v+"%"; if(ctx){ setShimBypass(v>0); shimOut.gain.setTargetAtTime((v/100)*0.55,ctx.currentTime,0.035); } };
document.getElementById("s-room").oninput = function(e){ roomPct = Number(e.target.value); document.getElementById("v-room").textContent = roomPct + "%"; updRoom(); };
document.getElementById("s-dens").oninput = function(e){ densPct = Number(e.target.value); document.getElementById("v-dens").textContent = densPct + "%"; updRoom(); };
document.getElementById("s-rev-fb").oninput = function(e){ revFbPct = Number(e.target.value); document.getElementById("v-rev-fb").textContent = revFbPct + "%"; updRoom(); };
document.getElementById("s-rev-pre").oninput = function(e){ var ms = Number(e.target.value); document.getElementById("v-rev-pre").textContent = ms + " ms"; if(shimPre) shimPre.delayTime.setTargetAtTime(ms/1000,ctx.currentTime,0.02); };
document.getElementById("s-rev-shift").oninput = function(e){ setRevShift(e.target.value); };
document.getElementById("s-semi").oninput = function(e){ setSemi(e.target.value); };
document.getElementById("s-noise").oninput = function(e){ initAudio(); if(ctx.state==="suspended")ctx.resume(); document.getElementById("v-noise").textContent = e.target.value + "%"; noiseGain.gain.setTargetAtTime((e.target.value/100)*0.4,ctx.currentTime,0.02); };
document.getElementById("s-hp").oninput = function(e){ var hz = Math.round(20*Math.pow(400,e.target.value/100)); document.getElementById("v-hp").textContent = hz + " Hz"; if(noiseHP) noiseHP.frequency.setTargetAtTime(hz,ctx.currentTime,0.02); };
document.getElementById("s-lp").oninput = function(e){ var hz = Math.round(60*Math.pow(333.3,e.target.value/100)); document.getElementById("v-lp").textContent = hz + " Hz"; if(noiseLP) noiseLP.frequency.setTargetAtTime(hz,ctx.currentTime,0.02); };
document.getElementById("n-lfo-pan").onclick = function(e){ nLfoPan = !nLfoPan; e.target.classList.toggle("on",nLfoPan); initAudio(); if(nLfoPan) lfoPanDepth.connect(noisePan.pan); else { try{lfoPanDepth.disconnect(noisePan.pan);}catch(x){} noisePan.pan.value = 0; } };
document.getElementById("n-lfo-amp").onclick = function(e){ nLfoAmp = !nLfoAmp; e.target.classList.toggle("on",nLfoAmp); initAudio(); if(nLfoAmp) lfoAmpDepth.connect(noiseAmp.gain); else { try{lfoAmpDepth.disconnect(noiseAmp.gain);}catch(x){} noiseAmp.gain.value = 1; } };
function setupDivs(boxId, isArp){
  var box = document.getElementById(boxId); box.innerHTML = "";
  [{l:"1/1",v:1},{l:"T",v:2/3},{l:"D",v:1.5}].forEach(function(d){
    var b = document.createElement("button"); b.className = "chip" + ((isArp?arpDiv:dlyDiv)===d.v?" on":""); b.textContent = d.l;
    b.onclick = function(){ if(isArp){arpDiv=d.v;restartArp();}else{dlyDiv=d.v;updDlyTime();} setupDivs(boxId,isArp); };
    box.appendChild(b);
  });
}
setupDivs("arp-div-chips", true); setupDivs("dly-div-chips", false);
[1,2,3].forEach(function(o){
  var b = document.createElement("button"); b.className = "chip" + (arpOct===o?" on":""); b.textContent = o + " Oct";
  b.onclick = function(){ arpOct = o; document.querySelectorAll("#arp-oct-chips .chip").forEach(function(x){x.classList.remove("on");}); b.classList.add("on"); genMotif(); };
  document.getElementById("arp-oct-chips").appendChild(b);
});
function setupLFO(hzId, dId, lblId, chipsId, isPan){
  var hzEl = document.getElementById(hzId), dEl = document.getElementById(dId), box = document.getElementById(chipsId);
  var upd = function(){
    var hz = Number(hzEl.value), d = Number(dEl.value); document.getElementById(lblId).textContent = hz.toFixed(2) + " Hz · " + d + "%";
    if(isPan && panTimer){ clearInterval(panTimer); panTimer = null; } if(!isPan && ampTimer){ clearInterval(ampTimer); ampTimer = null; }
    if(!ctx) return; var mode = isPan ? panMode : ampMode;
    if(mode==="sin"){
      if(isPan){ lfoPanOsc.frequency.setTargetAtTime(hz,ctx.currentTime,0.02); lfoPanDepth.gain.setTargetAtTime(d/100,ctx.currentTime,0.02); }
      else{ lfoAmpOsc.frequency.setTargetAtTime(hz,ctx.currentTime,0.02); lfoAmpDepth.gain.setTargetAtTime((d/100)*0.45,ctx.currentTime,0.02); }
    }else{
      if(isPan){ lfoPanDepth.gain.setTargetAtTime(0,ctx.currentTime,0.01); if(d>0) panTimer = setInterval(function(){lfoPanNode.pan.setTargetAtTime((Math.random()*2-1)*(d/100),ctx.currentTime,0.005);}, 1000/hz); }
      else{ lfoAmpDepth.gain.setTargetAtTime(0,ctx.currentTime,0.01); if(d>0) ampTimer = setInterval(function(){lfoAmpGain.gain.setTargetAtTime(1-(Math.random()*(d/100)*0.8),ctx.currentTime,0.005);}, 1000/hz); }
    }
  };
  hzEl.oninput = upd; dEl.oninput = upd;
  var sinB = document.getElementById(isPan?"pan-m-sin":"amp-m-sin"), rndB = document.getElementById(isPan?"pan-m-rnd":"amp-m-rnd");
  sinB.onclick = function(){ if(isPan)panMode="sin";else ampMode="sin"; sinB.classList.add("on"); rndB.classList.remove("on"); upd(); };
  rndB.onclick = function(){ if(isPan)panMode="rnd";else ampMode="rnd"; rndB.classList.add("on"); sinB.classList.remove("on"); upd(); };
  box.innerHTML = "";
  LFO_PRESETS.forEach(function(p){ var c = document.createElement("button"); c.className = "chip"; c.textContent = lang==="ru"?p.ru:p.en; c.onclick = function(){ hzEl.value = p.hz; if(Number(dEl.value)===0)dEl.value=50; upd(); }; box.appendChild(c); });
}
var I18N = {
  ru:{wave:"Волна",osc:"Осцилляторы",oscSub:"Миксы и спектры",addAll:"+ Вся вкладка",clear:"Очистить всё",save:"Сохранить",add:"+ Добавить",mixer:"Микшер",freqs:"Частоты",arp:"Арпеджиатор",arpMix:"Громкость микса",arpRate:"Скорость (ноты)",newMotif:"Новый мотив",arpRep:"Повторы (100% = луп)",glide:"Питч Глайд (бенд)",glideT:"Время глайда",atk:"Атака (Attack)",dec:"Спад (Decay)",sus:"Удержание (Sustain)",rel:"Затухание (Release)",flt:"Фильтр (перед эффектами)",hp:"Низ (срез)",lp:"Верх (срез)",res:"Резонанс",clip:"Клиппинг",dly:"Дилей",dlyFb:"Фидбек",dlyTime:"Время (ноты)",rev:"Реверберация",room:"Размер комнаты",dens:"Плотность (Density)",preDly:"Предзадержка (Pre-Delay)",revShift:"Сдвиг отражений (тап = +12)",noise:"Шум",lfoPan:"Качание (LFO панорамы)",lfoAmp:"Дыхание (LFO громкости)",shift:"Смещение",trans:"Транспозиция аккорда (тап = 0)"},
  en:{wave:"Wave",osc:"Oscillators",oscSub:"Mixes & Spectra",addAll:"+ Add Tab",clear:"Clear All",save:"Save",add:"+ Add",mixer:"Mixer",freqs:"Frequencies",arp:"Arpeggiator",arpMix:"Arp Mix Level",arpRate:"Rate (Notes)",newMotif:"New Motif",arpRep:"Repeats (100% = Loop)",glide:"Pitch Glide (Bend)",glideT:"Glide Time",atk:"Attack",dec:"Decay",sus:"Sustain",rel:"Release",flt:"Filter (Pre-FX)",hp:"Low Cut (HP)",lp:"High Cut (LP)",res:"Resonance",clip:"Clipping",dly:"Delay",dlyFb:"Feedback",dlyTime:"Time (Notes)",rev:"Reverb",room:"Room Size",dens:"Density",preDly:"Pre-Delay",revShift:"Reflection Shift (tap = +12)",noise:"Noise",lfoPan:"Pan Sway (LFO)",lfoAmp:"Amp Breath (LFO)",shift:"Shift",trans:"Chord Transpose (tap = 0)"}
};
function applyLang(){
  var ru = (lang === "ru");
  document.querySelectorAll("[data-i18n]").forEach(function(el){ var k = el.getAttribute("data-i18n"); if(I18N[lang][k]) el.textContent = I18N[lang][k]; });
  document.getElementById("play-toggle").textContent = isPlaying ? (ru?"❚❚ Пауза":"❚❚ Pause") : (ru?"▶ Слушать":"▶ Listen");
  document.getElementById("arp-toggle").textContent = arpOn ? (ru?"Вкл":"On") : (ru?"Выкл":"Off");
  document.getElementById("glide-toggle").textContent = glideOn ? (ru?"Вкл":"On") : (ru?"Выкл":"Off");
  document.getElementById("dly-pp").textContent = (ru?"Пинг-Понг: ":"Ping-Pong: ") + (dlyPP?(ru?"Вкл":"On"):(ru?"Выкл":"Off"));
  document.getElementById("n-lfo-pan").textContent = ru ? "LFO Панорама" : "LFO Pan";
  document.getElementById("n-lfo-amp").textContent = ru ? "LFO Громкость" : "LFO Amp";
  ["pan-m-sin","amp-m-sin"].forEach(function(id){ document.getElementById(id).textContent = ru ? "Синус" : "Sine"; });
  ["pan-m-rnd","amp-m-rnd"].forEach(function(id){ document.getElementById(id).textContent = ru ? "Рандом Square" : "Random Square"; });
  document.getElementById("mix-name").placeholder = ru ? "Имя микса..." : "Mix name...";
  document.getElementById("custom-hz").placeholder = ru ? "Частота (Гц), напр. 67" : "Freq (Hz), e.g. 67";
  document.getElementById("custom-name").placeholder = ru ? "Название" : "Name";
  buildSelects(); setupLFO("s-lfo-pan-hz","s-lfo-pan-d","v-lfo-pan","chips-lfo-pan",true); setupLFO("s-lfo-amp-hz","s-lfo-amp-d","v-lfo-amp","chips-lfo-amp",false);
  setSemi(semi); setRevShift(revShift); renderUI();
}
document.getElementById("lang-toggle").onclick = function(){ lang = lang==="ru"?"en":"ru"; applyLang(); };
var ecoOn = false;
document.getElementById("eco-toggle").onclick = function(e){ ecoOn = !ecoOn; document.body.classList.toggle("eco",ecoOn); e.target.classList.toggle("on",ecoOn); if(!ecoOn) requestAnimationFrame(drawScope); };

var cvs = document.getElementById("scope"), g = cvs.getContext("2d"), lastFrame = 0;
function drawScope(ts){
  if(ecoOn) return;
  requestAnimationFrame(drawScope);
  if(ts - lastFrame < 28) return;
  lastFrame = ts;
  if(cvs.width!==cvs.clientWidth || cvs.height!==cvs.clientHeight){ cvs.width=cvs.clientWidth; cvs.height=cvs.clientHeight; }
  var w = cvs.width, h = cvs.height; g.clearRect(0,0,w,h);
  g.strokeStyle = "rgba(163,230,53,0.12)"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0,h/2); g.lineTo(w,h/2); g.moveTo(w/2,0); g.lineTo(w/2,h); g.stroke();
  var grad = g.createLinearGradient(0,0,w,0);
  grad.addColorStop(0,"#16a34a"); grad.addColorStop(0.5,"#a3e635"); grad.addColorStop(1,"#d9f99d");
  g.beginPath();
  if(analyser && (isPlaying || Number(document.getElementById("s-noise").value)>0)){
    var arr = new Uint8Array(analyser.frequencyBinCount); analyser.getByteTimeDomainData(arr);
    for(var i=0; i<arr.length; i+=2){ var x = (i/arr.length)*w, y = (arr[i]/128)*(h/2); i===0?g.moveTo(x,y):g.lineTo(x,y); }
  }else{ g.moveTo(0,h/2); g.lineTo(w,h/2); }
  g.strokeStyle = "rgba(163,230,53,0.28)"; g.lineWidth = 6; g.stroke();
  g.strokeStyle = grad; g.lineWidth = 2.4; g.stroke();
}
applyLang(); loadMix("Музыка сфер 1"); updDlyTime(); restartArp(); requestAnimationFrame(drawScope);
