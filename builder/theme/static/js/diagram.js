// Mermaid 도표를 지금 모드의 색으로 그리고, 모드가 바뀌면 다시 그린다.
(() => {
  const diagrams = [...document.querySelectorAll('pre.mermaid')].map((element) => ({ element, source: element.textContent }));
  let drawn;
  let queue = Promise.resolve();
  const draw = () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default';
    if (theme === drawn) return;
    drawn = theme;
    // 그리는 도중에 또 바꿔도 순서대로 그린다.
    queue = queue.then(() => {
      for (const { element, source } of diagrams) {
        element.textContent = source;
        element.removeAttribute('data-processed');
      }
      mermaid.initialize({ startOnLoad: false, theme });
      return mermaid.run({ nodes: diagrams.map(({ element }) => element) });
    }).catch((error) => console.error(error));
  };
  addEventListener('themechange', draw);
  draw();
})();
