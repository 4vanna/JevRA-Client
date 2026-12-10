// 그래프의 기술 분류 10개. 서버에는 분류 체계가 둘이라(일반 기술 SKILL.kind 15종, 구성원 보유 기술 MEMBER_SKILL.category 55종)
// 화면에서는 이 10개로 합쳐 늘 같은 분류를 보여 준다. 대응표에 없는 항목이 나오면 '기타' 분류로 묶는다.
export const TECH_CATEGORIES = [
  '프로그래밍 언어', '백엔드', '프론트엔드·모바일', '데이터·DB', 'AI',
  '클라우드·인프라', '네트워크·보안', 'DevOps·운영', '테스트·품질', '아키텍처·관리',
] as const

export const FALLBACK_TECH_CATEGORY = '기타'

// 일반 기술(S…)의 kind → 분류
const FROM_KIND: Record<string, string> = {
  '프로그래밍 언어': '프로그래밍 언어',
  '백엔드·프레임워크': '백엔드', '기업용 솔루션·미들웨어': '백엔드',
  '프론트엔드·모바일': '프론트엔드·모바일',
  '데이터베이스·검색': '데이터·DB', '데이터 엔지니어링·분석': '데이터·DB',
  'AI·머신러닝': 'AI',
  '클라우드': '클라우드·인프라', '운영체제·인프라·가상화': '클라우드·인프라',
  '네트워크·보안': '네트워크·보안',
  'DevOps·빌드·배포': 'DevOps·운영', '모니터링·관측': 'DevOps·운영', '개발·협업 도구': 'DevOps·운영',
  '테스트·품질': '테스트·품질',
  '기술 공급사·제품군': '아키텍처·관리',
}

// 구성원 보유 기술(MS…)의 category → 분류. 전체 이름이 먼저, 없으면 '_' 앞부분
const FROM_MEMBER: Record<string, string> = {
  '백엔드 개발_프로그래밍 언어': '프로그래밍 언어', '프론트엔드 개발_웹 프로그래밍 언어': '프로그래밍 언어',
  '백엔드 개발_데이터베이스': '데이터·DB', '백엔드 개발_데이터베이스 접근기술': '데이터·DB', 'Performance Eng._DB 성능 최적화': '데이터·DB',
  '백엔드 개발': '백엔드', 'Middleware': '백엔드',
  '프론트엔드 개발': '프론트엔드·모바일', 'Mobile': '프론트엔드·모바일', 'UX/UI': '프론트엔드·모바일',
  'DB운영': '데이터·DB', '데이터': '데이터·DB',
  'AI': 'AI',
  'IaaS': '클라우드·인프라', 'PaaS': '클라우드·인프라', 'Cloud Native': '클라우드·인프라', 'Cloud Service 플랫폼': '클라우드·인프라',
  '서버': '클라우드·인프라', 'Storage': '클라우드·인프라', 'TA': '클라우드·인프라',
  'Network': '네트워크·보안', 'Security': '네트워크·보안',
  'QA': '테스트·품질', 'QE': '테스트·품질', 'Performance Eng.': '테스트·품질',
  'AA': '아키텍처·관리', 'PMO': '아키텍처·관리', '프로젝트 관리': '아키텍처·관리', '사업지원': '아키텍처·관리', '도메인': '아키텍처·관리',
}

export const categoryOfKind = (kind: string) => FROM_KIND[kind] ?? FALLBACK_TECH_CATEGORY
export const categoryOfMemberSkill = (category: string) => FROM_MEMBER[category] ?? FROM_MEMBER[category.split('_')[0]] ?? FALLBACK_TECH_CATEGORY
