# 글 쓰기

글에는 Markdown만 있으면 됩니다. 파일을 넣으면 제목과 날짜, 썸네일은 저절로 정해집니다. 첫 번째 `#` 제목이 글의 제목이 됩니다.

## 글 맨 위의 설정

모두 선택입니다.

```yaml
---
title: 프로젝트 이름              # 없으면 첫 번째 # 제목
date: 2026-01-31                 # 없으면 파일 이름의 날짜, 그다음 처음 커밋된 날
tags: [개인 프로젝트, 게임]
thumbnail: thumb.png             # 문서 기준 경로. 없으면 본문의 첫 그림
summary: 한 줄 소개
marp: true                       # Marp 문서
social:
  - { title: github, info: Code, url: https://github.com/owner/project }
---
```

글의 주소와 여는 모양은 글이 아니라 [page.yaml](page.md)에 적습니다.

## 링크와 그림

다른 글은 `[notation](../projects/notation.md)`처럼 파일 경로로 연결합니다. 사이트에서는 그 글의 주소로 바뀝니다. 그림과 파일은 문서가 가리키는 것만 사이트에 복사합니다.

## 장 나누기

Marp 슬라이드와 `split`의 카드는 `---`로 나눕니다. `---` 위에는 빈 줄을 둡니다. 붙여 쓰면 Markdown이 윗줄을 제목으로 읽습니다.

## 사이트에 넣지 않는 문서

- `draft: true`를 적은 문서
- `README.md`, `CONTRIBUTING.md` 같은 저장소 안내 문서. `page.yaml`의 `source`가 파일을 직접 가리키면 넣습니다
- 이름이 `.`이나 `_`로 시작하는 파일과 폴더
- `page.yaml`이 있을 때, 어느 `source`에도 들지 않은 문서
