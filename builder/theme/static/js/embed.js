// 본문의 iframe 위에서 스크롤해도 페이지가 지나가게, 「시연해보기」를 누르기 전에는 덮개를 씌운다.
// Safari는 pointer-events: none만으로는 iframe 안이 스크롤되어 덮개가 필요하다.
// 마우스를 밖으로 옮기거나 다른 곳을 누르면 다시 덮는다. 영상(allowfullscreen)은 한 번에 눌려야 해서 뺀다.
document.querySelectorAll(':is(.blog-post-content, .portfolio-body, .about-description) iframe:not([allowfullscreen])').forEach((frame) => {
  // iframe을 감싸면 다시 불러오므로, 바로 앞에 높이 없는 자리를 두고 안내를 얹는다.
  const hint = document.createElement('div');
  hint.className = 'embed-hint';
  const cover = document.createElement('div');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '시연해보기';
  cover.append(button);
  hint.append(cover);
  frame.before(hint);

  const open = (on) => hint.classList.toggle('embed-hint--open', on);
  // 마우스가 없는 화면에서는 한 번 누르면 버튼이 나온다. 마우스가 있으면 올리는 것으로 충분해 모양이 없다.
  cover.addEventListener('click', () => { if (matchMedia('(hover: none)').matches) open(true); });
  const use = (on) => {
    open(false);
    frame.classList.toggle('embed-idle', !on);
    cover.hidden = on;
  };
  button.addEventListener('click', () => {
    use(true);
    frame.focus({ preventScroll: true });
  });
  // 덮개를 iframe에 맞춘다. 화면 폭이 바뀌거나 숨었다가 보이면 다시 맞춘다.
  new ResizeObserver(() => {
    Object.assign(cover.style, {
      left: `${frame.offsetLeft - hint.offsetLeft}px`,
      top: `${frame.offsetTop - hint.offsetTop}px`,
      width: `${frame.offsetWidth}px`,
      height: `${frame.offsetHeight}px`,
    });
  }).observe(frame);
  frame.addEventListener('mouseleave', () => use(false));
  document.addEventListener('pointerdown', (event) => {
    if (event.target !== frame && !hint.contains(event.target)) use(false);
  });
  use(false);
});
