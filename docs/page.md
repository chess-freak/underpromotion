# page.yaml: 페이지 구성

페이지마다 주소와 보여줄 소스를 적습니다. 페이지는 두 종류입니다.

- `type`을 적으면 글을 모아 보여주는 **목록**
- `view`를 적으면 글 하나를 여는 **페이지**

## 목록 페이지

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

## 목록의 모양: type

| `type` | 페이지에서 보이는 모양 | 문서의 상세 페이지 | 자동으로 정해지는 폴더 |
| --- | --- | --- | --- |
| `about` | 본문 전체 | 없음 | `about`, `소개` |
| `portfolio` | 썸네일 카드 | 프로젝트 화면 | `portfolio`, `projects`, `포트폴리오`, `프로젝트` |
| `post` | 날짜와 제목 목록 | 블로그 글 | `post`, `posts`, `blog`, `블로그`, `글` |

한 문서를 여러 페이지에서 다른 타입으로 보여주면, 상세 페이지는 첫 화면이 아닌 페이지의 타입을 따릅니다.

## 글을 여는 페이지: view

글은 목록에서 누르면 저절로 열리고, `marp: true`가 있는 글은 `marp-reactive`, 나머지는 `md` 모양으로 보입니다.

주소나 모양을 직접 정하고 싶은 글만 `page.yaml`에 `view`를 적은 페이지로 추가합니다. 목록에서 그 글을 눌러도 이 페이지가 열립니다.

```yaml
pages:
  - link: /notation            # 글의 주소
    view: split
    source: [https://example.com/, docs/projects/notation.md]   # [왼쪽, 오른쪽]
  - { link: /slides, view: marp, source: docs/blog/슬라이드.md }
```

| `view` | 모양 |
| --- | --- |
| `md` | 보통 글 |
| `marp` | [Marp](https://marp.app/) 슬라이드. `theme`, `size`, `paginate`, `![bg]` 등을 그대로 쓴다. 화면 폭에 맞춰 통째로 커지고 작아지며, 한 장을 넘친 내용은 잘린다 |
| `marp-reactive` | Marp 테마와 배경을 쓰는 반응형 슬라이드. 좁은 화면에서도 글자 크기를 지키며 줄이 바뀌고, 내용이 길면 장이 늘어난다. 좌우로 나눈 배경은 위아래로 놓인다 |
| `split` | 소스 두 개를 나란히 놓는다. 좁은 화면에서는 오른쪽이 위로 온다 |

`split`의 소스에는 `.md`, 웹 주소, 그림, PDF, `<iframe>`을 적을 수 있고 하나는 `.md`여야 합니다. `.md`는 `---`마다 카드로 나뉘고 각 장의 첫 제목이 카드 제목이 됩니다. `marp: true`가 있으면 슬라이드로 보입니다. 제목과 태그는 처음 적은 `.md`를 따릅니다.

이 페이지는 `nav: true`를 적을 때만 상단 메뉴에 나옵니다. `title`을 적으면 글의 제목 대신 씁니다.

## 글의 주소

따로 정하지 않은 글의 주소는 글이 나오는 목록 페이지의 `link` 뒤에 `source` 안의 경로를 붙인 것입니다. 여러 페이지에 나오면 첫 화면이 아닌 페이지를 따릅니다.

| 문서 | 목록 페이지 | 글의 주소 |
| --- | --- | --- |
| `docs/blog/2026/글.md` | `/blog/` (`source: docs/blog`) | `/blog/2026/글.html` |
| `docs/projects/chess.md` | `/` (`source: docs/projects`) | `/chess.html` |

`page.yaml`이 없으면 파일 경로가 그대로 주소가 됩니다.
