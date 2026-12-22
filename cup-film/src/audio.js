// The BGM is the film's master clock.
import mp3 from '../assets/bgm.mp3';
import meta from '../assets/bgm.json';
export class Track {
  constructor() { this.muted = false; this.src = null; }
  async load() {
    if (!mp3) return;
    const bin = atob(mp3.slice(mp3.indexOf(',') + 1)), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC({ latencyHint: 'playback' }); this.buf = await new Promise((ok, no) => { const p = this.ctx.decodeAudioData(u8.buffer, ok, no); p?.catch?.(no); }); } catch { this.buf = null; return; }
    // decoders disagree about encoder padding, so locate the known first transient and measure from there
    const a = this.buf.getChannelData(0), b = this.buf.numberOfChannels > 1 ? this.buf.getChannelData(1) : a, sr = this.buf.sampleRate; let i = 0; while (i < a.length && Math.abs(a[i] + b[i]) * .5 <= .1) i++;
    const d = i / sr - meta.onset; this.pad = Math.abs(d) < .2 ? d : 0;
    this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination);
  }
  async unlock() { if (!this.ctx) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; await Promise.race([this.ctx.resume(), new Promise(r => setTimeout(r, 400))]); } catch { } }
  start(t) {
    this.kill(); if (!this.buf || this.ctx.state !== 'running') return; const c = this.ctx, at = c.currentTime + .05, off = t + this.pad; if (off >= this.buf.duration - .02) return;
    const s = this.src = c.createBufferSource(); s.buffer = this.buf; this.g = c.createGain(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; s.connect(this.lp); this.lp.connect(this.g); this.g.connect(this.out);
    this.g.gain.setValueAtTime(t < .02 ? 1 : 0, at); if (t >= .02) this.g.gain.linearRampToValueAtTime(1, at + .05); s.start(at, Math.max(0, off)); this.at = at; this.from = t;
  }
  // film time according to what is audible right now, or null when there is no running sound
  time() { if (!this.src || this.ctx.state !== 'running') return null; const lat = Math.min(.3, this.ctx.outputLatency || this.ctx.baseLatency || 0); return this.from + Math.max(0, this.ctx.currentTime - lat - this.at); }
  // tape-stop: pitch, brightness and level sink together with the picture
  freeze(d) { const s = this.src; if (!s) return; const n = this.ctx.currentTime; s.playbackRate.setValueAtTime(1, n); s.playbackRate.linearRampToValueAtTime(.03, n + d); this.lp.frequency.setValueAtTime(12000, n); this.lp.frequency.exponentialRampToValueAtTime(180, n + d); this.g.gain.cancelScheduledValues(n); this.g.gain.setValueAtTime(1, n); this.g.gain.linearRampToValueAtTime(0, n + d * 1.05); s.stop(n + d * 1.1); this.src = null; }
  kill() { try { this.src?.stop(); } catch { } this.src = null; }
  mute(m) { this.muted = m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .02); }
}
