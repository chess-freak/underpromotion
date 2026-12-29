// 첫 화면에서 보고 있는 구역을 메뉴에 표시한다. 부드러운 스크롤은 CSS의 scroll-behavior가 한다.
(() => {
  const sections = [...document.querySelectorAll('.navbar-nav a[href^="#"]')]
    .map((link) => ({ item: link.parentElement, target: document.getElementById(decodeURIComponent(link.hash.slice(1))) }))
    .filter(({ target }) => target);
  if (!sections.length) return;

  const update = () => {
    // 맨 아래에서는 짧은 마지막 구역이 화면 위까지 올라오지 못해도 그 구역으로 본다.
    const { scrollTop, scrollHeight, clientHeight } = document.scrollingElement;
    const current = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1
      ? sections.at(-1)
      : sections.findLast(({ target }) => target.getBoundingClientRect().top <= 10);
    for (const section of sections) section.item.classList.toggle('active', section === current);
  };

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  addEventListener('load', update);
  update();
})();
