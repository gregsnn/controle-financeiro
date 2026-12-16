import { Icon } from '../../shared/ui/icons/Icon';
import { t } from '../i18n';
import { DESTINATIONS, routeHash, type RouteId } from '../navigation';

interface NavProps {
  current: RouteId;
  onNavigate: (id: RouteId) => void;
}

function handleClick(event: React.MouseEvent, id: RouteId, onNavigate: (id: RouteId) => void) {
  event.preventDefault();
  onNavigate(id);
}

/** Barra inferior do celular: quatro destinos, o atual com `aria-current="page"`. */
export function BottomNav({ current, onNavigate }: NavProps) {
  return (
    <nav className="tabs" aria-label={t('nav.label')}>
      {DESTINATIONS.map((destination) => (
        <a
          key={destination.id}
          href={routeHash(destination.id)}
          className="tab"
          aria-current={destination.id === current ? 'page' : undefined}
          onClick={(event) => handleClick(event, destination.id, onNavigate)}
        >
          <span className="pill">
            <Icon name={destination.icon} />
          </span>
          <span className="tab-label">{t(destination.labelKey)}</span>
        </a>
      ))}
    </nav>
  );
}

/** Links do menu lateral (desktop). */
export function SideLinks({ current, onNavigate }: NavProps) {
  return (
    <nav className="side-links" aria-label={t('nav.label')}>
      {DESTINATIONS.map((destination) => (
        <a
          key={destination.id}
          href={routeHash(destination.id)}
          className="nav"
          aria-current={destination.id === current ? 'page' : undefined}
          onClick={(event) => handleClick(event, destination.id, onNavigate)}
        >
          <Icon name={destination.icon} />
          {t(destination.labelKey)}
        </a>
      ))}
    </nav>
  );
}
