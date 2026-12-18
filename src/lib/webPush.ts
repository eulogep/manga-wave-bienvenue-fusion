export type WebPushCapability = {
  supported: boolean;
  requiresIosHomeScreenInstall: boolean;
  permission: NotificationPermission | 'unsupported';
};

export function inspectWebPushCapability(): WebPushCapability {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { supported: false, requiresIosHomeScreenInstall: false, permission: 'unsupported' };
  }
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches
    || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  if (isIos && !isStandalone) {
    return { supported: false, requiresIosHomeScreenInstall: true, permission: 'unsupported' };
  }
  if (!hasApis) {
    return { supported: false, requiresIosHomeScreenInstall: false, permission: 'unsupported' };
  }
  return {
    supported: true,
    requiresIosHomeScreenInstall: false,
    permission: Notification.permission,
  };
}

export async function requestWebPushPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  return Notification.requestPermission();
}
