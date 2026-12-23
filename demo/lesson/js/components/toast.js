// 本体の Toaster に当たる。数秒で消える知らせ。
let timer = 0;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('is-on');
  clearTimeout(timer); timer = setTimeout(() => el.classList.remove('is-on'), 2800);
}
