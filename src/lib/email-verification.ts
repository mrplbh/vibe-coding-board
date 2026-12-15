import "server-only";
import { cookies } from "next/headers";
import { getPrisma } from "./prisma";
import { getSupabaseAdmin } from "./supabase/admin";
import {
  VERIFIED_TTL_MS,
  packCookie,
  unpackCookie,
  type Purpose,
  type VerificationRecord,
  type VerificationStore,
} from "./verification-core";

// email_verifications 표를 쓰는 저장소
function toRecord(row: {
  id: bigint;
  email: string;
  purpose: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  verifiedAt: Date | null;
  verifyTokenHash: string | null;
  consumedAt: Date | null;
  createdAt: Date;
}): VerificationRecord {
  return { ...row, id: Number(row.id), purpose: row.purpose as Purpose };
}

export const prismaVerificationStore: VerificationStore = {
  async latest(email, purpose) {
    const row = await getPrisma().emailVerification.findFirst({
      where: { email, purpose },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return row ? toRecord(row) : null;
  },
  countSince(email, purpose, since) {
    return getPrisma().emailVerification.count({ where: { email, purpose, createdAt: { gte: since } } });
  },
  async create(data) {
    const row = await getPrisma().emailVerification.create({ data, select: { id: true } });
    return { id: Number(row.id) };
  },
  async incrementAttempts(id) {
    await getPrisma().emailVerification.update({ where: { id: BigInt(id) }, data: { attempts: { increment: 1 } } });
  },
  async markVerified(id, tokenHash, at) {
    await getPrisma().emailVerification.update({
      where: { id: BigInt(id) },
      data: { verifiedAt: at, verifyTokenHash: tokenHash },
    });
  },
  async findById(id) {
    const row = await getPrisma().emailVerification.findUnique({ where: { id: BigInt(id) } });
    return row ? toRecord(row) : null;
  },
  async consume(id, at) {
    const result = await getPrisma().emailVerification.updateMany({
      where: { id: BigInt(id), consumedAt: null },
      data: { consumedAt: at },
    });
    return result.count === 1;
  },
};

// 확인 결과를 담는 쿠키. 브라우저 스크립트에서 읽을 수 없게(httpOnly) 하고 30분 뒤 사라진다.
const cookieName = (purpose: Purpose) => `ev_${purpose}`;

export async function setVerifiedCookie(purpose: Purpose, id: number, token: string) {
  (await cookies()).set(cookieName(purpose), packCookie(id, token), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VERIFIED_TTL_MS / 1000,
  });
}

export async function readVerifiedCookie(purpose: Purpose) {
  return unpackCookie((await cookies()).get(cookieName(purpose))?.value);
}

export async function clearVerifiedCookie(purpose: Purpose) {
  (await cookies()).delete(cookieName(purpose));
}

// Supabase 로그인 계정이 있는지 이메일로 찾는다. 있으면 id.
// DB(auth.users)를 직접 읽지 않고 관리자 API로 찾는다. 배포 환경에서는 로그인(Supabase Auth)과
// DB 연결이 서로 다른 설정을 쓰므로, 계정을 만들고 비밀번호를 바꾸는 쪽과 같은 곳을 봐야 한다.
export async function findAuthUserId(email: string) {
  const admin = getSupabaseAdmin().auth.admin;
  const perPage = 1000;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.listUsers({ page, perPage });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === email);
    if (found) return found.id;
    if (data.users.length < perPage) return null;
  }
  return null;
}
