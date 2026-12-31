---
marp: true
# 첫 장은 실제 앱을 장 전체에 띄운다
style: |
  section.app { padding: 0; }
  section.app iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: #fff; }
title: notation
date: 2026-04-26
tags: [uml, 바이브 코딩]
paginate: true
---

<!-- _class: app -->
<!-- _paginate: false -->

<iframe src="https://chess-freak.github.io/notation/?repo=https://github.com/chess-freak/notation.git" title="notation 실행 화면" loading="lazy"></iframe>

---

# notation

소스코드를 읽어 클래스 다이어그램을 그려주는 프로그램입니다. Gemini CLI를 이용하여 개발하였습니다. 체스 기보처럼 코드 구조를 읽고 기록한다는 뜻으로 이름을 정했습니다.

`코드 입력` → `구조 분석` → `다이어그램` → `내보내기`

## 분석할 수 있는 것

- **입력:** 코드 직접 입력, ZIP 파일, 로컬 Git 폴더, 원격 Git 저장소
- **언어:** JavaScript, JSX, TypeScript, TSX, Java, Python, C++, C#
- **관계:** 클래스, 인터페이스, 멤버, 상속, 구현, 연관

---

## 결과 화면

패널을 원하는 대로 놓고 봅니다.

| 패널 | 내용 |
| --- | --- |
| 소스 | 원본 코드와 검색 |
| 상세 | 필드, 메서드, 관계 |
| 다이어그램 | Mermaid 클래스 다이어그램 |
| 다이어그램 편집 | Mermaid 텍스트 수정 |

결과는 `.mmd`, `.puml`, `.dot`, `.png`로 내보냅니다.
