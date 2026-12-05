import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import { feedbackUrl } from '../lib/feedback';
import { isIOS } from '../lib/inapp';

const L = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="text-brand font-semibold underline">{children}</Link>
);

function Section({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <section className="card space-y-2">
      <h2 className="font-bold inline-flex items-center gap-2"><Icon name={icon} size={18} className="text-brand" />{title}</h2>
      <div className="space-y-2 text-sm text-slate-700">{children}</div>
    </section>
  );
}

export default function HelpPage() {
  const fbUrl = feedbackUrl('/help');
  return (
    <main className="p-4 pb-24 space-y-3">
      <Link to="/" className="text-sm text-slate-500">← 홈</Link>
      <h1 className="text-xl font-bold">도움말</h1>

      <Section title="처음 시작하기" icon="book">
        <p><L to="/path">교재 목차</L>에서 권·과를 골라 대화를 듣고, 주요 단어를 익힌 뒤 대사를 따라 말해 보세요.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><L to="/path">교재 목차</L>에서 권·과를 고릅니다.</li>
          <li><L to="/study">학습</L>에서 10분 데일리·심화 학습·복습을 이어갑니다.</li>
          <li><L to="/flashcards">플래시카드</L>로 단어와 문장을 반복합니다.</li>
        </ul>
      </Section>

      <Section title="소리가 나지 않아요" icon="speaker">
        <p>기기가 무음·진동 모드인지 확인하고, 볼륨을 올려 보세요.</p>
        <p>iPhone은 옆면 무음 스위치가 올라가 있으면 소리가 나지 않아요.</p>
        <p>그래도 소리가 나지 않으면 <L to="/settings">설정</L>에서 <b>재생 방식</b>을 녹음 음성으로 바꿔 보세요.</p>
        <p><b>Google ... · 온라인</b> 음성은 인터넷 연결이 필요해요. 오프라인에서는 기기 음성팩이 필요합니다.</p>
      </Section>

      <Section title="편하게 듣기" icon="headphones">
        <p><L to="/passive">편하게 듣기</L>는 대화를 반복·순차·랜덤으로 계속 들려줘요.</p>
        <p>재생 중 화면 이동 방지를 켜 두면 화면이 잠겨 주머니에 넣어도 재생이 멈추지 않아요.</p>
        <p>백그라운드 재생은 기기 설정 → 사파리/크롬에서 미디어 자동 재생을 허용하면 사용할 수 있어요.</p>
      </Section>

      <Section title="기기를 바꿀 때" icon="settings">
        <p>이 앱은 서버가 없어 기록이 이 기기에만 저장돼요.</p>
        <p>기기를 바꾸기 전에 <L to="/settings">설정 → 기록 백업</L>에서 내보내기를 해 두세요.</p>
        <p>새 기기에서 같은 메뉴로 가져오기를 하면 진도가 복원돼요.</p>
      </Section>

      <Section title="앱 설치" icon="download">
        <p>브라우저 메뉴에서 <b>홈 화면에 추가</b>를 선택하면 앱처럼 열 수 있어요.</p>
        <p>{isIOS() ? 'Safari 하단의 공유(↑) → 홈 화면에 추가를 선택하세요.' : 'Chrome 메뉴 → 홈 화면에 추가를 선택하세요.'}</p>
        <p className="text-xs text-slate-500">카카오톡·네이버 같은 앱 내부 브라우저에서는 설치와 음성 재생이 제한될 수 있어요.</p>
      </Section>

      <Section title="목소리 설정" icon="mic">
        <p><L to="/settings">설정 → 소리</L>에서 기기 음성과 녹음 음성을 고를 수 있어요.</p>
        <p>iPhone은 웹에 언어당 음성 1개만 노출될 수 있어요. 더 자연스러운 발음은 녹음 음성을 사용하세요.</p>
        <p>녹음 음성은 항상 준비된 A/B 음원으로 화자를 분리해 재생해요. 기기 음성은 화자 분리(권장)를 고르면 A와 다른 음성을 B에 배정해요.</p>
        <p>음성이 보이지 않으면 기기 설정에서 영어 음성팩을 설치한 뒤 앱을 다시 열어 주세요.</p>
      </Section>

      {fbUrl && (
        <Section title="오류 제보" icon="flag">
          <p>잘못된 표현, 오탈자, 오류 음성을 발견하면 알려 주세요.</p>
          <a href={fbUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-brand font-semibold underline">
            <Icon name="flag" size={15} /> 오류 제보 폼 열기
          </a>
        </Section>
      )}
    </main>
  );
}
