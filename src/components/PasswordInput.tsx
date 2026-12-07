"use client";

import { useState, type InputHTMLAttributes } from "react";
import styles from "@/components/form.module.css";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export default function PasswordInput(props: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <span className={styles.passwordWrap}>
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        className={styles.passwordToggle}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "비밀번호 숨기기" : "비밀번호 보기"}
        aria-pressed={visible}
      >
        {visible ? "숨기기" : "보기"}
      </button>
    </span>
  );
}
