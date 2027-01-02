---
marp: true
theme: project
title: underpromotion
date: 2026-05-05
tags: [도구, 정적 사이트]
paginate: true
---

<!-- _paginate: false -->
<!-- _backgroundColor: "#1c1c1f" -->
<!-- _color: "#ffffff" -->

![bg](underpromotion-banner.svg)

# underpromotion

Marp 슬라이드 하나로<br>블로그 글, 발표 자료, PDF까지

---

## 문서만 있으면 됩니다

Markdown 문서만 있는 저장소를 포트폴리오와 블로그 사이트로 만드는 GitHub Actions 재사용 워크플로입니다.

`Markdown 작성` → `push` → `GitHub Pages`

- 문서 저장소에는 **문서와 짧은 워크플로 하나**만 둡니다
- 설정이 없어도 폴더 이름과 글의 내용으로 사이트를 구성합니다

---

## 한 번 쓰면 세 모양

글 맨 위에 `marp: true`를 적으면, 같은 문서를 글로도 슬라이드로도 봅니다. 여러 글을 모으면 PDF가 됩니다.

| 여는 방법 | 보이는 모양 |
| --- | --- |
| 글을 열면 | 제목 배너 아래로 이어지는 글 |
| 배너를 누르면 | 한 장씩 넘기는 슬라이드 |
| 모아보기에서 PDF 버튼 | 문서나 슬라이드 모양의 파일 |

---

## 함께 들어 있는 것

- **찾기:** 검색, 태그, RSS
- **화면:** 다크 모드, 코드 복사 버튼, 수식과 Mermaid 도표
- **쓰기:** 저장할 때마다 새로고침되는 미리보기

---

## 시작하기

문서 저장소에 `.github/workflows/site.yml`을 추가합니다.

```yaml
name: 사이트
on:
  push: { branches: [main] }
permissions: { contents: read, pages: write, id-token: write }
jobs:
  site:
    uses: chess-freak/underpromotion/.github/workflows/build.yml@main
```

저장소 Settings → Pages에서 Source를 **GitHub Actions**로 바꾸고 push합니다.
