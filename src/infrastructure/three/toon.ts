import { ShaderChunk } from 'three';

/**
 * Cartoon lighting: the diffuse term of every standard material is cut into three flat bands
 * (shadow / mid / lit) with a thin anti-aliased step between them. Call once before any material is compiled.
 */
let installed = false;
export function installToonShading(): void {
  if (installed) return;
  installed = true;
  const chunk = ShaderChunk.lights_physical_pars_fragment;
  const target = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
  if (!chunk.includes(target)) return; // a future three.js version changed the chunk: keep the default lighting
  const band = /* glsl */ `
float toonBand( float x ) {
	return 0.30 * smoothstep( 0.0, 0.05, x ) + 0.28 * smoothstep( 0.2, 0.26, x ) + 0.30 * smoothstep( 0.58, 0.64, x );
}
`;
  ShaderChunk.lights_physical_pars_fragment = band + chunk.replace(target, 'float dotNL = toonBand( saturate( dot( geometryNormal, directLight.direction ) ) );');
}
