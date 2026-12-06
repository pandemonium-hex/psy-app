var ALL_VOICES = {};
Object.keys(SPECTRA).forEach(function(k){
  SPECTRA[k].forEach(function(v){ ALL_VOICES[v.id] = v; });
});
var customVoices = JSON.parse(localStorage.getItem("q_custom_v") || "[]");
customVoices.forEach(function(v){ ALL_VOICES[v.id] = v; });

var ctx=null, isPlaying=false, lang="en", semi=0, revShift=12;
var currentMode="mix", currentKey="Музыка сфер 1";
var activeVoices = new Map(), preState = {};
var masterGain=null, arpGain=null, shimOscBus=null, limiter=null;
var preBus=null, fHP=null, fLP=null, postFltBus=null, fltBypass=true;
var lofiIn=null, lofiOut=null, lofiDry=null, lofiWet=null, lofiShape=null, lofiNode=null;
var lofiActive=false, lofiSrHz=9000, lofiClip=0, postFxBus=null;
var lfoAmpGain=null, lfoPanNode=null, lfoPanOsc=null, lfoPanDepth=null;
var lfoAmpOsc=null, lfoAmpDepth=null, panMode="sin", ampMode="sin";
var panTimer=null, ampTimer=null, dlyIn=null, dlyOut=null;
var dlyL=null, dlyR=null, dlyFbL=null, dlyFbR=null, dlyPanL=null, dlyPanR=null;
var dlyActive=false, dlyPP=false, dlyIdx=8, dlyDiv=1;
var shimIn=null, shimPre=null, shimOut=null, shimDelays=[], shimFbs=[], shimAp=[];
var shimActive=false, roomPct=60, densPct=75, revFbPct=65;
var noiseGain=null, noiseHP=null, noiseLP=null, noisePan=null, noiseAmp=null;
var nLfoPan=false, nLfoAmp=false, analyser=null;
var arpOn=false, arpTimer=null, arpIdx=12, arpDiv=1, arpOct=2, arpRep=35;
var arpScaleIdx=0, arpMotif=[], arpStep=0, arpLastDeg=0;
var arpAtk=0.03, arpDec=0.18, arpSus=0.55, arpRel=0.45;
var glideOn=false, glideSec=0.12, gO1=null, gO2=null, gGain=null, gPan=null, gActive=false;

function makeClipCurve(amt){
  var n=2048, c=new Float32Array(n), k=1+(amt/100)*25, d=Math.tanh(k);
  for(var i=0;i<n;i++){ var x=(i*2)/n-1; c[i]=Math.tanh(k*x)/d; }
  return c;
}
function calcHz(hz){ return hz * Math.pow(2, semi/12); }
function calcShimHz(hz){ return calcHz(hz) * Math.pow(2, revShift/12); }
function noteSec(idx, div){ return 0.5 * NOTE_BEATS[idx] * div; }
function initAudio(){
  if(ctx) return;
  var AC = window.AudioContext || window.webkitAudioContext; ctx = new AC();
  analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
  limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2.0; limiter.knee.value = 3.0;
  limiter.ratio.value = 20.0; limiter.attack.value = 0.002; limiter.release.value = 0.12;
  limiter.connect(ctx.destination); limiter.connect(analyser);

  masterGain = ctx.createGain(); masterGain.gain.value = 0.8;
  arpGain = ctx.createGain(); arpGain.gain.value = Math.pow(0.7, 1.8);
  shimOscBus = ctx.createGain(); shimOscBus.gain.value = 0.8;
  preBus = ctx.createGain(); postFltBus = ctx.createGain(); postFxBus = ctx.createGain();
  masterGain.connect(preBus); arpGain.connect(preBus);

  fHP = ctx.createBiquadFilter(); fHP.type="highpass"; fHP.frequency.value=20;
  fLP = ctx.createBiquadFilter(); fLP.type="lowpass"; fLP.frequency.value=20000;
  preBus.connect(postFltBus);

  lofiIn = ctx.createGain(); lofiOut = ctx.createGain();
  lofiDry = ctx.createGain(); lofiWet = ctx.createGain();
  lofiShape = ctx.createWaveShaper(); lofiShape.curve = makeClipCurve(0);
  lofiIn.connect(lofiShape);
  postFltBus.connect(postFxBus);

  lfoAmpGain = ctx.createGain(); lfoAmpGain.gain.value = 1;
  lfoPanNode = ctx.createStereoPanner(); lfoPanNode.pan.value = 0;
  postFxBus.connect(lfoAmpGain); lfoAmpGain.connect(lfoPanNode); lfoPanNode.connect(limiter);

  lfoPanOsc = ctx.createOscillator(); lfoPanOsc.frequency.value = 0.25;
  lfoPanDepth = ctx.createGain(); lfoPanDepth.gain.value = 0;
  lfoPanOsc.connect(lfoPanDepth); lfoPanDepth.connect(lfoPanNode.pan); lfoPanOsc.start();

  lfoAmpOsc = ctx.createOscillator(); lfoAmpOsc.frequency.value = 0.5;
  lfoAmpDepth = ctx.createGain(); lfoAmpDepth.gain.value = 0;
  lfoAmpOsc.connect(lfoAmpDepth); lfoAmpDepth.connect(lfoAmpGain.gain); lfoAmpOsc.start();

  dlyIn = ctx.createGain(); dlyOut = ctx.createGain(); dlyOut.gain.value = 0;
  dlyL = ctx.createDelay(30); dlyR = ctx.createDelay(30);
  dlyFbL = ctx.createGain(); dlyFbR = ctx.createGain(); dlyFbL.gain.value = 0.4; dlyFbR.gain.value = 0.4;
  dlyPanL = ctx.createStereoPanner(); dlyPanR = ctx.createStereoPanner();
  dlyIn.connect(dlyL); dlyL.connect(dlyFbL); dlyFbL.connect(dlyR); dlyR.connect(dlyFbR); dlyFbR.connect(dlyL);
  dlyL.connect(dlyPanL); dlyR.connect(dlyPanR); dlyPanL.connect(dlyOut); dlyPanR.connect(dlyOut);

  shimIn = ctx.createGain(); shimPre = ctx.createDelay(1); shimPre.delayTime.value = 0.035;
  shimOut = ctx.createGain(); shimOut.gain.value = 0.6;
  var hpClean = ctx.createBiquadFilter(); hpClean.type = "highpass"; hpClean.frequency.value = 45;
  shimIn.connect(hpClean); hpClean.connect(shimPre);
  var ap1 = ctx.createBiquadFilter(); ap1.type="allpass"; ap1.frequency.value=340;
  var ap2 = ctx.createBiquadFilter(); ap2.type="allpass"; ap2.frequency.value=980;
  shimPre.connect(ap1); ap1.connect(ap2); shimAp = [ap1, ap2];
  var baseT = [0.13, 0.21];
  for(var j=0;j<2;j++){
    var dl = ctx.createDelay(2); dl.delayTime.value = baseT[j];
    var fb = ctx.createGain(); fb.gain.value = 0.65;
    var lp = ctx.createBiquadFilter(); lp.type="lowpass"; lp.frequency.value = 2600;
    ap2.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(shimOut);
    shimDelays.push(dl); shimFbs.push(fb);
  }
  updRoom(); setShimBypass(true);

  var buf = ctx.createBuffer(1, ctx.sampleRate*3, ctx.sampleRate), dat = buf.getChannelData(0);
  for(var i=0;i<dat.length;i++) dat[i] = Math.random()*2-1;
  var nSrc = ctx.createBufferSource(); nSrc.buffer = buf; nSrc.loop = true;
  noiseHP = ctx.createBiquadFilter(); noiseHP.type="highpass"; noiseHP.frequency.value=20;
  noiseLP = ctx.createBiquadFilter(); noiseLP.type="lowpass"; noiseLP.frequency.value=1200;
  noiseGain = ctx.createGain(); noiseGain.gain.value=0;
  noiseAmp = ctx.createGain(); noiseAmp.gain.value=1;
  noisePan = ctx.createStereoPanner(); noisePan.pan.value=0;
  nSrc.connect(noiseHP); noiseHP.connect(noiseLP); noiseLP.connect(noiseGain);
  noiseGain.connect(noiseAmp); noiseAmp.connect(noisePan); noisePan.connect(limiter); nSrc.start();
}
function updFilterBypass(){
  if(!ctx)return;
  var hp=fHP.frequency.value, lp=fLP.frequency.value, q=fLP.Q.value;
  var need = (hp<=22 && lp>=19500 && q<=0.75);
  document.getElementById("v-flt-st").textContent = need ? "Bypass" : "Active";
  if(need && !fltBypass){ try{preBus.disconnect();fHP.disconnect();fLP.disconnect();}catch(e){} preBus.connect(postFltBus); fltBypass=true; }
  else if(!need && fltBypass){ try{preBus.disconnect();}catch(e){} preBus.connect(fHP); fHP.connect(fLP); fLP.connect(postFltBus); fltBypass=false; }
}
function setLofiBypass(on){
  if(!ctx)return;
  if(on && !lofiNode){
    lofiNode = ctx.createScriptProcessor(4096, 1, 1);
    var ph=0, lastS=0;
    lofiNode.onaudioprocess = function(e){
      if(!lofiActive) return;
      var inp=e.inputBuffer.getChannelData(0), out=e.outputBuffer.getChannelData(0), step=lofiSrHz/ctx.sampleRate;
      for(var i=0;i<inp.length;i++){ ph+=step; if(ph>=1){ph-=1; lastS=inp[i];} out[i]=lastS; }
    };
    lofiShape.connect(lofiNode); lofiNode.connect(lofiOut);
  }
  if(on && !lofiActive){
    try{postFltBus.disconnect();lofiOut.disconnect();lofiDry.disconnect();lofiWet.disconnect();}catch(e){}
    postFltBus.connect(lofiDry); lofiDry.connect(postFxBus);
    postFltBus.connect(lofiIn); lofiOut.connect(lofiWet); lofiWet.connect(postFxBus);
    lofiActive=true;
  }else if(!on && lofiActive){
    try{postFltBus.disconnect();lofiOut.disconnect();lofiDry.disconnect();lofiWet.disconnect();}catch(e){}
    postFltBus.connect(postFxBus); lofiActive=false;
  }
}
function setDlyBypass(on){
  if(!ctx)return;
  if(on && !dlyActive){ postFxBus.connect(dlyIn); dlyOut.connect(lfoAmpGain); if(shimActive)dlyOut.connect(shimIn); dlyActive=true; }
  else if(!on && dlyActive){ try{postFxBus.disconnect(dlyIn);dlyOut.disconnect();}catch(e){} dlyActive=false; }
}
function setShimBypass(on){
  if(!ctx)return;
  if(on && !shimActive){
    postFxBus.connect(shimIn); arpGain.connect(shimIn); shimOscBus.connect(shimIn);
    if(dlyActive)dlyOut.connect(shimIn);
    shimOut.connect(limiter); shimActive=true;
  }else if(!on && shimActive){
    try{postFxBus.disconnect(shimIn);}catch(e){}
    try{arpGain.disconnect(shimIn);}catch(e){}
    try{shimOscBus.disconnect(shimIn);}catch(e){}
    try{if(dlyActive)dlyOut.disconnect(shimIn);}catch(e){}
    try{shimOut.disconnect();}catch(e){}
    shimActive=false;
  }
}
function updRoom(){
  if(!ctx)return;
  var k=roomPct/100, d=densPct/100, fb=(revFbPct/100)*(0.65+d*0.26);
  var baseT=[0.13,0.21];
  for(var i=0;i<2;i++){
    shimDelays[i].delayTime.setTargetAtTime(baseT[i]*(0.4+k*1.6), ctx.currentTime, 0.03);
    shimFbs[i].gain.setTargetAtTime(Math.min(0.91, fb), ctx.currentTime, 0.03);
  }
  shimAp.forEach(function(a){ a.Q.setTargetAtTime(0.7+d*2.5, ctx.currentTime, 0.03); });
}
function updDlyTime(){
  var sec=noteSec(dlyIdx,dlyDiv), tag=dlyDiv===1?"":(dlyDiv<1?" T":" D");
  document.getElementById("v-dly-t").textContent = NOTES[dlyIdx]+tag+" ("+(sec>=1?sec.toFixed(2)+" s":Math.round(sec*1000)+" ms")+")";
  if(!ctx)return;
  dlyL.delayTime.setTargetAtTime(sec,ctx.currentTime,0.03); dlyR.delayTime.setTargetAtTime(dlyPP?sec*1.5:sec,ctx.currentTime,0.03);
  dlyPanL.pan.setTargetAtTime(dlyPP?-0.85:0,ctx.currentTime,0.02); dlyPanR.pan.setTargetAtTime(dlyPP?0.85:0,ctx.currentTime,0.02);
}
function genMotif(){
  var sc=SCALES[arpScaleIdx].s, len=sc.length*arpOct, deg=0; arpMotif=[];
  for(var i=0;i<8;i++){
    if(i>0 && Math.random()<0.18 && arpMotif[i-1]!==-1){arpMotif.push(-1);continue;}
    var st=(Math.random()<0.75)?(Math.random()<0.5?1:-1):(Math.random()<0.5?2:-2);
    deg=Math.max(0,Math.min(len-1,deg+st)); arpMotif.push(deg);
  }
  arpStep=0;
}
function stopGlide(){
  if(gO1){try{gO1.stop();gO2.stop();}catch(e){} gO1=null; gO2=null; gActive=false;}
}
function restartArp(){
  if(arpTimer){clearInterval(arpTimer); arpTimer=null;}
  var sec=noteSec(arpIdx,arpDiv), tag=arpDiv===1?"":(arpDiv<1?" T":" D");
  document.getElementById("v-arp-rate").textContent = NOTES[arpIdx]+tag+" ("+(sec>=1?sec.toFixed(2)+" s":Math.round(sec*1000)+" ms")+")";
  if(arpOn && isPlaying && Number(document.getElementById("s-arp-vol").value)>0){
    playArpNote(); arpTimer=setInterval(playArpNote, sec*1000);
  }else stopGlide();
}
function playArpNote(){
  if(!ctx || !isPlaying || !arpOn || Number(document.getElementById("s-arp-vol").value)===0){ stopGlide(); return; }
  var sc=SCALES[arpScaleIdx].s, len=sc.length*arpOct, deg=0;
  if(arpRep>=100){
    if(!arpMotif.length)genMotif();
    deg=arpMotif[arpStep%arpMotif.length]; arpStep++;
  }else{
    if(Math.random()<0.16) deg=-1;
    else if(Math.random()*100<arpRep) deg=arpLastDeg;
    else{ var st=(Math.random()<0.75)?(Math.random()<0.5?1:-1):(Math.random()<0.5?2:-2); arpLastDeg=Math.max(0,Math.min(len-1,arpLastDeg+st)); deg=arpLastDeg; }
  }
  var now=ctx.currentTime, stepSec=noteSec(arpIdx,arpDiv);
  if(deg===-1){ if(gActive && gGain){ gGain.gain.cancelScheduledValues(now); gGain.gain.setTargetAtTime(0.0001,now,arpRel*0.3); } return; }
  var root=137.04, fk=activeVoices.keys().next().value;
  if(fk && ALL_VOICES[fk]) root=ALL_VOICES[fk].hz;
  var semiOff=Math.floor(deg/sc.length)*12 + sc[deg%sc.length];
  var f=calcHz(root)*Math.pow(2,semiOff/12), sf=f*Math.pow(2,revShift/12);
  if(glideOn){
    if(!gActive){
      gO1=ctx.createOscillator(); gO2=ctx.createOscillator(); gGain=ctx.createGain(); gPan=ctx.createStereoPanner();
      gO1.type="sine"; gO2.type="triangle"; gO1.frequency.value=f; gO2.frequency.value=f*2;
      var g2=ctx.createGain(); g2.gain.value=0.22; gGain.gain.value=0.0001;
      gO1.connect(gGain); gO2.connect(g2); g2.connect(gGain); gGain.connect(gPan); gPan.connect(arpGain);
      gO1.start(now); gO2.start(now); gActive=true;
    }else{
      gO1.frequency.cancelScheduledValues(now); gO2.frequency.cancelScheduledValues(now);
      gO1.frequency.setValueAtTime(gO1.frequency.value,now); gO2.frequency.setValueAtTime(gO2.frequency.value,now);
      gO1.frequency.exponentialRampToValueAtTime(f, now+glideSec); gO2.frequency.exponentialRampToValueAtTime(f*2, now+glideSec);
    }
    gPan.pan.setTargetAtTime((Math.random()-0.5)*0.6, now, 0.05);
    gGain.gain.cancelScheduledValues(now); gGain.gain.setValueAtTime(Math.max(0.001,gGain.gain.value), now);
    gGain.gain.linearRampToValueAtTime(0.28, now+arpAtk); gGain.gain.linearRampToValueAtTime(0.28*arpSus, now+arpAtk+arpDec);
  }else{
    stopGlide();
    var o1=ctx.createOscillator(), o2=ctx.createOscillator(), os=ctx.createOscillator();
    var g=ctx.createGain(), gs=ctx.createGain(), p=ctx.createStereoPanner();
    o1.type="sine"; o1.frequency.value=f; o2.type="triangle"; o2.frequency.value=f*2; os.type="sine"; os.frequency.value=sf;
    var g2=ctx.createGain(); g2.gain.value=0.22; gs.gain.value=0.35; p.pan.value=(Math.random()-0.5)*0.7;
    var hold=Math.max(0.02, stepSec*0.6);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.28, now+arpAtk);
    g.gain.linearRampToValueAtTime(Math.max(0.001,0.28*arpSus), now+arpAtk+arpDec);
    g.gain.setValueAtTime(Math.max(0.001,0.28*arpSus), now+arpAtk+arpDec+hold);
    g.gain.exponentialRampToValueAtTime(0.0001, now+arpAtk+arpDec+hold+arpRel);
    o1.connect(g); o2.connect(g2); g2.connect(g); os.connect(gs); gs.connect(g); g.connect(p); p.connect(arpGain);
    var endT=now+arpAtk+arpDec+hold+arpRel+0.05;
    o1.start(now); o2.start(now); os.start(now); o1.stop(endT); o2.stop(endT); os.stop(endT);
  }
}
function startVoiceNode(id){
  var it=activeVoices.get(id); if(!it || !ctx || it.osc) return;
  var v=ALL_VOICES[id], osc=ctx.createOscillator(), shim=ctx.createOscillator(), filt=ctx.createBiquadFilter();
  filt.type="lowpass"; filt.frequency.value = it.wave==="sawtooth"?1800:(it.wave==="square"?1500:20000);
  osc.type=it.wave; osc.frequency.value=calcHz(v.hz); shim.type="sine"; shim.frequency.value=calcShimHz(v.hz);
  var g=ctx.createGain(), sg=ctx.createGain(), panNode=ctx.createStereoPanner();
  g.gain.value=0.0001; g.gain.setTargetAtTime(0.11*it.vol, ctx.currentTime, 0.08);
  sg.gain.value=0.14*it.vol; panNode.pan.value=it.pan;
  osc.connect(filt); filt.connect(g); g.connect(panNode); panNode.connect(masterGain);
  shim.connect(sg); sg.connect(shimOscBus); osc.start(); shim.start();
  it.osc=osc; it.shim=shim; it.filt=filt; it.g=g; it.sg=sg; it.panNode=panNode;
}
function stopVoiceNode(it){
  if(!it || !it.osc) return;
  var osc=it.osc, shim=it.shim, g=it.g; it.osc=null; it.shim=null;
  if(ctx) g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
  setTimeout(function(){try{osc.stop();shim.stop();}catch(e){}}, 250);
}
