/**
 * scripts/_authHelper.mjs — verify 스크립트 공용 실로그인 헬퍼 (Phase 11c)
 * 역할: NextAuth Credentials 실로그인(쿠키 자)·역할 픽스처 생성(bcrypt 해시)·쿠키 기반 fetch. 개발용 우회 헤더 대체.
 * 연결: scripts/verify-phase11b.mjs·verify-phase11c.mjs / lib/auth(동일 bcrypt 정책)
 * ✅할것: 세션은 실제 로그인으로만 확립, 픽스처는 mustChangePassword=false·bcrypt 해시. 호출측이 finally에서 정리
 * ⛔말것: 개발용 역할 헤더 사용 금지, 평문 비밀번호를 로그로 남기지 말 것(테스트 상수만)
 */
import bcrypt from "bcryptjs";

/** 간이 쿠키 자 — NextAuth 세션/CSRF 쿠키 보관. */
export class Jar {
  constructor() { this.map = new Map(); }
  header() { return [...this.map.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  update(res) {
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const line of sc) { const [pair] = line.split(";"); const i = pair.indexOf("="); this.map.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
  }
}

/** 쿠키 자를 사용/갱신하는 fetch(리다이렉트 수동). */
export async function jarFetch(base, jar, url, opts = {}) {
  const headers = { ...(opts.headers ?? {}) };
  const c = jar.header(); if (c) headers.Cookie = c;
  const res = await fetch(base + url, { ...opts, headers, redirect: "manual" });
  jar.update(res);
  return res;
}

/** JSON 요청(쿠키 세션). {status, body} 반환. */
export async function jarJson(base, jar, url, method = "GET", body) {
  const res = await jarFetch(base, jar, url, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null; try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, body: json };
}

/** NextAuth credentials 실로그인 → {jar, session}. 실패 시 session.user 없음. */
export async function login(base, email, password) {
  const jar = new Jar();
  const csrf = await (await jarFetch(base, jar, "/api/auth/csrf")).json();
  const body = new URLSearchParams({ csrfToken: csrf.csrfToken, email, password, json: "true", callbackUrl: `${base}/home` });
  await jarFetch(base, jar, "/api/auth/callback/credentials", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const session = await (await jarFetch(base, jar, "/api/auth/session")).json();
  return { jar, session };
}

/** 역할 픽스처 생성(bcrypt 해시, 기본 mustChangePassword=false). 반환 id는 호출측이 finally에서 삭제. */
export async function seedUser(prisma, { orgId, email, name, role, deptId = null, mustChange = false, password }) {
  const hash = await bcrypt.hash(password, 10);
  const u = await prisma.user.create({
    data: { orgId, email, name, password: hash, role, deptId, active: true, mustChangePassword: mustChange },
    select: { id: true },
  });
  return u.id;
}
