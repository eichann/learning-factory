// 動画の確認と管理の画面から、サーバーへ頼む口
export async function post<T>(command: object): Promise<T> {
  const r = await fetch("/api/review", {
    method: "POST",
    headers: { "content-type": "application/json", "x-learning": "1" },
    body: JSON.stringify(command),
  });
  if (r.status === 401)
    throw Error("このページは、学習アプリを開いている端末から使ってください。");
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
