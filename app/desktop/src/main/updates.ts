import { app, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';
import { IPC, type UpdateInfo } from '../shared/ipc';

/** macOS only installs updates of signed apps: the tester downloads the .dmg. */
const MANUAL = process.platform === 'darwin';

/**
 * Updates come from the GitHub releases (publish in electron-builder.yml).
 * Asked once when the app starts, then nothing happens without a click.
 */
export function registerUpdateIpc(): void {
  autoUpdater.autoDownload = false;
  ipcMain.handle(IPC.updateCheck, async (): Promise<UpdateInfo | null> => {
    if (!app.isPackaged) return null;
    const result = await autoUpdater.checkForUpdates();
    if (!result?.isUpdateAvailable) return null;
    return { version: result.updateInfo.version, manual: MANUAL };
  });
  ipcMain.handle(IPC.updateDownload, async (event) => {
    const progress = ({ percent }: { percent: number }) => {
      if (!event.sender.isDestroyed())
        event.sender.send(IPC.updateProgress, Math.round(percent));
    };
    autoUpdater.on('download-progress', progress);
    try {
      await autoUpdater.downloadUpdate();
    } finally {
      autoUpdater.off('download-progress', progress);
    }
  });
  ipcMain.handle(IPC.updateInstall, () => autoUpdater.quitAndInstall());
}
