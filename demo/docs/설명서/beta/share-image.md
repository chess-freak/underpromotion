# 베타: 공유용 그림: image

`configure.yaml`에 그림을 적으면, 그림이 없는 페이지(첫 화면, 목록, 그림 없는 글)를 공유할 때 이 그림을 보여줍니다(`og:image`).

```yaml
image: share.png   # 문서 폴더 안의 파일이나 https:// 주소
```

글에 `thumbnail`이나 본문 그림이 있으면 그 그림이 앞섭니다. 문서 폴더의 파일은 `--url`로 사이트 주소를 알 때만 태그에 넣습니다. GitHub Actions에서는 자동으로 압니다.
