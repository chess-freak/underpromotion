# v1에서 v2로 올리기

블로그와 프로젝트의 구분을 없애고, 상세 페이지를 하나로 합쳤습니다. 설정을 고치지 않으면 빌드가 멈추고 무엇을 고칠지 알려줍니다.

## 워크플로

`build.yml@v1`을 `build.yml@v2`로, 내 컴퓨터에서는 `#v1`을 `#v2`로 바꿉니다. `v2`를 내기 전까지는 `@main`, `#main`이 같은 내용입니다.

## page.yaml

| v1 | v2 |
| --- | --- |
| `type: post`, `type: portfolio` | 지웁니다. 폴더 이름으로 `rows`, `cards`를 정합니다 |
| `type: post, list: cards` | `type: cards` |
| `list: collection` | `type: collection` |

## 글 옆의 yaml

| v1 | v2 |
| --- | --- |
| `view: marp` | `view: slide` |
| `start: slide` | `view: slide` |
| `start: scroll`, `view: md` | 지웁니다 |
| `social: [{title: github, info: Code, url: …}]` | `buttons: [{label: Code, icon: github, url: …}]` |

## 달라지는 화면

- 슬라이드로 연 글의 「펼쳐 보기」는 없어지고, 「글로 보기」로 바뀝니다.
- 프로젝트 글에도 날짜, 이전 글과 다음 글이 붙고 RSS에 담깁니다.
- 프로젝트 글의 본문은 블로그 글과 같은 모양입니다. CSS에서 `.portfolio-body`, `.portfolio-section`을 썼다면 `.blog-post-content`, `.blog-post`로 바꿉니다.
- 블로그 글의 목차는 `toc: true`를 적은 글에만 나옵니다.
- 상세 페이지의 배너 띠는 `dock: true`를 적은 글에만 남습니다.
- 슬라이드가 화면에 맞춰 본문보다 넓어지거나 좁아집니다. 예전 폭까지만 쓰려면 [슬라이드 크기](writing.md#슬라이드-크기)의 `--slide-max-width: 720px`을 적습니다.
