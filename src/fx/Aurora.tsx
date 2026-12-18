import { useEffect, useRef } from 'react';
import { gsap, reducedMotion } from '../lib/motion';

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

/*
  Silk in the dark. A few rounds of sine warping fold the plane into slow
  ribbons; the ribbons are lit emerald on their faces and gold along their
  crests, the folds between them fall back to near-black ink. A soft lamp
  follows the pointer and lifts whatever silk is under it.
*/
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uIntensity;
uniform float uLamp;
out vec4 o;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float t = uTime * 0.07;

  vec2 m = (uMouse - 0.5 * uRes) / uRes.y;
  vec2 toM = p - m;
  float md = length(toM);
  // The pointer presses a shallow dent into the cloth.
  vec2 w = p * 1.25 + toM * 0.18 * exp(-md * md * 6.0) * uLamp;
  for (int i = 1; i < 6; i++) {
    float fi = float(i);
    w.x += 0.42 / fi * sin(fi * 1.9 * w.y + t * (1.0 + 0.21 * fi) + fi * 1.3);
    w.y += 0.36 / fi * cos(fi * 1.6 * w.x - t * (0.8 + 0.17 * fi) + fi * 2.1);
  }

  float wave = sin(w.x * 1.7 + w.y * 0.9);
  float face = smoothstep(-0.1, 1.0, wave);
  float crest = pow(smoothstep(0.78, 1.0, wave), 3.0);
  float fold = smoothstep(0.2, -0.9, wave);

  vec3 ink = vec3(0.010, 0.012, 0.018);
  vec3 deep = vec3(0.0, 0.075, 0.06);
  vec3 emerald = vec3(0.0, 0.22, 0.14);
  vec3 sheen = vec3(0.55, 0.62, 0.5);
  vec3 gold = vec3(1.0, 0.7, 0.3);
  vec3 wine = vec3(0.22, 0.015, 0.045);

  vec3 col = ink;
  col = mix(col, deep, face);
  col = mix(col, emerald, face * face * 0.8);
  // Crests catch the light as a cool silk sheen, never as a colour of their own.
  col += sheen * crest * 0.07;
  col = mix(col, wine, fold * 0.3 * smoothstep(-0.2, 0.6, sin(w.y * 0.8 - t)));

  float lamp = exp(-md * md * 3.5) * uLamp;
  col += emerald * 0.3 * lamp * face;
  col += gold * 0.06 * crest * lamp;
  col += gold * 0.025 * exp(-md * md * 18.0) * uLamp;

  // Fall-off to the edges, more at the bottom where the content sits.
  col *= 1.0 - 0.7 * smoothstep(0.35, 1.3, length(p * vec2(0.62, 1.0) + vec2(0.0, 0.12)));
  col = mix(ink, col, uIntensity);
  // Dither so the slow gradients do not band.
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  o = vec4(col, 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
  return s;
}

/** Shared knobs so any screen can dim or brighten the room. */
export const aurora = { intensity: 1, lamp: 1 };

export function setAurora(intensity: number, lamp = 1) {
  gsap.to(aurora, { intensity, lamp, duration: 1.2, ease: 'power2.out', overwrite: true });
}

/** Full-window living background. Falls back to the plain ink colour without WebGL2. */
export function Aurora() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return;
    let prog: WebGLProgram;
    try {
      prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
    } catch {
      return;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {
      res: gl.getUniformLocation(prog, 'uRes'),
      time: gl.getUniformLocation(prog, 'uTime'),
      mouse: gl.getUniformLocation(prog, 'uMouse'),
      intensity: gl.getUniformLocation(prog, 'uIntensity'),
      lamp: gl.getUniformLocation(prog, 'uLamp'),
    };

    // The smoke is soft, so half resolution looks the same and costs a quarter.
    const scale = window.innerWidth < 760 ? 0.35 : 0.5;
    const size = () => {
      canvas.width = Math.max(1, Math.round(window.innerWidth * scale));
      canvas.height = Math.max(1, Math.round(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    size();
    window.addEventListener('resize', size);

    const mouse = { x: window.innerWidth * 0.62, y: window.innerHeight * 0.4 };
    const target = { ...mouse };
    const move = (e: PointerEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
    };
    window.addEventListener('pointermove', move);

    const start = performance.now() - 40_000;
    const draw = () => {
      mouse.x += (target.x - mouse.x) * 0.05;
      mouse.y += (target.y - mouse.y) * 0.05;
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.time, (performance.now() - start) / 1000);
      gl.uniform2f(u.mouse, mouse.x * scale, (window.innerHeight - mouse.y) * scale);
      gl.uniform1f(u.intensity, aurora.intensity);
      gl.uniform1f(u.lamp, aurora.lamp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (document.hidden) return;
      if (reducedMotion()) draw();
      else loop();
    };
    run();
    document.addEventListener('visibilitychange', run);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', run);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return <canvas ref={ref} className="aurora" aria-hidden="true" />;
}
