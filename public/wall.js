// An adobe wall with window light on it, where the sun is right now in New Mexico.
// Drawn once, then again each minute and on resize. ?hour=16.5 shows another time.

const sun = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver", hourCycle: "h23", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", timeZoneName: "shortOffset",
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const asked = parseFloat(new URLSearchParams(location.search).get("hour"));
  const hour = Number.isFinite(asked) ? asked : +parts.hour + parts.minute / 60;
  const day = (parts.month - 1) * 30.4 + +parts.day;
  const tilt = 0.409 * Math.sin((2 * Math.PI * (day - 81)) / 365);
  const half = (12 / Math.PI) * Math.acos(-Math.tan(0.612) * Math.tan(tilt)); // 35 degrees north
  const noon = parts.timeZoneName === "GMT-6" ? 13.1 : 12.1;
  const across = (hour - noon) / half; // -1 at sunrise, 1 at sunset
  if (Math.abs(across) <= 1) return { night: false, across };
  const dark = 24 - 2 * half;
  const since = (hour - (noon + half) + 24) % 24;
  return { night: true, across: (2 * since) / dark - 1 };
};

document.documentElement.classList.toggle("night", sun().night);

const VERTEX = `attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAGMENT = `
precision highp float;
uniform vec2 size; uniform float across, night;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 6; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; }
  return s;
}
// Hand-troweled plaster: broad swells, long strokes, fine sand.
float plaster(vec2 p) {
  vec2 bend = vec2(fbm(p * 1.3), fbm(p * 1.3 + 9.));
  return .55 * fbm(p * 2.2 + bend) + .22 * fbm(vec2(p.x * 3., p.y * 11.) + bend * 4.) + .016 * fbm(p * 90.);
}
float bar(float x, float half_, float blur) { return smoothstep(-half_ - blur, -half_ + blur, x) - smoothstep(half_ - blur, half_ + blur, x); }

void main() {
  float wide = size.x / size.y;
  vec2 p = gl_FragCoord.xy / size.y;

  // The window: two panes by three, slanted by the sun, softer the farther the light has come.
  float lean = -across * .95;
  float reach = min(wide, 1.9);
  vec2 q = p - vec2(wide * .5 - across * wide * .3, .52);
  q.x += q.y * lean;
  float blur = mix(.006, .03, smoothstep(.5, -.6, q.y));
  float w = reach * .235, h = .56;
  float light = bar(q.x, w, blur) * bar(q.y, h, blur);
  light *= 1. - bar(q.x, .011, blur * .8);
  light *= 1. - bar(q.y - .19, .009, blur * .8);
  light *= 1. - bar(q.y + .19, .009, blur * .8);

  // A branch outside the glass.
  float leaves = 1.;
  for (int i = 0; i < 46; i++) {
    float n = float(i), t = n / 46.;
    vec2 stem = vec2(mix(-w * 1.15, w * .75, t), .5 - .34 * t + .1 * sin(t * 5.));
    vec2 at = stem + (vec2(hash(vec2(n, 1.)), hash(vec2(n, 2.))) - .5) * vec2(.17, .2);
    float turn = -1. + 1.5 * (hash(vec2(n, 3.)) - .5);
    vec2 d = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (q - at);
    float soft = .3 + .5 * hash(vec2(n, 5.));
    leaves *= 1. - .62 * smoothstep(1. + soft, 1. - soft, length(d / vec2(.04, .0125)));
  }
  light *= leaves;

  // The plaster's relief, lit from the side the sun is on.
  float e = .0016;
  float here = plaster(p);
  vec2 slope = vec2(plaster(p + vec2(e, 0)) - here, plaster(p + vec2(0, e)) - here) / e;
  float relief = dot(slope, normalize(vec2(across < 0. ? -.8 : .8, -.6)));

  float low = across * across;
  vec3 shade = mix(vec3(.715, .580, .488), vec3(.700, .550, .455), low);
  vec3 lit = mix(vec3(.955, .845, .735), vec3(.975, .775, .575), low);
  shade = mix(shade, vec3(.125, .135, .180), night);
  lit = mix(lit, vec3(.265, .290, .375), night);

  vec3 c = mix(shade, lit, light);
  c *= 1. + clamp(relief, -1.2, 1.2) * mix(.024, .042, light);
  c *= .965 + .07 * fbm(p * 1.1 + 4.);
  c += (hash(gl_FragCoord.xy) - .5) * .012;
  gl_FragColor = vec4(c, 1.);
}`;

addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("wall");
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true });
  if (!gl) return;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    canvas.remove();
    return;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(gl.getAttribLocation(program, "a"), 2, gl.FLOAT, false, 0, 0);
  const at = (name) => gl.getUniformLocation(program, name);

  const draw = () => {
    const { night, across } = sun();
    document.documentElement.classList.toggle("night", night);
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = canvas.clientWidth * scale;
    canvas.height = canvas.clientHeight * scale;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at("size"), canvas.width, canvas.height);
    gl.uniform1f(at("across"), across);
    gl.uniform1f(at("night"), night ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  draw();
  addEventListener("resize", () => requestAnimationFrame(draw));
  setInterval(draw, 60000);
});
