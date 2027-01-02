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
image: share.png                  # 그림이 없는 페이지를 공유할 때 보여줄 그림
color: { accent-color: "#6799fa" }
css: style.css                  # 기본 모양에 덧씌울 CSS. 아래 참고
dark: false                     # 시스템의 다크 모드를 따르지 않는다
marp_themes: themes/doc.css     # Marp 테마. 여러 개면 [a.css, b.css]
lang: en                        # 문서의 언어. 없으면 ko. 스크린 리더와 번역기가 본다
```

## 공유용 그림: image

`configure.yaml`에 `image`를 적으면, 그림이 없는 페이지(첫 화면, 목록, 그림 없는 글)를 공유할 때 이 그림을 보여줍니다(`og:image`). 문서 폴더 안의 파일이나 `https://` 주소를 적습니다. 글에 `thumbnail`이나 본문 그림이 있으면 그 그림이 앞섭니다. 문서 폴더의 파일은 `--url`로 사이트 주소를 알 때만 태그에 넣으며, GitHub Actions에서는 자동으로 압니다.

## CSS 바꾸기

문서 폴더에 CSS 파일을 두고 `configure.yaml`에 경로를 적습니다.

```yaml
css: style.css
```

기본 CSS 다음에 불러오므로 바꿀 것만 적으면 됩니다. 쓸 수 있는 변수는 [variables.css](https://github.com/chess-freak/underpromotion/blob/main/builder/theme/includes/css/variables.css)에 있습니다.

```css
:root {
  --accent-color: #e4572e;   /* 연한 배경, 테두리, 그림자 색도 함께 바뀐다 */
  --text-main: #222;
}
.blog-post-item { border-radius: 4px; }
```

### 모양을 바꾸는 변수

색 말고도 다음 값을 `:root`에 적어 바꿉니다. 적지 않으면 기본값입니다.

| 변수 | 기본값 | 바뀌는 것 |
| --- | --- | --- |
| `--page-width` | 창 높이에 따라 700~1600px | 가운데 본문의 폭. 좁은 화면(748px 미만)에는 적용되지 않습니다. |
| `--font` | Pretendard | 글꼴. 웹 글꼴은 파일에서 따로 불러옵니다. |
| `--radius` | `8px` | 카드, 버튼, 슬라이드 모서리의 둥글기 |
| `--section-title-size` | `1.75rem` | 구역 제목의 크기 |
| `--title-size` | `1.8rem`, 좁은 화면 `1.4rem` | 글 제목의 크기. 적으면 두 화면에 같이 적용됩니다. |
| `--banner-height` | `200px` | 제목 배너의 가장 낮은 높이 |
| `--banner-bar-height` | `56px` | 내려갔을 때 남는 배너 띠의 높이. `px`로 적습니다. |
| `--banner-blur` | `0px` | [배너 위아래의 번짐](writing.md#marp-글의-상세-화면) |
| `--card-width` | `320px` | `cards` 목록에서 카드 한 칸의 가장 좁은 폭 |
| `--card-gap` | `1.25rem` | `cards` 목록의 칸 사이 |
| `--icon-size` | `140px` | `icons` 목록의 아이콘 폭 |
| `--icon-gap` | `24px` | `icons` 목록의 아이콘 사이 |
| `--slide-around` 등 | | [슬라이드 크기](writing.md#슬라이드-크기) |

```css
:root {
  --page-width: 900px;
  --banner-height: 280px;
  --card-width: 260px;
}
```

소개의 목록은 보통의 Markdown 목록으로 보입니다. 옆으로 늘어놓고 싶다면 다음처럼 적습니다.

```css
.about-description ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; padding: 0; list-style: none; }
```

`url(그림.png)`처럼 가리킨 그림과 글꼴도 사이트에 복사합니다. `color`와 겹치면 이 파일이 앞섭니다. Marp 슬라이드 안쪽에는 적용되지 않습니다.

## 다크 모드

방문자의 시스템이 다크 모드면 어두운 색으로 보이고, 오른쪽 아래의 버튼으로 바꿀 수 있습니다. 고른 모드는 방문자의 브라우저에 남습니다. CSS 파일의 `:root`에 적은 색은 두 모드에 모두 적용되므로, 밝은 색을 덧씌운 사이트는 `dark: false`로 끄거나(버튼도 사라집니다) 어두운 색을 따로 적습니다.

```css
:root[data-theme="dark"] { --accent-color: #ff8a65; }
```

강조색 바탕에 놓는 글자색은 `--accent-contrast`입니다. 밝은 화면은 흰색, 어두운 화면은 검정입니다.

Marp 슬라이드는 `theme`을 적지 않으면 사이트의 밝고 어두운 색을 따릅니다. `theme`을 고른 문서와 `class: invert`를 적은 장은 테마의 색 그대로입니다. 그림의 색은 바뀌지 않습니다.

## Marp 테마

문서 폴더에 [Marp 테마 CSS](https://marpit.marp.app/theme-css)를 두고 `configure.yaml`의 `marp_themes`에 경로를 적으면, 글에서 `theme`과 `size`로 골라 씁니다. 첫 줄의 `@theme` 이름이 있어야 하고, `@size`로 크기를 더합니다.

```css
/* @theme doc */
/* @size a4 794px 1123px */
@import 'default';

section {
  width: 794px;
  height: 1123px;
  place-content: start stretch;   /* default 테마는 세로 가운데에 놓는다 */
}
```

`url()`로 가리킨 그림과 글꼴은 사이트에 복사합니다. `@import`는 `'default'` 같은 테마 이름과 웹 주소만 되고 다른 CSS 파일은 불러오지 않습니다. 웹 글꼴은 `@import` 대신 테마 파일의 `@font-face`로 적습니다. 예시는 [데모의 테마](https://github.com/chess-freak/underpromotion/blob/main/demo/themes/doc.css)입니다. `css`에 적은 파일은 여전히 슬라이드 안쪽에 적용되지 않습니다.

## PDF로 저장

브라우저의 인쇄에서 「PDF로 저장」을 고릅니다. 메뉴와 버튼은 빠지고, 슬라이드와 카드는 모두 펼쳐집니다. 모양을 바꾸려면 위의 CSS 파일에 `@media print { }`로 적습니다.
