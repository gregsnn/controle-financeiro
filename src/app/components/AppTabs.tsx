import { t } from '../i18n';
import type { Tab, TabId } from '../tabs';

interface AppTabsProps {
  tabs: readonly Tab[];
  activeTab: TabId;
  onChange: (tabId: TabId) => void;
}

export function AppTabs({ tabs, activeTab, onChange }: AppTabsProps) {
  return (
    <nav className="app-tabs" role="tablist" aria-label={t('tabs.label')}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          className={`app-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {t(tab.labelKey)}
        </button>
      ))}
    </nav>
  );
}
