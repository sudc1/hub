# 한글(HWPX) 파일 용량 줄이기

사진이 많이 들어가 무거워진 한글 문서(.hwpx)를 브라우저 안에서 가볍게 만드는 도구입니다.
서버로 파일을 보내지 않고, 내 PC의 브라우저에서만 처리합니다.

- 설치 없이 `index.html` 한 파일로 동작 (인터넷·CDN 불필요)
- 사진 해상도 축소 · JPEG 화질 조정 · PNG 사진 → JPEG 변환 · ZIP 재압축
- 원본은 그대로 두고 `원본이름_용량줄임.hwpx`로 내려받기
- `.hwp`(옛 한글 문서)를 올리면 HWPX로 저장하는 방법을 안내

## 쓰는 법

1. 페이지를 열고 한글 파일(.hwpx)을 끌어다 놓습니다.
2. 필요하면 사진 최대 크기(기본 긴 변 1600px)와 화질(기본 0.75)을 고칩니다.
3. [내려받기]를 눌러 용량이 줄어든 새 파일을 받습니다.

## 오프라인에서 쓰기

`index.html`을 PC에 내려받아 더블클릭하면 인터넷 없이도 같은 화면이 열립니다.

## 만든 방식 (기술 메모)

- ZIP 읽기/쓰기를 브라우저 기본 `DecompressionStream`/`CompressionStream('deflate-raw')`로 직접 구현 (외부 라이브러리 없음)
- 이미지는 `createImageBitmap` → canvas 재인코딩, 원본보다 작아질 때만 교체
- PNG → JPEG로 형식이 바뀔 때 `Contents/content.hpf`의 manifest(`href`, `media-type`)를 함께 갱신
- `mimetype` 엔트리는 첫 번째·무압축(stored) 규칙 유지
