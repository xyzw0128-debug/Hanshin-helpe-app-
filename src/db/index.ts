// LocalDb 통합 진입점. 앱 코드는 여기서만 가져온다.
// 휴대폰(네이티브) → LocalDbPlugin.java, 브라우저 개발 → 개발 서버 /api/localdb (webDriver).
// nodeDriver(node:sqlite)는 Node 테스트·개발 서버 전용이라 여기서 import하지 않는다(앱 번들에 들어가지 않게).
// 2단계부터 sync/lmsShadow가 그림자 쓰기에 쓴다 (화면은 아직 hs_lms_state를 읽음).
// webDriver(/api/localdb)는 개발 서버 전용이라 import.meta.env.DEV 분기 안에서만 쓴다 → 배포 번들에서 빠진다.
/// <reference types="vite/client" />
import { Capacitor } from '@capacitor/core';
import { createNativeLocalDb } from './nativeDriver';
import { createWebLocalDb } from './webDriver';
import type { LocalDbClient } from './types';

export * from './types';

let client: LocalDbClient | null = null;

export function getLocalDb(): LocalDbClient {
  if (!client) {
    if (Capacitor.isNativePlatform()) client = createNativeLocalDb();
    else if (import.meta.env.DEV) client = createWebLocalDb();
    else client = unavailableLocalDb();
  }
  return client;
}

/** 배포된 웹(네이티브 아님)에는 LocalDb가 없다: 모든 호출이 실패하고 그림자 쓰기는 조용히 건너뛴다 */
function unavailableLocalDb(): LocalDbClient {
  const fail = () => Promise.reject(new Error('이 환경에는 LocalDb가 없습니다'));
  return { query: fail, batch: fail, changes: fail, deleteAccount: fail, onChange: () => () => undefined };
}
