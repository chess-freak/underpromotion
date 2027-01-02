# 빌더 개발

```bash
npm install
npm test
npm run demo
```

```
builder/                     npm 패키지에 들어가는 빌더
├ cli.js, build.js, …        명령과 빌드 스크립트
└ theme/
  ├ layouts/, includes/      화면 틀과 조각(Liquid)
  ├ pages/                   첫 화면, 글 목록, 검색, 404
  └ static/                  사이트에 그대로 복사하는 js, 글꼴, 아이콘
demo/                        데모 사이트의 문서. 다른 문서 저장소와 같은 모양이다
docs/                        빌더를 고치는 사람을 위한 문서. 사용법과 원칙은 demo/docs/설명서/
tests/                       빌더 테스트
.github/workflows/
├ build.yml                  문서 저장소가 부르는 워크플로
├ pages.yml                  demo/를 데모 사이트로 배포
├ release.yml                버전 태그를 받아 큰 버전 태그를 옮기고 Release 만들기
└ test.yml                   빌더 테스트
```

[데모 사이트](https://chess-freak.github.io/underpromotion/)도 다른 문서 저장소와 똑같이 `build.yml`로 만듭니다. `main`에 push하면 데모 사이트가 배포됩니다.

## 아이콘

Font Awesome Free는 [theme/static/style/font-awesome/](../builder/theme/static/style/font-awesome/)에 `.woff2`만 둡니다. 올릴 때는 `all.min.css`에서 `.ttf`를 가리키는 부분을 빼고, [icons.json](../builder/icons.json)(브랜드와 solid의 이름, 별칭 포함)을 패키지의 `metadata/icons.yml`에서 다시 만듭니다.

## 버전

문서 저장소는 `build.yml@v2`처럼 큰 버전 태그를 부르고, 빌더도 그 태그의 커밋을 씁니다. 번호를 올리고 배포하는 방법은 [버전 관리](versioning.md)에 있습니다.
