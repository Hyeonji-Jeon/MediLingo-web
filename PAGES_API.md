# Cloudflare Pages API 연결

Pages Functions는 로그인 화면과 기존 /api/medilingo/v1 경로를 처리하며, Render로 전달할 때 서버 간 Bearer 토큰을 붙인다. 로그인, 카드 화면, 로그아웃은 같은 Pages 주소를 사용한다. 로컬 Vite 프록시는 기존과 동일하다.

운영 Vue 앱은 시작할 때 `GET /api/session`으로 기존 쿠키의 유효성을 확인한다. 확인 중에는 로딩 화면만 보인다. Pages는 알려지지 않은 주소를 포함한 화면 직접 접근을 Render의 기존 세션 경로로 검사한다. 정적 번들은 `/assets/*`에서 제공한다. 인증을 통과한 사용자가 등록되지 않은 주소로 이동하면 Vue가 404 화면을 표시한다.

## 배포 설정

운영 로그인 전에 백엔드 저장소의 `sql/TIDB_LOGIN_ATTEMPTS.md`에 따라 TiDB 제한 테이블을 만들고 운영 계정에 권한을 추가한다. 저장소를 사용할 수 없는 동안 로그인은 503을 반환한다.

1. 백엔드 루트에서 로컬로 go run ./cmd/auth-config를 실행한다. 생성된 공용 비밀번호는 비밀번호 관리자에 넣고 승인된 사용자에게만 공유한다. 해시와 서명 키는 Render Dashboard의 환경변수에 입력한다.
2. 아래 변수를 설정한다. 기존 Cloudflare Access 앱이 적용되어 있다면 자체 로그인 적용 시 해당 Pages 호스트의 Access 정책을 비활성화한다. Pages 환경의 옛 Access 인증 변수는 제거한다.
3. Pages 빌드 설정은 npm run build, dist/spa를 유지한다. Runtime에서 Fail closed를 사용한다. 배포를 승인한 뒤 Render를 먼저 적용하고 /healthz 200과 토큰 없는 카드 API 401을 확인한다. 이어서 Pages를 적용한다.
4. 시크릿 창에서 로그인 화면으로 이동하는지, 올바른 비밀번호로 카드 화면을 여는지, 로그아웃 뒤 카드 API가 401인지 확인한다. Render 직접 호출은 유효한 사용자 쿠키가 있어도 서버 간 토큰이 없으면 401이다. 운영 번역은 계속 비활성이다.

| 위치 | 서버 변수 | 값 |
| --- | --- | --- |
| Render | AUTH_PASSWORD_HASH | bcrypt 비용 12~14의 해시 |
| Render | AUTH_SESSION_KEY | 32바이트 이상 무작위 값을 패딩 없는 Base64URL로 인코딩한 키 |
| Render 및 Pages Production Secret | API_PROXY_TOKEN | 동일한 별도의 긴 랜덤 토큰 |
| Pages Production | RENDER_API_ORIGIN | https://<서비스명>.onrender.com, 경로·끝 슬래시 제외 |

브라우저에는 HttpOnly, Secure, SameSite=Strict, Path=/인 7일 세션 쿠키만 전달한다. 비밀번호를 바꾸거나 서명 키를 교체하면 기존 세션이 무효화된다. 로그아웃은 현재 브라우저의 쿠키를 삭제한다. 서명된 쿠키 사본에 대한 개별 서버 측 취소 기능은 없다.

사용자의 쓰기 요청은 Pages에서 Origin을 비교한 뒤 전달한다. Render는 서버 간 토큰과 서명된 브라우저 세션을 확인한다. 토큰·해시·서명 키를 VITE 환경변수 또는 Git에 넣지 않는다.

Render Free가 시작 중이라 HTML을 반환하면 프록시는 JSON 502를, 85초를 넘기면 JSON 504를 반환한다. 저장·수정·삭제를 자동 재시도하지 않는다.
