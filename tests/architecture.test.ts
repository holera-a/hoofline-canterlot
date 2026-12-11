import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Clean-architecture guard: the dependency rule is checked automatically.
 *   domain          -> may import only domain
 *   application     -> may import domain + application
 *   infrastructure  -> may import domain + application + infrastructure
 *   presentation    -> may import domain + application + presentation
 * and the 3D library may only be imported inside infrastructure.
 */
const SRC = join(__dirname, '..', 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

const ALLOWED: Record<string, string[]> = {
  domain: ['domain'],
  application: ['domain', 'application'],
  infrastructure: ['domain', 'application', 'infrastructure'],
  presentation: ['domain', 'application', 'presentation'],
};

function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\(['"]([^'"]+)['"]\)/g)].map((m) => (m[1] ?? m[2])!);
}

describe('architecture rules', () => {
  for (const layer of Object.keys(ALLOWED)) {
    const dir = join(SRC, layer);
    let list: string[] = [];
    try {
      list = files(dir);
    } catch {
      continue; // layer not written yet
    }
    it(`${layer}/ only depends on [${ALLOWED[layer]!.join(', ')}]`, () => {
      const violations: string[] = [];
      for (const file of list) {
        for (const spec of importsOf(file)) {
          if (!spec.startsWith('.')) {
            // external packages: only infrastructure may use three; presentation may import font css
            if (spec.startsWith('three') && layer !== 'infrastructure') violations.push(`${relative(SRC, file)} imports ${spec}`);
            continue;
          }
          const target = relative(SRC, join(file, '..', spec)).split(sep)[0]!;
          if (target.startsWith('..')) continue;
          if (!ALLOWED[layer]!.includes(target)) violations.push(`${relative(SRC, file)} imports ${spec} (${target})`);
        }
      }
      expect(violations).toEqual([]);
    });
  }

  it('no layer imports main.ts and domain never touches the DOM or browser APIs', () => {
    const offenders = files(join(SRC, 'domain')).filter((f) => /\b(window\.|document\.|localStorage|requestAnimationFrame|navigator\.)/.test(readFileSync(f, 'utf8')));
    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
  });
});
