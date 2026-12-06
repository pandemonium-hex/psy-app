(function(){
  var recDest = null, recorder = null, chunks = [], recTimer = null, recSec = 0, isRec = false;

  var _prevFinish = finishInitAudio;
  finishInitAudio = function(){
    _prevFinish();
    if(ctx && !recDest){
      recDest = ctx.createMediaStreamDestination();
      var _origConn = AudioNode.prototype.connect;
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

  function fmtTime(s){
    var m = Math.floor(s/60), sc = s%60;
    return (m<10?"0":"")+m+":"+(sc<10?"0":"")+sc;
  }

  btn.onclick = function(){
    if(!isRec){
      if(!isPlaying) playBtn.click();
      else initAudio();
      chunks = []; recSec = 0;
      var mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      recorder = new MediaRecorder(recDest.stream, { mimeType: mime, audioBitsPerSecond: 256000 });
      recorder.ondataavailable = function(e){ if(e.data && e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = function(){
        var blob = new Blob(chunks, { type: mime });
        var fname = "AlienFruit_" + new Date().toISOString().slice(0,16).replace(/[:T]/g,"-") + ".webm";
        var file = new File([blob], fname, { type: mime });
        if(navigator.canShare && navigator.canShare({ files: [file] })){
          navigator.share({ files: [file], title: fname }).catch(function(){});
        } else {
          var url = URL.createObjectURL(blob), a = document.createElement("a");
          a.href = url; a.download = fname; a.click();
          setTimeout(function(){ URL.revokeObjectURL(url); }, 5000);
        }
      };
      recorder.start(1000);
      isRec = true;
      btn.style.background = "#ef4444"; btn.style.color = "#fff";
      btn.textContent = "■ 00:00";
      recTimer = setInterval(function(){ recSec++; btn.textContent = "■ " + fmtTime(recSec); }, 1000);
    } else {
      isRec = false;
      clearInterval(recTimer);
      if(recorder && recorder.state !== "inactive") recorder.stop();
      btn.style.background = "rgba(239,68,68,0.16)"; btn.style.color = "#fca5a5";
      btn.textContent = "● REC";
    }
  };
})();
