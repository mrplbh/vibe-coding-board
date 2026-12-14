"use client";

import { useEffect } from "react";
import { clientLog } from "@/lib/logger.client";

// 화면 어디서든 처리되지 않은 브라우저 오류를 남긴다. 최상위 layout에 한 번 넣는다.
export default function BrowserErrorLogger() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      clientLog.error("ui.window.error", event.error ?? event.message, {
        source: event.filename ? event.filename.split("?")[0] : null,
        line: event.lineno || null,
      });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      clientLog.error("ui.promise.unhandled", event.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
