# configure.yaml: 사이트 정보와 모양

모두 선택입니다.

```yaml
title: 내 포트폴리오              # 없으면 폴더 이름
description: 사이트 설명
keywords: Game Programmer
author: 이름
copyright: 이름                   # 맨 아래 저작권 표시. 없으면 author
email: me@example.com            # 적으면 첫 화면에 연락 구역이 생긴다
icon: icon.png
color: { accent-color: "#6799fa" }
css: style.css                  # 기본 모양에 덧씌울 CSS. 아래 참고
dark: false                     # 시스템의 다크 모드를 따르지 않는다
```

## CSS 바꾸기

문서 폴더에 CSS 파일을 두고 `configure.yaml`에 경로를 적습니다.

```yaml
css: style.css
```

기본 CSS 다음에 불러오므로 바꿀 것만 적으면 됩니다. 쓸 수 있는 변수는 [variables.css](../builder/theme/includes/css/variables.css)에 있습니다.

```css
:root {
  --accent-color: #e4572e;   /* 연한 배경, 테두리, 그림자 색도 함께 바뀐다 */
  --text-main: #222;
}
.blog-post-item { border-radius: 4px; }
```

`url(그림.png)`처럼 가리킨 그림과 글꼴도 사이트에 복사합니다. `color`와 겹치면 이 파일이 앞섭니다. Marp 슬라이드 안쪽에는 적용되지 않습니다.

## 다크 모드

방문자의 시스템이 다크 모드면 어두운 색으로 보이고, 상단 메뉴의 버튼으로 바꿀 수 있습니다. 고른 모드는 방문자의 브라우저에 남습니다. CSS 파일의 `:root`에 적은 색은 두 모드에 모두 적용되므로, 밝은 색을 덧씌운 사이트는 `dark: false`로 끄거나(버튼도 사라집니다) 어두운 색을 따로 적습니다.

```css
:root[data-theme="dark"] { --accent-color: #ff8a65; }
```

Marp 슬라이드는 Marp 테마의 색을 그대로 씁니다.

## PDF로 저장

브라우저의 인쇄에서 「PDF로 저장」을 고릅니다. 메뉴와 버튼은 빠지고, 슬라이드와 카드는 모두 펼쳐집니다. 모양을 바꾸려면 위의 CSS 파일에 `@media print { }`로 적습니다.
