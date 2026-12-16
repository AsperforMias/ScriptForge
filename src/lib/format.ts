export function getErrorMessage(error: unknown) {
  if (!error) {
    return "";
  }
  if (typeof error === "string") {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "请求失败，请稍后再试。";
}
