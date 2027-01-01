# v0에서 v1로 올리기

워크플로의 `@v0`를 `@v1`로, 내 컴퓨터의 `#v0`를 `#v1`로 바꿉니다.

```yaml
uses: chess-freak/underpromotion/.github/workflows/build.yml@v1
```

`v0`는 `v0.1.0`에 그대로 두므로 올리기 전까지 사이트는 달라지지 않습니다.

## 고쳐야 하는 설정

아래를 쓰면 빌드가 멈춥니다.

| `v0` | `v1` |
| --- | --- |
| `view: split` | `view`를 지우고, 나란히 놓을 내용은 Marp의 `![bg left](그림.png)`를 쓴다 |
| `view: marp-reactive` | `view: marp`를 적는다. 세로 화면용 문서는 [portrait](writing.md#세로-화면용-슬라이드-portrait)에 적는다 |

## 달라지는 모양

- `marp: true`인 글은 화면 폭에 맞춰 통째로 커지고 작아집니다.
- `page.yaml`에 첫 화면(`/`)을 적은 사이트는 [연락 구역](page.md#연락-구역)이 자동으로 붙지 않습니다.
- 시스템이 다크 모드인 방문자에게는 어두운 색으로 보입니다. 끄려면 `dark: false`를 적습니다.
- `type: about`은 `profile`과 똑같이 동작하므로 고치지 않아도 됩니다.

## v1.2 다음 판에서 달라지는 배너

설정을 고치지 않아도 빌드는 되지만 글의 모양이 달라집니다. `@v1`을 쓰면 새 판이 나올 때 바로 적용됩니다.

| 무엇 | v1.2까지 | 다음 판부터 |
| --- | --- | --- |
| 배너의 그림 | Marp 글 첫 장의 `![bg]`, `backgroundImage`, `backgroundColor` | 글 옆 yaml의 `banner`에 적은 그림. 첫 장의 배경은 쓰지 않습니다 |
| Markdown 글의 제목 | 제목 줄만 | 배너 자리를 둡니다. `banner`가 없으면 옅은 바탕색입니다 |
| Marp 글을 문서로 볼 때 | 둘째 장부터 | 첫 장의 글자부터. 첫 장의 `![bg]`는 나오지 않습니다 |
| 장이 하나인 Marp 글 | 슬라이드 | 글자가 있으면 배너와 문서 |

- **배너 그림을 그대로 두려면** 글과 같은 이름의 yaml에 적습니다. 배경색은 배너에 옮길 수 없습니다.

  ```yaml
  # outpost.md 옆의 outpost.yaml
  banner: outpost-banner.svg
  ```

- **한 장짜리 글을 계속 슬라이드로 열려면** 그 yaml에 `view: marp`를 적습니다.
