# 우리 동네 청약 지도

성내동을 중심으로 서울·경기권 분양 정보를 지도에서 살펴보는 정적 웹페이지입니다. 네이버 지도 API 클라이언트 ID를 설정하면 네이버 지도를 사용하고, ID가 비어 있으면 OpenStreetMap으로 표시합니다.

## GitHub Pages

`main` 브랜치에 변경 사항을 올리면 GitHub Actions가 페이지를 배포합니다. 저장소에서 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정해 주세요.

예상 주소: <https://kek2410.github.io/myhome/>

## 데이터 상태

현재 지도 표시는 화면 구성용 예시입니다. 실시간 분양 공고 연동은 아직 구현하지 않았습니다. 실제 공고 정보는 [청약홈](https://www.applyhome.co.kr/)과 [한국부동산원 청약홈 분양정보 API](https://www.data.go.kr/data/15098547/openapi.do)를 기준으로 확인해야 합니다.

## 네이버 지도 설정

1. [NAVER Cloud Platform Maps 콘솔](https://console.ncloud.com/naver-service/application)에서 웹 애플리케이션을 등록합니다.
2. API 선택에서 **Dynamic Map**을 켜고 웹 서비스 URL을 `https://kek2410.github.io`로 등록합니다.
3. 발급된 **Client ID**를 `map-config.js`의 `window.NAVER_MAP_CLIENT_ID`에 입력합니다.

브라우저용 Client ID만 사용하세요. **Client Secret은 프런트엔드 파일이나 GitHub에 넣지 마세요.** API 인증에는 `ncpKeyId` 파라미터를 사용합니다.

