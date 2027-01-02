// 제목 배너의 높이를 재고, 올라간 만큼(--p, 0~1) 줄어들게 한다. 모양은 deck.css가 정한다.
(() => {
  const covers = [...document.querySelectorAll('.deck-cover--stick')];
  if (!covers.length) return;
  const follow = () => covers.forEach((cover) => {
    const travel = parseFloat(cover.style.getPropertyValue('--travel'));
    if (!(travel > 0)) return;
    const parent = cover.parentElement;
    const natural = parent.getBoundingClientRect().top + parseFloat(getComputedStyle(parent).paddingTop);
    const passed = parseFloat(getComputedStyle(cover).top) + travel - natural;
    cover.style.setProperty('--p', Math.min(Math.max(passed / travel, 0), 1).toFixed(3));
  });
  const measure = () => {
    covers.forEach((cover) => {
      const header = cover.querySelector('.article-header');
      ['--height', '--travel', '--p'].forEach((name) => cover.style.removeProperty(name));
      const title = header.querySelector('h1');
      title.style.width = '';
      // 슬라이드를 보는 동안의 배너는 이미 얇은 띠다.
      if (cover.matches('.deck-cover--slides, .deck-cover--open')) return;
      const height = header.offsetHeight;
      if (!height) return;
      // 제목이 작아져도 배너의 높이는 그대로여야 아래 글이 튀지 않는다.
      cover.style.setProperty('--height', `${height}px`);
      // 색인이 있으면 배너의 맨 아래까지 색인으로 들어가고, 없으면 띠가 남는다. 띠의 높이는 css에서 px로 바꿀 수 있다.
      const bar = parseFloat(getComputedStyle(cover).getPropertyValue('--banner-bar-height')) || 56;
      const rest = cover.closest('section')?.querySelector('.full-toc') ? 0 : bar;
      cover.style.setProperty('--travel', `${height - rest}px`);
      // 색인으로 옮겨 갈 제목은 처음 너비를 지켜, 작아져도 옆의 태그가 움직이지 않는다.
      // 좁은 화면은 태그가 제목 아랫줄이라 그대로 둔다.
      if (rest || matchMedia('(max-width: 747px)').matches) return;
      title.style.width = `${title.getBoundingClientRect().width}px`;
    });
    follow();
    dispatchEvent(new Event('bannermeasure'));
  };
  addEventListener('scroll', follow, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  // 글과 슬라이드를 바꾸면 배너의 모양과 높이도 달라진다.
  addEventListener('click', (event) => {
    if (event.target.closest('.full-view, .view-toggle, .article-header')) requestAnimationFrame(measure);
  });
  measure();
})();
