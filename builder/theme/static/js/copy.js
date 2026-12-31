// 코드 블록마다 복사 버튼을 붙인다. 클립보드를 쓸 수 없는 주소(https나 localhost가 아닌 곳)에서는 붙이지 않는다.
if (navigator.clipboard) {
  document.querySelectorAll('pre:not(.mermaid) > code').forEach((code) => {
    const pre = code.parentElement;
    const block = document.createElement('div');
    const button = document.createElement('button');
    block.className = 'code-block';
    button.type = 'button';
    button.className = 'code-copy';
    const show = (icon, label) => {
      button.innerHTML = `<i class="fa-${icon}" aria-hidden="true"></i>`;
      button.setAttribute('aria-label', label);
      button.title = label;
    };
    show('regular fa-copy', '코드 복사');
    let timer;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent.replace(/\n$/, ''));
        show('solid fa-check', '복사했습니다');
      } catch {
        show('solid fa-xmark', '복사하지 못했습니다');
      }
      clearTimeout(timer);
      timer = setTimeout(() => show('regular fa-copy', '코드 복사'), 2000);
    });
    pre.replaceWith(block);
    block.append(pre, button);
  });
}
