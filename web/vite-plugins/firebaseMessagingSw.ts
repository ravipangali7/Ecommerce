/**
 * Generates public/firebase-messaging-sw.js with the same Firebase web app options as the SPA
 * (Firebase FCM docs: keep SW config aligned with initializeApp in the bundle).
 */
import fs from "node:fs";
import path from "node:path";

import type { Plugin } from "vite";

const SW_URL = "/firebase-messaging-sw.js";

const FIREBASE_CDN_MAJOR = "12.13.0";

function firebaseOptionsFromEnv(env: Record<string, string>): Record<string, string | undefined> {
  return {
    apiKey: env.VITE_FIREBASE_API_KEY?.trim(),
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
    projectId: env.VITE_FIREBASE_PROJECT_ID?.trim(),
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
    appId: env.VITE_FIREBASE_APP_ID?.trim(),
  };
}

function generateMessagingServiceWorkerSource(opts: Record<string, string | undefined>): string {
  const json = JSON.stringify(opts, null, 0);
  return `/* Firebase Cloud Messaging web worker — config injected by Vite (see firebase.md). */
importScripts(
  "https://www.gstatic.com/firebasejs/${FIREBASE_CDN_MAJOR}/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/${FIREBASE_CDN_MAJOR}/firebase-messaging-compat.js"
);

try {
  firebase.initializeApp(${json});
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage(function (payload) {
    const notificationTitle =
      payload.notification && payload.notification.title ? payload.notification.title : "Notification";
    const notificationBody =
      payload.notification && payload.notification.body ? payload.notification.body : "";
    var options = {
      body: notificationBody,
      data: payload.data || {},
    };
    if (payload.notification && payload.notification.image) {
      options.icon = payload.notification.image;
      options.image = payload.notification.image;
    }
    return self.registration.showNotification(notificationTitle, options);
  });
} catch (e) {}

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target =
    event.notification &&
    event.notification.data &&
    event.notification.data.redirectUrl != null &&
    event.notification.data.redirectUrl !== ""
      ? event.notification.data.redirectUrl
      : "/";
  event.waitUntil(clients.openWindow(target));
});
`;
}

export function firebaseMessagingSwPlugin(env: Record<string, string>): Plugin {
  let outDirResolved = path.resolve(process.cwd(), "dist");
  const firebaseOpts = firebaseOptionsFromEnv(env);
  const source = generateMessagingServiceWorkerSource(firebaseOpts);

  return {
    name: "firebase-messaging-sw",
    configResolved(cfg) {
      outDirResolved = path.resolve(cfg.root, cfg.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split("?")[0];
        if (pathname !== SW_URL) {
          next();
          return;
        }
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.end(source);
      });
    },
    closeBundle() {
      fs.mkdirSync(outDirResolved, { recursive: true });
      fs.writeFileSync(path.join(outDirResolved, "firebase-messaging-sw.js"), source, "utf8");
    },
  };
}
