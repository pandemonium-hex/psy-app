(function(){
  var recDest = null, recorder = null, chunks = [];
  var recTimer = null, recSec = 0, isRec = false, pendingBlob = null;

  var _prevFinish = finishInitAudio;
  finishInitAudio = function(){
    _prevFinish();
    if(ctx && !recDest){
      recDest = ctx.createMediaStreamDestination();
      lfoPanNode.connect(recDest);
      if(shimOut) shimOut.connect(recDest);
      if(noisePan) noisePan.connect(recDest);
    }
  };

  var btn = document.createElement("button");
  btn.id = "rec-toggle";
  btn.className = "play-pill";
  btn.style.cssText = "background:rgba(239,68,68,0.16);border:1px solid rgba(239,68,68,0.55);color:#fca5a5;box-shadow:none;padding:7px 13px;";
  btn.textContent = "● REC";
  var playBtn = document.getElementById("play-toggle");
  playBtn.parentNode.insertBefore(btn, playBtn);
  var modal = document.createElement("div");
  modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.8);z-index:9999;align-items:center;justify-content:center;padding:16px;";
  modal.innerHTML = '<div style="background:#0c1710;border:1px solid #a3e635;border-radius:16px;padding:16px;width:100%;max-width:420px;display:flex;flex-direction:column;gap:10px;">' +
    '<div style="font-weight:700;color:#bef264;font-size:1rem;" id="rec-m-title">Save Recording</div>' +
    '<input type="text" id="rec-fname" placeholder="File name..." />' +
    '<div style="font-size:0.78rem;color:#86efac;" id="rec-m-dir">Folder path:</div>' +
    '<div class="row" id="rec-dir-presets">' +
      '<button class="chip" data-p="Download">Download</button>' +
      '<button class="chip" data-p="Music">Music</button>' +
      '<button class="chip" data-p="Download/AlienFruit">Download/AlienFruit</button>' +
      '<button class="chip" data-p="Documents">Documents</button>' +
    '</div>' +
    '<input type="text" id="rec-folder" value="Download" placeholder="e.g. Music/Jams" />' +
    '<div class="row" style="justify-content:flex-end;margin-top:4px;">' +
      '<button class="soft" id="rec-cancel">Cancel</button>' +
      '<button class="accent" id="rec-save">Save</button>' +
    '</div></div>';
  document.body.appendChild(modal);

  document.getElementById("rec-folder").value = localStorage.getItem("af_rec_dir") || "Download";
  document.querySelectorAll("#rec-dir-presets .chip").forEach(function(c){
    c.onclick = function(){ document.getElementById("rec-folder").value = c.getAttribute("data-p"); };
  });
  document.getElementById("rec-cancel").onclick = function(){ modal.style.display = "none"; pendingBlob = null; };
  function writeToAndroid(blob, folder, fname){
    var clean = folder.replace(/^\/+|\/+$/g, "") || "Download";
    localStorage.setItem("af_rec_dir", clean);
    var fullPath = clean + "/" + fname;
    var reader = new FileReader();
    reader.onloadend = function(){
      var b64 = reader.result.split(",")[1];
      var Cap = window.Capacitor;
      if(Cap && Cap.Plugins && Cap.Plugins.Filesystem){
        Cap.Plugins.Filesystem.writeFile({
          path: fullPath, data: b64, directory: "EXTERNAL_STORAGE", recursive: true
        }).then(function(){ alert("✓ Saved: /sdcard/" + fullPath); })
          .catch(function(err){ alert("Save error: " + JSON.stringify(err)); });
      } else {
        var url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = fname; a.click();
      }
    };
    reader.readAsDataURL(blob);
  }

  document.getElementById("rec-save").onclick = function(){
    if(!pendingBlob) return;
    var raw = document.getElementById("rec-fname").value.trim() || ("AlienFruit_" + Date.now());
    if(!/\.webm$/i.test(raw)) raw += ".webm";
    var folder = document.getElementById("rec-folder").value.trim() || "Download";
    modal.style.display = "none";
    writeToAndroid(pendingBlob, folder, raw);
    pendingBlob = null;
  };

  function fmtTime(s){ var m = Math.floor(s/60), sc = s%60; return (m<10?"0":"")+m+":"+(sc<10?"0":"")+sc; }

  btn.onclick = function(){
    if(!isRec){
      if(!isPlaying) playBtn.click(); else initAudio();
      chunks = []; recSec = 0;
      var mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      recorder = new MediaRecorder(recDest.stream, { mimeType: mime, audioBitsPerSecond: 256000 });
      recorder.ondataavailable = function(e){ if(e.data && e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = function(){
        pendingBlob = new Blob(chunks, { type: mime });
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
      btn.style.background = "rgba(239,68,68,0.16)"; btn.style.color = "#fca5a5"; btn.textContent = "● REC";
    }
  };
})();
