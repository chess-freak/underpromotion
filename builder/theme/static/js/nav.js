// 첫 화면에서 보고 있는 구역을 메뉴에 표시한다. 부드러운 스크롤은 CSS의 scroll-behavior가 한다.
(() => {
  const sections = [...document.querySelectorAll('.navbar-nav a[href^="#"]')]
    .map((link) => ({ item: link.parentElement, target: document.getElementById(decodeURIComponent(link.hash.slice(1))) }))
    .filter(({ target }) => target);
  if (!sections.length) return;

  // 좁은 화면에서 메뉴가 넘치면 보고 있는 구역의 항목이 가운데 오게 메뉴를 옆으로 옮긴다.
  const menu = document.querySelector('.navbar-nav');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let shown;
  let following = true;
  const follow = () => {
    if (!following) return;
    let left = 0;
    if (shown) {
      const item = shown.item.getBoundingClientRect();
      const box = menu.getBoundingClientRect();
      left = menu.scrollLeft + item.left - box.left - (box.width - item.width) / 2;
    }
    menu.scrollTo({ left, behavior: still.matches ? 'auto' : 'smooth' });
  };

  // 방문자가 메뉴를 직접 옆으로 넘기면 따라가지 않고, 항목을 누르면 다시 따라간다.
  // 메뉴 위에서 시작한 세로 스크롤은 직접 넘긴 것으로 보지 않는다.
  const stop = (x, y) => { if (Math.abs(x) > Math.abs(y)) following = false; };
  let start;
  menu.addEventListener('wheel', (event) => (event.shiftKey ? stop(1, 0) : stop(event.deltaX, event.deltaY)), { passive: true });
  menu.addEventListener('touchstart', (event) => { start = event.touches[0]; }, { passive: true });
  menu.addEventListener('touchmove', (event) => stop(event.touches[0].clientX - start.clientX, event.touches[0].clientY - start.clientY), { passive: true });
  menu.addEventListener('click', (event) => { if (event.target.closest('a')) following = true; });

  // 구역의 제목이 화면 위쪽 10% 안에 들어오면 그 구역으로 본다. 앞 구역이 짧으면 둘 사이의 절반까지만 당겨서,
  // 메뉴로 짧은 구역에 갔을 때 다음 구역이 표시되지 않게 한다.
  const reached = ({ target }, i) => {
    const top = target.getBoundingClientRect().top;
    const gap = i ? top - sections[i - 1].target.getBoundingClientRect().top : Infinity;
    return top <= Math.max(10, Math.min(innerHeight * 0.1, gap / 2));
  };

  const update = () => {
    // 맨 아래에서는 짧은 마지막 구역이 화면 위까지 올라오지 못해도 그 구역으로 본다.
    const { scrollTop, scrollHeight, clientHeight } = document.scrollingElement;
    const current = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1
      ? sections.at(-1)
      : sections.findLast(reached)
        // intro는 메뉴 아래에서 시작하므로 맨 위에서도 보고 있는 구역으로 본다.
        ?? sections.find(({ target }) => target.classList.contains('home-intro'));
    for (const section of sections) section.item.classList.toggle('active', section === current);
    if (current !== shown) {
      shown = current;
      follow();
    }
  };

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => { update(); follow(); });
  addEventListener('load', update);
  update();
})();
