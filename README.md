# EngSpeak

한국어 사용자를 위한 영어 회화 학습 PWA입니다. 생활회화에서 여행·직장·토론까지 미국 영어와 IPA 발음을 학습할 수 있도록 12권 240과로 편성했습니다.

## 유틸리티

아래 명령은 프로젝트의 [app](app/) 폴더에서 실행합니다. 전체 명령은 [package.json](app/package.json)에 있습니다.

| 명령 | 용도 |
|---|---|
| `npm run dev` | 로컬 개발 서버를 시작한다. |
| `npm run build:content` | 영어 교재 원고를 앱용 데이터로 변환한다. |
| `npm run verify:content` | 교재 데이터의 구조를 검사한다. |
| `npm run verify:dict` | 사전의 구조와 교재 단어 수록 범위를 검사한다. |
| `npm run verify:tts` | 교재에 대응하는 음성의 수록 범위를 검사한다. |
| `npm run build` | 콘텐츠 생성, 엄격한 사전 검사, 타입 검사와 프로덕션 빌드를 실행한다. |

## 로컬 실행

프로젝트 루트에서 아래 명령을 실행합니다.

~~~powershell
Set-Location app
npm ci
npm run build:content
npm run dev
~~~

## 교재와 검수 자료

- [전체 편성표](Doc/curriculum.md) · [교재 설계](Doc/_design.md) · [진행 현황](Doc/_roadmap.md)
- [과 템플릿](Doc/Markdown/_template.md) · [문법 목차](Doc/Grammar/README.md) · [사전 원본](Doc/Dictionary/)
- [표현 빈도·격식 검수](Doc/_expression_review.md) · [음성 기준](Doc/voice-tts.md)
