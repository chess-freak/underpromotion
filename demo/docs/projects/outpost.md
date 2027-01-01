---
marp: true
theme: project
title: outpost
date: 2026-12-26
tags: [도구, 정적 사이트]
paginate: true
---

<!-- _paginate: false -->
<!-- _backgroundColor: "#10231f" -->
<!-- _color: "#ffffff" -->

![bg](outpost-banner.svg)

# outpost

근거와 변경 이력이<br>남는 문서

---

## 소개

Markdown으로 문서를 쓰고, 독자가 근거 자료와 판마다 달라진 내용을 확인할 수 있는 정적 사이트를 만드는 도구입니다.

연구 기록, 보고서, 정책과 규격 문서처럼 「무엇을 근거로, 언제 바뀌었는가」가 중요한 글에 씁니다.

---

<!-- _class: app -->
<!-- _paginate: false -->

<iframe src="https://chess-freak.github.io/outpost/" title="outpost 실행 화면" data-poster="outpost-screen.png" loading="lazy"></iframe>

---

## 읽는 사람이 확인하는 것

- **근거:** 문서가 쓰는 데이터와 출처, 바뀐 값
- **이력:** 정정과 철회, 판 사이에 달라진 내용
- **인용:** 인용할 수 있는 정식 판

---

## 글쓴이가 쓰는 것

- **그림:** Vega-Lite 그래프와 Mermaid 순서도를 선언 파일로 적고 문서에는 링크만 겁니다
- **제안:** 사이트에서 받은 제안이 문서 저장소의 GitHub 이슈가 됩니다
- **언어:** 사용 설명서는 한국어, 영어, 일본어로 읽을 수 있습니다

---

## 도구가 없어도 남는 문서

글은 표준 Markdown으로 남고, 차트와 다이어그램도 표준 선언 형식이라 다른 도구에서 그대로 열 수 있습니다.
