import { T } from '../context/LanguageContext';

const STOREFRONT_URL = 'https://abigail-hair.yabsrayihenew2222.workers.dev/';

export default function AdminWorkspaceActions({ onReset, onExit, storefrontUrl = STOREFRONT_URL }) {
  return <div className="admin-workspace-actions">
    {onReset && <button type="button" onClick={onReset}><span aria-hidden="true">↻</span><T>Reset workspace</T></button>}
    <a href={storefrontUrl}><span aria-hidden="true">⌂</span><T>Storefront</T></a>
    {onExit && <button type="button" onClick={onExit}><span aria-hidden="true">↪</span><T>Exit workspace</T></button>}
  </div>;
}
