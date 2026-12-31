# 베타 기능

`v0`에는 아직 없고 `main`에만 있는 기능입니다. 정식 태그를 붙이기 전까지 바뀔 수 있습니다.

## 쓰는 법

워크플로에서 `@v0` 대신 `@main`을 부릅니다. 빌더도 `main`의 같은 커밋을 쓰므로 새로 push된 내용이 바로 반영됩니다.

```yaml
uses: chess-freak/underpromotion/.github/workflows/build.yml@main
```

내 컴퓨터에서는 `#v0` 없이 실행합니다.

```bash
npx github:chess-freak/underpromotion preview
```

## 기능

- [글 쓰기](writing.md): 제목 링크, 코드 색, 목차, 수식과 Mermaid 도표, 본문 검색과 태그 모아 보기, 이전 글과 다음 글, 가로와 세로를 섞은 슬라이드, 글 화면의 배치
- [페이지 구성](page.md): 타임라인, 목록의 모양(rows, icons, cards, split)
- [사이트 정보와 모양](configure.md): 다크 모드, PDF로 저장, Marp 테마, 문서의 언어
