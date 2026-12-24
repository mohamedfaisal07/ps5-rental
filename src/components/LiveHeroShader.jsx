import { useEffect, useRef } from 'react';

const VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;

  varying vec2 v_uv;
  uniform vec2 u_res;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform vec3 u_c0;
  uniform vec3 u_c1;
  uniform vec3 u_c2;
  uniform vec3 u_c3;
  uniform float u_light;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / max(u_res, vec2(1.0));
    float aspect = u_res.x / max(u_res.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

    // Subtle pointer pull
    vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);
    p += (m - p) * exp(-length(p - m) * 2.2) * 0.14;

    float t = u_time * 0.22;

    // Two-pass domain-warped liquid silk
    vec2 q = vec2(
      fbm(p * 1.35 + vec2(0.0, t * 0.85)),
      fbm(p * 1.35 + vec2(5.2, 1.3) - t * 0.55)
    );

    vec2 r = vec2(
      fbm(p * 1.5 + 2.4 * q + vec2(1.7, 9.2) + t * 0.42),
      fbm(p * 1.5 + 2.4 * q + vec2(8.3, 2.8) - t * 0.36)
    );

    float f = fbm(p * 1.3 + 2.2 * r + vec2(t * 0.18, -t * 0.14));

    // Smooth specular caustic ribbons
    float waveA = sin((p.x * 2.6 + q.x * 3.8 + t * 1.15)) * 0.5 + 0.5;
    float waveB = sin((p.y * 3.1 - r.y * 4.2 - t * 0.9)) * 0.5 + 0.5;
    float ribbon = pow(clamp(waveA * waveB * 1.35, 0.0, 1.0), 2.1);

    // Blend 4 palette stops with studio depth
    vec3 col = mix(u_c0, u_c1, smoothstep(0.16, 0.78, f));
    col = mix(col, u_c2, smoothstep(0.32, 0.92, length(q) * 0.72 + uv.x * 0.26));

    // Warm/cool accent fold drifting predominantly on the right/stage side
    float accentMask = smoothstep(0.12, 0.92, uv.x * 0.82 + (1.0 - uv.y) * 0.25) * ribbon;
    col = mix(col, u_c3, accentMask * (u_light > 0.5 ? 0.52 : 0.62));

    // Luminous top highlight
    float gloss = pow(clamp(1.0 - length(p - vec2(0.38, 0.18)) * 0.78, 0.0, 1.0), 2.2);
    col += (u_light > 0.5 ? vec3(0.06, 0.07, 0.10) : vec3(0.14, 0.18, 0.24)) * gloss * ribbon;

    // Protect typography legibility on the left side
    if (u_light > 0.5) {
      float leftCalm = smoothstep(0.76, 0.04, uv.x);
      col = mix(col, u_c0, leftCalm * 0.56);
    } else {
      float leftDepth = smoothstep(0.72, 0.02, uv.x);
      col = mix(col, u_c0 * 0.58, leftDepth * 0.5);
    }

    // Subtle film grain to prevent gradient banding
    float grain = (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.026;
    col += grain;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

function hexToRgb01(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function compileShader(gl, type, src) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function LiveHeroShader({ colors, isLight = false, className = '' }) {
  const canvasRef = useRef(null);
  const targetRef = useRef({
    c0: hexToRgb01(colors[0]),
    c1: hexToRgb01(colors[1]),
    c2: hexToRgb01(colors[2]),
    c3: hexToRgb01(colors[3]),
    light: isLight ? 1 : 0,
  });

  useEffect(() => {
    targetRef.current = {
      c0: hexToRgb01(colors[0]),
      c1: hexToRgb01(colors[1]),
      c2: hexToRgb01(colors[2]),
      c3: hexToRgb01(colors[3]),
      light: isLight ? 1 : 0,
    };
  }, [colors, isLight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');
    const uC0 = gl.getUniformLocation(program, 'u_c0');
    const uC1 = gl.getUniformLocation(program, 'u_c1');
    const uC2 = gl.getUniformLocation(program, 'u_c2');
    const uC3 = gl.getUniformLocation(program, 'u_c3');
    const uLight = gl.getUniformLocation(program, 'u_light');

    gl.useProgram(program);

    const current = {
      c0: [...targetRef.current.c0],
      c1: [...targetRef.current.c1],
      c2: [...targetRef.current.c2],
      c3: [...targetRef.current.c3],
      light: targetRef.current.light,
    };
    const mouse = { x: 0.65, y: 0.5, tx: 0.65, ty: 0.5 };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let rafId = null;
    let running = true;
    let visible = true;
    let start = performance.now();

    function resize() {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    }

    function lerpVec(cur, tgt, amt) {
      cur[0] += (tgt[0] - cur[0]) * amt;
      cur[1] += (tgt[1] - cur[1]) * amt;
      cur[2] += (tgt[2] - cur[2]) * amt;
    }

    function drawFrame(now) {
      const elapsed = (now - start) * 0.001;
      const tgt = targetRef.current;
      lerpVec(current.c0, tgt.c0, 0.06);
      lerpVec(current.c1, tgt.c1, 0.06);
      lerpVec(current.c2, tgt.c2, 0.06);
      lerpVec(current.c3, tgt.c3, 0.06);
      current.light += (tgt.light - current.light) * 0.08;

      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, reducedMotion ? 2.4 : elapsed);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform3f(uC0, current.c0[0], current.c0[1], current.c0[2]);
      gl.uniform3f(uC1, current.c1[0], current.c1[1], current.c1[2]);
      gl.uniform3f(uC2, current.c2[0], current.c2[1], current.c2[2]);
      gl.uniform3f(uC3, current.c3[0], current.c3[1], current.c3[2]);
      gl.uniform1f(uLight, current.light);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function loop(now) {
      if (!running || !visible || document.hidden) {
        rafId = null;
        return;
      }
      drawFrame(now);
      if (!reducedMotion) {
        rafId = requestAnimationFrame(loop);
      }
    }

    function ensureLoop() {
      if (!rafId && running && visible && !document.hidden) {
        rafId = requestAnimationFrame(loop);
      }
    }

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      mouse.tx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      mouse.ty = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
      if (reducedMotion) drawFrame(performance.now());
    };

    const onVisibility = () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else {
        ensureLoop();
      }
    };

    const onContextLost = (e) => {
      e.preventDefault();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const ro = new ResizeObserver(() => {
      resize();
      drawFrame(performance.now());
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) ensureLoop();
      },
      { threshold: 0.01 }
    );
    io.observe(canvas);

    resize();
    drawFrame(performance.now());
    if (!reducedMotion) rafId = requestAnimationFrame(loop);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onContextLost);

    return () => {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
