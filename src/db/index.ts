// LocalDb 통합 진입점. 앱 코드는 여기서만 가져온다.
// 휴대폰(네이티브) → LocalDbPlugin.java, 브라우저 개발 → 개발 서버 /api/localdb (webDriver).
// nodeDriver(node:sqlite)는 Node 테스트·개발 서버 전용이라 여기서 import하지 않는다(앱 번들에 들어가지 않게).
// 1단계에서는 아직 어떤 화면도 이 모듈을 쓰지 않는다 (hs_lms_state 저장은 그대로).
import { Capacitor } from '@capacitor/core';
import { createNativeLocalDb } from './nativeDriver';
import { createWebLocalDb } from './webDriver';
import type { LocalDbClient } from './types';

export * from './types';

let client: LocalDbClient | null = null;

export function getLocalDb(): LocalDbClient {
  if (!client) client = Capacitor.isNativePlatform() ? createNativeLocalDb() : createWebLocalDb();
  return client;
}
