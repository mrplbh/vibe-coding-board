import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { buildCodeEmail, type Purpose } from "./verification-core";
import type { RequestLogger } from "./logger.server";

// Gmail(앱 비밀번호)로 메일을 보낸다. 값은 .env.local의 GMAIL_USER, GMAIL_APP_PASSWORD.
export function getMailEnv() {
  const user = process.env.GMAIL_USER?.trim();
  // 앱 비밀번호는 4자리씩 띄어 보여 주므로 공백을 지운다.
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  return user && pass ? { user, pass } : null;
}

let transporter: Transporter | null = null;

function getTransporter() {
  const env = getMailEnv();
  if (!env) throw new Error("메일 설정이 비어 있습니다. .env.local의 GMAIL_USER와 GMAIL_APP_PASSWORD를 채우고 서버를 재시작하세요.");
  transporter ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: env.user, pass: env.pass },
  });
  return { transporter, from: `"바이브코딩 게시판" <${env.user}>` };
}

// 인증코드 메일 보내기. 로그에는 코드·주소 원문을 남기지 않는다.
export async function sendCodeEmail(to: string, purpose: Purpose, code: string, log: RequestLogger) {
  const { transporter: t, from } = getTransporter();
  const mail = buildCodeEmail(purpose, code);
  const started = performance.now();
  log.debug("mail.send.request", { purpose });
  try {
    const info = await t.sendMail({ from, to, subject: mail.subject, text: mail.text, html: mail.html });
    log.info("mail.send", { purpose, accepted: info.accepted?.length ?? 0, mailMs: Math.round(performance.now() - started) });
  } catch (error) {
    log.error("mail.send", error, { purpose, mailMs: Math.round(performance.now() - started) });
    throw error;
  }
}
