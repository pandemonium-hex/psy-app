var arpWave = "hybrid", peakWave = null;
function getPeakWave(){
  if(peakWave || !ctx) return peakWave;
  var n = 32, real = new Float32Array(n), imag = new Float32Array(n), duty = 0.18;
  for(var k=1; k<n; k++){
    real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  }
  peakWave = ctx.createPeriodicWave(real, imag);
  return peakWave;
}
function applyArpWave(o1, o2, g2){
  if(arpWave === "hybrid"){
    o1.type = "sine"; o2.type = "triangle"; g2.gain.value = 0.18;
  } else if(arpWave === "sine"){
    o1.type = "sine"; o2.type = "sine"; g2.gain.value = 0.0001;
  } else if(arpWave === "square"){
    o1.type = "square"; o2.type = "sine"; g2.gain.value = 0.0001;
  } else if(arpWave === "sawtooth"){
    o1.type = "sawtooth"; o2.type = "sine"; g2.gain.value = 0.0001;
  } else if(arpWave === "peak"){
    var pw = getPeakWave();
    if(pw) o1.setPeriodicWave(pw); else o1.type = "square";
    o2.type = "sine"; g2.gain.value = 0.0001;
  }
}
(function(){
  var row = document.createElement("div");
  row.className = "chips";
  var modes = [
    {id:"hybrid", l:"HYBRID"},
    {id:"sine", l:"SIN"},
    {id:"square", l:"SQR"},
    {id:"peak", l:"PEAK SQR"},
    {id:"sawtooth", l:"SAW"}
  ];
  modes.forEach(function(m){
    var b = document.createElement("button");
    b.className = "chip" + (m.id==="hybrid" ? " on" : "");
    b.textContent = m.l;
    b.onclick = function(){
      arpWave = m.id;
      row.querySelectorAll(".chip").forEach(function(x){ x.classList.remove("on"); });
      b.classList.add("on");
      if(gActive && gO1 && gO2){
        var dummyG2 = { gain: { value: 0 } };
        applyArpWave(gO1, gO2, dummyG2);
      }
    };
    row.appendChild(b);
  });
  var scEl = document.getElementById("arp-scale");
  scEl.parentNode.insertBefore(row, scEl.nextSibling);

  var _prevArp = playArpNote;
  playArpNote = function(){
    var _origConn = AudioNode.prototype.connect;
    var oscs = [], gains = [], flt = null;
    AudioNode.prototype.connect = function(dest){
      if(this instanceof OscillatorNode && oscs.indexOf(this)===-1) oscs.push(this);
      if(this instanceof GainNode && gains.indexOf(this)===-1) gains.push(this);
      if(dest === arpGain && this instanceof StereoPannerNode && oscs.length >= 2 && gains.length >= 2){
        applyArpWave(oscs[0], oscs[1], gains[1]);
        if(arpWave === "square" || arpWave === "sawtooth" || arpWave === "peak"){
          flt = ctx.createBiquadFilter(); flt.type = "lowpass"; flt.frequency.value = 2400;
          _origConn.call(this, flt);
          return _origConn.call(flt, dest);
        }
      }
      return _origConn.apply(this, arguments);
    };
    try{ _prevArp(); } finally { AudioNode.prototype.connect = _origConn; }
  };
})();

(function(){
  var _cleanArp = playArpNote;
  playArpNote = function(){
    var createdFilters = [];
    var _origCreate = ctx ? ctx.createBiquadFilter.bind(ctx) : null;
    if(_origCreate){
      ctx.createBiquadFilter = function(){
        var f = _origCreate();
        createdFilters.push(f);
        return f;
      };
    }
    try{ _cleanArp(); } finally {
      if(_origCreate) ctx.createBiquadFilter = _origCreate;
      if(createdFilters.length){
        var ttl = (arpAtk + arpDec + noteSec(arpIdx, arpDiv) + arpRel + 0.3) * 1000;
        setTimeout(function(){
          createdFilters.forEach(function(f){ try{ f.disconnect(); }catch(e){} });
        }, ttl);
      }
    }
  };
})();
