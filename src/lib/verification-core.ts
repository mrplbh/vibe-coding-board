// 이메일 인증코드의 규칙과 처리 흐름. DB·메일·쿠키를 직접 쓰지 않고 인자로 받으므로 테스트에서 그대로 쓸 수 있다.
// (서버 전용 연결은 src/lib/email-verification.ts)
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export type Purpose = "signup" | "reset";

export const CODE_LENGTH = 6;
export const CODE_TTL_MS = 10 * 60 * 1000; // 코드 유효 시간 10분
export const RESEND_COOLDOWN_MS = 60 * 1000; // 같은 이메일로 다시 보내려면 60초 기다림
export const MAX_SENDS_PER_HOUR = 5; // 한 시간에 같은 이메일로 5번까지
export const MAX_ATTEMPTS = 5; // 코드 하나에 5번까지 틀릴 수 있음
export const VERIFIED_TTL_MS = 30 * 60 * 1000; // 확인한 뒤 30분 안에 가입·재설정을 마쳐야 함
export const PASSWORD_MIN = 6;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string) {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return email.length <= 254 && EMAIL.test(email);
}

// 0~9로 된 6자리(앞자리 0 포함). 암호학적으로 안전한 난수를 쓴다.
export function generateCode() {
  return String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
}

// 코드는 이메일·용도와 묶어 해시로만 저장한다. (다른 이메일·용도의 코드로는 통과하지 못함)
export function hashCode(email: string, purpose: Purpose, code: string) {
  return createHash("sha256").update(`${purpose}:${email}:${code}`).digest("hex");
}

export function generateToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// 입력 코드 정리: 공백·하이픈을 빼고 숫자 6자리인지 본다.
export function cleanCode(raw: string) {
  const code = raw.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

export function checkPassword(password: string, confirm: string) {
  if (password.length < PASSWORD_MIN) return { code: "invalid_password", message: `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.` };
  if (password !== confirm) return { code: "password_mismatch", message: "비밀번호 확인이 일치하지 않아요." };
  return null;
}

export type VerificationRecord = {
  id: number;
  email: string;
  purpose: Purpose;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  verifiedAt: Date | null;
  verifyTokenHash: string | null;
  consumedAt: Date | null;
  createdAt: Date;
};

// 저장소. 실제로는 Prisma(email_verifications 표), 테스트에서는 메모리.
export interface VerificationStore {
  latest(email: string, purpose: Purpose): Promise<VerificationRecord | null>;
  countSince(email: string, purpose: Purpose, since: Date): Promise<number>;
  create(data: { email: string; purpose: Purpose; codeHash: string; expiresAt: Date }): Promise<{ id: number }>;
  incrementAttempts(id: number): Promise<void>;
  markVerified(id: number, tokenHash: string, at: Date): Promise<void>;
  findById(id: number): Promise<VerificationRecord | null>;
  // 아직 쓰지 않은 것만 표시한다. 바꿨으면 true(동시에 두 번 쓰는 것을 막음)
  consume(id: number, at: Date): Promise<boolean>;
}

type Fail<R extends string> = { ok: false; reason: R };

// 1단계: 코드를 만들고 저장한 뒤 send로 보낸다. 보내기에 실패하면 예외가 그대로 올라간다.
export async function requestCode(
  store: VerificationStore,
  input: { email: string; purpose: Purpose; now: Date; send: (code: string) => Promise<void> },
): Promise<{ ok: true; id: number; expiresAt: Date } | Fail<"invalid_email" | "too_soon" | "too_many">> {
  const { email, purpose, now } = input;
  if (!isValidEmail(email)) return { ok: false, reason: "invalid_email" };

  const last = await store.latest(email, purpose);
  if (last && now.getTime() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) return { ok: false, reason: "too_soon" };
  const recent = await store.countSince(email, purpose, new Date(now.getTime() - 60 * 60 * 1000));
  if (recent >= MAX_SENDS_PER_HOUR) return { ok: false, reason: "too_many" };

  const code = generateCode();
  const expiresAt = new Date(now.getTime() + CODE_TTL_MS);
  const { id } = await store.create({ email, purpose, codeHash: hashCode(email, purpose, code), expiresAt });
  await input.send(code);
  return { ok: true, id, expiresAt };
}

// 2단계: 가장 최근에 보낸 코드와 비교한다. 맞으면 가입·재설정에 쓸 토큰을 돌려준다(원문은 쿠키에만, DB엔 해시).
export async function verifyCode(
  store: VerificationStore,
  input: { email: string; purpose: Purpose; code: string; now: Date },
): Promise<
  | { ok: true; id: number; token: string }
  | Fail<"invalid_format" | "not_found" | "expired" | "too_many_attempts" | "already_used" | "invalid_code">
> {
  const { email, purpose, now } = input;
  const code = cleanCode(input.code);
  if (!code) return { ok: false, reason: "invalid_format" };

  const record = await store.latest(email, purpose);
  if (!record) return { ok: false, reason: "not_found" };
  if (record.consumedAt) return { ok: false, reason: "already_used" };
  if (record.expiresAt.getTime() <= now.getTime()) return { ok: false, reason: "expired" };
  if (record.attempts >= MAX_ATTEMPTS) return { ok: false, reason: "too_many_attempts" };

  if (!safeEqual(record.codeHash, hashCode(email, purpose, code))) {
    // 저장소가 같은 객체를 바꿀 수도 있으므로, 늘리기 전에 다음 횟수를 계산해 둔다.
    const nextAttempts = record.attempts + 1;
    await store.incrementAttempts(record.id);
    return { ok: false, reason: nextAttempts >= MAX_ATTEMPTS ? "too_many_attempts" : "invalid_code" };
  }

  const token = generateToken();
  await store.markVerified(record.id, hashToken(token), now);
  return { ok: true, id: record.id, token };
}

// 3단계 전: 쿠키에 담긴 확인 결과가 유효한지 본다. 이메일은 이 결과의 것을 쓴다(폼 값은 믿지 않음).
export async function checkVerified(
  store: VerificationStore,
  input: { id: number; token: string; purpose: Purpose; now: Date },
): Promise<{ ok: true; email: string } | Fail<"not_verified" | "expired" | "already_used">> {
  const record = await store.findById(input.id);
  if (!record || record.purpose !== input.purpose || !record.verifiedAt || !record.verifyTokenHash) {
    return { ok: false, reason: "not_verified" };
  }
  if (!safeEqual(record.verifyTokenHash, hashToken(input.token))) return { ok: false, reason: "not_verified" };
  if (record.consumedAt) return { ok: false, reason: "already_used" };
  if (input.now.getTime() - record.verifiedAt.getTime() > VERIFIED_TTL_MS) return { ok: false, reason: "expired" };
  return { ok: true, email: record.email };
}

// 쿠키 값 형식: "<id>.<token>"
export function packCookie(id: number, token: string) {
  return `${id}.${token}`;
}

export function unpackCookie(value: string | undefined) {
  if (!value) return null;
  const dot = value.indexOf(".");
  const id = Number(value.slice(0, dot));
  const token = value.slice(dot + 1);
  return dot > 0 && Number.isSafeInteger(id) && id > 0 && token ? { id, token } : null;
}

// 메일 내용. 코드 말고 다른 개인 정보는 넣지 않는다.
export function buildCodeEmail(purpose: Purpose, code: string) {
  const what = purpose === "signup" ? "회원가입" : "비밀번호 재설정";
  const minutes = CODE_TTL_MS / 60000;
  const subject = `[바이브코딩 게시판] ${what} 인증코드 ${code}`;
  const text = [
    `${what}을 위한 인증코드입니다.`,
    "",
    `인증코드: ${code}`,
    "",
    `${minutes}분 안에 화면에 입력해 주세요.`,
    "본인이 요청하지 않았다면 이 메일을 무시해 주세요.",
  ].join("\n");
  const html = `<div style="font-family:sans-serif;line-height:1.6">
<p>${what}을 위한 인증코드입니다.</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p>
<p>${minutes}분 안에 화면에 입력해 주세요.<br>본인이 요청하지 않았다면 이 메일을 무시해 주세요.</p>
</div>`;
  return { subject, text, html };
}

// 화면에 보여 줄 문구 (로그에는 reason 코드를 그대로 남긴다)
const SEND_MESSAGES: Record<string, string> = {
  invalid_email: "이메일 형식을 확인해 주세요.",
  too_soon: "인증코드를 방금 보냈어요. 1분 뒤에 다시 요청해 주세요.",
  too_many: "인증코드 요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요.",
  duplicate_email: "이미 가입된 이메일이에요. 로그인하거나 비밀번호 찾기를 이용해 주세요.",
};

const VERIFY_MESSAGES: Record<string, string> = {
  invalid_format: "인증코드 6자리 숫자를 입력해 주세요.",
  not_found: "인증코드가 맞지 않거나 만료됐어요. 새 코드를 받아 주세요.",
  expired: "인증코드가 만료됐어요. 새 코드를 받아 주세요.",
  too_many_attempts: "여러 번 틀려서 이 코드는 더 쓸 수 없어요. 새 코드를 받아 주세요.",
  already_used: "이미 사용한 인증코드예요. 새 코드를 받아 주세요.",
  invalid_code: "인증코드가 맞지 않아요. 다시 확인해 주세요.",
  not_verified: "이메일 인증을 먼저 해 주세요.",
};

export function sendFailMessage(reason: string) {
  return SEND_MESSAGES[reason] ?? "인증코드를 보내지 못했어요.";
}

export function verifyFailMessage(reason: string) {
  return VERIFY_MESSAGES[reason] ?? "인증을 확인하지 못했어요. 처음부터 다시 시도해 주세요.";
}
