// Builds the Windows desktop version: copies the production web build into desktop/web
// and wraps it with Electron (win32 x64). Output: release/Hoofline Canterlot-win32-x64/.
// Usage: npm run build && npm run package:win
import { cpSync, rmSync } from 'node:fs';
import { packager } from '@electron/packager';

rmSync('desktop/web', { recursive: true, force: true });
cpSync('dist', 'desktop/web', { recursive: true });

const paths = await packager({
  dir: 'desktop',
  out: 'release',
  platform: 'win32',
  arch: 'x64',
  electronVersion: '33.2.1',
  overwrite: true,
  asar: true,
  prune: false,
  appCopyright: 'KPI semester project',
  win32metadata: { CompanyName: 'Hoofline Canterlot', ProductName: 'Hoofline Canterlot', FileDescription: 'Hoofline Canterlot: Lucky Streak' },
});
console.log('Packaged:', paths.join(', '));
