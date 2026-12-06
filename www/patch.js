(function(){
  var st = document.createElement("style");
  st.textContent = ".lang-btn.on{background:var(--lime)!important;color:#061008!important;border-color:var(--lime)!important;font-weight:700;}";
  document.head.appendChild(st);

  var _origApply = applyLang;
  applyLang = function(){
    _origApply();
    var ru = (lang === "ru");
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
    var rv = Number(document.getElementById("s-rev").value);
    document.getElementById("v-rev").textContent = rv===0 ? "0% (Bypass)" : rv+"%";
    var dv = Number(document.getElementById("s-dly").value);
    document.getElementById("v-dly").textContent = dv===0 ? "0% (Bypass)" : dv+"%";
    var lv = Number(document.getElementById("s-lofi").value);
    document.getElementById("v-lofi").textContent = lv===0 ? "0% (Bypass)" : lv+"%";
    setSemi(semi); setRevShift(revShift);
  };

  var lofiDry = null, lofiWet = null;
  setLofiBypass = function(on){
    if(!ctx) return;
    if(!lofiDry){
      lofiDry = ctx.createGain(); lofiWet = ctx.createGain();
      lofiDry.gain.value = 1; lofiWet.gain.value = 0;
    }
    if(on && !lofiActive){
      try{ postFltBus.disconnect(); lofiOut.disconnect(); lofiDry.disconnect(); lofiWet.disconnect(); }catch(e){}
      postFltBus.connect(lofiDry); lofiDry.connect(postFxBus);
      postFltBus.connect(lofiIn); lofiOut.connect(lofiWet); lofiWet.connect(postFxBus);
      lofiActive = true;
    } else if(!on && lofiActive){
      try{ postFltBus.disconnect(); lofiOut.disconnect(); lofiDry.disconnect(); lofiWet.disconnect(); }catch(e){}
      postFltBus.connect(postFxBus);
      lofiActive = false;
    }
  };

  document.getElementById("s-lofi").oninput = function(e){
    var v = Number(e.target.value), mix = v / 100;
    document.getElementById("v-lofi").textContent = v===0 ? "0% (Bypass)" : v+"%";
    if(ctx){
      setLofiBypass(v > 0);
      if(lofiDry && lofiWet){
        lofiDry.gain.setTargetAtTime(1 - mix, ctx.currentTime, 0.02);
        lofiWet.gain.setTargetAtTime(mix * 0.72, ctx.currentTime, 0.02);
      }
    }
  };
  var _origStart = startVoiceNode;
  startVoiceNode = function(id){
    _origStart(id);
    var it = activeVoices.get(id);
    if(it && it.sg && ctx){
      it.sg.gain.setTargetAtTime(0.15 * it.vol, ctx.currentTime, 0.05);
    }
  };

  var _origShimByp = setShimBypass;
  setShimBypass = function(on){
    _origShimByp(on);
    if(ctx && shimOscBus && shimIn){
      try{ shimOscBus.disconnect(shimIn); }catch(e){}
      if(on) shimOscBus.connect(shimIn);
    }
  };

  document.getElementById("s-rev").oninput = function(e){
    var v = Number(e.target.value);
    document.getElementById("v-rev").textContent = v===0 ? "0% (Bypass)" : v+"%";
    if(ctx){
      setShimBypass(v > 0);
      shimOut.gain.setTargetAtTime((v/100)*0.95, ctx.currentTime, 0.02);
    }
  };

  applyLang();
})();
