# 사이트 정보와 모양 (베타)

[사이트 정보와 모양](../configure.md)에 더해지는 기능입니다. 쓰는 법은 [베타 안내](README.md)를 보세요.

## 설정

`configure.yaml`에 다음을 적을 수 있습니다.

```yaml
dark: false                     # 시스템의 다크 모드를 따르지 않는다
marp_themes: themes/doc.css     # Marp 테마. 여러 개면 [a.css, b.css]
lang: en                        # 문서의 언어. 없으면 ko. 스크린 리더와 번역기가 본다
```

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

`url()`로 가리킨 그림과 글꼴은 사이트에 복사합니다. `@import`는 `'default'` 같은 테마 이름과 웹 주소만 되고 다른 CSS 파일은 불러오지 않습니다. 웹 글꼴은 `@import` 대신 테마 파일의 `@font-face`로 적습니다. 예시는 [데모의 테마](../../demo/themes/doc.css)입니다. `css`에 적은 파일은 여전히 슬라이드 안쪽에 적용되지 않습니다.

## PDF로 저장

브라우저의 인쇄에서 「PDF로 저장」을 고릅니다. 메뉴와 버튼은 빠지고, 슬라이드와 카드는 모두 펼쳐집니다. 모양을 바꾸려면 위의 CSS 파일에 `@media print { }`로 적습니다.
