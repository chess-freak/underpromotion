# 글 쓰기

글에는 Markdown만 있으면 됩니다. 파일을 넣으면 제목과 날짜, 썸네일은 저절로 정해집니다. 첫 번째 `#` 제목이 글의 제목이 됩니다.

## 글 맨 위의 설정

모두 선택입니다.

```yaml
---
title: 프로젝트 이름              # 없으면 첫 번째 # 제목
date: 2026-01-31                 # 없으면 파일 이름의 날짜, 그다음 처음 커밋된 날
tags: [개인 프로젝트, 게임]
marp: true                       # Marp 문서
draft: true                      # 사이트에 넣지 않는다
---
```

## 글 옆의 yaml

글을 보여주는 방법을 바꾸고 싶을 때만, 글 옆에 이름이 같은 yaml을 둡니다. 없어도 글은 그대로 나옵니다.

```
docs/projects/
├ chess.md
├ notation.md
├ notation.yaml       notation.md를 보여주는 방법
└ notation.png
```

```yaml
# notation.yaml. 모두 선택이고, 경로는 이 파일이 있는 폴더에서 본 것이다
view: split                      # 여는 모양. 아래 표
source: [https://example.com/, notation.md]   # view가 split일 때만. [왼쪽, 오른쪽]
link: /notation                  # 글의 주소. 없으면 파일 경로로 정한다
thumbnail: notation.png          # 없으면 본문의 첫 그림
summary: 한 줄 소개               # 없으면 본문의 첫 문단
social:                          # 글 아래의 버튼
  - { title: github, info: Code, url: https://github.com/owner/project }
```

소개(`about`)에 쓰는 글은 `thumbnail`을 적을 때만 사진이 나오고, `image_position: right`를 적으면 사진이 오른쪽에 놓입니다.

| `view` | 모양 |
| --- | --- |
| `md` | 보통 글 |
| `marp` | [Marp](https://marp.app/) 슬라이드. `theme`, `size`, `paginate`, `![bg]` 등을 그대로 쓴다. 화면 폭에 맞춰 통째로 커지고 작아지며, 한 장을 넘친 내용은 잘린다 |
| `marp-reactive` | Marp 테마와 배경을 쓰는 반응형 슬라이드. 좁은 화면에서도 글자 크기를 지키며 줄이 바뀌고, 내용이 길면 장이 늘어난다. 좌우로 나눈 배경은 위아래로 놓인다 |
| `split` | 소스 두 개를 나란히 놓는다. 좁은 화면에서는 오른쪽이 위로 온다 |

`view`를 적지 않으면 `marp: true`인 글은 `marp-reactive`, 나머지는 `md`입니다.

`split`의 소스에는 `.md`, 웹 주소, 그림, PDF, `<iframe>`을 적을 수 있고 하나는 이 글이어야 합니다. `.md`는 `---`마다 카드로 나뉘고 각 장의 첫 제목이 카드 제목이 됩니다. `marp: true`가 있으면 슬라이드로 보입니다. 함께 놓은 다른 `.md`는 목록에 따로 나오지 않습니다. 따로도 열고 싶으면 그 글에도 yaml을 둡니다.

## 링크와 그림

다른 글은 `[notation](../projects/notation.md)`처럼 파일 경로로 연결합니다. 사이트에서는 그 글의 주소로 바뀝니다. 그림과 파일은 문서가 가리키는 것만 사이트에 복사합니다.

## 제목 링크와 코드

제목에는 GitHub와 같은 규칙으로 주소가 붙습니다. `## 설치 방법`은 `[설치](#설치-방법)`이나 `[설치](notation.md#설치-방법)`으로 연결합니다. 글자를 소문자로 바꾸고 문장 부호를 뺀 뒤 빈칸을 `-`로 바꾸며, 같은 제목이 또 나오면 `-1`, `-2`가 붙습니다. Marp 슬라이드 안의 제목에는 연결할 수 없습니다.

코드 블록에 언어를 적으면 색이 입혀집니다. 언어를 적지 않거나 모르는 언어면 그대로 보입니다. 색은 [CSS](configure.md#css-바꾸기)의 `--code-keyword` 같은 `--code-*` 변수로 바꿉니다.

## 검색

검색 페이지는 글의 제목, 요약, 태그, 본문에서 찾습니다. 본문에서만 찾은 글은 뒤에 나오고 일치한 부분을 함께 보여줍니다. 글의 태그를 누르면 그 태그가 붙은 글만 나옵니다. 소개 구역에 본문이 그대로 나오는 문서는 검색 대상이 아닙니다.

## 장 나누기

Marp 슬라이드와 `split`의 카드는 `---`로 나눕니다. `---` 위에는 빈 줄을 둡니다. 붙여 쓰면 Markdown이 윗줄을 제목으로 읽습니다.

## 사이트에 넣지 않는 문서

- `draft: true`를 적은 문서
- `README.md`, `CONTRIBUTING.md` 같은 저장소 안내 문서. `page.yaml`의 `source`가 파일을 직접 가리키면 넣습니다
- 이름이 `.`이나 `_`로 시작하는 파일과 폴더
- `page.yaml`이 있을 때, 어느 `source`에도 들지 않은 문서
