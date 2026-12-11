import { Vector2 } from 'three';
import type { Camera, Scene, WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * The "look" of the game: bloom + a custom full-screen shader with
 * chromatic aberration, scan-lines, vignette, hue wobble and damage flash.
 */
const FxShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAberration: { value: 0.0012 },
    uVignette: { value: 0.75 },
    uScan: { value: 0.0 },
    uHue: { value: 0 },
    uWobble: { value: 0 },
    uSaturation: { value: 1.0 },
    uFlash: { value: [0, 0, 0, 0] },
    uResolution: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uAberration, uVignette, uScan, uHue, uWobble, uSaturation;
    uniform vec4 uFlash;
    uniform vec2 uResolution;
    varying vec2 vUv;

    vec3 hueShift(vec3 c, float a) {
      // rotate the colour around the grey axis (YIQ space)
      const mat3 toYiq = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
      const mat3 toRgb = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
      vec3 yiq = toYiq * c;
      float cs = cos(a), sn = sin(a);
      yiq.yz = mat2(cs, -sn, sn, cs) * yiq.yz;
      return toRgb * yiq;
    }

    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    void main() {
      vec2 uv = vUv;
      uv += uWobble * vec2(sin(uv.y * 14.0 + uTime * 2.6), cos(uv.x * 11.0 + uTime * 2.1)) * 0.006;
      vec2 d = uv - 0.5;
      float ab = uAberration * (0.4 + dot(d, d) * 3.0);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + d * ab).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - d * ab).b;

      col = hueShift(col, uHue);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);

      col *= 1.0 - uScan * (0.5 + 0.5 * sin(uv.y * uResolution.y * 1.2));
      col *= 1.0 - uVignette * smoothstep(0.35, 0.95, length(d) * 1.35);
      col += (hash(uv * uResolution + fract(uTime) * 91.7) - 0.5) * 0.02;
      col = mix(col, uFlash.rgb, uFlash.a);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostFx {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  fx: ShaderPass;
  setSize(width: number, height: number): void;
}

export function createPost(renderer: WebGLRenderer, scene: Scene, camera: Camera, width: number, height: number): PostFx {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(width, height), 0.35, 0.45, 0.88);
  composer.addPass(bloom);
  const fx = new ShaderPass(FxShader);
  composer.addPass(fx);
  composer.addPass(new OutputPass());
  const api: PostFx = {
    composer, bloom, fx,
    setSize(w, h) {
      composer.setSize(w, h);
      bloom.resolution.set(w, h);
      (fx.uniforms.uResolution!.value as Vector2).set(w, h);
    },
  };
  api.setSize(width, height);
  return api;
}
