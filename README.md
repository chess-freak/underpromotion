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

## 타깃

| target | 보이는 모습 | 자동으로 정해지는 폴더 |
| --- | --- | --- |
| `about` | 첫 화면의 소개 | `about`, `소개`(파일 이름도 가능) |
| `portfolio` | 썸네일 카드와 상세 페이지 | `portfolio`, `projects`, `포트폴리오`, `프로젝트` |
| `post` | 블로그 목록과 글 | `post`, `posts`, `blog`, `블로그`, `글` |

문서에 적은 `target`, `configure.yaml`의 `source`, 폴더 이름 순으로 정합니다. 모두 없으면 `post`가 됩니다. 단, `configure.yaml`에 `sections`를 적었다면 사이트에서 빠지고 빌드할 때 알려줍니다. `README.md` 같은 저장소 안내 문서와 `draft: true`인 문서도 넣지 않습니다.

문서 맨 위의 설정은 모두 선택입니다.

```yaml
---
target: portfolio
title: 프로젝트 이름              # 없으면 첫 번째 # 제목
date: 2026-01-31                 # 없으면 파일 이름의 날짜, 그다음 처음 커밋된 날
tags: [개인 프로젝트, 게임]
thumbnail: thumb.png             # 문서 기준 경로. 없으면 본문의 첫 그림
summary: 한 줄 소개
preview: https://example.com/    # 상세 페이지에 띄울 주소나 <iframe>
social:
  - { title: github, info: Code, url: https://github.com/owner/project }
---
```

`preview`를 쓰는 문서는 본문을 `<!-- card:제목 -->`으로 나누면 슬라이드가 됩니다. 그림과 파일은 문서가 가리키는 것만 사이트에 복사합니다.

## configure.yaml

없어도 됩니다. 사이트 이름이나 첫 화면의 구역을 정할 때 문서 폴더에 둡니다. 전체 예시는 [example/](example/)에 있습니다.

```yaml
title: 내 포트폴리오
description: 사이트 설명
author: 이름
copyright: 이름                   # 맨 아래 저작권 표시. 없으면 author
email: me@example.com            # 적으면 연락 구역이 생긴다
icon: icon.png
color: { accent-color: "#6799fa" }
sections:
  - { title: 소개, target: about, source: 소개.md }
  - { title: 게임, target: portfolio, tag: 게임 }
  - { title: 기타 작업물, target: portfolio }   # 다른 구역에 없는 나머지
  - { title: 블로그, target: post, limit: 4 }
  - { title: 활동, items: [교육 활동], nav: false }   # 상단 메뉴에서는 뺀다
```

## 빌더 개발

```bash
npm install
npm test
npm run example
```

| 위치 | 내용 |
| --- | --- |
| `bin/`, `lib/` | 명령과 빌더 |
| `templates/`, `_layouts/`, `_includes/`, `search/` | 화면을 그리는 Liquid 템플릿 |
| `style/`, `js/`, `img/` | 사이트에 함께 넣는 정적 파일 |
| `example/` | [데모 사이트](https://chess-freak.github.io/underpromotion/)의 문서 |
| `.github/workflows/build.yml` | 문서 저장소가 부르는 워크플로 |

`main`에 push하면 데모 사이트가 배포되고, `@main`을 쓰는 문서 저장소에도 다음 빌드부터 적용됩니다.
