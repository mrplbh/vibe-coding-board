// 폼(입력창) 제출 결과를 화면에 알려줄 때 쓰는 공통 모양
export type FormState = {
  error?: string;
  message?: string;
  // 오류가 났을 때 입력한 내용을 다시 채워 넣기 위한 값 (비밀번호는 담지 않는다)
  values?: Record<string, string>;
  // 여러 단계로 된 폼(이메일 인증)에서 이번 단계가 끝났는지 알려 준다.
  done?: boolean;
};

export const initialFormState: FormState = {};

export function text(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}
