(function(){
  var _origFinish = finishInitAudio;
  finishInitAudio = function(){
    if(lofiNode){ try{ lofiNode.disconnect(); lofiNode.onaudioprocess = null; }catch(e){} lofiNode = null; }
    _origFinish();
    if(shimDelays.length === 4){
      try{ shimDelays[2].disconnect(); shimDelays[3].disconnect(); shimFbs[2].disconnect(); shimFbs[3].disconnect(); }catch(e){}
    }
  };

  var _origLofiByp = setLofiBypass;
  setLofiBypass = function(on){
    if(on && !lofiNode && ctx){
      lofiNode = ctx.createScriptProcessor(4096, 1, 1);
      var ph = 0, lastS = 0;
      lofiNode.onaudioprocess = function(e){
        if(!lofiActive) return;
        var inp = e.inputBuffer.getChannelData(0), out = e.outputBuffer.getChannelData(0), step = lofiSrHz / ctx.sampleRate;
        for(var i=0; i<inp.length; i++){ ph += step; if(ph >= 1){ ph -= 1; lastS = inp[i]; } out[i] = lastS; }
      };
      lofiShape.connect(lofiNode); lofiNode.connect(lofiOut);
    }
    _origLofiByp(on);
  };

  var lastFrame = 0;
  drawScope = function(ts){
    if(ecoOn) return;
    requestAnimationFrame(drawScope);
    if(ts - lastFrame < 28) return;
    lastFrame = ts;
    if(cvs.width !== cvs.clientWidth || cvs.height !== cvs.clientHeight){ cvs.width = cvs.clientWidth; cvs.height = cvs.clientHeight; }
    var w = cvs.width, h = cvs.height; g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(239,68,68,0.14)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h/2); g.lineTo(w, h/2); g.stroke();
    g.beginPath();
    if(analyser && (isPlaying || Number(document.getElementById("s-noise").value) > 0)){
      var arr = new Uint8Array(analyser.frequencyBinCount); analyser.getByteTimeDomainData(arr);
      for(var i=0; i<arr.length; i+=2){ var x = (i/arr.length)*w, y = (arr[i]/128)*(h/2); i===0 ? g.moveTo(x,y) : g.lineTo(x,y); }
    } else { g.moveTo(0, h/2); g.lineTo(w, h/2); }
    g.strokeStyle = "rgba(239,68,68,0.28)"; g.lineWidth = 6; g.stroke();
    g.strokeStyle = "#ef4444"; g.lineWidth = 2.2; g.stroke();
  };
})();

(function(){
  var _prevFinish = finishInitAudio;
  finishInitAudio = function(){
    _prevFinish();
    if(ctx && lfoPanNode){
      var limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.0;
      limiter.knee.value = 3.0;
      limiter.ratio.value = 20.0;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;

      var hpClean = ctx.createBiquadFilter();
      hpClean.type = "highpass";
      hpClean.frequency.value = 45;

      try{ lfoPanNode.disconnect(); }catch(e){}
      lfoPanNode.connect(limiter);
      limiter.connect(ctx.destination);
      limiter.connect(analyser);

      if(shimPre){
        try{ shimIn.disconnect(shimPre); }catch(e){}
        shimIn.connect(hpClean);
        hpClean.connect(shimPre);
      }

      var _prevShimByp = setShimBypass;
      setShimBypass = function(on){
        _prevShimByp(on);
        if(shimActive){
          try{ shimOut.disconnect(); }catch(e){}
          shimOut.connect(limiter);
        }
      };
    }
  };

  var _prevRoom = updRoom;
  updRoom = function(){
    _prevRoom();
    if(ctx && shimAp){
      var d = densPct / 100;
      shimAp.forEach(function(a){ a.Q.setTargetAtTime(0.7 + d * 2.5, ctx.currentTime, 0.03); });
    }
  };
})();

(function(){
  var _prevArp = playArpNote;
  playArpNote = function(){
    var _origConn = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(dest){
      if(dest === shimIn && this !== arpGain && this !== postFxBus && this !== dlyOut && this !== shimOscBus){
        return this;
      }
      return _origConn.apply(this, arguments);
    };
    try{ _prevArp(); } finally { AudioNode.prototype.connect = _origConn; }
  };

  document.getElementById("s-arp-vol").oninput = function(e){
    var pct = Number(e.target.value), curve = Math.pow(pct / 100, 1.8);
    document.getElementById("v-arp-vol").textContent = pct + "%";
    if(arpGain && ctx) arpGain.gain.setTargetAtTime(curve, ctx.currentTime, 0.02);
    restartArp();
  };
})();
