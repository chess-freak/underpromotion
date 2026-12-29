# page.yaml: 페이지 구성

글을 모아 보여주는 페이지마다 주소와 소스를 적습니다. 글 하나를 어떻게 열지는 여기가 아니라 [글 옆의 yaml](writing.md#글-옆의-yaml)에 적습니다.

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

## 타임라인

경력, 교육, 수상 이력은 문서 없이 `items`에 적습니다. `title`은 꼭 있어야 하고 `period`와 `description`은 선택입니다. 적은 순서대로 나옵니다. `{ }` 안에 쓰는 값에 쉼표가 있으면 따옴표로 묶습니다.

```yaml
- title: 경력
  type: timeline
  items:
    - { period: 2024.03 – 2025.02, title: 회사 이름, description: 맡은 일 }
    - { period: 2023, title: 공모전 수상 }
```

## 목록의 모양: type

| `type` | 페이지에서 보이는 모양 | 문서의 상세 페이지 | 자동으로 정해지는 폴더 |
| --- | --- | --- | --- |
| `about` | 본문 전체 | 없음 | `about`, `소개` |
| `portfolio` | 썸네일 카드 | 프로젝트 화면 | `portfolio`, `projects`, `포트폴리오`, `프로젝트` |
| `post` | 날짜와 제목 목록 | 블로그 글 | `post`, `posts`, `blog`, `블로그`, `글` |

한 문서를 여러 페이지에서 다른 타입으로 보여주면, 상세 페이지는 첫 화면이 아닌 페이지의 타입을 따릅니다.

## 글의 주소

글의 주소는 파일 경로로 정합니다. 타입이 정해지는 폴더(위 표)부터가 주소이고, 그런 폴더가 없으면 경로에서 맨 앞의 `docs/`만 뺍니다. `page.yaml`을 바꿔도 주소는 그대로입니다.

| 문서 | 글의 주소 |
| --- | --- |
| `docs/blog/2026/글.md` | `/blog/2026/글.html` |
| `docs/projects/chess.md` | `/projects/chess.html` |
| `docs/works/chess.md` | `/works/chess.html` |

파일을 옮기거나 이름을 바꾸면 주소도 바뀝니다. 글 옆의 yaml에 `link`를 적으면 그 주소를 씁니다.
