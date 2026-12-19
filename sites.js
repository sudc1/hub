/* =========================================================
   웹 목록 데이터 — 새 웹은 이 배열에 한 블록만 추가하면 됩니다.
   허브 화면의 [＋ 새 웹 등록 코드 만들기]에서 URL을 넣으면
   아래 형식의 코드를 자동으로 만들어 줍니다.

   필수: url
   선택: title, category, status(운영/테스트/보관),
         audience(공개/내부/개인), platform, desc, tags, added(YYYY-MM-DD)
   ========================================================= */
window.SITES = [
  {
    url: "https://sudc1.github.io/work/",
    title: "업무챙김판",
    category: "업무관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "업무 일정·할 일 확인",
    tags: ["업무", "일정"],
    added: "2026-11-12"
  },
  {
    url: "https://sudc1.github.io/suwonudc-map/",
    title: "도시공사 사업 안내 지도",
    category: "시민안내",
    status: "운영",
    audience: "공개",
    platform: "GitHub Pages",
    desc: "수원도시공사 사업장 위치·사업 안내",
    tags: ["지도", "사업장"],
    added: "2026-11-12"
  },
  {
    url: "https://sudc1.github.io/jangan/",
    title: "유효회원관리",
    category: "회원관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "장안구민회관 유효회원 관리",
    tags: ["회원", "장안구민회관"],
    added: "2026-11-12"
  },
  {
    url: "https://sudc1.github.io/pdca/",
    title: "PDCA 초안 도우미",
    category: "경영평가",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "업로드 문서를 PDCA 형식 초안으로 변환",
    tags: ["경영평가", "PDCA"],
    added: "2026-11-12"
  },
  {
    url: "https://heyzine.com/flip-book/57a9f917b0.html#page/1",
    title: "안전관리매뉴얼 (플립북)",
    category: "안전",
    status: "운영",
    audience: "내부",
    platform: "Heyzine",
    desc: "안전관리매뉴얼 전자책 열람",
    tags: ["안전", "매뉴얼"],
    added: "2026-11-12"
  },
  {
    url: "https://sudc1.github.io/phone/",
    title: "도시공사 직원 연락망",
    category: "업무관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "직원 연락처 조회",
    tags: ["연락망"],
    added: "2026-11-12",
    warn: "내부용이지만 공개 호스팅 — 주소 유출 시 누구나 열람 가능"
  },
  {
    url: "https://sudc1.github.io/suwonci/",
    title: "수원시의회 연결",
    category: "대외연계",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "수원시의회 관련 사이트 연결",
    tags: ["수원시의회"],
    added: "2026-11-12"
  },
  {
    url: "https://frabjous-genie-5840cd.netlify.app/",
    title: "아파트 매매가 확인",
    category: "개인",
    status: "운영",
    audience: "개인",
    platform: "Netlify",
    desc: "아파트 매매가 조회용",
    tags: ["부동산"],
    added: "2026-11-12"
  },
 {
    url: "https://sudc1.github.io/photo/",
    title: "사진 선명화·보정",
    category: "홍보",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "흐린 행사 사진 선명화 및 밝기 보정",
    tags: ["사진", "보정"],
    added: "2026-11-13"
  },  
 {
    url: "https://sudc1.github.io/monthly/",
    title: "월간업무보고 작성",
    category: "업무관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "월간업무보고 작성 쉽게",
    tags: ["업무보고", "월간"],
    added: "2026-11-16"
  }, 
 {
    url: "https://sudc1.github.io/janganleaflet/",
    title: "문화강좌 검색기",
    category: "업무관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "문화강좌 검색창",
    tags: ["문화강좌", "수강신청"],
    added: "2026-11-25"
  },
    {
    url: "https://jangan-stats.netlify.app/",
    title: "장안구민회관 통계관리",
    category: "업무관리",
    status: "통계",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "장안구민회관 통계",
    tags: ["문화강좌", "통계"],
    added: "2026-12-02"
  },     
  {
    url: "https://sudc1.github.io/hub/jangan-stats/",
    title: "장안구민회관 통계 (단일 파일)",
    category: "업무관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "서버 없이 열리고, 내려받아 오프라인에서도 쓰는 통계판",
    tags: ["통계", "장안구민회관"],
    added: "2026-12-11"
  },
  {
    url: "https://sudc1.github.io/hub/privacy-masker/",
    title: "개인정보 가림 도구",
    category: "업무관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "AI에 올리기 전 주민번호·전화번호·이름·주소 가리기 (브라우저 안에서만 동작)",
    tags: ["개인정보", "AI"],
    added: "2026-12-11"
  },
     {
    url: "https://sudc1.github.io/hub/hwpslim/",
    title: "한글·엑셀 용량 줄이기",
    category: "업무관리",
    status: "운영",
    audience: "내부",
    platform: "GitHub Pages",
    desc: "사진 많은 한글(hwpx)·엑셀(xlsx) 파일 용량 줄이기 (브라우저 안에서만 처리 · 화면용 800px)",
    tags: ["한글", "HWPX", "엑셀", "XLSX"],
    added: "2026-12-11"
  },
  {
    url: "https://sudc1.github.io/longterm/",
    title: "장기요양신규",
    category: "장기요양",
    status: "운영",
    audience: "공개",
    platform: "GitHub Pages",
    desc: "",
    tags: [],
    added: "2026-12-07"
  },
  {
    url: "https://sudc1.github.io/hub/taean-bangeo/",
    title: "솔라고 라운딩후 방어회·고기",
    category: "개인",
    status: "운영",
    audience: "공개",
    platform: "GitHub Pages",
    desc: "태안 솔라고CC 20분 안 방어회·횟집·고기 저녁 — 2026-12-19(토) 18:00 출발 TMAP 기준",
    tags: ["골프", "태안", "방어회", "맛집"],
    added: "2026-12-19"
  },
];
