# 한 화면에 여러 장 (베타)

[모아보기](../page.md#글-전체를-펼치기-list-collection)의 「슬라이드로 보기」에서 한 화면에 장을 여러 개 놓습니다. `page.yaml`의 `list: collection` 항목에 적습니다.

```yaml
- link: /projects/all/
  title: 전체 보기
  source: docs/projects
  type: portfolio
  list: collection
  per_screen: { landscape: 3, portrait: 1 }
  fill: projects
```

| 설정 | 값 | 뜻 |
| --- | --- | --- |
| `per_screen` | `landscape`, `portrait`에 각각 `1`~`3` | 화면 방향마다 한 화면에 놓는 장 수. 가로 화면은 나란히, 세로 화면은 위아래로 놓습니다. 적지 않은 방향은 `1`입니다 |
| `fill` | `slides`(기본), `projects` | `slides`는 모든 장을 순서대로, `projects`는 글마다 첫 장만 놓습니다. `projects`에서 장을 누르면 그 글로 갑니다 |

- 2장 이상일 때 가로 화면은 [`portrait`](../writing.md#세로-화면용-슬라이드-portrait)로 지정한 세로용 슬라이드를, 세로 화면은 원래 슬라이드를 씁니다. 세로용이 없는 글은 원래 슬라이드가 작게 놓입니다.
- 장을 여러 개 놓거나 `fill: projects`일 때는 `autoplay`로 스스로 넘어가지 않습니다.
- 인쇄와 PDF는 지금처럼 모든 장을 한 쪽에 한 장씩 놓습니다.
