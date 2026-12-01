// Eternity — Web Push service worker
// アプリが閉じていても届くプッシュ通知を表示します（標準Web Push、送信はCloudflare Worker）。
// 注意：このファイルは index.html と同じ場所（リポジトリのルート）に置く必要があります。
const APP_URL = 'https://ryoya0320.github.io/aaa/';

// 新しい版が来たらすぐ切り替える（古い通知ワーカーが残らないように）
self.addEventListener('install', function (event) {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Eternity';
  const body = data.body || '新しいお知らせがあるよ';
  const url = data.url || APP_URL;
  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      data: { url: url }
    })
  );
});

// 通知をタップしたらアプリを開く（すでに開いていればフォーカスする）
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || APP_URL;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url.indexOf('ryoya0320.github.io/aaa') !== -1 && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});
