import { describe, expect, it, vi } from "vitest";
import {
  CODE_TTL_MS,
  MAX_ATTEMPTS,
  MAX_SENDS_PER_HOUR,
  RESEND_COOLDOWN_MS,
  VERIFIED_TTL_MS,
  buildCodeEmail,
  checkPassword,
  checkVerified,
  cleanCode,
  generateCode,
  hashCode,
  isValidEmail,
  normalizeEmail,
  packCookie,
  requestCode,
  sendFailMessage,
  unpackCookie,
  verifyCode,
  verifyFailMessage,
  type Purpose,
  type VerificationRecord,
  type VerificationStore,
} from "./verification-core";

// DB 대신 쓰는 메모리 저장소
function memoryStore() {
  const rows: VerificationRecord[] = [];
  let nextId = 1;
  const store: VerificationStore = {
    async latest(email, purpose) {
      return rows.filter((r) => r.email === email && r.purpose === purpose).at(-1) ?? null;
    },
    async countSince(email, purpose, since) {
      return rows.filter((r) => r.email === email && r.purpose === purpose && r.createdAt >= since).length;
    },
    async create(data) {
      const row: VerificationRecord = {
        id: nextId++,
        ...data,
        attempts: 0,
        verifiedAt: null,
        verifyTokenHash: null,
        consumedAt: null,
        createdAt: currentTime,
      };
      rows.push(row);
      return { id: row.id };
    },
    async incrementAttempts(id) {
      rows.find((r) => r.id === id)!.attempts += 1;
    },
    async markVerified(id, tokenHash, at) {
      const row = rows.find((r) => r.id === id)!;
      row.verifiedAt = at;
      row.verifyTokenHash = tokenHash;
    },
    async findById(id) {
      return rows.find((r) => r.id === id) ?? null;
    },
    async consume(id, at) {
      const row = rows.find((r) => r.id === id);
      if (!row || row.consumedAt) return false;
      row.consumedAt = at;
      return true;
    },
  };
  let currentTime = new Date("2026-12-15T09:00:00Z");
  return {
    store,
    rows,
    at: (ms: number) => {
      currentTime = new Date(Date.parse("2026-12-15T09:00:00Z") + ms);
      return currentTime;
    },
  };
}

const EMAIL = "tester@yopmail.com";

// 코드를 보내고, 보낸 코드를 함께 돌려준다.
async function sendAndCapture(store: VerificationStore, now: Date, purpose: Purpose = "signup") {
  let sent = "";
  const result = await requestCode(store, { email: EMAIL, purpose, now, send: async (code) => void (sent = code) });
  return { result, code: sent };
}

describe("입력값 규칙", () => {
  it("이메일을 소문자·앞뒤 공백 제거로 정리하고 형식을 본다", () => {
    expect(normalizeEmail("  Tester@YopMail.com ")).toBe("tester@yopmail.com");
    expect(isValidEmail("tester@yopmail.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
  });

  it("인증코드는 항상 숫자 6자리(앞자리 0 포함)다", () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("입력한 코드의 공백·하이픈을 지우고 6자리 숫자만 받는다", () => {
    expect(cleanCode(" 123 456 ")).toBe("123456");
    expect(cleanCode("123-456")).toBe("123456");
    expect(cleanCode("12345")).toBeNull();
    expect(cleanCode("12a456")).toBeNull();
  });

  it("코드 해시는 이메일·용도에 묶인다", () => {
    const signup = hashCode(EMAIL, "signup", "123456");
    expect(hashCode(EMAIL, "signup", "123456")).toBe(signup);
    expect(hashCode(EMAIL, "reset", "123456")).not.toBe(signup);
    expect(hashCode("other@yopmail.com", "signup", "123456")).not.toBe(signup);
  });

  it("비밀번호는 6자 이상이고 확인 값과 같아야 한다", () => {
    expect(checkPassword("12345", "12345")?.code).toBe("invalid_password");
    expect(checkPassword("123456", "123457")?.code).toBe("password_mismatch");
    expect(checkPassword("123456", "123456")).toBeNull();
  });

  it("쿠키 값을 만들고 다시 읽는다. 잘못된 값은 null", () => {
    expect(unpackCookie(packCookie(42, "tok.en"))).toEqual({ id: 42, token: "tok.en" });
    expect(unpackCookie(undefined)).toBeNull();
    expect(unpackCookie("abc")).toBeNull();
    expect(unpackCookie("0.token")).toBeNull();
    expect(unpackCookie("5.")).toBeNull();
  });
});

describe("1단계: 인증코드 보내기", () => {
  it("코드를 만들어 저장하고 메일로 보낸다(DB에는 해시만 저장)", async () => {
    const { store, rows, at } = memoryStore();
    const { result, code } = await sendAndCapture(store, at(0));
    expect(result.ok).toBe(true);
    expect(code).toMatch(/^\d{6}$/);
    expect(rows).toHaveLength(1);
    expect(rows[0].codeHash).toBe(hashCode(EMAIL, "signup", code));
    expect(rows[0].codeHash).not.toContain(code);
    expect(rows[0].expiresAt.getTime() - at(0).getTime()).toBe(CODE_TTL_MS);
  });

  it("잘못된 이메일이면 보내지 않는다", async () => {
    const { store, at } = memoryStore();
    const send = vi.fn();
    const result = await requestCode(store, { email: "nope", purpose: "signup", now: at(0), send });
    expect(result).toEqual({ ok: false, reason: "invalid_email" });
    expect(send).not.toHaveBeenCalled();
  });

  it("60초 안에 다시 요청하면 막고, 지나면 보낸다", async () => {
    const { store, at } = memoryStore();
    await sendAndCapture(store, at(0));
    expect((await sendAndCapture(store, at(RESEND_COOLDOWN_MS - 1))).result).toEqual({ ok: false, reason: "too_soon" });
    expect((await sendAndCapture(store, at(RESEND_COOLDOWN_MS))).result.ok).toBe(true);
  });

  it("한 시간에 5번을 넘으면 막는다", async () => {
    const { store, at } = memoryStore();
    for (let i = 0; i < MAX_SENDS_PER_HOUR; i++) {
      expect((await sendAndCapture(store, at(i * RESEND_COOLDOWN_MS))).result.ok).toBe(true);
    }
    const blocked = await sendAndCapture(store, at(MAX_SENDS_PER_HOUR * RESEND_COOLDOWN_MS));
    expect(blocked.result).toEqual({ ok: false, reason: "too_many" });
  });

  it("메일 발송이 실패하면 오류가 호출한 쪽으로 올라간다", async () => {
    const { store, at } = memoryStore();
    await expect(
      requestCode(store, {
        email: EMAIL,
        purpose: "signup",
        now: at(0),
        send: async () => {
          throw new Error("SMTP down");
        },
      }),
    ).rejects.toThrow("SMTP down");
  });
});

describe("2단계: 인증코드 확인", () => {
  it("맞는 코드면 토큰을 주고 확인 시각을 남긴다", async () => {
    const { store, rows, at } = memoryStore();
    const { code } = await sendAndCapture(store, at(0));
    const result = await verifyCode(store, { email: EMAIL, purpose: "signup", code, now: at(1000) });
    expect(result.ok).toBe(true);
    expect(rows[0].verifiedAt).toEqual(at(1000));
    expect(rows[0].verifyTokenHash).toBeTruthy();
  });

  it("틀린 코드는 시도 횟수를 늘리고, 5번 틀리면 맞는 코드도 막는다", async () => {
    const { store, rows, at } = memoryStore();
    const { code } = await sendAndCapture(store, at(0));
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      expect(await verifyCode(store, { email: EMAIL, purpose: "signup", code: wrong, now: at(i) })).toEqual({
        ok: false,
        reason: "invalid_code",
      });
    }
    expect(await verifyCode(store, { email: EMAIL, purpose: "signup", code: wrong, now: at(10) })).toEqual({
      ok: false,
      reason: "too_many_attempts",
    });
    expect(rows[0].attempts).toBe(MAX_ATTEMPTS);
    expect((await verifyCode(store, { email: EMAIL, purpose: "signup", code, now: at(20) })).ok).toBe(false);
  });

  it("10분이 지나면 만료된다", async () => {
    const { store, at } = memoryStore();
    const { code } = await sendAndCapture(store, at(0));
    expect(await verifyCode(store, { email: EMAIL, purpose: "signup", code, now: at(CODE_TTL_MS) })).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("다른 용도(비밀번호 재설정) 코드로는 가입 인증이 안 된다", async () => {
    const { store, at } = memoryStore();
    const { code } = await sendAndCapture(store, at(0), "reset");
    expect(await verifyCode(store, { email: EMAIL, purpose: "signup", code, now: at(1) })).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("새 코드를 받으면 이전 코드는 더 이상 통하지 않는다", async () => {
    const { store, at } = memoryStore();
    const first = await sendAndCapture(store, at(0));
    const second = await sendAndCapture(store, at(RESEND_COOLDOWN_MS));
    if (first.code !== second.code) {
      expect(
        (await verifyCode(store, { email: EMAIL, purpose: "signup", code: first.code, now: at(RESEND_COOLDOWN_MS + 1) })).ok,
      ).toBe(false);
    }
    expect(
      (await verifyCode(store, { email: EMAIL, purpose: "signup", code: second.code, now: at(RESEND_COOLDOWN_MS + 2) })).ok,
    ).toBe(true);
  });

  it("숫자 6자리가 아니면 시도 횟수를 쓰지 않고 거부한다", async () => {
    const { store, rows, at } = memoryStore();
    await sendAndCapture(store, at(0));
    expect(await verifyCode(store, { email: EMAIL, purpose: "signup", code: "12ab", now: at(1) })).toEqual({
      ok: false,
      reason: "invalid_format",
    });
    expect(rows[0].attempts).toBe(0);
  });
});

describe("3단계 전: 인증 결과 확인", () => {
  async function verified() {
    const memory = memoryStore();
    const { code } = await sendAndCapture(memory.store, memory.at(0));
    const result = await verifyCode(memory.store, { email: EMAIL, purpose: "signup", code, now: memory.at(1000) });
    if (!result.ok) throw new Error("verify failed");
    return { ...memory, id: result.id, token: result.token };
  }

  it("맞는 토큰이면 인증한 이메일을 돌려준다", async () => {
    const { store, at, id, token } = await verified();
    expect(await checkVerified(store, { id, token, purpose: "signup", now: at(2000) })).toEqual({ ok: true, email: EMAIL });
  });

  it("토큰이 다르거나 용도가 다르면 거부한다", async () => {
    const { store, at, id, token } = await verified();
    expect((await checkVerified(store, { id, token: `${token}x`, purpose: "signup", now: at(2000) })).ok).toBe(false);
    expect((await checkVerified(store, { id, token, purpose: "reset", now: at(2000) })).ok).toBe(false);
  });

  it("인증 후 30분이 지나면 만료된다", async () => {
    const { store, at, id, token } = await verified();
    expect(await checkVerified(store, { id, token, purpose: "signup", now: at(1000 + VERIFIED_TTL_MS + 1) })).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("한 번 쓴 인증은 다시 쓸 수 없다", async () => {
    const { store, at, id, token } = await verified();
    expect(await store.consume(id, at(3000))).toBe(true);
    expect(await store.consume(id, at(3001))).toBe(false);
    expect(await checkVerified(store, { id, token, purpose: "signup", now: at(4000) })).toEqual({
      ok: false,
      reason: "already_used",
    });
    expect(await verifyCode(store, { email: EMAIL, purpose: "signup", code: "123456", now: at(5000) })).toEqual({
      ok: false,
      reason: "already_used",
    });
  });
});

describe("메일 내용과 안내 문구", () => {
  it("메일 제목·본문에 코드와 유효 시간이 들어간다", () => {
    const mail = buildCodeEmail("signup", "012345");
    expect(mail.subject).toContain("회원가입");
    expect(mail.subject).toContain("012345");
    expect(mail.text).toContain("012345");
    expect(mail.text).toContain("10분");
    expect(buildCodeEmail("reset", "999999").subject).toContain("비밀번호 재설정");
  });

  it("거부 이유마다 화면 문구가 있다", () => {
    for (const reason of ["invalid_email", "too_soon", "too_many", "duplicate_email"]) {
      expect(sendFailMessage(reason)).not.toBe("인증코드를 보내지 못했어요.");
    }
    for (const reason of ["invalid_format", "not_found", "expired", "too_many_attempts", "already_used", "invalid_code", "not_verified"]) {
      expect(verifyFailMessage(reason)).not.toContain("처음부터");
    }
  });
});
