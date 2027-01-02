# page.yaml: 페이지 구성

글을 모아 보여주는 페이지마다 주소와 소스를 적습니다. 글 하나를 어떻게 열지는 여기가 아니라 [글 옆의 yaml](writing.md#글-옆의-yaml)에 적습니다.

```yaml
pages:
  - link: /blog/
    title: 블로그
    description: 작업하며 배운 것을 정리합니다
    source: docs/blog

  - link: /                      # 여러 소스를 보여주는 페이지는 sections로 나눈다
    sections:
      - { title: 소개, source: docs/소개.md, type: profile }
      - { title: 게임, source: docs/projects, tag: 게임 }
      - { title: 기타 작업물, source: docs/projects, exclude_tag: 게임, nav: false }
      - { title: 블로그, source: docs/blog, limit: 4 }
      - { title: 활동, items: [교육 활동] }   # 문서 없이 바로 적는 목록
```

| 설정 | 뜻 |
| --- | --- |
| `link` | 페이지 주소. 적은 순서가 메뉴 순서다 |
| `source` | 보여줄 문서나 폴더. `page.yaml`이 있는 폴더에서 본 경로 |
| `sources` | `source` 대신 여러 개를 [원하는 순서](#순서를-정하기-sources)로 |
| `type` | 보여줄 모양([아래 표](#목록의-모양-type)). 없으면 파일은 `profile`, 폴더는 이름에 따라 `cards`나 `rows` |
| `tag`, `exclude_tag` | 이 태그가 있는 문서만, 또는 이 태그가 있는 문서를 빼고 |
| `limit` | 최대 개수. 첫 화면에서는 같은 문서를 모아 둔 페이지로 가는 「더보기」가 붙는다 |
| `sort` | `newest`(기본), `oldest`, `title` |
| `nav: false` | 상단 메뉴에서 뺀다 |

`page.yaml`이 있으면 어느 `source`에도 들지 않은 문서는 빼고, 빌드할 때 알려줍니다. `page.yaml`이 없으면 폴더 이름으로 첫 화면과 블로그 목록을 자동으로 만듭니다. `소개.md`, `about.md`, 그리고 맨 위나 `docs/`의 `index.md`는 소개가 됩니다.

`source`에 없는 경로를 적으면 경고하며, 비슷한 경로가 있으면 함께 알려줍니다.

## 순서를 정하기: sources

여러 문서와 폴더를 적은 순서대로 놓습니다. 폴더 안의 글은 `sort`를 따르고, 같은 글은 처음 나온 자리에 한 번만 넣습니다. 앞세울 글만 적고 나머지는 폴더로 받으면 됩니다.

```yaml
- title: 프로젝트
  sources:
    - docs/projects/notation.md
    - docs/projects/chess.md
    - docs/projects          # 나머지
```

## 목록의 모양: type

`type`은 목록의 모양만 정합니다. 글의 상세 페이지는 어느 목록에서 열어도 같습니다.

| `type` | 페이지에서 보이는 모양 |
| --- | --- |
| `rows` | 날짜, 태그, 제목, 첫 문단이 있는 줄 |
| `cards` | 16:9 자리에 자르지 않고 넣은 썸네일, 제목, 요약, 태그 |
| `icons` | 앱 아이콘 같은 정사각 썸네일과 제목 |
| `collection` | 목록 대신 [글 전체를 차례로 펼침](#글-전체를-펼치기-type-collection) |
| `text`, `profile` | [본문을 그대로](#본문-구역-text-profile) |
| `timeline` | `items`에 적은 기간과 설명 |

적지 않으면 `portfolio`, `projects`, `포트폴리오`, `프로젝트` 폴더는 `cards`, 그 밖의 폴더는 `rows`입니다. 썸네일이 없는 글은 `icons`와 `cards`의 그림 자리에 제목을 씁니다. 검색 결과의 모양은 바뀌지 않습니다.

## 제목 줄의 버튼: buttons

구역의 제목 오른쪽에 버튼을 놓습니다. 전체 목록이나 저장소로 이을 때 씁니다.

```yaml
      - title: 예시
        source: docs/프로젝트.md
        type: text
        buttons:
          - { label: 전체 보기, url: /projects/ }
          - { label: GitHub, icon: github, url: https://github.com/chess-freak }
```

`label`, `icon`, `url`은 [글의 buttons](writing.md#글-옆의-yaml)와 같이 적습니다. `url`의 상대 경로와 `icon`의 그림 파일은 `page.yaml`이 있는 폴더를 기준으로 찾습니다. 바깥 주소는 새 탭에서 열립니다. 좁은 화면에서는 아이콘만 남습니다. `title`이 없는 구역과 `intro` 구역에는 놓을 수 없습니다.

## 본문 구역 (text, profile)

문서의 본문을 그대로 보여주는 구역은 두 가지입니다.

| type | 모양 |
| --- | --- |
| `text` | 본문만 보여줍니다. 조직 원칙, 연락, 안내처럼 글만 놓을 때 씁니다. |
| `profile` | 본문 옆에 [글 옆의 yaml](writing.md#글-옆의-yaml)의 `thumbnail`을 놓습니다. `image_position: right`면 오른쪽입니다. |

```yaml
      - { title: 연락, type: text, source: docs/연락.md }
      - { title: 소개, type: profile, source: docs/소개.md }
```

`marp: true`인 글은 어느 쪽에 적어도 슬라이드로 보입니다. `about`은 `profile`과 똑같이 동작하므로 기존 설정은 고치지 않아도 됩니다.

## 글 전체를 펼치기: type: collection

하나씩 누르지 않고 모든 글을 이어서 읽는 페이지를 만듭니다. 필요 없으면 이 항목을 지웁니다.

```yaml
- link: /projects/all/
  title: 전체 보기
  source: docs/projects
  type: collection
```

- `notes: true`를 적으면 장의 발표자 노트(HTML 주석)를 **문서에만** 그 장의 본문 아래에 펼칩니다. 슬라이드에는 나오지 않습니다. 상세 페이지는 [글 옆 yaml의 `notes`](writing.md#발표자-노트-notes)를 따로 따릅니다.
- 장의 쪽 번호(`paginate`)는 글이 바뀌어도 이어서 매깁니다.
- 모을 때 뺄 장은 `exclude`에 그 장의 `_class`를 적습니다. 예를 들어 `exclude: [app]`은 `<!-- _class: app -->`을 적은 장을 문서, 슬라이드, PDF에서 모두 뺍니다. 상세 페이지에는 그대로 있습니다.

```yaml
    - { source: docs/projects, type: collection, exclude: [app] }
```

발표자 노트로는 슬라이드에 넣기에는 긴 설명을 적습니다.

```markdown
## 좌표 계산과 공격 분리

- 두 컴포넌트로 나눴습니다.

<!--
기존에는 무기 클래스가 좌표 계산과 공격을 함께 처리했습니다.
-->
```

- 노트 안의 Markdown은 본문처럼 보이고, `<div class="note">`로 감싸므로 `css`에 지정한 파일에서 모양을 바꿀 수 있습니다.
- `_class` 같은 Marp 지시어와 `<!-- fit -->`은 노트가 아닙니다. 그 밖의 주석은 줄 가운데에 적은 것도 펼칩니다.
- 처음부터 슬라이드로 여는 글(`view: slide`나 `autoplay`를 적은 글)은 모든 장을 펼치므로 노트가 나오지 않습니다.
- 주석은 `notes`를 적든 적지 않든 배포하는 페이지에서 지웁니다. `notes`를 적으면 노트는 본문으로만 남습니다. 문서 저장소가 공개라면 원본 Markdown에서는 읽을 수 있습니다.
- `-->`로 닫지 않은 주석은 블록 끝까지 지우고 경고합니다.

- 맨 위의 색인을 누르면 그 글로 이동합니다. 스크롤하면 색인이 상단 메뉴 밑에 남고, 읽는 글을 강조하며 그 글의 배너를 배경으로 씁니다. 좁은 화면에서는 색인을 옆으로 밉니다.
- 제목이 페이지 제목과 같은 글은 표지로 보고 색인에 넣지 않습니다.
- 다음 글의 배너는 색인의 배경 위로 올라오고, 맨 아래가 색인에 들어오면 색인의 배경이 됩니다. 배너의 제목은 올라오는 동안 색인의 자기 이름으로 옮겨 가 겹쳐지며 강조됩니다.
- `index: false`를 적으면 색인을 만들지 않습니다. 이때는 각 글의 배너 띠가 상단 메뉴 밑에 남습니다. 기본은 `true`입니다.
- 글이 하나뿐이면 색인이 없고, 배너가 올라가다가 아래쪽 띠만 상단 메뉴 밑에 남습니다. 상세 페이지는 [글 옆 yaml의 `dock`](writing.md#배너-띠-dock)을 따릅니다.
- 글마다 상세 페이지와 같은 제목 배너로 시작하고, 배너를 누르면 상세 페이지로 갑니다. 다음 글의 본문은 스크롤하면 떠오르며, 움직임을 줄이도록 설정했거나 지원하지 않는 브라우저에서는 처음부터 보입니다.
- 오른쪽 아래의 슬라이드 버튼은 배너를 빼고 모든 Marp 글의 장을 하나의 슬라이드처럼 이어 넘깁니다. Marp가 아닌 글은 문서 그대로 남습니다. 이 상태로 인쇄하면 용지가 슬라이드 크기에 맞춰지고 한 장이 한 쪽이 됩니다. 글마다 크기가 다르면 첫 글을 따릅니다. 오른쪽 아래의 PDF 버튼은 지금 보는 모양(문서나 슬라이드)의 PDF를 내려받습니다. 파일은 `build`할 때 Chrome으로 만듭니다. 미리보기와 Chrome이 없는 컴퓨터에서는 만들지 않고, 만들다 실패하면 경고를 남기고 배포를 계속합니다. 이때는 버튼이 브라우저의 인쇄 창을 엽니다.
- [Marp 글](writing.md#marp-글의-상세-화면)은 배너 아래에 문서를 놓습니다. 상세 페이지가 슬라이드로 열리는 글은 모든 장을 펼칩니다.
- `iframe`은 실행하지 않고, PDF에 나오는 것과 같은 그림(`data-poster`)이나 `title`과 주소를 보여줍니다. 앱은 상세 페이지에서 씁니다.
- 인쇄하면 글마다 새 쪽에서 시작합니다.
- 첫머리에 이름이나 연락처를 두려면 첫 화면처럼 `sections`에 적습니다. [intro](#이름과-한-줄-소개-intro)로 시작하는 페이지에는 페이지 제목이 나오지 않고, `title`은 메뉴와 브라우저 탭에 씁니다.

```yaml
- link: /projects/all/
  title: 전체 보기
  sections:
    - { type: intro, title: 내 이름, description: 한 줄 소개 }
    - { source: docs/연락.md, type: text }
    - { source: docs/projects, type: collection }
```

- 글이 많거나 영상과 `iframe`이 있으면 페이지가 무거워집니다.

`tag`, `limit`, `sort`, `sources`를 함께 쓸 수 있습니다.

### 한 화면에 여러 장

모아보기의 「슬라이드로 보기」에서 한 화면에 장을 여러 개 놓습니다. `type: collection` 항목에 적습니다.

```yaml
- link: /projects/all/
  title: 전체 보기
  source: docs/projects
  type: collection
  per_screen: { landscape: 3, portrait: 1 }
  fill: projects
```

| 설정 | 값 | 뜻 |
| --- | --- | --- |
| `per_screen` | `landscape`, `portrait`에 각각 `1`~`3` | 화면 방향마다 한 화면에 놓는 장 수. 가로 화면은 나란히, 세로 화면은 위아래로 놓습니다. 적지 않은 방향은 `1`입니다 |
| `fill` | `slides`(기본), `projects` | `slides`는 모든 장을 순서대로, `projects`는 글마다 첫 장만 놓습니다. `projects`에서 장을 누르면 그 글로 갑니다 |

- 2장 이상일 때 가로 화면은 [`portrait`](writing.md#세로-화면용-슬라이드-portrait)로 지정한 세로용 슬라이드를, 세로 화면은 원래 슬라이드를 씁니다. 세로용이 없는 글은 원래 슬라이드가 작게 놓입니다.
- 장을 여러 개 놓거나 `fill: projects`일 때는 `autoplay`로 스스로 넘어가지 않습니다.
- 인쇄와 PDF는 지금처럼 모든 장을 한 쪽에 한 장씩 놓습니다.

## 이름과 한 줄 소개: intro

문서 없이 큰 제목과 한 줄 소개를 놓습니다. 원하는 순서에 적고, `title`과 `description`은 적은 것만 보입니다. 메뉴에는 들지 않지만, `menu`를 적으면 그 이름으로 첫 화면의 메뉴에 넣습니다.

```yaml
- { type: intro, menu: 소개, title: 내 이름, description: 한 줄 소개 }
```

`page.yaml`에 첫 화면(`/`)을 적지 않은 사이트는 `configure.yaml`의 `title`과 `description`으로 맨 위에 자동으로 놓습니다. 다른 구역도 `title`을 적지 않으면 제목 없이 내용만 나오고 메뉴에 들지 않습니다.

## 타임라인

경력, 교육, 수상 이력은 문서 없이 `items`에 적습니다. `title`은 꼭 있어야 하고 `period`와 `description`은 선택입니다. 적은 순서대로 나옵니다. `{ }` 안에 쓰는 값에 쉼표가 있으면 따옴표로 묶습니다.

```yaml
- title: 경력
  type: timeline
  items:
    - { period: 2024.03 – 2025.02, title: 회사 이름, description: 맡은 일 }
    - { period: 2023, title: 공모전 수상 }
```

## 첫 화면의 슬라이드

`text`나 `profile` 구역에 `marp: true`인 문서를 적으면 슬라이드로 보여줍니다. 대표 프로젝트를 한 장에 하나씩 소개할 때 씁니다. 첫 화면의 이름과 소개는 아래의 `intro` 구역으로 놓습니다.

```yaml
- { title: 프로젝트, source: docs/프로젝트.md, type: text }
```

```markdown
---
marp: true
---

![bg left:58% contain](projects/notation-screen.png)
```

## 첫 화면의 메뉴

좁은 화면에서 메뉴가 넘치면, 스크롤해 내려가는 동안 보고 있는 구역의 항목이 보이도록 메뉴가 옆으로 따라 움직입니다. 방문자가 메뉴를 직접 옆으로 넘기면 멈추고, 메뉴 항목을 누르면 다시 따라갑니다. 설정은 없습니다.

## 연락 구역

`page.yaml`에 첫 화면(`link: /`)을 적으면 연락 구역이 자동으로 붙지 않습니다. 필요하면 Markdown 문서를 `text` 구역으로 적습니다.

```yaml
      - { title: 연락, source: docs/연락.md, type: text }
```

```markdown
궁금한 점이 있으면 언제든 환영합니다.

[메일 보내기](mailto:me@example.com)
```

첫 화면을 적지 않은 사이트는 `configure.yaml`에 `email`이 있으면 연락 구역이 생깁니다.

## 글의 주소

글의 주소는 파일 경로로 정합니다. 타입이 정해지는 폴더(위 표)부터가 주소이고, 그런 폴더가 없으면 경로에서 맨 앞의 `docs/`만 뺍니다. `page.yaml`을 바꿔도 주소는 그대로입니다.

| 문서 | 글의 주소 |
| --- | --- |
| `docs/blog/2026/글.md` | `/blog/2026/글.html` |
| `docs/projects/chess.md` | `/projects/chess.html` |
| `docs/works/chess.md` | `/works/chess.html` |

파일을 옮기거나 이름을 바꾸면 주소도 바뀝니다. 글 옆의 yaml에 `link`를 적으면 그 주소를 씁니다.
