"use client";

import { useFormStatus } from "react-dom";
import styles from "./form.module.css";

export default function SubmitButton({
  children,
  pendingText,
}: {
  children: React.ReactNode;
  pendingText: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={styles.primary} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
