import { useState } from 'react';
import { loadDefaultSettings, resetDefaultSettings, saveDefaultSettings } from '../pilot/defaultProgramSettings';
import { ProgramEditor } from '../pilot/ProgramEditor';
import type { RehabProgramSettings } from '../pilot/types';

export function ProgramsPage() {
  const [settings, setSettings] = useState<RehabProgramSettings>(loadDefaultSettings);
  const [saved, setSaved] = useState(false);

  function changeSettings(next: RehabProgramSettings) {
    setSettings(next);
    setSaved(false);
  }

  function save() {
    saveDefaultSettings(settings);
    setSaved(true);
  }

  function reset() {
    setSettings(resetDefaultSettings());
    setSaved(false);
  }

  return (
    <section>
      <div className="page-head">
        <h1>Программы</h1>
        <p className="page-sub">Настройки программы по умолчанию</p>
      </div>

      {saved && <p className="card-note">Настройки по умолчанию сохранены.</p>}

      <ProgramEditor
        settings={settings}
        onChange={changeSettings}
        onReset={reset}
        onPrimary={save}
        primaryLabel="Сохранить"
        badge="По умолчанию"
        badgeActive
        subtitle="Эти комплексы и пороги будут использоваться в новых назначениях программы."
        onSettingsSave={save}
      />
    </section>
  );
}
