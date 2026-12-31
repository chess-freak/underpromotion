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
| `icons` | 앱 아이콘 같은 정사각 썸네일과 제목 | `portfolio` |
| `cards` | 16:9 자리에 자르지 않고 넣은 썸네일, 제목, 요약, 태그 | |
| `split` | 왼쪽에 화면, 오른쪽에 제목, 요약, 버튼. 대표 글 하나를 크게 보여줄 때 | |

썸네일이 없는 글은 `icons`와 `cards`에서 그림 자리가 비어 보입니다. 검색 결과의 모양은 바뀌지 않습니다.

### 대표 프로젝트

첫 화면의 맨 위 구역에 문서 하나를 `list: split`으로 적습니다. `title`을 적지 않으면 제목 없이 바로 나오고 메뉴에도 들지 않습니다.

```yaml
- { source: docs/projects/notation.md, type: portfolio, list: split }
```

옆에 놓을 화면은 글 옆의 yaml에 `preview`로 적습니다. 그림, 영상, `.html`, 웹 주소, `<iframe>`을 적을 수 있고, 적지 않으면 썸네일을 씁니다.

```yaml
preview: https://chess-freak.github.io/notation/
```

## 타임라인

경력, 교육, 수상 이력은 문서 없이 `items`에 적습니다. `title`은 꼭 있어야 하고 `period`와 `description`은 선택입니다. 적은 순서대로 나옵니다. `{ }` 안에 쓰는 값에 쉼표가 있으면 따옴표로 묶습니다.

```yaml
- title: 경력
  type: timeline
  items:
    - { period: 2024.03 – 2025.02, title: 회사 이름, description: 맡은 일 }
    - { period: 2023, title: 공모전 수상 }
```
