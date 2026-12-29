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

[데모 사이트](https://chess-freak.github.io/underpromotion/)도 다른 문서 저장소와 똑같이 `build.yml`로 만듭니다. `main`에 push하면 데모 사이트가 배포됩니다.

## 버전

문서 저장소는 `build.yml@v0`를 부르고, 빌더도 그 태그의 커밋을 씁니다. 새 버전은 테스트가 통과한 커밋에 `v0.1.1` 같은 태그를 붙이고 `v0`를 옮겨서 냅니다.

```bash
git tag v0.1.1 && git tag -f v0
git push origin v0.1.1 && git push -f origin v0
```

`v0.1.0`이 기준 버전입니다. 그 뒤에 더하는 기능은 정식으로 태그를 붙이기 전까지 베타로 봅니다. 베타 기능의 설명은 [docs/beta/](beta/README.md)에 적고, 태그를 낼 때 `docs/`의 문서로 옮깁니다. 베타를 쓰려면 `build.yml@main`을 부릅니다. 빌더도 `main`의 같은 커밋을 쓰므로 push한 내용이 바로 반영됩니다.

```yaml
uses: chess-freak/underpromotion/.github/workflows/build.yml@main
```
