import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RELEASES_URL, type UpdateInfo } from '../../../shared/ipc';

type Step = 'available' | 'downloading' | 'ready' | 'failed';

/** New version of PSDK Lab: shown under the header, only when there is one. */
export function UpdateBar() {
  const { t } = useTranslation();
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [step, setStep] = useState<Step>('available');
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    // Offline or GitHub unreachable: not worth bothering the tester.
    window.api.updates.check().then(setUpdate, () => undefined);
    return window.api.updates.onProgress(setPercent);
  }, []);

  if (!update) return null;
  const download = () => {
    setPercent(0);
    setStep('downloading');
    window.api.updates.download().then(
      () => setStep('ready'),
      () => setStep('failed'),
    );
  };

  return (
    <div className="update-bar" role="status">
      <span>{t(`update.${step}`, { version: update.version, percent })}</span>
      {(update.manual || step === 'failed') && (
        <a className="btn btn-small" href={RELEASES_URL} target="_blank" rel="noreferrer">
          {t('update.open')}
        </a>
      )}
      {!update.manual && (step === 'available' || step === 'failed') && (
        <button type="button" className="btn btn-primary btn-small" onClick={download}>
          {t(step === 'failed' ? 'update.retry' : 'update.download')}
        </button>
      )}
      {step === 'ready' && (
        <button
          type="button"
          className="btn btn-primary btn-small"
          onClick={() => void window.api.updates.install()}
        >
          {t('update.install')}
        </button>
      )}
    </div>
  );
}
