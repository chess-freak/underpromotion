# underpromotion

**Marp 슬라이드 하나로 블로그 글, 발표 자료, 제출용 PDF까지** 만드는 포트폴리오 빌더입니다. 일반 Markdown 글도 함께 씁니다. GitHub Actions 재사용 워크플로라 문서 저장소에는 문서와 짧은 워크플로 하나만 둡니다.

- **원본:** 맨 위에 `marp: true`를 적은 Markdown 하나
- **글:** 장을 이어 문서로 읽습니다
- **슬라이드:** 그 자리에서 한 장씩 넘깁니다
- **PDF:** 여러 글을 [한 페이지에 모아](demo/docs/설명서/page.md#글-전체를-펼치기-type-collection) 문서나 슬라이드 모양으로 내려받습니다

## 사이트 붙이기

지금 `main`은 `v2`를 내기 전의 베타입니다. `v1`을 쓰려면 `@main`, `#main`을 `@v1`, `#v1`로 바꾸고 [v1의 설명서](https://github.com/chess-freak/underpromotion/tree/v1/demo/docs)를 봅니다.

1. 문서 저장소에 `.github/workflows/site.yml`을 추가합니다.

   ```yaml
   name: 사이트
   on:
     push: { branches: [main] }
     workflow_dispatch:
   permissions: { contents: read, pages: write, id-token: write }
   jobs:
     site:
       uses: chess-freak/underpromotion/.github/workflows/build.yml@main
   ```

2. 저장소 Settings → Pages에서 Source를 **GitHub Actions**로 바꿉니다.
3. Markdown을 push합니다.

문서가 하위 폴더에 있으면 `with: { docs_dir: 폴더 }`를 추가합니다.

Markdown의 HTML 주석은 배포하는 페이지에서 지웁니다. v1.3.0까지 배포한 사이트에는 남아 있으므로 다시 배포해야 지워집니다. 문서 저장소가 공개라면 원본 Markdown에서는 읽을 수 있습니다.

## 내 컴퓨터에서 보기

Node.js 22 이상이 필요합니다. 문서 폴더에서 실행하면 저장할 때마다 새로고침됩니다.

```bash
npx github:chess-freak/underpromotion#main preview
npx github:chess-freak/underpromotion#main build --out _site
```

## 구조

Markdown은 모두 소스입니다. 글과 슬라이드는 Markdown(Marp 문법 포함)으로 씁니다. 슬라이드의 모양은 Marp의 `style`이나 테마의 CSS로 바꾸고, 영상이나 앱은 HTML로 넣습니다. 사이트 정보는 `configure.yaml`, 페이지 구성은 `page.yaml`에 적습니다. 모두 선택이고, 전체 예시는 [demo/](demo/)에 있습니다.

```
configure.yaml        사이트 이름, 이메일, 색, CSS
page.yaml             페이지마다 링크, 소스, 목록의 모양
docs/                 소스. 폴더 이름과 구조는 자유
├ 소개.md
├ projects/
│ ├ notation.md
│ └ notation.yaml     선택. 이 글의 여는 모양, 주소, 썸네일, 버튼
└ blog/
```

가장 짧은 `page.yaml`은 이렇습니다.

```yaml
pages:
  - link: /
    sections:
      - { title: 소개, source: docs/소개.md, type: profile }
      - { title: 프로젝트, source: docs/projects }
  - { link: /blog/, title: 블로그, source: docs/blog }
```

## 더 알아보기

- [글 쓰기](demo/docs/설명서/writing.md): 글 맨 위의 설정, 글 옆의 yaml(썸네일, 버튼, 발표자 노트, Marp), 링크와 그림
- [페이지 구성](demo/docs/설명서/page.md): `page.yaml`의 목록, 글의 주소
- [사이트 정보와 모양](demo/docs/설명서/configure.md): `configure.yaml`, CSS 바꾸기
- [원칙](demo/docs/설명서/principles.md): 설정과 기능을 정하는 기준
- [버전 관리](docs/versioning.md): `v2`와 `v2.0.0` 같은 태그, 배포하는 방법, 베타 기능
- 업그레이드 안내: [v1에서 v2로](demo/docs/설명서/upgrade-v2.md), [v0에서 v1로](demo/docs/설명서/upgrade-v1.md)
- [빌더 개발](docs/development.md): 테스트, 폴더 구조, 배포

[데모 사이트](https://chess-freak.github.io/underpromotion/)
