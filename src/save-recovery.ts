export function discardArchivedSave(
  storage: Pick<Storage, "getItem" | "removeItem">, key: string, archived: string, confirm: () => boolean,
): boolean {
  if (!confirm()) return false;
  if (storage.getItem(key) !== archived) throw new Error("저장 파일이 바뀌었습니다. 이 페이지를 새로 열어 현재 저장을 먼저 확인해 주세요.");
  storage.removeItem(key);
  return true;
}
