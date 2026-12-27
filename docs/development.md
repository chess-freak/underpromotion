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
docs/                        사용법과 원칙
tests/                       빌더 테스트
.github/workflows/
├ build.yml                  문서 저장소가 부르는 워크플로
├ pages.yml                  demo/를 데모 사이트로 배포
└ test.yml                   빌더 테스트
```

[데모 사이트](https://chess-freak.github.io/underpromotion/)도 다른 문서 저장소와 똑같이 `build.yml`로 만듭니다. `main`에 push하면 데모 사이트가 배포되고, `@main`을 쓰는 문서 저장소에도 다음 빌드부터 적용됩니다.
