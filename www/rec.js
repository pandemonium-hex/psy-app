(function(){
  var recDest = null, recorder = null, oggChunks = [], pcmL = [], pcmR = [], pcmNode = null, muteGain = null;
  var recTimer = null, recSec = 0, isRec = false, pendingData = null, recFmt = "wav";

  var _prevInit = initAudio;
  initAudio = function(){
    _prevInit();
    if(ctx && !recDest){
      recDest = ctx.createMediaStreamDestination();
      limiter.connect(recDest);
    }
  };

  function startPcmCapture(){
    if(!ctx || pcmNode) return;
    pcmNode = ctx.createScriptProcessor(4096, 2, 2);
    muteGain = ctx.createGain(); muteGain.gain.value = 0;
    pcmNode.onaudioprocess = function(e){
      if(!isRec) return;
      pcmL.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      pcmR.push(new Float32Array(e.inputBuffer.getChannelData(1)));
    };
    limiter.connect(pcmNode);
    pcmNode.connect(muteGain);
    muteGain.connect(ctx.destination);
  }

  function stopPcmCapture(){
    if(pcmNode){
      try{ limiter.disconnect(pcmNode); pcmNode.disconnect(); muteGain.disconnect(); }catch(e){}
      pcmNode.onaudioprocess = null; pcmNode = null; muteGain = null;
    }
  }

  function encodeWAV(leftArr, rightArr, rate){
    var len = 0;
    for(var i=0; i<leftArr.length; i++) len += leftArr[i].length;
    var buf = new ArrayBuffer(44 + len * 4), view = new DataView(buf);
    function wrStr(off, s){ for(var i=0; i<s.length; i++) view.setUint8(off+i, s.charCodeAt(i)); }
    wrStr(0, "RIFF"); view.setUint32(4, 36 + len * 4, true); wrStr(8, "WAVE");
    wrStr(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 2, true); view.setUint32(24, rate, true);
    view.setUint32(28, rate * 4, true); view.setUint16(32, 4, true);
    view.setUint16(34, 16, true); wrStr(36, "data"); view.setUint32(40, len * 4, true);
    var offset = 44;
    for(var b=0; b<leftArr.length; b++){
      var l = leftArr[b], r = rightArr[b];
      for(var j=0; j<l.length; j++){
        var sL = Math.max(-1, Math.min(1, l[j]));
        var sR = Math.max(-1, Math.min(1, r[j]));
        view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7FFF, true); offset += 2;
        view.setInt16(offset, sR < 0 ? sR * 0x8000 : sR * 0x7FFF, true); offset += 2;
      }
    }
    return new Blob([buf], { type: "audio/wav" });
  }
  var btn = document.createElement("button");
  btn.id = "rec-toggle"; btn.className = "play-pill";
  btn.style.cssText = "background:rgba(239,68,68,0.18);border:1px solid rgba(239,68,68,0.6);color:#fca5a5;box-shadow:none;padding:7px 13px;";
  btn.textContent = "● REC";
  var playBtn = document.getElementById("play-toggle");
  playBtn.parentNode.insertBefore(btn, playBtn);

  var modal = document.createElement("div");
  modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.82);z-index:9999;align-items:center;justify-content:center;padding:16px;";
  modal.innerHTML = '<div style="background:#09110c;border:1px solid #a3e635;border-radius:18px 5px 18px 5px;padding:16px;width:100%;max-width:420px;display:flex;flex-direction:column;gap:10px;">' +
    '<div style="font-weight:800;color:#d9f99d;font-size:1rem;" id="rec-m-title">Save Recording</div>' +
    '<div class="row"><button class="chip on" id="fmt-wav" style="flex:1">WAV (16-bit Studio)</button><button class="chip" id="fmt-ogg" style="flex:1">OGG (Opus)</button></div>' +
    '<input type="text" id="rec-fname" placeholder="File name..." />' +
    '<div style="font-size:0.78rem;color:#86efac;" id="rec-m-dir">Folder path:</div>' +
    '<div class="row" id="rec-dir-presets"><button class="chip" data-p="Music">Music</button><button class="chip" data-p="Download">Download</button><button class="chip" data-p="Music/AlienFruit">Music/AlienFruit</button></div>' +
    '<input type="text" id="rec-folder" value="Music" />' +
    '<div class="row" style="justify-content:flex-end;margin-top:4px;"><button class="soft" id="rec-cancel">Cancel</button><button class="accent" id="rec-save">Save</button></div></div>';
  document.body.appendChild(modal);

  document.getElementById("rec-folder").value = localStorage.getItem("af_rec_dir") || "Music";
  document.querySelectorAll("#rec-dir-presets .chip").forEach(function(c){ c.onclick = function(){ document.getElementById("rec-folder").value = c.getAttribute("data-p"); }; });
  document.getElementById("fmt-wav").onclick = function(){ recFmt="wav"; this.classList.add("on"); document.getElementById("fmt-ogg").classList.remove("on"); };
  document.getElementById("fmt-ogg").onclick = function(){ recFmt="ogg"; this.classList.add("on"); document.getElementById("fmt-wav").classList.remove("on"); };
  document.getElementById("rec-cancel").onclick = function(){ modal.style.display = "none"; pendingData = null; };
  function writeToAndroid(blob, folder, fname){
    var clean = folder.replace(/^\/+|\/+$/g, "") || "Music";
    localStorage.setItem("af_rec_dir", clean);
    var fullPath = clean + "/" + fname;
    var reader = new FileReader();
    reader.onloadend = function(){
      var b64 = reader.result.split(",")[1];
      var Cap = window.Capacitor;
      if(Cap && Cap.Plugins && Cap.Plugins.Filesystem){
        Cap.Plugins.Filesystem.writeFile({ path: fullPath, data: b64, directory: "EXTERNAL_STORAGE", recursive: true })
          .then(function(){ alert("✓ Saved: /sdcard/" + fullPath); })
          .catch(function(err){ alert("Save error: " + JSON.stringify(err)); });
      }
    };
    reader.readAsDataURL(blob);
  }
  document.getElementById("rec-save").onclick = function(){
    if(!pendingData) return;
    var raw = document.getElementById("rec-fname").value.trim().replace(/\.(wav|ogg|webm)$/i, "") || ("AlienFruit_" + Date.now());
    var fname = raw + "." + recFmt;
    var folder = document.getElementById("rec-folder").value.trim() || "Music";
    var blob = (recFmt === "wav") ? encodeWAV(pendingData.l, pendingData.r, pendingData.rate) : pendingData.ogg;
    modal.style.display = "none"; writeToAndroid(blob, folder, fname); pendingData = null;
  };
  function fmtTime(s){ var m = Math.floor(s/60), sc = s%60; return (m<10?"0":"")+m+":"+(sc<10?"0":"")+sc; }
  btn.onclick = function(){
    if(!isRec){
      if(!isPlaying) playBtn.click(); else initAudio();
      oggChunks = []; pcmL = []; pcmR = []; recSec = 0; startPcmCapture();
      var mime = MediaRecorder.isTypeSupported("audio/ogg;codecs=opus") ? "audio/ogg;codecs=opus" : "";
      recorder = mime ? new MediaRecorder(recDest.stream, { mimeType: mime, audioBitsPerSecond: 256000 }) : new MediaRecorder(recDest.stream);
      recorder.ondataavailable = function(e){ if(e.data && e.data.size > 0) oggChunks.push(e.data); };
      recorder.onstop = function(){
        stopPcmCapture();
        pendingData = { l: pcmL, r: pcmR, rate: ctx.sampleRate, ogg: new Blob(oggChunks, { type: "audio/ogg" }) };
        document.getElementById("rec-fname").value = "AlienFruit_" + new Date().toISOString().slice(0,16).replace(/[:T]/g,"-");
        var ru = (lang === "ru");
        document.getElementById("rec-m-title").textContent = ru ? "Сохранить запись" : "Save Recording";
        document.getElementById("rec-m-dir").textContent = ru ? "Папка сохранения:" : "Folder path:";
        document.getElementById("rec-cancel").textContent = ru ? "Отмена" : "Cancel";
        document.getElementById("rec-save").textContent = ru ? "Сохранить" : "Save";
        modal.style.display = "flex";
      };
      recorder.start(1000); isRec = true;
      btn.style.background = "#ef4444"; btn.style.color = "#fff"; btn.textContent = "■ 00:00";
      recTimer = setInterval(function(){ recSec++; btn.textContent = "■ " + fmtTime(recSec); }, 1000);
    } else {
      isRec = false; clearInterval(recTimer);
      if(recorder && recorder.state !== "inactive") recorder.stop();
      btn.style.background = "rgba(239,68,68,0.18)"; btn.style.color = "#fca5a5"; btn.textContent = "● REC";
    }
  };
  document.addEventListener("visibilitychange", function(){
    if(ctx && postFxBus && isPlaying){
      postFxBus.gain.cancelScheduledValues(ctx.currentTime);
      postFxBus.gain.setValueAtTime(0.001, ctx.currentTime);
      postFxBus.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.04);
    }
  });
})();
