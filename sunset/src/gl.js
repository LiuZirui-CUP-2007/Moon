// ---------- 电影感黄昏：WebGL 天空、云、海面（在线条层下面，用同一个相机） ----------
const glc = document.getElementById('gl');
const GLX = (() => {
  const gl = glc && (glc.getContext('webgl2', { antialias: false, premultipliedAlpha: false, alpha: false }) || glc.getContext('webgl', { antialias: false, alpha: false }));
  if (!gl) return null;
  const VS = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const FS = `precision highp float;
uniform vec2 uRes, uOff; uniform float uK, uFF, uT, uFlare, uFade, uN, uStar, uDisc;
uniform vec3 uP, uF, uR, uU, uSun; uniform float uCr, uSr, uSunR, uSunV; uniform vec2 uSunS;
const float W = 1920., H = 1080.;
float h21(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 6; i++) { s += a * vn(p); p = m * p; a *= .5; } return s; }
// 镜头炫光：星芒、彩虹光圈、沿光轴排列的鬼影（屏幕空间，单位为设计像素）
vec3 flare(vec2 X, vec2 S, float v, float t){
  if (v < .001) return vec3(0.);
  vec2 d = X - S; float r = length(d), a = atan(d.y, d.x);
  float rays = pow(abs(cos(a * 4. + .3)), 160.) * .8 + pow(abs(cos(a * 7. - .5)), 260.) * .5;
  float streak = vn(vec2(a * 18., t * .15)) * vn(vec2(a * 41., 3.7 - t * .1));
  float star = (rays + pow(streak, 3.) * .6) * exp(-r / 170.) + exp(-r / 45.) * .5;
  vec3 c = vec3(1., .86, .66) * star * .32;
  c += vec3(1., .62, .38) * exp(-abs(d.y) / 2.5) * exp(-abs(d.x) / 420.) * .1;
  vec2 C = vec2(960., 540.), ax = C - S;
  vec2 hc = S + ax * 1.15 + vec2(40., 60.) * (1. - smoothstep(0., 300., length(ax))); float hr = length(X - hc), R0 = 360.;
  c += vec3(exp(-pow((hr - R0) / 7., 2.)), exp(-pow((hr - R0 * .975) / 7., 2.)), exp(-pow((hr - R0 * .95) / 7., 2.))) * .09;
  c += vec3(1., .8, .62) * smoothstep(R0 * 1.02, R0 * .4, hr) * smoothstep(R0 * .2, R0 * .8, hr) * .015;
  for (int i = 0; i < 6; i++) {
    float fi = float(i), k = fi == 0. ? .35 : fi == 1. ? .7 : fi == 2. ? 1.15 : fi == 3. ? 1.4 : fi == 4. ? 1.75 : 2.15;
    float rad = fi == 0. ? 26. : fi == 1. ? 60. : fi == 2. ? 18. : fi == 3. ? 95. : fi == 4. ? 40. : 130.;
    vec3 tint = fi == 1. ? vec3(.5, .8, 1.) : fi == 3. ? vec3(1., .7, .45) : fi == 5. ? vec3(.6, 1., .8) : vec3(1., .85, .7);
    float g = length(X - (S + ax * k));
    c += tint * smoothstep(rad, rad * .75, g) * (.02 + .03 * smoothstep(rad * .6, rad, g)) ;
  }
  return c * v;
}
// 夜空：两层星（密的暗星 + 稀的亮星），按 uStar 依次点亮；一条淡淡的银河
float gCl = 0.;
vec3 starL(vec3 d, float sc, float dens, float bmax, float seed){
  float u = atan(d.z, d.x), v = asin(clamp(d.y, -1., 1.));
  vec2 g = vec2(u, v) * sc, c = floor(g); float h = h21(c + seed); if (h > dens) return vec3(0.);
  vec2 ce = c + .25 + .5 * vec2(h21(c + seed + 3.1), h21(c + seed + 7.7));
  vec2 dd = (g - ce) / sc; dd.x *= cos(v); float r = length(dd) * uFF;
  float b = bmax * (.25 + .75 * pow(h21(c + seed + 5.3), 3.)), rk = h21(c + seed + 11.3) * .75 + (1. - b / bmax) * .25;
  float on = smoothstep(rk, rk + .03, uStar), tw = .75 + .25 * sin(uT * (2. + 5. * h21(c + 9.)) + h * 40.);
  float sz = .7 + 1.1 * b / bmax;
  vec3 col = mix(vec3(.75, .85, 1.), vec3(1., .9, .78), h21(c + seed + 2.2));
  return col * b * tw * on * (exp(-r * r / (sz * sz)) + .15 * exp(-r / (3. * sz)));
}
vec3 stars(vec3 d){
  vec3 c = starL(d, 120., .28, 1.1, 0.) + starL(d, 34., .35, 3.2, 17.);
  vec3 nm = normalize(vec3(.55, .42, -.72)); float bd = dot(d, nm);
  float mw = exp(-bd * bd * 30.) * smoothstep(.3, .8, fbm(vec2(atan(d.z, d.x) * 5., asin(clamp(d.y, -1., 1.)) * 9.) + 3.));
  return c + vec3(.07, .08, .14) * mw * smoothstep(.2, .9, uStar);
}
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 sky(vec3 d, vec3 s, bool clouds){
  float e = d.y, cs = max(dot(d, s), 0.);
  float hz = exp(-max(e, 0.) * 9.);
  vec3 zen = vec3(.035, .05, .17), mid = vec3(.36, .16, .34), low = vec3(1.35, .46, .16);
  vec3 c = mix(zen, mid, exp(-max(e, 0.) * 3.2));
  c = mix(c, low, hz); c = mix(c, vec3(1.5, .78, .32), pow(hz, 6.) * .5);
  float az = .5 + .5 * dot(normalize(vec2(d.x, d.z) + 1e-5), normalize(vec2(s.x, s.z) + 1e-5));
  c *= mix(.62, 1.15, az * az);
  c += vec3(1.6, .72, .30) * pow(cs, 8.) * .55 + vec3(1.9, 1.0, .45) * pow(cs, 90.) * 1.2 + vec3(1.2, .55, .25) * pow(cs, 2.) * .18 * hz;
  if (clouds && e > .004) {
    float tc = 70. / e; vec2 q = d.xz * tc * .006 + vec2(uT * .004, uT * .0015);
    float n = fbm(q * vec2(1., 2.2)), m = smoothstep(.48, .78, n) * smoothstep(.004, .05, e) * (1. - smoothstep(.35, .7, e));
    float lit = pow(cs, 4.), rim = smoothstep(.55, .9, n) ;
    vec3 cc = mix(vec3(.34, .22, .36), vec3(1.5, .62, .32), .25 + .75 * lit) * (1. - .35 * rim) + vec3(1.6, .9, .45) * pow(cs, 24.) * (1. - rim) * 1.2;
    c = mix(c, cc, m * .85); gCl = m;
  }
  if (uN > 0.) {
    float ag = pow(hz, 1.6) * pow(az, 3.) ;
    vec3 cn = mix(vec3(.006, .01, .032), vec3(.045, .055, .12), exp(-max(e, 0.) * 4.)) + vec3(.4, .13, .1) * ag * (1. - smoothstep(.5, 1., uN)) + vec3(.07, .04, .09) * ag;
    cn = mix(cn, vec3(.025, .028, .05) + vec3(.05, .03, .05) * ag, gCl * .85);
    c = mix(c, cn, uN);
  }
  return c;
}
void main(){
  vec2 fc = gl_FragCoord.xy - uOff; float X = fc.x / uK, Y = H - fc.y / uK;
  float x0 = (X - W * .5) / uFF, y0 = -(Y - H * .5) / uFF;
  float x = x0 * uCr - y0 * uSr, y = x0 * uSr + y0 * uCr;
  vec3 d = normalize(uF + uR * x + uU * y);
  vec3 sv = uSun - uP; float sd = length(sv); vec3 s = sv / sd; float sr = uSunR / sd;
  vec3 col;
  if (d.y >= 0.) {
    col = sky(d, s, true);
    float ang = acos(clamp(dot(d, s), -1., 1.));
    float disc = (1. - smoothstep(sr * .97, sr * 1.01, ang)) * uDisc;
    vec3 dc = mix(vec3(3.2, 1.55, .55), vec3(2.4, .62, .2), smoothstep(0., sr, ang) * .8 + .3 * (1. - smoothstep(0., .04, s.y)));
    col = mix(col, dc, disc);
    col += vec3(2., .9, .4) * exp(-ang / (sr * (1.2 + 3. * uFlare))) * (.25 + 2.5 * uFlare) * (1. - .9 * uN);
    if (uN > 0.) col += stars(d) * uN * (1. - gCl);
    float hb = exp(-abs(d.y) * 220.) * .35 * (1. - .85 * uN); col += vec3(1.3, .55, .3) * hb * (.4 + .6 * pow(max(dot(normalize(vec3(d.x, 0, d.z)), normalize(vec3(s.x, 0, s.z))), 0.), 6.));
  } else {
    float tt = -uP.y / d.y; vec3 p = uP + d * tt; float dist = tt;
    float lod = 1. / (1. + dist * .018);
    vec2 g = vec2(0.);
    vec2 dirs[5]; dirs[0] = vec2(1., .2); dirs[1] = vec2(-.4, 1.); dirs[2] = vec2(.7, -.7); dirs[3] = vec2(.2, 1.); dirs[4] = vec2(-1., .35);
    float fr[5]; fr[0] = .55; fr[1] = .9; fr[2] = 1.6; fr[3] = 2.7; fr[4] = 4.3;
    for (int i = 0; i < 5; i++) { vec2 dd = normalize(dirs[i]); float w = fr[i], amp = .05 / w; float ph = dot(dd, p.xz) * w + uT * sqrt(9.8 * w) * .6;
      g += dd * cos(ph) * amp * w * smoothstep(0., 1., lod * 6. / w); }
    vec2 np = p.xz * 1.7 + vec2(uT * .5, uT * .23);
    g += (vec2(vn(np), vn(np + 7.3)) - .5) * .12 * lod * lod;
    vec3 n = normalize(vec3(-g.x, 1., -g.y));
    vec3 r = reflect(d, n); r.y = abs(r.y) + .002;
    float fres = .02 + .98 * pow(1. - max(dot(n, -d), 0.), 5.);
    vec3 deep = (vec3(.025, .03, .075) + vec3(.16, .06, .06) * exp(-abs(d.y) * 6.)) * (1. - .7 * uN);
    vec3 rc = sky(r, s, true);
    col = mix(deep, rc, clamp(fres, 0., 1.)); if (uN > 0.) col += stars(r) * uN * .5 * (1. - gCl) * clamp(fres * 3., 0., 1.);
    float sp = pow(max(dot(r, s), 0.), 900.) * 60. + pow(max(dot(r, s), 0.), 120.) * 4.;
    vec2 gq = p.xz * 3.1; float gn = vn(mat2(.8, .6, -.6, .8) * gq * vec2(1., 2.6) + uT * .9) * vn(mat2(.6, -.8, .8, .6) * gq * vec2(1.3, 3.1) - uT * 1.1);
    float gk = smoothstep(.0, .5, lod * lod * 2.), glint = mix(.12, smoothstep(.25, .7, gn), gk) * pow(max(dot(r, s), 0.), 30.) * 3.6;
    col += vec3(2.2, 1.15, .55) * (sp + glint) * (.6 + .4 * lod) * (1. - uN);
    vec3 hzc = sky(normalize(vec3(d.x, .0, d.z)), s, false);
    col = mix(col, hzc, 1. - exp(-dist * .0045));
  }
  col *= 1. + uFlare * .5;
  col = aces(col * .82);
  col += flare(vec2(X, Y), uSunS, uSunV, uT);
  vec2 uv = fc / (vec2(W, H) * uK); col *= mix(1., .72, smoothstep(.45, 1.05, length((uv - .5) * vec2(1.25, 1.))));
  col = pow(col, vec3(1. / 1.05));
  col += (h21(gl_FragCoord.xy + fract(uT * 13.7) * 91.) - .5) * .035;
  col = mix(vec3(.937, .91, .855), col, uFade);
  gl_FragColor = vec4(col, 1.);
}`;
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const n of ['uRes', 'uOff', 'uK', 'uFF', 'uT', 'uFlare', 'uFade', 'uP', 'uF', 'uR', 'uU', 'uSun', 'uCr', 'uSr', 'uSunR', 'uSunV', 'uSunS', 'uN', 'uStar', 'uDisc']) U[n] = gl.getUniformLocation(pr, n);
  let on = true, gdpr = 1;
  return {
    clear() { if (!on) return; gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(.055, .051, .047, 1); gl.clear(gl.COLOR_BUFFER_BIT); on = false; },
    draw(t, so, nk, flare, ng = 0, sk = 0, disc = 1) {
      on = true;
      const k = scale * gdpr, vx = Math.round(ox * gdpr), vw = Math.round(W * k), vh = Math.round(H * k), vy = glc.height - Math.round(oy * gdpr) - vh;
      gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(.055, .051, .047, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(vx, vy, vw, vh);
      gl.uniform2f(U.uOff, vx, vy); gl.uniform1f(U.uK, k); gl.uniform1f(U.uFF, FF); gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uFlare, flare); gl.uniform1f(U.uFade, nk); gl.uniform1f(U.uN, ng); gl.uniform1f(U.uStar, sk); gl.uniform1f(U.uDisc, disc);
      gl.uniform3fv(U.uP, CAM.p); gl.uniform3fv(U.uF, CAM.f); gl.uniform3fv(U.uR, CAM.r); gl.uniform3fv(U.uU, CAM.u);
      gl.uniform1f(U.uCr, CAM.cr); gl.uniform1f(U.uSr, CAM.sr); gl.uniform3fv(U.uSun, so.c); gl.uniform1f(U.uSunR, so.r);
      const q = proj(so.c); let v = 0;
      if (q) { const m = Math.min(q[0] + 200, W + 200 - q[0], q[1] + 200, H + 200 - q[1]), el = (so.c[1] - CAM.p[1]) / Math.hypot(so.c[0] - CAM.p[0], so.c[2] - CAM.p[2]); v = clamp(m / 300) * (1 + 1.6 * flare) * clamp((el + .02) / .05); }
      gl.uniform2f(U.uSunS, q ? q[0] : -1e4, q ? q[1] : -1e4); gl.uniform1f(U.uSunV, v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    resize(cw, ch) { gdpr = Math.min(window.devicePixelRatio || 1, QL[QLV][1]); glc.width = Math.round(cw * gdpr); glc.height = Math.round(ch * gdpr); on = true; }
  };
})();
