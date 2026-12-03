import { usedPlanetPresets } from '../shared/planet-presets.js';
import { readFileSync } from 'node:fs';
import { generateStandaloneHTML as generate } from './standalone-template.js';

// 서버(Railway의 server 루트 배포)도 편집기와 같은 HTML을 만든다. 실행기는 server/shared/standalone-runtime.generated.js에
// 미리 빌드해 두었으므로 client를 빌드하지 않아도 된다(standalone-template.js 참고).

const feltLayers = ['felt-quiet.mp3', 'felt-loud.mp3'].map(name => {
  const bytes = readFileSync(new URL('../shared/instruments/' + name, import.meta.url));
  return 'data:audio/mpeg;base64,' + bytes.toString('base64');
});

export function generateStandaloneHTML(code, title = 'VPyLab', options = {}) {
  const maps = Object.fromEntries(usedPlanetPresets(code).map(name => {
    const bytes = readFileSync(new URL('../shared/planets/' + name + '.jpg', import.meta.url));
    return [name, 'data:image/jpeg;base64,' + bytes.toString('base64')];
  }));
  return generate(code, title, options, undefined, feltLayers, maps);
}
