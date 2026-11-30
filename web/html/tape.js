// Frippertronics tape loop: two reel-to-reel machines side by side, Web Audio graph.
// The record head of machine 1 writes the input onto tape. The tape travels `len` cm to the playback
// head of machine 2, so every repeat arrives len / speed seconds later. Machine 2's output goes to the
// speakers and back into machine 1, where it is recorded again together with any new input.
// Each pass through the loop loses `deg` of its level, gets darker (head and tape HF loss, worse at low
// speed), picks up a little hiss and wow, and is softly saturated so stacked layers never run away.
(function(){
const SPEEDS={4.76:5200,9.53:9500,19.05:15000,38.1:19000};   // cm/s (1⅞, 3¾, 7½, 15 ips) → HF corner, Hz
const MAXDELAY=179;                                          // Web Audio's ceiling for a DelayNode

function tapeDelay(len,speed){return Math.min(MAXDELAY-1,Math.max(0.05,len/speed));}

function makeTape(ctx,dest){
  const input=ctx.createGain();                 // machine 1 record input
  const sum=ctx.createGain();                   // record head: new input + what comes back from machine 2
  const delay=ctx.createDelay(MAXDELAY);        // the stretch of tape between the two machines
  const out=ctx.createGain();                   // machine 2 playback to the speakers
  const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.Q.value=0.5;
  const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=30;hp.Q.value=0.5;
  const sat=ctx.createWaveShaper();             // tape saturation, unity gain at low level
  const curve=new Float32Array(2048);for(let i=0;i<curve.length;i++){const x=(i/(curve.length-1))*2-1;curve[i]=Math.tanh(x*1.5)/1.5;}
  sat.curve=curve;sat.oversample='2x';
  const fb=ctx.createGain();                    // machine 2 volume back into machine 1 = number of repeats
  // hiss: looped white noise, added on every pass
  const nb=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  const noise=ctx.createBufferSource();noise.buffer=nb;noise.loop=true;
  const nlp=ctx.createBiquadFilter();nlp.type='bandpass';nlp.frequency.value=6000;nlp.Q.value=0.4;
  const hiss=ctx.createGain();hiss.gain.value=0;
  // wow: slow wobble of the tape path length
  const wow=ctx.createOscillator();wow.frequency.value=0.55;const wowAmt=ctx.createGain();wowAmt.gain.value=0;

  input.connect(dest);                          // you hear what you play while it is being recorded
  input.connect(sum);sum.connect(delay);delay.connect(out);out.connect(dest);
  delay.connect(hp);hp.connect(lp);lp.connect(sat);sat.connect(fb);fb.connect(sum);
  noise.connect(nlp);nlp.connect(hiss);hiss.connect(sum);
  wow.connect(wowAmt);wowAmt.connect(delay.delayTime);
  noise.start();wow.start();

  let first=true;
  function set({len,speed,deg}){
    const t=ctx.currentTime,d=tapeDelay(len,speed),keep=1-deg;
    // a running tape glides to the new length, so the loop bends in pitch the way a tape loop does
    if(first){delay.delayTime.value=d;first=false;}else delay.delayTime.setTargetAtTime(d,t,0.25);
    fb.gain.setTargetAtTime(keep,t,0.03);
    const base=SPEEDS[speed]||15000;
    lp.frequency.setTargetAtTime(Math.max(900,base*Math.pow(1-deg,1.5)),t,0.03);
    hiss.gain.setTargetAtTime(0.0006+0.004*deg,t,0.05);
    wowAmt.gain.setTargetAtTime(Math.min(d*0.4,0.0004+0.003*deg)*0.5,t,0.05);
    return d;}
  function dispose(fade=0.08){const t=ctx.currentTime;out.gain.setTargetAtTime(0,t,fade/3);fb.gain.setTargetAtTime(0,t,fade/3);
    setTimeout(()=>{try{noise.stop();wow.stop();}catch(_){}input.disconnect(dest);for(const n of [sum,delay,out,hp,lp,sat,fb,noise,nlp,hiss,wow,wowAmt])n.disconnect();},fade*1000+200);}
  return {input,set,dispose};}

self.Tape={makeTape,tapeDelay,SPEEDS};
})();
