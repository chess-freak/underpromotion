# 페이지 구성 (베타)

[페이지 구성](../page.md)에 더해지는 기능입니다. 쓰는 법은 [베타 안내](README.md)를 보세요.

## 목록의 모양: list

`type: portfolio`나 `type: post`인 구역은 `list`로 목록의 생김새만 바꿀 수 있습니다. 글을 열었을 때의 화면은 `type`을 따르므로 달라지지 않습니다.

```yaml
- { title: 블로그, source: docs/blog, type: post, list: cards }
```

| `list` | 모양 | 적지 않았을 때 |
| --- | --- | --- |
| `rows` | 날짜, 태그, 제목, 첫 문단이 있는 줄 | `post` |
| `icons` | 앱 아이콘 같은 정사각 썸네일과 제목 | |
| `cards` | 16:9 자리에 자르지 않고 넣은 썸네일, 제목, 요약, 태그 | `portfolio` |

썸네일이 없는 글은 `icons`와 `cards`의 그림 자리에 제목을 씁니다. 검색 결과의 모양은 바뀌지 않습니다.

## 첫 화면의 메뉴

좁은 화면에서 메뉴가 넘치면, 스크롤해 내려가는 동안 보고 있는 구역의 항목이 보이도록 메뉴가 옆으로 따라 움직입니다. 방문자가 메뉴를 직접 옆으로 넘기면 멈추고, 메뉴 항목을 누르면 다시 따라갑니다. 설정은 없습니다.

## 첫 화면의 슬라이드

`type: about` 구역에 `marp: true`인 문서를 적으면 슬라이드로 보여줍니다. 대표 프로젝트를 한 장에 하나씩 소개할 때 씁니다. 첫 화면의 이름과 소개는 아래의 `intro` 구역으로 놓습니다.

```yaml
- { title: 프로젝트, source: docs/프로젝트.md, type: about }
```

```markdown
---
marp: true
---

![bg left:58% contain](projects/notation-screen.png)

## notation

코드로 클래스 다이어그램을 그립니다.

[App](https://chess-freak.github.io/notation/) · [자세히](projects/notation.md)
```

좁은 화면에서는 그림과 글이 위아래로 놓입니다. 연결한 문서의 상세 페이지를 만들려면 그 폴더를 `source`로 둔 페이지도 적습니다.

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

## 본문 구역 (text, profile)

문서의 본문을 그대로 보여주는 구역은 두 가지입니다. `v0`의 `about`을 대신합니다.

| type | 모양 |
| --- | --- |
| `text` | 본문만 보여줍니다. 조직 원칙, 연락, 안내처럼 글만 놓을 때 씁니다. |
| `profile` | 본문 옆에 [글 옆의 yaml](../writing.md#글-옆의-yaml)의 `thumbnail`을 놓습니다. `image_position: right`면 오른쪽입니다. |

```yaml
      - { title: 연락, type: text, source: docs/연락.md }
      - { title: 소개, type: profile, source: docs/소개.md }
```

`marp: true`인 글은 어느 쪽에 적어도 슬라이드로 보입니다. `about`은 `profile`과 똑같이 동작하므로 기존 설정은 고치지 않아도 됩니다.

## 연락 구역

`page.yaml`에 첫 화면(`link: /`)을 적으면 연락 구역이 자동으로 붙지 않습니다. 필요하면 Markdown 문서를 `text` 구역으로 적습니다.

```yaml
      - { title: 연락, source: docs/연락.md, type: text }
```

```markdown
궁금한 점이 있으면 언제든 환영합니다.

[메일 보내기](mailto:me@example.com)
```

첫 화면을 적지 않은 사이트는 `v0`처럼 `configure.yaml`에 `email`이 있으면 연락 구역이 생깁니다.
