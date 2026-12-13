"use client";

import { useFormStatus } from "react-dom";
import styles from "./form.module.css";

export default function SubmitButton({
  children,
  pendingText,
  disabled = false,
}: {
  children: React.ReactNode;
  pendingText: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={styles.primary} disabled={pending || disabled}>
      {pending ? pendingText : children}
    </button>
  );
}
