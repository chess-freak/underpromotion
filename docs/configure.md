# configure.yaml: 사이트 정보와 모양

모두 선택입니다.

```yaml
title: 내 포트폴리오              # 없으면 폴더 이름
description: 사이트 설명
keywords: 포트폴리오, 블로그
author: 이름
copyright: 이름                   # 맨 아래 저작권 표시. 없으면 author
email: me@example.com            # 적으면 첫 화면에 연락 구역이 생긴다
icon: icon.png
color: { accent-color: "#6799fa" }
css: style.css                  # 기본 모양에 덧씌울 CSS. 아래 참고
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

소개의 목록은 보통의 Markdown 목록으로 보입니다. 옆으로 늘어놓고 싶다면 다음처럼 적습니다.

```css
.about-description ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; padding: 0; list-style: none; }
```

`url(그림.png)`처럼 가리킨 그림과 글꼴도 사이트에 복사합니다. `color`와 겹치면 이 파일이 앞섭니다. Marp 슬라이드 안쪽에는 적용되지 않습니다.
