# 페이지 구성 (베타)

[페이지 구성](../page.md)에 더해지는 기능입니다. 쓰는 법은 [베타 안내](README.md)를 보세요.

## 타임라인

경력, 교육, 수상 이력은 문서 없이 `items`에 적습니다. `title`은 꼭 있어야 하고 `period`와 `description`은 선택입니다. 적은 순서대로 나옵니다. `{ }` 안에 쓰는 값에 쉼표가 있으면 따옴표로 묶습니다.

```yaml
- title: 경력
  type: timeline
  items:
    - { period: 2024.03 – 2025.02, title: 회사 이름, description: 맡은 일 }
    - { period: 2023, title: 공모전 수상 }
```
