/**
 * 내려받은 HTML은 file:// 이나 다른 사이트(갤러리·GitHub Pages)의 iframe 안에서 열린다.
 * 샌드박스 iframe에서는 localStorage를 읽기만 해도 오류가 나고, 학생 컴퓨터에 설정을 남길 이유도 없으므로
 * 이 페이지 안에서만 쓰는 메모리 저장소로 바꾼다. 다른 모듈보다 먼저 불러야 한다(main.jsx의 첫 import).
 */
function createMemoryStorage(initial) {
  const items = new Map(Object.entries(initial));
  return {
    get length() { return items.size; },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => (items.has(String(key)) ? items.get(String(key)) : null),
    setItem: (key, value) => { items.set(String(key), String(value)); },
    removeItem: (key) => { items.delete(String(key)); },
    clear: () => { items.clear(); },
  };
}

// 지금까지의 내려받은 HTML처럼 어두운 화면, 한국어 안내로 시작한다.
for (const name of ['localStorage', 'sessionStorage']) {
  const storage = createMemoryStorage(name === 'localStorage' ? { 'vpylab-theme': 'deep-dark', 'vpylab-locale': 'ko' } : {});
  try {
    Object.defineProperty(globalThis, name, { value: storage, configurable: true, writable: true });
  } catch {
    // 바꿀 수 없는 브라우저에서는 원래 저장소를 쓴다(읽기 오류는 각 모듈이 처리한다).
  }
}
