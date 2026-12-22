import { BarbellIcon, BookOpenIcon, PokerChipIcon, UserCircleIcon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { BRAND } from './brand';
import { useT } from './i18n';
import { go, href, useRoute } from './lib/router';
import { Drill } from './screens/Drill';
import { Learn } from './screens/Learn';
import { Lesson } from './screens/Lesson';
import { Onboarding } from './screens/Onboarding';
import { Profile } from './screens/Profile';
import { Table } from './screens/Table';
import { Train } from './screens/Train';
import { Aurora, setAurora } from './fx/Aurora';
import { Cursor } from './fx/Cursor';
import { SuitMorph } from './fx/effects';
import { useAuth } from './state/cloud';
import { useSettings } from './state/settings';

const TABS = [
  { path: '/learn', icon: BookOpenIcon, key: 'learn' },
  { path: '/train', icon: BarbellIcon, key: 'train' },
  { path: '/table', icon: PokerChipIcon, key: 'table' },
  { path: '/profile', icon: UserCircleIcon, key: 'profile' },
] as const;

function Nav({ section }: { section: string }) {
  const t = useT();
  const email = useAuth((s) => s.email);
  return (
    <nav className="nav" aria-label={BRAND.name}>
      <a className="nav-brand" href={href('/learn')}>
        <SuitMorph size={26} />
        <span className="display nav-brand-name" lang="en" dir="ltr">{BRAND.name}</span>
      </a>
      {TABS.map(({ path, icon: Icon, key }) => {
        const current = section === path.slice(1) || (key === 'learn' && section === 'lesson');
        return (
          <a key={key} className="nav-link" href={href(path)} aria-current={current ? 'page' : undefined}>
            <Icon weight={current ? 'fill' : 'regular'} />
            {t.nav[key]}
          </a>
        );
      })}
      <p className="nav-foot">{email ?? t.nav.guest}</p>
    </nav>
  );
}

/** The room: living background, film grain and the cursor. Mounted once. */
function Shell() {
  return (
    <>
      <Aurora />
      <div className="grain" aria-hidden="true" />
      <Cursor />
    </>
  );
}

export function App() {
  const { path, parts } = useRoute();
  const onboarded = useSettings((s) => s.onboarded);
  const [section, param] = parts;

  // A new screen starts at its top, as a new page would.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  // The room light follows the screen: bright on the welcome page, low over the felt.
  useEffect(() => {
    const s = !onboarded || section === 'welcome' ? 'welcome' : section;
    const level: Record<string, [number, number]> = { welcome: [1, 1], table: [0.45, 0.4], lesson: [0.7, 0.6], train: [param ? 0.7 : 0.9, 0.8] };
    const [i, l] = level[s ?? ''] ?? [0.85, 0.8];
    setAurora(i, l);
  }, [onboarded, section, param]);

  // People who already started should not land on the welcome page by accident.
  useEffect(() => {
    if (onboarded && section === 'welcome') go('/learn', true);
  }, [onboarded, section]);

  if (!onboarded || section === 'welcome') {
    return (
      <>
        <Shell />
        <div className="app" data-bare="true">
          <main className="main">
            <Onboarding />
          </main>
        </div>
      </>
    );
  }

  let screen;
  let bare = false;
  switch (section) {
    case 'lesson':
      screen = <Lesson key={param} id={param ?? ''} />;
      bare = true;
      break;
    case 'train':
      if (param) {
        screen = <Drill key={param} id={param} />;
        bare = true;
      } else screen = <Train />;
      break;
    case 'table':
      screen = <Table />;
      break;
    case 'profile':
      screen = <Profile />;
      break;
    default:
      screen = <Learn />;
  }

  return (
    <>
      <Shell />
      <div className="app" data-bare={bare}>
        <Nav section={section ?? 'learn'} />
        <main className="main" id="main">
          {screen}
        </main>
      </div>
    </>
  );
}
