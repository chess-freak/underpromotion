# Underpromotion

Markdown 문서만 있는 저장소를 포트폴리오와 블로그 사이트로 만드는 npm 패키지와 GitHub Action입니다. 사용하는 저장소에는 문서와 짧은 워크플로 하나만 둡니다.

## 사이트 붙이기

1. 문서 저장소에 `.github/workflows/site.yml`을 추가합니다.

   ```yaml
   name: 사이트
   on:
     push: { branches: [main] }
     workflow_dispatch:
   permissions: { contents: read, pages: write, id-token: write }
   jobs:
     site:
       uses: chess-freak/underpromotion/.github/workflows/build.yml@main
   ```

2. 저장소 Settings → Pages에서 Source를 **GitHub Actions**로 바꿉니다.
3. Markdown을 push합니다.

문서가 하위 폴더에 있으면 `with: { docs_dir: 폴더 }`를 추가합니다.

## 내 컴퓨터에서 보기

Node.js 22 이상이 필요합니다. 문서 폴더에서 실행하면 저장할 때마다 새로고침됩니다.

```bash
npx github:chess-freak/underpromotion preview
npx github:chess-freak/underpromotion build --out _site
```

## 구조

Markdown은 모두 소스입니다. 사이트 정보는 `configure.yaml`, 페이지 구성은 `page.yaml`에 적습니다. 둘 다 선택이고, 전체 예시는 [demo/](demo/)에 있습니다.

```
configure.yaml        사이트 이름, 이메일, 색, CSS
page.yaml             페이지마다 링크, 소스, 보여줄 타입
docs/                 소스. 폴더 이름과 구조는 자유
├ 소개.md
├ projects/
└ blog/
```

## page.yaml

```yaml
pages:
  - link: /blog/
    title: 블로그
    description: 작업하며 배운 것을 정리합니다
    source: docs/blog
    type: post

  - link: /                      # 여러 소스를 보여주는 페이지는 sections로 나눈다
    sections:
      - { title: 소개, source: docs/소개.md, type: about }
      - { title: 게임, source: docs/projects, type: portfolio, tag: 게임 }
      - { title: 기타 작업물, source: docs/projects, type: portfolio, exclude_tag: 게임, nav: false }
      - { title: 블로그, source: docs/blog, type: post, limit: 4 }
      - { title: 활동, items: [교육 활동] }   # 문서 없이 바로 적는 목록
```

| 설정 | 뜻 |
| --- | --- |
| `link` | 페이지 주소. 적은 순서가 메뉴 순서다 |
| `source` | 보여줄 문서나 폴더. `page.yaml`이 있는 폴더에서 본 경로 |
| `type` | 보여줄 모양(아래 표). 없으면 파일은 `about`, 폴더는 이름에 따라 정하고 모르는 이름이면 `post` |
| `tag`, `exclude_tag` | 이 태그가 있는 문서만, 또는 이 태그가 있는 문서를 빼고 |
| `limit` | 최대 개수. 첫 화면에서는 같은 문서를 모아 둔 페이지로 가는 「더보기」가 붙는다 |
| `sort` | `newest`(기본), `oldest`, `title` |
| `nav: false` | 상단 메뉴에서 뺀다 |

`page.yaml`이 있으면 어느 `source`에도 들지 않은 문서는 빼고, 빌드할 때 알려줍니다. `page.yaml`이 없으면 폴더 이름으로 타입을 정해 첫 화면과 블로그 목록을 자동으로 만듭니다.

## 목록의 타입

| `page.yaml`의 type | 페이지에서 보이는 모양 | 문서의 상세 페이지 | 자동으로 정해지는 폴더 |
| --- | --- | --- | --- |
| `about` | 본문 전체 | 없음 | `about`, `소개` |
| `portfolio` | 썸네일 카드 | 프로젝트 화면 | `portfolio`, `projects`, `포트폴리오`, `프로젝트` |
| `post` | 날짜와 제목 목록 | 블로그 글 | `post`, `posts`, `blog`, `블로그`, `글` |

한 문서를 여러 페이지에서 다른 타입으로 보여주면, 상세 페이지는 첫 화면이 아닌 페이지의 타입을 따릅니다. `README.md` 같은 저장소 안내 문서와 `draft: true`인 문서는 넣지 않습니다.

## 글의 타입

글을 열었을 때의 모양은 글 맨 위의 `type`으로 정합니다.

| 글의 type | 모양 |
| --- | --- |
| `md` | 보통 글. 적지 않으면 이것 |
| `split-preview` | 한쪽에 `preview`, 다른 쪽에 설명 카드. 좁은 화면에서는 위아래로 놓인다. `---`마다 카드가 나뉘고 각 장의 첫 제목이 카드 제목이 된다 |
| `marp` | [Marp](https://marp.app/) 슬라이드. `theme`, `size`, `paginate`, `![bg]` 등을 그대로 쓴다. 화면 폭에 맞춰 통째로 커지고 작아지며, 한 장을 넘친 내용은 잘린다 |
| `marp-reactive` | Marp 테마와 배경을 쓰는 반응형 슬라이드. 좁은 화면에서도 글자 크기를 지키며 줄이 바뀌고, 내용이 길면 장이 늘어난다. 좌우로 나눈 배경은 위아래로 놓인다 |

`---` 위에는 빈 줄을 둡니다. 붙여 쓰면 Markdown이 윗줄을 제목으로 읽습니다.

글 맨 위의 설정은 모두 선택입니다.

```yaml
---
type: split-preview
title: 프로젝트 이름              # 없으면 첫 번째 # 제목
date: 2026-01-31                 # 없으면 파일 이름의 날짜, 그다음 처음 커밋된 날
tags: [개인 프로젝트, 게임]
thumbnail: thumb.png             # 문서 기준 경로. 없으면 본문의 첫 그림
summary: 한 줄 소개
preview: https://example.com/    # split-preview에 띄울 주소나 <iframe>
social:
  - { title: github, info: Code, url: https://github.com/owner/project }
---
```

그림과 파일은 문서가 가리키는 것만 사이트에 복사합니다.

## configure.yaml

사이트 정보를 적습니다. 모두 선택입니다.

```yaml
title: 내 포트폴리오              # 없으면 폴더 이름
description: 사이트 설명
keywords: Game Programmer
author: 이름
copyright: 이름                   # 맨 아래 저작권 표시. 없으면 author
email: me@example.com            # 적으면 첫 화면에 연락 구역이 생긴다
icon: icon.png
color: { accent-color: "#6799fa" }
css: style.css                  # 기본 모양에 덧씌울 CSS. 아래 「CSS 바꾸기」 참고
```

## CSS 바꾸기

문서 폴더에 CSS 파일을 두고 `configure.yaml`에 경로를 적습니다.

```yaml
css: style.css
```

기본 CSS 다음에 불러오므로 바꿀 것만 적으면 됩니다. 쓸 수 있는 변수는 [variables.css](builder/theme/includes/css/variables.css)에 있습니다.

```css
:root {
  --accent-color: #e4572e;   /* 연한 배경, 테두리, 그림자 색도 함께 바뀐다 */
  --text-main: #222;
}
.blog-post-item { border-radius: 4px; }
```

`url(그림.png)`처럼 가리킨 그림과 글꼴도 사이트에 복사합니다. `color`와 겹치면 이 파일이 앞섭니다. Marp 슬라이드 안쪽에는 적용되지 않습니다.

## 빌더 개발

```bash
npm install
npm test
npm run demo
```

```
builder/                     npm 패키지에 들어가는 빌더
├ cli.js, build.js, …        명령과 빌드 스크립트
└ theme/
  ├ layouts/, includes/      화면 틀과 조각(Liquid)
  ├ pages/                   첫 화면, 글 목록, 검색, 404
  └ static/                  사이트에 그대로 복사하는 js, 글꼴, 아이콘
demo/                        데모 사이트의 문서. 다른 문서 저장소와 같은 모양이다
tests/                       빌더 테스트
.github/workflows/
├ build.yml                  문서 저장소가 부르는 워크플로
├ pages.yml                  demo/를 데모 사이트로 배포
└ test.yml                   빌더 테스트
```

[데모 사이트](https://chess-freak.github.io/underpromotion/)도 다른 문서 저장소와 똑같이 `build.yml`로 만듭니다. `main`에 push하면 데모 사이트가 배포되고, `@main`을 쓰는 문서 저장소에도 다음 빌드부터 적용됩니다.
